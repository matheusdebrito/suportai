import {after,test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import type {PoolClient} from 'pg';
import {pool,query,transaction} from './db.js';
import {DEFAULT_RERANK_POLICY,retrieveKnowledgeCandidates,rerankKnowledgeCandidates,searchKnowledge,searchKnowledgeByVector,type Source} from './retrieval.js';
import type {Actor} from './security.js';

if(!process.env.TEST_DATABASE_URL){
 test('retrieval document diversity requires isolated PostgreSQL',{skip:'No TEST_DATABASE_URL'},()=>{});
}else{
 if(process.env.DATABASE_URL!==process.env.TEST_DATABASE_URL)throw new Error('Diversity tests require an isolated PostgreSQL database');
 after(()=>pool.end());

 test('SA01.2: a repetitive long document cannot crowd competing and complementary documents out of the pool',async()=>{
  const actor:Actor={id:randomUUID(),role:'USER',auth_revision:0,must_change_password:false};
  const token='z'+randomUUID().replace(/-/g,'').slice(0,12);
  const action='calibracao';
  const seed=await transaction(async client=>{
   await client.query("INSERT INTO users(id,email,password_hash) VALUES($1,$2,'fixture')",[actor.id,`${actor.id}@example.test`]);
   const spaces=await client.query<{id:string;visibility:string}>("SELECT id,visibility FROM spaces WHERE visibility IN ('SHARED','RESTRICTED')");
   const shared=spaces.rows.find(space=>space.visibility==='SHARED')!.id;
   const restricted=spaces.rows.find(space=>space.visibility==='RESTRICTED')!.id;
   // The long document repeats both terms in every chunk, so its chunks fill
   // the whole primary candidate window under a lexical-only query.
   const long=await insertDocument(client,actor.id,shared,'Rotina de bancada',Array.from({length:24},(_,index)=>
     `${token} ${action} etapa ${index+1}: ${token} ${action} ${token} ${action} registre a leitura ${index}.`));
   const competing=await insertDocument(client,actor.id,shared,'Alternativa curta',[`${token} ${action} alternativa curta: use o gabarito.`]);
   const complementary=await insertDocument(client,actor.id,shared,'Complemento do procedimento',[`${token} ${action} conclusao complementar: valide o resultado.`]);
   const restrictedDoc=await insertDocument(client,actor.id,restricted,'Material restrito',[`${token} ${action} restrito.`]);
   const irrelevant=await insertDocument(client,actor.id,shared,'Manutencao geral',['Rotina administrativa sem os termos consultados.']);
   const single=await insertDocument(client,actor.id,shared,'Procedimento unico',Array.from({length:8},(_,index)=>
     `${token}secundario etapa ${index+1}: registre a leitura.`));
   return {long,competing,complementary,restrictedDoc,irrelevant,single};
  });
  const relevant:string[]=[seed.long,seed.competing,seed.complementary];
  try{
   const text=`${token} ${action}`;
   const measure=(sources:Source[])=>{
    const documents=sources.map(source=>source.documentId);
    const distinct=[...new Set(documents)];
    return {documents,distinct,recall:relevant.filter(id=>distinct.includes(id)).length/relevant.length,
     precision:distinct.length?distinct.filter(id=>relevant.includes(id)).length/distinct.length:0};
   };
   // Characterize the previous policy: the whole primary window came from a
   // single document and competing/complementary documents were lost.
   const legacyCandidates=await retrieveKnowledgeCandidates(actor,text,5,null,undefined,false);
   const legacy=measure(rerankKnowledgeCandidates(text,legacyCandidates,5,DEFAULT_RERANK_POLICY,Number.POSITIVE_INFINITY));
   assert.equal(new Set(legacyCandidates.map(source=>source.documentId)).size,1);
   assert.ok(legacy.recall<1,'The synthetic corpus must reproduce the concentration loss');

   const candidates=await retrieveKnowledgeCandidates(actor,text,5,null);
   const ranked=measure(rerankKnowledgeCandidates(text,candidates,5));
   // The new policy guarantees the best chunk of competing documents inside
   // the bounded secondary window, then reserves result slots per document.
   assert.equal(ranked.recall,1);
   assert.ok(ranked.distinct.includes(seed.long));
   assert.ok(ranked.distinct.includes(seed.competing));
   assert.ok(ranked.distinct.includes(seed.complementary));
   assert.equal(candidates.every(source=>source.documentId!==seed.restrictedDoc),true,'Revoked/restricted material must never enter the pool');
   assert.equal(ranked.documents.includes(seed.restrictedDoc),false);
   assert.equal(ranked.documents.includes(seed.irrelevant),false);
   assert.equal(ranked.documents[0],seed.long,'The strongest relevant document keeps the first position');
   console.log('SA01.2 document diversity',JSON.stringify({legacy:{candidates:legacyCandidates.length,distinct:legacy.distinct.length,recall:legacy.recall,precision:legacy.precision},
    candidate:{candidates:candidates.length,distinct:ranked.distinct.length,recall:ranked.recall,precision:ranked.precision}}));

   const live=await searchKnowledge(actor,text,5);
   assert.ok(live.some(source=>source.documentId===seed.competing));
   assert.ok(live.some(source=>source.documentId===seed.complementary));
   assert.equal(live.every(source=>source.documentId!==seed.restrictedDoc),true);

   // When only one document competes, the per-document reservation must not
   // reduce the requested excerpt depth for a long procedure.
   const singleText=`${token}secundario`;
   const singleCandidates=await retrieveKnowledgeCandidates(actor,singleText,5,null);
   const singleRanked=rerankKnowledgeCandidates(singleText,singleCandidates,5);
   assert.equal(singleCandidates.every(source=>source.documentId===seed.single),true);
   assert.equal(singleRanked.length,5);
   assert.equal(singleRanked.every(source=>source.documentId===seed.single),true);
  }finally{
   await query('DELETE FROM documents WHERE id=ANY($1::uuid[])',[[seed.long,seed.competing,seed.complementary,seed.restrictedDoc,seed.irrelevant,seed.single]]);
   await query('DELETE FROM users WHERE id=$1',[actor.id]);
  }
 });
 test('SA01.3-C: candidate SQL expands two authorized anchors with spare capacity, not restricted or stale sources',async()=>{
  const actor:Actor={id:randomUUID(),role:'USER',auth_revision:0,must_change_password:false};
  const token='rel'+randomUUID().replace(/-/g,'').slice(0,16);
  const seed=await transaction(async client=>{
   await client.query("INSERT INTO users(id,email,password_hash) VALUES($1,$2,'fixture')",[actor.id,`${actor.id}@example.test`]);
   const spaces=await client.query<{id:string;visibility:string}>("SELECT id,visibility FROM spaces WHERE visibility IN ('SHARED','RESTRICTED')");
   const shared=spaces.rows.find(space=>space.visibility==='SHARED')!.id;
   const restricted=spaces.rows.find(space=>space.visibility==='RESTRICTED')!.id;
   const first=await insertDocument(client,actor.id,shared,'Manual de bancada',['Conferir a etiqueta antes de iniciar.',token+' leitura principal.','Registrar o resultado final.']);
   const second=await insertDocument(client,actor.id,shared,'Manual administrativo',['Obter revisão da chefia.',token+' autorização complementar.','Arquivar o comprovante.']);
   const hidden=await insertDocument(client,actor.id,restricted,'Manual restrito',[token+' documento reservado.','Metadado restrito.']);
   return {first,second,hidden};
  });
  try{
   const base=await retrieveKnowledgeCandidates(actor,token,5,null);
   assert.equal(base.length,2);
   const old=await searchKnowledgeByVector(actor,token,5,null,'legacy');
   const candidate=await searchKnowledgeByVector(actor,token,5,null,'bounded-related-v2');
   assert.equal(old.length,2,'legacy only expands procedural/multiline top anchors');
   assert.equal(candidate.length,5);
   assert.ok(base.every(source=>candidate.some(c=>c.versionId===source.versionId&&c.ordinal===source.ordinal)));
   assert.ok(candidate.some(c=>c.documentId===seed.first&&c.ordinal!==1));
   assert.ok(candidate.some(c=>c.documentId===seed.second&&c.ordinal!==1));
   assert.ok(candidate.every(c=>c.documentId!==seed.hidden));
   const bounded=await searchKnowledgeByVector(actor,token,2,null,'bounded-related-v2');
   assert.equal(bounded.length,2);assert.ok(bounded.every(c=>c.ordinal===1));
   await query('UPDATE users SET auth_revision=auth_revision+1 WHERE id=$1',[actor.id]);
   assert.deepEqual(await searchKnowledgeByVector(actor,token,5,null,'bounded-related-v2'),[]);
   // Even with a fresh revision, archived and restricted versions stay out.
   await query('UPDATE documents SET archived_at=now() WHERE id=$1',[seed.second]);
   const remaining=await searchKnowledgeByVector({...actor,auth_revision:1},token,5,null,'bounded-related-v2');
   assert.ok(remaining.length>0&&remaining.every(c=>c.documentId===seed.first));
  }finally{
   await query('DELETE FROM documents WHERE id=ANY($1::uuid[])',[[seed.first,seed.second,seed.hidden]]);
   await query('DELETE FROM users WHERE id=$1',[actor.id]);
  }
 });
}

async function insertDocument(client:PoolClient,userId:string,spaceId:string,title:string,contents:string[]){
 const document=randomUUID();
 const version=randomUUID();
 await client.query("INSERT INTO documents(id,space_id,title,kind) VALUES($1,$2,$3,'ARTICLE')",[document,spaceId,title]);
 await client.query(`INSERT INTO document_versions(id,document_id,version_number,status,index_status,authored_by,content)
  VALUES($1,$2,1,'PUBLISHED','READY',$3,$4)`,[version,document,userId,contents.join('\n')]);
 await client.query('UPDATE documents SET current_version_id=$2 WHERE id=$1',[document,version]);
 await client.query(`INSERT INTO knowledge_chunks(version_id,ordinal,content)
  SELECT $1,position-1,content FROM unnest($2::text[]) WITH ORDINALITY AS chunks(content,position)`,[version,contents]);
 return document;
}
