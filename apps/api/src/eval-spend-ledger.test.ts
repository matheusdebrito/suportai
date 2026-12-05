import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {
  EVAL_RATE_CARDS,
  EVAL_SPEND_LIMIT_NANO_USD,
  EVAL_SPEND_MISSION_ID,
  EVAL_SPEND_PREVIOUS_LIMIT_NANO_USD,
  EvalSpendError,
  EvalSpendLedger,
  computeStatus,
  evalCall,
  evalGuardConfig,
  planChatCall,
  planEmbeddingCall,
  rateCardFor,
  tokenUpperBound,
  withEvalSpendGuard
} from './eval-spend-ledger.js';

type RecordedCall={params:Record<string,unknown>;options:Record<string,unknown>|undefined};

function tempLedger(limitNanoUsd=EVAL_SPEND_LIMIT_NANO_USD):{path:string;cleanup:()=>void}{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'suportai-eval-ledger-'));
 return {path:path.join(dir,'ledger.json'),cleanup:()=>fs.rmSync(dir,{recursive:true,force:true})};
}

function fakeProvider(behaviour:'ok'|'throw'='ok',usage:{prompt_tokens:number;completion_tokens:number}|null={prompt_tokens:100,completion_tokens:20}){
 const calls:RecordedCall[]=[];
 const client={
  chat:{completions:{create:async(params:Record<string,unknown>,options?:Record<string,unknown>)=>{
   calls.push({params,options});
   if(behaviour==='throw')throw new Error('provider down');
   return {choices:[{message:{content:'ok'}}],usage};
  }}},
  embeddings:{create:async(params:Record<string,unknown>,options?:Record<string,unknown>)=>{
   calls.push({params,options});
   // Real embedding responses report prompt tokens only.
   return {data:[{embedding:[1],index:0}],usage:usage?{prompt_tokens:usage.prompt_tokens}:undefined};
  }}
 };
 return {client,calls};
}

const chatParams=(extra:Record<string,unknown>={})=>({
 model:'gpt-6-luna',
 messages:[{role:'user',content:'mensagem sintética de teste'}],
 max_completion_tokens:200,
 ...extra
});

test('guard is disabled by default so CI and production keep current behavior',()=>{
 const {client,calls}=fakeProvider();
 assert.equal(evalGuardConfig({}),null);
 assert.equal(withEvalSpendGuard(client),client);
 assert.equal(calls.length,0);
 assert.equal(rateCardFor('gpt-6-luna')?.inputNanoPerToken,100);
 assert.equal(rateCardFor('gpt-6-luna')?.outputNanoPerToken,500);
 assert.equal(rateCardFor('text-embedding-3-small')?.inputNanoPerToken,20);
 assert.equal(EVAL_RATE_CARDS['gpt-6-luna'].source,'https://platform.openai.com/docs/pricing');
});

test('a call inside the balance is authorized and reconciled with observed usage',async()=>{
 const ledgerFile=tempLedger();
 try{
  const ledger=new EvalSpendLedger({path:ledgerFile.path,createIfMissing:true});
  const {client,calls}=fakeProvider();
  const guarded=withEvalSpendGuard(client,{
   ledgerPath:ledgerFile.path,missionId:EVAL_SPEND_MISSION_ID,limitNanoUsd:EVAL_SPEND_LIMIT_NANO_USD,sha:'abc123',scenario:'unit',createIfMissing:true
  });
  await guarded.chat.completions.create(chatParams(),evalCall({timeout:1000,maxRetries:0,evalOperation:'independent_review'}));
  assert.equal(calls.length,1);
  assert.equal(calls[0].options?.maxRetries,0);
  assert.equal(calls[0].options?.evalOperation,undefined);
  const status=ledger.status();
  assert.equal(status.settledCount,1);
  assert.equal(status.pendingNanoUsd,0);
  assert.equal(status.preMissionNanoUsd,0);
  // 100 input tokens at 100 nUSD/token + 20 output tokens at 500 nUSD/token.
  assert.equal(status.settledNanoUsd,100*100+20*500);
  assert.ok(status.availableNanoUsd<EVAL_SPEND_LIMIT_NANO_USD);
 }finally{ledgerFile.cleanup();}
});

test('reservation is a conservative upper bound of the reconciled cost',()=>{
 const plan=planChatCall(chatParams(),'generation');
 assert.equal(plan.outputTokensUpperBound,200);
 assert.ok(plan.inputTokensUpperBound>=Buffer.byteLength(JSON.stringify(chatParams()),'utf8'));
 assert.equal(tokenUpperBound({a:'b'}),73);
 const embedding=planEmbeddingCall({model:'text-embedding-3-small',input:['a','b']});
 assert.equal(embedding.outputTokensUpperBound,0);
 assert.ok(embedding.inputTokensUpperBound>0);
});

test('a call above the available balance is blocked before reaching the provider',async()=>{
 const ledgerFile=tempLedger(1000);
 try{
  const guarded=withEvalSpendGuard(fakeProvider().client,{
   ledgerPath:ledgerFile.path,missionId:EVAL_SPEND_MISSION_ID,limitNanoUsd:1000,sha:null,scenario:null,createIfMissing:true
  });
  const {client:client2,calls}=fakeProvider();
  const guarded2=withEvalSpendGuard(client2,{
   ledgerPath:ledgerFile.path,missionId:EVAL_SPEND_MISSION_ID,limitNanoUsd:1000,sha:null,scenario:null,createIfMissing:true
  });
  assert.ok(guarded);
  await assert.rejects(
   guarded2.chat.completions.create(chatParams(),evalCall({timeout:1000,maxRetries:0})),
   (error:unknown)=>error instanceof EvalSpendError&&error.code==='budget_exhausted'
  );
  assert.equal(calls.length,0);
  const status=new EvalSpendLedger({path:ledgerFile.path,limitNanoUsd:1000,createIfMissing:true}).status();
  assert.equal(status.pendingNanoUsd,0);
  assert.equal(status.settledNanoUsd,0);
 }finally{ledgerFile.cleanup();}
});

test('embeddings, reviews, audits and classifications are recorded separately',async()=>{
 const ledgerFile=tempLedger();
 try{
  const {client}=fakeProvider();
  const guarded=withEvalSpendGuard(client,{
   ledgerPath:ledgerFile.path,missionId:EVAL_SPEND_MISSION_ID,limitNanoUsd:EVAL_SPEND_LIMIT_NANO_USD,sha:null,scenario:null,createIfMissing:true
  });
  await guarded.embeddings.create({model:'text-embedding-3-small',input:['texto sintético'],dimensions:1536});
  await guarded.chat.completions.create(chatParams(),evalCall({timeout:1,maxRetries:0,evalOperation:'independent_review'}));
  await guarded.chat.completions.create(chatParams(),evalCall({timeout:1,maxRetries:0,evalOperation:'entailment_audit'}));
  await guarded.chat.completions.create(chatParams(),evalCall({timeout:1,maxRetries:0,evalOperation:'classification'}));
  const doc=JSON.parse(fs.readFileSync(ledgerFile.path,'utf8')) as {entries:{operation:string;reservedNanoUsd:number;settledNanoUsd:number}[]};
  const operations=doc.entries.map(entry=>entry.operation);
  assert.ok(operations.includes('embedding'));
  assert.ok(operations.includes('independent_review'));
  assert.ok(operations.includes('entailment_audit'));
  assert.ok(operations.includes('classification'));
  const embedding=doc.entries.find(entry=>entry.operation==='embedding');
  assert.equal(embedding?.settledNanoUsd,100*20);
  // Embedding usage has no completion tokens; that must not be reported as an
  // unreconciled charge.
  const status=new EvalSpendLedger({path:ledgerFile.path,createIfMissing:true}).status();
  assert.equal(status.unreconciledCount,0);
  assert.equal(status.pendingNanoUsd,0);
  assert.equal(status.settledCount,4);
 }finally{ledgerFile.cleanup();}
});

test('a failed call keeps its reservation and a retry needs its own reservation',async()=>{
 const ledgerFile=tempLedger();
 try{
  const ledger=new EvalSpendLedger({path:ledgerFile.path,createIfMissing:true});
  const failing=fakeProvider('throw');
  const guarded=withEvalSpendGuard(failing.client,{
   ledgerPath:ledgerFile.path,missionId:EVAL_SPEND_MISSION_ID,limitNanoUsd:EVAL_SPEND_LIMIT_NANO_USD,sha:null,scenario:null,createIfMissing:true
  });
  await assert.rejects(guarded.chat.completions.create(chatParams(),evalCall({timeout:1,maxRetries:0})));
  const afterFailure=ledger.status();
  assert.equal(afterFailure.unreconciledCount,1);
  assert.ok(afterFailure.pendingNanoUsd>0);
  assert.equal(afterFailure.settledNanoUsd,0);

  const working=fakeProvider();
  const guardedRetry=withEvalSpendGuard(working.client,{
   ledgerPath:ledgerFile.path,missionId:EVAL_SPEND_MISSION_ID,limitNanoUsd:EVAL_SPEND_LIMIT_NANO_USD,sha:null,scenario:null,createIfMissing:true
  });
  await guardedRetry.chat.completions.create(chatParams(),evalCall({timeout:1,maxRetries:0}));
  const afterRetry=ledger.status();
  assert.equal(afterRetry.settledCount,1);
  assert.equal(afterRetry.unreconciledCount,1);
  // The failed attempt is not treated as free.
  assert.ok(afterRetry.committedNanoUsd>=afterFailure.committedNanoUsd);
  const doc=JSON.parse(fs.readFileSync(ledgerFile.path,'utf8')) as {entries:{attempt:number}[]};
  assert.deepEqual(doc.entries.map(entry=>entry.attempt).sort(),[1,2]);
 }finally{ledgerFile.cleanup();}
});

test('a failure without usage data never releases the reservation',()=>{
 const ledgerFile=tempLedger();
 try{
  const ledger=new EvalSpendLedger({path:ledgerFile.path,createIfMissing:true});
  const reservation=ledger.reserve({operation:'generation',model:'gpt-6-luna',inputTokensUpperBound:1000,outputTokensUpperBound:100});
  ledger.settle(reservation.id,{inputTokens:null,outputTokens:null});
  const status=ledger.status();
  assert.equal(status.pendingNanoUsd,reservation.reservedNanoUsd);
  assert.equal(status.unreconciledCount,1);
  assert.equal(status.settledNanoUsd,0);
 }finally{ledgerFile.cleanup();}
});

test('budget exhaustion blocks further reservations and preserves the ledger',()=>{
 const ledgerFile=tempLedger();
 try{
  const ledger=new EvalSpendLedger({path:ledgerFile.path,limitNanoUsd:200_000,createIfMissing:true});
  ledger.reserve({operation:'generation',model:'gpt-6-luna',inputTokensUpperBound:1000,outputTokensUpperBound:100});
  assert.throws(()=>ledger.reserve({operation:'generation',model:'gpt-6-luna',inputTokensUpperBound:1000,outputTokensUpperBound:100}),
   (error:unknown)=>error instanceof EvalSpendError&&error.code==='budget_exhausted');
  assert.equal(ledger.status().reservedCount,1);
 }finally{ledgerFile.cleanup();}
});

test('persisted ledger survives restart and is shared by later sessions',()=>{
 const ledgerFile=tempLedger();
 try{
  const first=new EvalSpendLedger({path:ledgerFile.path,createIfMissing:true});
  const reservation=first.reserve({operation:'generation',model:'gpt-6-luna',inputTokensUpperBound:500,outputTokensUpperBound:50});
  first.settle(reservation.id,{inputTokens:400,outputTokens:40});
  const reopened=new EvalSpendLedger({path:ledgerFile.path,createIfMissing:true});
  const status=reopened.status();
  assert.equal(status.settledCount,1);
  assert.equal(status.settledNanoUsd,400*100+40*500);
  assert.equal(status.revision,2);
  // A second session must not create a new budget: the same balance is reused.
  assert.ok(status.availableNanoUsd<EVAL_SPEND_LIMIT_NANO_USD);
 }finally{ledgerFile.cleanup();}
});

test('ledger path comes from the environment, independent from the branch working tree',()=>{
 const ledgerFile=tempLedger();
 try{
  const config=evalGuardConfig({EVAL_SPEND_GUARD:'true',EVAL_SPEND_LEDGER:ledgerFile.path,EVAL_CALL_SHA:'sha-fixo'});
  assert.ok(config);
  assert.equal(config?.ledgerPath,ledgerFile.path);
  assert.equal(config?.missionId,EVAL_SPEND_MISSION_ID);
  assert.equal(config?.limitNanoUsd,EVAL_SPEND_LIMIT_NANO_USD);
  assert.equal(config?.sha,'sha-fixo');
  const ledger=new EvalSpendLedger({path:config!.ledgerPath,missionId:config!.missionId,limitNanoUsd:config!.limitNanoUsd,createIfMissing:true});
  ledger.reserve({operation:'generation',model:'gpt-6-luna',inputTokensUpperBound:10,outputTokensUpperBound:10});
  assert.ok(fs.existsSync(ledgerFile.path));
 }finally{ledgerFile.cleanup();}
});

test('unknown tariff, unbounded output, unbounded reasoning and excessive limits are blocked',async()=>{
 const ledgerFile=tempLedger();
 try{
  const {client,calls}=fakeProvider();
  const guarded=withEvalSpendGuard(client,{
   ledgerPath:ledgerFile.path,missionId:EVAL_SPEND_MISSION_ID,limitNanoUsd:EVAL_SPEND_LIMIT_NANO_USD,sha:null,scenario:null,createIfMissing:true
  });
  await assert.rejects(guarded.chat.completions.create(chatParams({model:'gpt-modelo-sem-tarifa'}),evalCall({timeout:1,maxRetries:0})),
   (error:unknown)=>error instanceof EvalSpendError&&error.code==='rate_unknown');
  await assert.rejects(guarded.embeddings.create({model:'embedding-sem-tarifa',input:'x'}),
   (error:unknown)=>error instanceof EvalSpendError&&error.code==='rate_unknown');
  await assert.rejects(guarded.chat.completions.create({model:'gpt-6-luna',messages:[]},evalCall({timeout:1,maxRetries:0})),
   (error:unknown)=>error instanceof EvalSpendError&&error.code==='output_unbounded');
  await assert.rejects(guarded.chat.completions.create(chatParams({reasoning_effort:'high'}),evalCall({timeout:1,maxRetries:0})),
   (error:unknown)=>error instanceof EvalSpendError&&error.code==='reasoning_unbounded');
  assert.equal(calls.length,0);
  assert.throws(()=>new EvalSpendLedger({path:ledgerFile.path,limitNanoUsd:EVAL_SPEND_LIMIT_NANO_USD+1}),
   (error:unknown)=>error instanceof EvalSpendError&&error.code==='limit_mismatch');
 }finally{ledgerFile.cleanup();}
});

test('corrupted, tampered or missing ledgers block every paid call',async()=>{
 const corrupted=tempLedger();
 try{
  fs.writeFileSync(corrupted.path,'{not json');
  const guarded=withEvalSpendGuard(fakeProvider().client,{
   ledgerPath:corrupted.path,missionId:EVAL_SPEND_MISSION_ID,limitNanoUsd:EVAL_SPEND_LIMIT_NANO_USD,sha:null,scenario:null
  });
  await assert.rejects(guarded.chat.completions.create(chatParams(),evalCall({timeout:1,maxRetries:0})),
   (error:unknown)=>error instanceof EvalSpendError&&error.code==='ledger_invalid');
 }finally{corrupted.cleanup();}

 const tamperedFile=tempLedger();
 try{
  const ledger=new EvalSpendLedger({path:tamperedFile.path,createIfMissing:true});
  const reservation=ledger.reserve({operation:'generation',model:'gpt-6-luna',inputTokensUpperBound:10,outputTokensUpperBound:10});
  ledger.settle(reservation.id,{inputTokens:5,outputTokens:5});
  const tampered=JSON.parse(fs.readFileSync(tamperedFile.path,'utf8')) as {entries:{settledNanoUsd:number}[]};
  tampered.entries[0].settledNanoUsd=1;
  fs.writeFileSync(tamperedFile.path,JSON.stringify(tampered));
  assert.throws(()=>ledger.status(),
   (error:unknown)=>error instanceof EvalSpendError&&error.code==='ledger_invalid');
 }finally{tamperedFile.cleanup();}

 // A deleted ledger must not silently restart the budget.
 const clean=tempLedger();
 try{
  const created=new EvalSpendLedger({path:clean.path,createIfMissing:true});
  created.reserve({operation:'generation',model:'gpt-6-luna',inputTokensUpperBound:10,outputTokensUpperBound:10});
  fs.rmSync(clean.path);
  assert.throws(()=>new EvalSpendLedger({path:clean.path}).status(),
   (error:unknown)=>error instanceof EvalSpendError&&error.code==='ledger_missing');
 }finally{clean.cleanup();}
});

test('a ledger from another mission is rejected',()=>{
 const ledgerFile=tempLedger();
 try{
  new EvalSpendLedger({path:ledgerFile.path,createIfMissing:true}).status();
  assert.throws(()=>new EvalSpendLedger({path:ledgerFile.path,missionId:'outra-missao'}).status(),
   (error:unknown)=>error instanceof EvalSpendError&&error.code==='mission_mismatch');
 }finally{ledgerFile.cleanup();}
});

test('status arithmetic is integer and never exceeds the authorized ceiling',()=>{
 const doc={
  schemaVersion:1,missionId:EVAL_SPEND_MISSION_ID,limitNanoUsd:EVAL_SPEND_LIMIT_NANO_USD,revision:0,
  createdAt:'2026-12-01T00:00:00.000Z',updatedAt:'2026-12-01T00:00:00.000Z',preMissionNanoUsd:100,
  entries:[
   {id:'a',state:'settled' as const,operation:'generation' as const,model:'gpt-6-luna',attempt:1,sha:null,scenario:null,
    createdAt:'x',updatedAt:'x',inputRateNanoPerToken:100,outputRateNanoPerToken:500,reservedInputTokens:10,
    reservedOutputTokens:10,observedInputTokens:5,observedOutputTokens:5,reservedNanoUsd:6000,settledNanoUsd:3000,note:null},
   {id:'b',state:'unreconciled' as const,operation:'embedding' as const,model:'text-embedding-3-small',attempt:1,sha:null,scenario:null,
    createdAt:'x',updatedAt:'x',inputRateNanoPerToken:20,outputRateNanoPerToken:0,reservedInputTokens:10,
    reservedOutputTokens:0,observedInputTokens:null,observedOutputTokens:null,reservedNanoUsd:200,settledNanoUsd:null,note:null}
  ],
  checksum:''
 };
 const status=computeStatus(doc);
 assert.equal(status.settledNanoUsd,3000);
 assert.equal(status.pendingNanoUsd,200);
 assert.equal(status.committedNanoUsd,3300);
 assert.equal(status.availableNanoUsd,EVAL_SPEND_LIMIT_NANO_USD-3300);
 assert.ok(Number.isSafeInteger(status.availableNanoUsd));
});

test('concurrent processes cannot lose or duplicate reservations',async()=>{
 const ledgerFile=tempLedger();
 try{
  const source=fileURLToPath(new URL('./eval-spend-ledger.ts',import.meta.url));
  const scriptPath=path.join(path.dirname(ledgerFile.path),'worker.mjs');
  fs.writeFileSync(scriptPath,[
   `import {EvalSpendLedger} from ${JSON.stringify(pathToFileURL(source).href)};`,
   `const ledger=new EvalSpendLedger({path:${JSON.stringify(ledgerFile.path)},createIfMissing:true});`,
   `const reservation=ledger.reserve({operation:'generation',model:'gpt-6-luna',inputTokensUpperBound:1000,outputTokensUpperBound:100});`,
   `await new Promise(resolve=>setTimeout(resolve,50));`,
   `ledger.settle(reservation.id,{inputTokens:900,outputTokens:90});`
  ].join('\n'));
  const run=()=>new Promise<void>((resolve,reject)=>{
   const child=spawn(process.execPath,['--import','tsx',scriptPath],{cwd:process.cwd(),stdio:'pipe'});
   let stderr='';
   child.stderr.on('data',chunk=>{stderr+=String(chunk);});
   child.on('error',reject);
   child.on('exit',code=>code===0?resolve():reject(new Error('worker failed: '+stderr.slice(0,300))));
  });
  await Promise.all([run(),run(),run(),run()]);
  const status=new EvalSpendLedger({path:ledgerFile.path,createIfMissing:true}).status();
  assert.equal(status.settledCount,4);
  assert.equal(status.settledNanoUsd,4*(900*100+90*500));
  assert.equal(status.revision,8);
 }finally{ledgerFile.cleanup();}
});

test('the authorized extension is applied once and preserves history and pending reservations',()=>{
 const ledgerFile=tempLedger();
 try{
  const legacy=new EvalSpendLedger({path:ledgerFile.path,limitNanoUsd:EVAL_SPEND_PREVIOUS_LIMIT_NANO_USD,createIfMissing:true});
  legacy.seedPreMission(30_000_000,'historical evaluation consumption');
  // Simulate the anchor produced before the extension existed (no grants field).
  const anchorPath=ledgerFile.path+'.anchor';
  const legacyAnchor=JSON.parse(fs.readFileSync(anchorPath,'utf8')) as {createdAt:string;grants?:unknown};
  const anchorCreatedAt=legacyAnchor.createdAt;
  delete legacyAnchor.grants;
  fs.writeFileSync(anchorPath,JSON.stringify(legacyAnchor));
  const settled=legacy.reserve({operation:'generation',model:'gpt-6-luna',inputTokensUpperBound:1000,outputTokensUpperBound:100});
  legacy.settle(settled.id,{inputTokens:900,outputTokens:90});
  const pending=legacy.reserve({operation:'independent_review',model:'gpt-6-luna',inputTokensUpperBound:1000,outputTokensUpperBound:100});
  const before=legacy.status();
  assert.equal(before.limitNanoUsd,EVAL_SPEND_PREVIOUS_LIMIT_NANO_USD);
  assert.equal(before.settledCount,1);
  assert.equal(before.reservedCount,1);

  // Reading the pre-extension ledger is allowed; a paid call is not.
  const reading=new EvalSpendLedger({path:ledgerFile.path});
  assert.equal(reading.status().availableNanoUsd,before.availableNanoUsd);
  assert.throws(()=>reading.reserve({operation:'generation',model:'gpt-6-luna',inputTokensUpperBound:10,outputTokensUpperBound:10}),
   (error:unknown)=>error instanceof EvalSpendError&&error.code==='limit_expansion_required');

  const expanded=new EvalSpendLedger({path:ledgerFile.path}).expandLimit({authorizationId:'extension-030-authorized'});
  assert.equal(expanded.limitNanoUsd,EVAL_SPEND_LIMIT_NANO_USD);
  assert.equal(expanded.preMissionNanoUsd,30_000_000);
  assert.equal(expanded.settledNanoUsd,before.settledNanoUsd);
  assert.equal(expanded.pendingNanoUsd,pending.reservedNanoUsd);
  assert.equal(expanded.committedNanoUsd,before.committedNanoUsd);
  assert.equal(expanded.availableNanoUsd,EVAL_SPEND_LIMIT_NANO_USD-before.committedNanoUsd);
  assert.equal(expanded.settledCount,1);
  assert.equal(expanded.reservedCount,1);

  const anchor=JSON.parse(fs.readFileSync(ledgerFile.path+'.anchor','utf8')) as {limitNanoUsd:number;createdAt:string;grants:{authorizationId:string;fromNanoUsd:number;toNanoUsd:number}[]};
  assert.equal(anchor.limitNanoUsd,EVAL_SPEND_LIMIT_NANO_USD);
  assert.equal(anchor.createdAt,anchorCreatedAt);
  assert.equal(anchor.grants.length,1);
  assert.equal(anchor.grants[0].authorizationId,'extension-030-authorized');
  assert.equal(anchor.grants[0].fromNanoUsd,EVAL_SPEND_PREVIOUS_LIMIT_NANO_USD);
  assert.equal(anchor.grants[0].toNanoUsd,EVAL_SPEND_LIMIT_NANO_USD);

  // The extension survives a restart and a further call is reconciled normally.
  const reopened=new EvalSpendLedger({path:ledgerFile.path});
  assert.equal(reopened.status().limitNanoUsd,EVAL_SPEND_LIMIT_NANO_USD);
  const next=reopened.reserve({operation:'generation',model:'gpt-6-luna',inputTokensUpperBound:100,outputTokensUpperBound:10});
  reopened.settle(next.id,{inputTokens:80,outputTokens:8});
  assert.equal(reopened.status().settledCount,2);
  assert.equal(reopened.status().limitNanoUsd,EVAL_SPEND_LIMIT_NANO_USD);

  // A second extension is rejected and changes nothing.
  assert.throws(()=>reopened.expandLimit({authorizationId:'extension-030-authorized'}),
   (error:unknown)=>error instanceof EvalSpendError&&error.code==='limit_already_expanded');
  assert.throws(()=>reopened.expandLimit({authorizationId:'another-authorization'}),
   (error:unknown)=>error instanceof EvalSpendError&&error.code==='limit_already_expanded');
  const after=reopened.status();
  assert.equal(after.limitNanoUsd,EVAL_SPEND_LIMIT_NANO_USD);
  assert.equal(after.settledCount,2);
 }finally{ledgerFile.cleanup();}
});

test('the extension never bootstraps, never accepts a corrupt ledger and blocks above the ceiling',()=>{
 const missing=tempLedger();
 try{
  assert.throws(()=>new EvalSpendLedger({path:missing.path}).expandLimit({authorizationId:'extension-030-authorized'}),
   (error:unknown)=>error instanceof EvalSpendError&&error.code==='ledger_missing');
  assert.equal(fs.existsSync(missing.path),false);
  assert.equal(fs.existsSync(missing.path+'.anchor'),false);
  // Reading or reserving on another machine must not create a fresh budget.
  assert.throws(()=>new EvalSpendLedger({path:missing.path}).status(),
   (error:unknown)=>error instanceof EvalSpendError&&error.code==='ledger_missing');
  assert.equal(fs.existsSync(missing.path),false);
 }finally{missing.cleanup();}

 const corrupt=tempLedger();
 try{
  fs.writeFileSync(corrupt.path,'{not json');
  assert.throws(()=>new EvalSpendLedger({path:corrupt.path}).expandLimit({authorizationId:'extension-030-authorized'}),
   (error:unknown)=>error instanceof EvalSpendError&&error.code==='ledger_invalid');
 }finally{corrupt.cleanup();}

 const deleted=tempLedger();
 try{
  new EvalSpendLedger({path:deleted.path,createIfMissing:true}).status();
  fs.rmSync(deleted.path);
  assert.throws(()=>new EvalSpendLedger({path:deleted.path,createIfMissing:true}).status(),
   (error:unknown)=>error instanceof EvalSpendError&&error.code==='ledger_missing');
 }finally{deleted.cleanup();}

 const ledgerFile=tempLedger();
 try{
  new EvalSpendLedger({path:ledgerFile.path,limitNanoUsd:EVAL_SPEND_PREVIOUS_LIMIT_NANO_USD,createIfMissing:true}).status();
  new EvalSpendLedger({path:ledgerFile.path}).expandLimit({authorizationId:'extension-030-authorized'});
  const ledger=new EvalSpendLedger({path:ledgerFile.path});
  const before=ledger.status().reservedCount;
  assert.throws(()=>ledger.reserve({operation:'generation',model:'gpt-6-luna',inputTokensUpperBound:20_000_000,outputTokensUpperBound:0}),
   (error:unknown)=>error instanceof EvalSpendError&&error.code==='budget_exhausted');
  assert.equal(ledger.status().reservedCount,before);
  assert.equal(ledger.status().limitNanoUsd,EVAL_SPEND_LIMIT_NANO_USD);
 }finally{ledgerFile.cleanup();}
});

test('an interrupted extension repairs the anchor without adding a second grant',()=>{
 const ledgerFile=tempLedger();
 try{
  new EvalSpendLedger({path:ledgerFile.path,limitNanoUsd:EVAL_SPEND_PREVIOUS_LIMIT_NANO_USD,createIfMissing:true}).status();
  new EvalSpendLedger({path:ledgerFile.path}).expandLimit({authorizationId:'extension-030-authorized'});
  // Simulate a crash after the ledger write and before the anchor write.
  const anchorPath=ledgerFile.path+'.anchor';
  const anchor=JSON.parse(fs.readFileSync(anchorPath,'utf8')) as {createdAt:string;grants?:unknown};
  const createdAt=anchor.createdAt;
  delete anchor.grants;
  fs.writeFileSync(anchorPath,JSON.stringify(anchor));

  assert.throws(()=>new EvalSpendLedger({path:ledgerFile.path}).expandLimit({authorizationId:'extension-030-authorized'}),
   (error:unknown)=>error instanceof EvalSpendError&&error.code==='limit_already_expanded');
  const repaired=JSON.parse(fs.readFileSync(anchorPath,'utf8')) as {createdAt:string;limitNanoUsd:number;grants:{toNanoUsd:number}[]};
  assert.equal(repaired.createdAt,createdAt);
  assert.equal(repaired.limitNanoUsd,EVAL_SPEND_LIMIT_NANO_USD);
  assert.equal(repaired.grants.length,1);
  assert.equal(repaired.grants[0].toNanoUsd,EVAL_SPEND_LIMIT_NANO_USD);
  assert.equal(new EvalSpendLedger({path:ledgerFile.path}).status().limitNanoUsd,EVAL_SPEND_LIMIT_NANO_USD);
 }finally{ledgerFile.cleanup();}
});

test('concurrent extension attempts apply exactly one grant',async()=>{
 const ledgerFile=tempLedger();
 try{
  new EvalSpendLedger({path:ledgerFile.path,limitNanoUsd:EVAL_SPEND_PREVIOUS_LIMIT_NANO_USD,createIfMissing:true}).status();
  const source=fileURLToPath(new URL('./eval-spend-ledger.ts',import.meta.url));
  const scriptPath=path.join(path.dirname(ledgerFile.path),'expand.mjs');
  fs.writeFileSync(scriptPath,[
   `import {EvalSpendLedger} from ${JSON.stringify(pathToFileURL(source).href)};`,
   `const ledger=new EvalSpendLedger({path:${JSON.stringify(ledgerFile.path)}});`,
   `try{ledger.expandLimit({authorizationId:process.argv[2]});process.exit(0);}`,
   `catch(error){process.stdout.write(String(error?.code??'error'));process.exit(2);}`
  ].join('\n'));
  const run=(authorizationId:string)=>new Promise<number>(resolve=>{
   const child=spawn(process.execPath,['--import','tsx',scriptPath,authorizationId],{cwd:process.cwd(),stdio:'pipe'});
   child.on('exit',code=>resolve(code??-1));
  });
  const codes=await Promise.all([run('extension-a'),run('extension-b'),run('extension-c'),run('extension-d')]);
  assert.equal(codes.filter(code=>code===0).length,1);
  assert.equal(codes.filter(code=>code===2).length,3);
  const status=new EvalSpendLedger({path:ledgerFile.path}).status();
  assert.equal(status.limitNanoUsd,EVAL_SPEND_LIMIT_NANO_USD);
  assert.equal(status.revision,1);
  const anchor=JSON.parse(fs.readFileSync(ledgerFile.path+'.anchor','utf8')) as {grants:unknown[]};
  assert.equal(anchor.grants.length,1);
 }finally{ledgerFile.cleanup();}
});

test('the CLI fails closed, initializes explicitly and applies the extension once',async()=>{
 const ledgerFile=tempLedger();
 const cli=fileURLToPath(new URL('./eval-spend-cli.ts',import.meta.url));
 const run=(args:string[],limit:number)=>new Promise<{code:number;stdout:string;stderr:string}>((resolve,reject)=>{
  const child=spawn(process.execPath,['--import','tsx',cli,...args],{
   cwd:process.cwd(),
   env:{...process.env,EVAL_SPEND_GUARD:'true',EVAL_SPEND_LEDGER:ledgerFile.path,
    EVAL_SPEND_MISSION_ID:EVAL_SPEND_MISSION_ID,EVAL_SPEND_LIMIT_NANO_USD:String(limit)}
  });
  let stdout='',stderr='';
  child.stdout.on('data',chunk=>{stdout+=String(chunk);});
  child.stderr.on('data',chunk=>{stderr+=String(chunk);});
  child.on('error',reject);
  child.on('exit',code=>resolve({code:code??-1,stdout,stderr}));
 });
 try{
  const blocked=await run(['--status'],EVAL_SPEND_LIMIT_NANO_USD);
  assert.equal(blocked.code,2);
  assert.match(blocked.stderr,/ledger_missing/);
  assert.equal(fs.existsSync(ledgerFile.path),false);

  const init=await run(['--init-mission','--seed-premission','30000000','--status'],EVAL_SPEND_PREVIOUS_LIMIT_NANO_USD);
  assert.equal(init.code,0,init.stderr);
  assert.equal(fs.existsSync(ledgerFile.path),true);

  // The pre-extension ledger cannot assert a reserve for a paid stage.
  const preflight=await run(['--assert-reserve','20000000'],EVAL_SPEND_LIMIT_NANO_USD);
  assert.equal(preflight.code,2);
  assert.match(preflight.stderr,/limit_expansion_required/);

  const extended=await run(['--expand-limit','extension-030-authorized','--json'],EVAL_SPEND_LIMIT_NANO_USD);
  assert.equal(extended.code,0,extended.stderr);
  const status=JSON.parse(extended.stdout.split('\n')[0]) as {limitNanoUsd:number;preMissionNanoUsd:number};
  assert.equal(status.limitNanoUsd,EVAL_SPEND_LIMIT_NANO_USD);
  assert.equal(status.preMissionNanoUsd,30_000_000);

  const again=await run(['--expand-limit','extension-030-authorized'],EVAL_SPEND_LIMIT_NANO_USD);
  assert.equal(again.code,2);
  assert.match(again.stderr,/limit_already_expanded/);

  const assertReserve=await run(['--assert-reserve','20000000'],EVAL_SPEND_LIMIT_NANO_USD);
  assert.equal(assertReserve.code,0,assertReserve.stderr);
 }finally{ledgerFile.cleanup();}
});
