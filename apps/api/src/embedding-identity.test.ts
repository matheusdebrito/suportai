import {after,test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {pool,query,transaction} from './db.js';
import {evaluateEmbeddingIdentity,inspectEmbeddingIdentity} from './embedding-identity.js';
import {DEFAULT_EMBEDDING_MODEL,EMBEDDING_DIMENSIONS,configuredEmbeddingModel} from './llm.js';

test('SA01.4: embedding identity separates missing vectors from a schema/model mismatch',()=>{
 assert.equal(EMBEDDING_DIMENSIONS,1536);
 assert.equal(evaluateEmbeddingIdentity({model:DEFAULT_EMBEDDING_MODEL,requestedDimensions:1536,schemaDimensions:1536,
  dimensions:[{dimensions:1536,chunks:4}]}).status,'consistent');
 const missing=evaluateEmbeddingIdentity({model:DEFAULT_EMBEDDING_MODEL,requestedDimensions:1536,schemaDimensions:1536,
  dimensions:[{dimensions:1536,chunks:2},{dimensions:null,chunks:3}]});
 assert.equal(missing.status,'missing_vectors');
 assert.deepEqual(missing.chunks,{total:5,embedded:2,missing:3});
 assert.equal(missing.modelRecorded,false);
 assert.equal(evaluateEmbeddingIdentity({model:DEFAULT_EMBEDDING_MODEL,requestedDimensions:1536,schemaDimensions:768,
  dimensions:[{dimensions:768,chunks:1}]}).status,'dimension_mismatch');
 assert.equal(evaluateEmbeddingIdentity({model:DEFAULT_EMBEDDING_MODEL,requestedDimensions:1536,schemaDimensions:1536,
  dimensions:[{dimensions:1024,chunks:1}]}).status,'dimension_mismatch');
 assert.equal(evaluateEmbeddingIdentity({model:DEFAULT_EMBEDDING_MODEL,requestedDimensions:1536,schemaDimensions:1536,
  dimensions:[]}).status,'empty');
});

if(!process.env.TEST_DATABASE_URL){
 test('embedding identity inspection requires isolated PostgreSQL',{skip:'No TEST_DATABASE_URL'},()=>{});
}else{
 if(process.env.DATABASE_URL!==process.env.TEST_DATABASE_URL)throw new Error('Embedding identity tests require an isolated PostgreSQL database');
 after(()=>pool.end());

 test('SA01.4: schema enforces 1536 dimensions and reports partial vector coverage without reindexing',async()=>{
  const actor={id:randomUUID()};
  const created=await transaction(async client=>{
   await client.query("INSERT INTO users(id,email,password_hash) VALUES($1,$2,'fixture')",[actor.id,`${actor.id}@example.test`]);
   const space=(await client.query("SELECT id FROM spaces WHERE visibility='SHARED' LIMIT 1")).rows[0];
   assert.ok(space);
   const document=randomUUID(),version=randomUUID();
   await client.query("INSERT INTO documents(id,space_id,title,kind) VALUES($1,$2,'Identidade sintética','ARTICLE')",[document,space.id]);
   await client.query("INSERT INTO document_versions(id,document_id,version_number,status,index_status,authored_by,content) VALUES($1,$2,1,'PUBLISHED','READY',$3,'Trecho sintético.')",[version,document,actor.id]);
   await client.query('UPDATE documents SET current_version_id=$2 WHERE id=$1',[document,version]);
   await client.query("INSERT INTO knowledge_chunks(version_id,ordinal,content,embedding) VALUES($1,0,'Trecho sem vetor',NULL)",[version]);
   await client.query("INSERT INTO knowledge_chunks(version_id,ordinal,content,embedding) VALUES($1,1,'Trecho com vetor',$2::vector)",
    [version,JSON.stringify([1,...Array<number>(EMBEDDING_DIMENSIONS-1).fill(0)])]);
   return {document,version};
  });
  try{
   assert.equal(configuredEmbeddingModel(),process.env.OPENAI_EMBED_MODEL||DEFAULT_EMBEDDING_MODEL);
   const report=await inspectEmbeddingIdentity();
   assert.equal(report.schemaDimensions,EMBEDDING_DIMENSIONS);
   assert.equal(report.requestedDimensions,EMBEDDING_DIMENSIONS);
   assert.ok(report.dimensions.some(row=>row.dimensions===EMBEDDING_DIMENSIONS&&row.chunks>=1));
   assert.ok(report.dimensions.some(row=>row.dimensions===null&&row.chunks>=1));
   assert.notEqual(report.status,'dimension_mismatch');
   await assert.rejects(query("INSERT INTO knowledge_chunks(version_id,ordinal,content,embedding) VALUES($1,2,'Dimensão inválida',$2::vector)",
    [created.version,JSON.stringify([1,2,3])]),'pgvector must reject a vector with a different dimension');
   const still=await query('SELECT count(*)::int AS total FROM knowledge_chunks WHERE version_id=$1',[created.version]);
   assert.equal(still.rows[0].total,2,'A rejected mixed-dimension write must not alter the existing index');
  }finally{
   await query('DELETE FROM documents WHERE id=$1',[created.document]);
   await query('DELETE FROM users WHERE id=$1',[actor.id]);
  }
 });
}
