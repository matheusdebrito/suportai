import './env.js';
import {extractPdfText} from './pdf-extract.js';
import {pool,query} from './db.js';
import {hasKnowledgeSecrets} from './credential-policy.js';
import {configuredEmbeddingModel,EMBEDDING_DIMENSIONS} from './llm.js';
import {prepareIngestion,ingestionSettings} from './ingestion-strategy.js';
import {collectPreparedIndexEmbeddings} from './index-embeddings.js';
import {safeErrorType,safeWorkerFailure} from './safe-errors.js';
import {claimJob,renewLease,storeClaimedResult,failClaimedJob,expireStaleJobs} from './worker-jobs.js';
import {INVESTIGATION_CLEANUP_BATCH_SIZE,purgeExpiredInvestigations} from './investigation-state.js';

const investigationCleanupIntervalMs=60*60*1000;
const investigationCleanupRetryMs=60*1000;

async function processNext():Promise<boolean>{
 await expireStaleJobs();
 const job=await claimJob();
 if(!job)return false;
 try{
   const r=await query('SELECT v.content,v.pdf_bytes,d.title FROM document_versions v JOIN documents d ON d.id=v.document_id WHERE v.id=$1',[job.versionId]);
   if(!r.rowCount)throw new Error('Versão inexistente');
   let text=r.rows[0].content as string;
   if(r.rows[0].pdf_bytes){
     const bytes=r.rows[0].pdf_bytes as Buffer;
     // PDF bytes are untrusted. Parse in a subprocess with no inherited secrets.
     text=await extractPdfText(bytes);
   }
   if(hasKnowledgeSecrets(text))throw new Error('Possível credencial detectada; revisão necessária');
   if(!text.trim())throw new Error('Documento vazio');
   if(text.length>450000)throw new Error('Documento muito extenso; divida-o em arquivos menores');
   const prepared=prepareIngestion(r.rows[0].title,text,ingestionSettings(configuredEmbeddingModel(),EMBEDDING_DIMENSIONS));
   const parts=prepared.chunks.map(chunk=>chunk.content);
   const index=await collectPreparedIndexEmbeddings(prepared,()=>renewLease(job));
   if(!index)return true;
   const stored=await storeClaimedResult(job,text,parts,index.vectors);
   // Report only committed coverage, never document content, version IDs or
   // external error strings. READY is compatible with a lexical-only index.
   if(stored)console.info('Index embedding coverage',JSON.stringify({...index.summary,strategy:prepared.manifest.strategy,configurationHash:prepared.manifest.configurationHash}));
 }catch(e){
   await failClaimedJob(job,safeWorkerFailure(e));
 }
 return true;
}
if(process.env.NODE_ENV==='test')throw new Error('Worker not executed in tests');
let running=true;
let nextInvestigationCleanup=0;
process.on('SIGTERM',()=>{running=false;});
process.on('SIGINT',()=>{running=false;});
while(running){
 if(performance.now()>=nextInvestigationCleanup){
   try{
     const removed=await purgeExpiredInvestigations();
     nextInvestigationCleanup=removed===INVESTIGATION_CLEANUP_BATCH_SIZE ? 0 : performance.now()+investigationCleanupIntervalMs;
     if(removed)console.info('Expired investigations removed',removed);
   }catch(error){
     nextInvestigationCleanup=performance.now()+investigationCleanupRetryMs;
     console.error('Investigation cleanup failure',safeErrorType(error));
   }
 }
 const found=await processNext().catch(e=>{
   console.error('Worker job failure',safeWorkerFailure(e));
   return false;
 });
 if(!found)await new Promise(r=>setTimeout(r,1500));
}
await pool.end();
