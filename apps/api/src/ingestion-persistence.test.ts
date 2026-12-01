import {after,test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {pool,query,transaction} from './db.js';
import {prepareIngestion,ingestionSettings,CONTEXTUAL_INGESTION} from './ingestion-strategy.js';
import {collectPreparedIndexEmbeddings} from './index-embeddings.js';
import {renewLease,storeClaimedResult} from './worker-jobs.js';
import {retrieveKnowledgeCandidates,explainKnowledgeCandidates} from './retrieval.js';
import type {Actor} from './security.js';

if(!process.env.TEST_DATABASE_URL){
 test('contextual ingestion persistence requires isolated PostgreSQL',{skip:'No TEST_DATABASE_URL'},()=>{});
}else{
 if(process.env.DATABASE_URL!==process.env.TEST_DATABASE_URL)throw new Error('Ingestion tests require an isolated PostgreSQL database');
 after(()=>pool.end());
 test('SA01.3-C: synthetic candidate persists original evidence, handles lease replay and inspects actual retrieval plan',async()=>{
  const actor:Actor={id:randomUUID(),role:'USER',auth_revision:0,must_change_password:false};
  const term='indice'+randomUUID().replace(/-/g,'');
  const title='Manual de oficina fictícia';
  const text='# Inscrições\n## Parâmetros\nCódigo: '+term+'\nVagas: 18\n- [ ] Exigir declaração\nNão efetue inscrição sem revisão.';
  const versionId=randomUUID(),documentId=randomUUID(),leaseToken=randomUUID();
  const job={versionId,leaseToken,attempts:1};
  await transaction(async c=>{
   await c.query("INSERT INTO users(id,email,password_hash) VALUES($1,$2,'fixture')",[actor.id,`${actor.id}@example.test`]);
   const space=(await c.query("SELECT id FROM spaces WHERE visibility='SHARED' LIMIT 1")).rows[0];
   assert.ok(space);
   await c.query("INSERT INTO documents(id,space_id,title,kind) VALUES($1,$2,$3,'ARTICLE')",[documentId,space.id,title]);
   await c.query("INSERT INTO document_versions(id,document_id,version_number,status,index_status,authored_by,content) VALUES($1,$2,1,'PUBLISHED','PENDING',$3,$4)",[versionId,documentId,actor.id,text]);
   await c.query('UPDATE documents SET current_version_id=$2 WHERE id=$1',[documentId,versionId]);
   await c.query("INSERT INTO ingestion_jobs(version_id,status,attempts,lease_token) VALUES($1,'RUNNING',1,$2)",[versionId,leaseToken]);
  });
  try{
   const prepared=prepareIngestion(title,text,{...ingestionSettings('text-embedding-3-small',1536,CONTEXTUAL_INGESTION),size:100,overlap:20});
   const vector=[1,...Array<number>(1535).fill(0)];
   const inputs:string[]=[];
   const index=await collectPreparedIndexEmbeddings(prepared,()=>renewLease(job),async(input)=>{
    inputs.push(input);return {status:'available',vector};
   });
   assert.ok(index);assert.deepEqual(inputs,prepared.chunks.map(chunk=>chunk.embeddingInput));
   assert.ok(inputs.some(input=>input.includes('Documento: '+title)));
   const originals=prepared.chunks.map(chunk=>chunk.content);
   assert.equal(await storeClaimedResult(job,text,originals,index.vectors),true);
   assert.equal(await storeClaimedResult(job,text,originals,index.vectors),false,'stale lease cannot overwrite committed chunks');
   const stored=await query('SELECT ordinal,content,vector_dims(embedding) AS dimensions FROM knowledge_chunks WHERE version_id=$1 ORDER BY ordinal',[versionId]);
   assert.deepEqual(stored.rows.map(row=>row.content),originals);
   assert.deepEqual(stored.rows.map(row=>row.ordinal),originals.map((_,i)=>i));
   assert.ok(stored.rows.every(row=>row.dimensions===1536&&!row.content.includes('Documento: '+title)));
   const version=await query('SELECT content,index_status FROM document_versions WHERE id=$1',[versionId]);
   assert.equal(version.rows[0].content,text);assert.equal(version.rows[0].index_status,'READY');
   const lexical=await retrieveKnowledgeCandidates(actor,term,5,null);
   assert.ok(lexical.some(source=>source.versionId===versionId&&source.content.includes(term)));
   // Actual statement; no assertion that a specific index must be used.
   // The tiny fixture cannot establish production performance or index use.
   const plan=await explainKnowledgeCandidates(actor,term,5,JSON.stringify(vector));
   assert.ok(plan.nodes.length&&Number.isFinite(plan.executionMs)&&Number.isFinite(plan.planningMs));
   console.log('SA01.3-C synthetic SQL plan',JSON.stringify(plan));
  }finally{
   await query('DELETE FROM documents WHERE id=$1',[documentId]);
   await query('DELETE FROM users WHERE id=$1',[actor.id]);
  }
 });
}
