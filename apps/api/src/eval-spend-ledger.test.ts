import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
 EvalSpendError,
 EvalSpendLedger,
 evalGuardConfig,
 planChatCall,
 planEmbeddingCall,
 withEvalSpendGuard
} from './eval-spend-ledger.js';

const MISSION='test-mission';
const LIMIT=10_000_000;

function temp(options:Partial<ConstructorParameters<typeof EvalSpendLedger>[0]>={}){
 const dir=mkdtempSync(path.join(os.tmpdir(),'suportai-eval-'));
 const ledgerPath=path.join(dir,'ledger.json');
 const ledger=new EvalSpendLedger({path:ledgerPath,missionId:MISSION,limitNanoUsd:LIMIT,createIfMissing:true,...options});
 return {dir,ledgerPath,ledger};
}
function code(error:unknown){return error instanceof EvalSpendError?error.code:undefined;}

test('reserves, settles and reports the cumulative balance',()=>{
 const {dir,ledger}=temp();try{
  const reservation=ledger.reserve({operation:'generation',model:'gpt-4.1-mini',inputTokensUpperBound:100,outputTokensUpperBound:100});
  assert.equal(reservation.reservedNanoUsd,200_000);
  assert.equal(ledger.status().availableNanoUsd,LIMIT-200_000);
  ledger.settle(reservation.id,{inputTokens:50,outputTokens:50});
  const status=ledger.status();
  assert.equal(status.settledNanoUsd,100_000);
  assert.equal(status.pendingNanoUsd,0);
  assert.equal(status.committedNanoUsd,100_000);
  assert.equal(status.availableNanoUsd,LIMIT-100_000);
 }finally{rmSync(dir,{recursive:true,force:true});}
});

test('refuses a reservation above the remaining balance before any call',()=>{
 const {dir,ledger}=temp({limitNanoUsd:1_000});try{
  assert.throws(()=>ledger.reserve({operation:'generation',model:'gpt-4.1-mini',inputTokensUpperBound:1,outputTokensUpperBound:1}),
   error=>code(error)==='budget_exhausted');
  assert.equal(ledger.status().committedNanoUsd,0);
 }finally{rmSync(dir,{recursive:true,force:true});}
});

test('unknown tariffs and unbounded outputs fail closed',()=>{
 const {dir,ledger}=temp();try{
  assert.throws(()=>ledger.reserve({operation:'generation',model:'unknown-model',inputTokensUpperBound:1,outputTokensUpperBound:1}),
   error=>code(error)==='rate_unknown');
  assert.throws(()=>planChatCall({model:'gpt-4.1-mini',messages:[]},'generation'),
   error=>code(error)==='output_unbounded');
  assert.throws(()=>planChatCall({model:'gpt-6-luna',messages:[],max_completion_tokens:10,reasoning_effort:'high'},'generation'),
   error=>code(error)==='reasoning_unbounded');
  assert.throws(()=>planEmbeddingCall({model:'unknown-embedding',input:'x'}),
   error=>code(error)==='rate_unknown');
 }finally{rmSync(dir,{recursive:true,force:true});}
});

test('missing ledger fails closed unless creation is explicitly authorized',()=>{
 const {dir,ledgerPath}=temp();try{
  rmSync(ledgerPath,{force:true});
  const missing=new EvalSpendLedger({path:ledgerPath,missionId:MISSION,limitNanoUsd:LIMIT});
  assert.throws(()=>missing.status(),error=>code(error)==='ledger_missing');
  const created=new EvalSpendLedger({path:ledgerPath,missionId:MISSION,limitNanoUsd:LIMIT,createIfMissing:true});
  assert.equal(created.status().committedNanoUsd,0);
 }finally{rmSync(dir,{recursive:true,force:true});}
});

test('deleting a created ledger is detected by its anchor',()=>{
 const {dir,ledgerPath,ledger}=temp();try{
  ledger.status();
  rmSync(ledgerPath,{force:true});
  const missing=new EvalSpendLedger({path:ledgerPath,missionId:MISSION,limitNanoUsd:LIMIT,createIfMissing:true});
  assert.throws(()=>missing.status(),error=>code(error)==='ledger_missing');
 }finally{rmSync(dir,{recursive:true,force:true});}
});

test('checksum, mission and limit mismatches are rejected',()=>{
 const {dir,ledgerPath,ledger}=temp();try{
  ledger.status();
  const raw=JSON.parse(readFileSync(ledgerPath,'utf8'));
  raw.checksum='0'.repeat(64);
  writeFileSync(ledgerPath,JSON.stringify(raw));
  assert.throws(()=>ledger.status(),error=>code(error)==='ledger_invalid');

  const {dir:dir2,ledgerPath:path2,ledger:ledger2}=temp();try{
   ledger2.status();
   const other=new EvalSpendLedger({path:path2,missionId:'another-mission',limitNanoUsd:LIMIT});
   assert.throws(()=>other.status(),error=>code(error)==='mission_mismatch');
   const wrongLimit=new EvalSpendLedger({path:path2,missionId:MISSION,limitNanoUsd:LIMIT+1});
   assert.throws(()=>wrongLimit.status(),error=>code(error)==='limit_mismatch');
  }finally{rmSync(dir2,{recursive:true,force:true});}
 }finally{rmSync(dir,{recursive:true,force:true});}
});

test('unknown usage keeps the reservation pending; failures are never free',()=>{
 const {dir,ledger}=temp();try{
  const first=ledger.reserve({operation:'independent_review',model:'gpt-4.1-mini',inputTokensUpperBound:10,outputTokensUpperBound:10});
  ledger.settle(first.id,{inputTokens:null,outputTokens:null});
  const afterSettle=ledger.status();
  assert.equal(afterSettle.unreconciledCount,1);
  assert.equal(afterSettle.pendingNanoUsd,20_000);
  assert.equal(afterSettle.settledNanoUsd,0);

  const second=ledger.reserve({operation:'entailment_audit',model:'gpt-4.1-mini',inputTokensUpperBound:10,outputTokensUpperBound:10});
  ledger.markFailed(second.id,'timeout');
  assert.equal(ledger.status().unreconciledCount,2);
  assert.equal(ledger.status().pendingNanoUsd,40_000);
 }finally{rmSync(dir,{recursive:true,force:true});}
});

test('an observed overage is recorded instead of hidden',()=>{
 const {dir,ledger}=temp();try{
  const reservation=ledger.reserve({operation:'generation',model:'gpt-4.1-mini',inputTokensUpperBound:1,outputTokensUpperBound:1});
  ledger.settle(reservation.id,{inputTokens:10,outputTokens:10});
  const status=ledger.status();
  assert.equal(status.settledNanoUsd,20_000);
  assert.ok(status.settledNanoUsd>reservation.reservedNanoUsd);
  const raw=JSON.parse(readFileSync(path.join(dir,'ledger.json'),'utf8'));
  assert.match(raw.entries[0].note,/overage=/);
 }finally{rmSync(dir,{recursive:true,force:true});}
});

test('pre-mission consumption reduces the available balance and requires an unused ledger',()=>{
 const {dir,ledger}=temp();try{
  const status=ledger.seedPreMission(1_000_000,'previous mission');
  assert.equal(status.preMissionNanoUsd,1_000_000);
  assert.equal(status.availableNanoUsd,LIMIT-1_000_000);
  ledger.reserve({operation:'generation',model:'gpt-4.1-mini',inputTokensUpperBound:1,outputTokensUpperBound:1});
  assert.throws(()=>ledger.seedPreMission(1,'again'),error=>code(error)==='guard_misconfigured');
 }finally{rmSync(dir,{recursive:true,force:true});}
});

test('the chat/embedding wrapper reserves before calling and settles from usage',async()=>{
 const {dir,ledgerPath}=temp();try{
  const calls:{options?:Record<string,unknown>;params:Record<string,unknown>}[]=[];
  const fake={
   chat:{completions:{create:async(params:Record<string,unknown>,options?:Record<string,unknown>)=>{
    calls.push({params,options});
    return {usage:{prompt_tokens:10,completion_tokens:5},choices:[]};
   }}},
   embeddings:{create:async(params:Record<string,unknown>,options?:Record<string,unknown>)=>{
    calls.push({params,options});
    return {usage:{prompt_tokens:10},data:[]};
   }}
  };
  const guarded=withEvalSpendGuard(fake,{ledgerPath,missionId:MISSION,limitNanoUsd:LIMIT,sha:null,scenario:null,createIfMissing:true});
  await guarded.chat.completions.create({model:'gpt-4.1-mini',messages:[],max_tokens:10},{evalOperation:'generation'});
  await guarded.embeddings.create({model:'text-embedding-3-small',input:'texto'});
  assert.equal(calls.length,2);
  assert.equal(calls[0].options?.maxRetries,0);
  assert.equal('evalOperation' in (calls[0].options??{}),false);
  const status=new EvalSpendLedger({path:ledgerPath,missionId:MISSION,limitNanoUsd:LIMIT}).status();
  assert.equal(status.settledCount,2);
  assert.equal(status.settledNanoUsd,10*400+5*1600+10*20);
 }finally{rmSync(dir,{recursive:true,force:true});}
});

test('the wrapper is a no-op when the guard is disabled',()=>{
 const fake={chat:{completions:{create:async()=>({})}}};
 assert.equal(withEvalSpendGuard(fake,null),fake);
});

test('guard configuration is opt-in and fails closed when incomplete',()=>{
 assert.equal(evalGuardConfig({}),null);
 assert.equal(evalGuardConfig({EVAL_SPEND_GUARD:'false'}),null);
 assert.throws(()=>evalGuardConfig({EVAL_SPEND_GUARD:'true'}),
  error=>code(error)==='guard_misconfigured');
 assert.throws(()=>evalGuardConfig({EVAL_SPEND_GUARD:'true',EVAL_SPEND_MISSION_ID:'m'}),
  error=>code(error)==='guard_misconfigured');
 const config=evalGuardConfig({EVAL_SPEND_GUARD:'true',EVAL_SPEND_MISSION_ID:'m',EVAL_SPEND_LIMIT_NANO_USD:'1000'});
 assert.equal(config?.missionId,'m');
 assert.equal(config?.limitNanoUsd,1000);
 assert.equal(config?.createIfMissing,false);
});
