import {test} from 'node:test';
import assert from 'node:assert/strict';
import type OpenAI from 'openai';
import {embedTextOutcome,type EmbeddingOutcome} from './llm.js';
import {collectIndexEmbeddings} from './index-embeddings.js';
import {respond} from './agent.js';
import type {Source,SearchDiagnostic} from './retrieval.js';
import type {Actor} from './security.js';

const vector=[1,...Array<number>(1535).fill(0)];
const valid:EmbeddingOutcome={status:'available',vector};
const failed:EmbeddingOutcome={status:'failed',reason:'provider_error'};
const disabled:EmbeddingOutcome={status:'disabled'};
const provider=(fn:()=>Promise<unknown>)=>({embeddings:{create:fn}} as unknown as Pick<OpenAI,'embeddings'>);
test('SA01.1: disabled, valid, malformed and failed embedding responses are distinct',async()=>{
 assert.deepEqual(await embedTextOutcome('fixture',null),disabled);
 assert.deepEqual(await embedTextOutcome('fixture',provider(async()=>({data:[{embedding:vector}]}))),valid);
 for(const embedding of [undefined,[1,2],Array<number>(1536).fill(0),[NaN,...vector.slice(1)]]){
  assert.deepEqual(await embedTextOutcome('fixture',provider(async()=>({data:[{embedding}]}))),{status:'failed',reason:'invalid_response'});
 }
 assert.deepEqual(await embedTextOutcome('fixture',provider(async()=>{throw Error('synthetic internal detail');})),failed);
});

test('SA01.1: worker collection reports exact coverage and preserves lexical chunks',async()=>{
 for(const [outcomes,mode,embedded,off,errors] of [
  [[disabled,disabled],'disabled',0,2,0],
  [[valid,valid],'complete',2,0,0],
  [[valid,failed],'partial',1,0,1],
  [[failed,failed],'failed',0,0,2]
 ] as const){
  let i=0,leases=0;
  const result=await collectIndexEmbeddings(['a','b'],async()=>{leases++;return true;},async()=>outcomes[i++]);
  assert.ok(result);
  assert.equal(leases,2);
  assert.deepEqual(result.summary,{mode,totalChunks:2,embeddedChunks:embedded,disabledChunks:off,failedChunks:errors,missingChunks:2-embedded});
  assert.deepEqual(result.vectors,outcomes.map(o=>o.status==='available'?o.vector:null));
 }
 let calls=0,leases=0;
 assert.equal(await collectIndexEmbeddings(['a','b'],async()=>++leases===1,async()=>{calls++;return valid;}),null);
 assert.equal(calls,1);
});

const actor:Actor={id:'fixture',role:'USER',auth_revision:0,must_change_password:false};
test('SA01.1: degraded lexical miss is not reported as an ordinary no-evidence result',async()=>{
 const result=await respond(actor,'fixture','Qual o procedimento para inspeção?',[],null,async(_a,_q,_l,observe)=>{
  observe?.({mode:'lexical_degraded',status:'ok',resultCount:0,embeddingFailure:'provider_error'});
  return [];
 });
 assert.match(result.answer,/parcialmente indisponível/);
 assert.equal(result.metrics?.stopReason,'search_unavailable');
 assert.deepEqual(result.sources,[]);
 assert.deepEqual(result.metrics?.retrievalDiagnostics,[{mode:'lexical_degraded',status:'ok',resultCount:0,embeddingFailure:'provider_error'}]);
});

test('SA01.1: intentional offline miss keeps existing behavior and database errors stay unavailable',async()=>{
 const result=await respond(actor,'fixture','Qual o procedimento para inspeção?',[],null,async(_a,_q,_l,observe)=>{
  observe?.({mode:'lexical_disabled',status:'ok',resultCount:0});
  return [];
 });
 assert.equal(result.metrics?.stopReason,'no_evidence');
 assert.doesNotMatch(result.answer,/parcialmente indisponível/);
 const unavailable=await respond(actor,'fixture','Qual o procedimento para inspeção?',[],null,async(_a,_q,_l,observe)=>{
  observe?.({mode:'lexical_disabled',status:'unavailable',resultCount:0});
  throw Error('synthetic database details');
 });
 assert.equal(unavailable.metrics?.stopReason,'search_unavailable');
 assert.doesNotMatch(unavailable.answer,/synthetic database/);
});
