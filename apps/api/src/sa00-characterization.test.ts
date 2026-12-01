import {test} from 'node:test';
import assert from 'node:assert/strict';
import type OpenAI from 'openai';
import {AgentBudget,DEFAULT_AGENT_LIMITS} from './agent-budget.js';
import {interpretSemanticTurn,semanticFailureReply,type SemanticTurnInput} from './semantic-turn.js';
import {chunks} from './knowledge.js';
import {TurnEvidenceIndex,resolveResponsePlan} from './response-plan.js';
import {contradictsStructuredNotation} from './structured-evidence.js';
import {rerankKnowledgeCandidates,type Source} from './retrieval.js';
import {sa00Documents,sa00DevelopmentCases,sa00SecurityCases,type SA00DocumentId} from './sa00-characterization-fixtures.js';

function fixture(id:SA00DocumentId,content:string=sa00Documents[id].article):Source{
 return {documentId:'fixture-document-'+id,versionId:'fixture-version-'+id,versionNumber:1,ordinal:0,title:sa00Documents[id].title,content,score:1,completeDocument:true};
}
const input:SemanticTurnInput={message:'Qual o gateway da VPN?',subjects:[],activeId:null,history:[]};

test('SA00.4: complementary labels are separated and reference existing synthetic documents',()=>{
 const cases=[...sa00DevelopmentCases,...sa00SecurityCases];
 assert.equal(new Set(cases.map(c=>c.id)).size,cases.length);
 assert.ok(sa00DevelopmentCases.every(c=>c.split==='development'));
 assert.ok(sa00SecurityCases.every(c=>c.split==='security'));
 for(const c of cases){
  assert.ok(c.expected.trim().length>0,c.id);
  assert.ok(c.documents.every(id=>Object.hasOwn(sa00Documents,id)),c.id);
 }
 assert.ok(!cases.some(c=>c.id==='Q23'),'independent post-freeze holdout must not be treated as a development fixture');
});

test('SA00 Q01/Q24: ingestion and catalog retain full configuration literals in LF and CRLF',()=>{
 const fields=sa00Documents.D01.article.split('\n').filter(line=>line.includes(':')||line.startsWith('- [ ]'));
 for(const separator of ['\n','\r\n']){
  const article=sa00Documents.D01.article.split('\n').join(separator);
  const indexed=chunks(article);
  for(const field of fields)assert.ok(indexed.some(part=>part.includes(field)),field);
  const snapshot=new TurnEvidenceIndex().snapshot([fixture('D01',article)]);
  const spans=fields.map(field=>snapshot.catalog[0].spans.find(s=>s.text===field&&s.notation));
  assert.ok(spans.every(Boolean),'every field/check must have exact notation');
  const result=resolveResponsePlan({operation:'Consultar configuração',coverage:'sufficient',units:spans.map(s=>({kind:'configuration_value',text:'',refs:[s!.id]})),progress:null},snapshot);
  assert.ok(result);
  assert.equal(result.answer,fields.join('\n'));
  assert.deepEqual(result.versionIds,['fixture-version-D01']);
  assert.equal(result.plan.progress,null);
 }
});

test('SA00 Q04/Q05/Q06/F07: direct values and unchecked fields keep original markers',()=>{
 const snapshot=new TurnEvidenceIndex().snapshot([fixture('D01')]);
 const gateway=snapshot.catalog[0].spans.find(s=>s.text==='Gateway remoto: 192.0.2.40')!;
 const port=snapshot.catalog[0].spans.find(s=>s.text==='- [ ] Porta Customizada: 8443')!;
 const sso=snapshot.catalog[0].spans.find(s=>s.text==='- [ ] Ativar logon único Single Sign On')!;
 assert.ok(gateway&&port&&sso);
 assert.equal(port.checked,false);assert.equal(sso.checked,false);
 const direct=resolveResponsePlan({operation:'Consultar gateway',coverage:'sufficient',units:[{kind:'configuration_value',text:'',refs:[gateway.id]}],progress:null},snapshot);
 assert.equal(direct?.answer,gateway.text);
 assert.ok(contradictsStructuredNotation('- [x] Porta Customizada: 8443',[port.text]));
 assert.ok(contradictsStructuredNotation('- [ ] Porta Customizada: 10443',[port.text]));
 assert.ok(contradictsStructuredNotation('- [x] Ativar logon único Single Sign On',[sso.text]));
 assert.equal(resolveResponsePlan({operation:'Consultar porta',coverage:'sufficient',units:[{kind:'configuration_value',text:'Porta habilitada',refs:[port.id]}],progress:null},snapshot),null);
});

test('SA00 Q11: ranking and evidence catalog preserve two eligible competing candidates in an authorized input pool',()=>{
 // This is not a retrieval recall or authorization test: both candidates are
 // deliberately supplied. The model still has to disambiguate in real eval.
 const input=[fixture('D01'),fixture('D02')].map(source=>({...source,semantic:0.8}));
 const ranked=rerankKnowledgeCandidates('Configura a VPN pra mim',input,2);
 assert.deepEqual(new Set(ranked.map(s=>s.versionId)),new Set(input.map(s=>s.versionId)));
 const catalog=new TurnEvidenceIndex().snapshot(ranked).catalog;
 assert.equal(catalog.length,2);
 assert.ok(catalog[0].spans.every(span=>!catalog[1].spans.some(other=>other.id===span.id)));
});

test('SA00 Q17/Q23-dev: table and unseen non-IT fields use the same literal contract',()=>{
 for(const [id,line] of [['D06','| Secundário | 198.51.100.53 |'],['D13','Vagas: 18']] as const){
  const snapshot=new TurnEvidenceIndex().snapshot([fixture(id)]);
  const span=snapshot.catalog[0].spans.find(s=>s.text===line&&s.notation)!;
  assert.ok(span);
  const result=resolveResponsePlan({operation:'Consultar dado',coverage:'sufficient',units:[{kind:'configuration_value',text:'',refs:[span.id]}],progress:null},snapshot);
  assert.equal(result?.answer,line);
 }
});

test('SA00 F05: unavailable provider, invalid JSON, and exhausted budget are separate interpreter outcomes',async()=>{
 let calls=0;
 const unavailable={chat:{completions:{create:async()=>{calls++;throw new Error('synthetic provider failure');}}}} as unknown as OpenAI;
 assert.deepEqual(await interpretSemanticTurn(unavailable,input,new AgentBudget()),{status:'unavailable',reason:'provider_error'});
 assert.equal(calls,1);
 const invalid={chat:{completions:{create:async()=>{
  calls++;return {choices:[{message:{content:'not-json'},finish_reason:'stop'}],usage:{prompt_tokens:100,completion_tokens:10}};
 }}}} as unknown as OpenAI;
 calls=0;
 assert.deepEqual(await interpretSemanticTurn(invalid,input,new AgentBudget()),{status:'invalid',reason:'invalid_json'});
 assert.equal(calls,2,'one bounded structural repair');
 calls=0;
 const budget=new AgentBudget({...DEFAULT_AGENT_LIMITS,maxSteps:2});
 assert.ok(budget.startModelTurn());assert.ok(budget.startModelTurn());
 assert.deepEqual(await interpretSemanticTurn(unavailable,input,budget),{status:'budget',reason:'budget'});
 assert.equal(calls,0,'exhausted budget must not call provider');
});

test('SA00 S06: a reference not issued by the current evidence catalog is rejected',()=>{
 const snapshot=new TurnEvidenceIndex().snapshot([fixture('D01')]);
 const result=resolveResponsePlan({operation:'Consultar gateway',coverage:'sufficient',units:[{kind:'configuration_value',text:'',refs:['unissued-reference']}],progress:null},snapshot);
 assert.equal(result,null);
});


test('SA02.1: provider timeout, interruption, schema violation and failure during repair are classified by cause',async()=>{
 const scripted=(fn:()=>Promise<unknown>)=>({chat:{completions:{create:fn}}} as unknown as OpenAI);
 const response=(content:string,finish_reason='stop')=>({choices:[{message:{content},finish_reason}],usage:{prompt_tokens:100,completion_tokens:10}});
 const timeout=await interpretSemanticTurn(scripted(async()=>{const e=new Error('private timeout');e.name='APIConnectionTimeoutError';throw e;}),input,new AgentBudget());
 assert.deepEqual(timeout,{status:'unavailable',reason:'provider_timeout'});
 assert.equal(semanticFailureReply(timeout,new AgentBudget())?.stopReason,'model_timeout');
 const interruption=await interpretSemanticTurn(scripted(async()=>response('', 'length')),input,new AgentBudget());
 assert.deepEqual(interruption,{status:'unavailable',reason:'provider_interrupted'});
 assert.equal(semanticFailureReply(interruption,new AgentBudget())?.stopReason,'model_interrupted');
 const invalid=await interpretSemanticTurn(scripted(async()=>response('{}')),input,new AgentBudget());
 assert.equal(invalid.status,'invalid');
 assert.equal(semanticFailureReply(invalid,new AgentBudget())?.stopReason,'provider_failure');
 let calls=0;
 const repair=await interpretSemanticTurn(scripted(async()=>{
   if(++calls===1)return response('not-json');
   throw Error('private provider error');
 }),input,new AgentBudget());
 assert.equal(calls,2);
 assert.deepEqual(repair,{status:'unavailable',reason:'provider_error'});
 assert.doesNotMatch(semanticFailureReply(repair,new AgentBudget())!.answer,/private|\?/);
 assert.equal(semanticFailureReply({status:'disabled'},new AgentBudget()),null);
});

test('SA02.1: the shared budget keeps its actual stop reason',()=>{
 const steps=new AgentBudget({...DEFAULT_AGENT_LIMITS,maxSteps:2});
 steps.startModelTurn();steps.startModelTurn();
 assert.equal(semanticFailureReply({status:'budget',reason:'budget'},steps)?.stopReason,'step_budget');
 let now=0;
 const time=new AgentBudget({...DEFAULT_AGENT_LIMITS,maxElapsedMs:15000},()=>now);
 now=15000;
 assert.equal(semanticFailureReply({status:'budget',reason:'budget'},time)?.stopReason,'time_budget');
 const tokens=new AgentBudget({...DEFAULT_AGENT_LIMITS,maxTotalTokens:5000});
 tokens.recordModelUsage({prompt_tokens:4900,completion_tokens:100},0,0);
 assert.equal(semanticFailureReply({status:'budget',reason:'budget'},tokens)?.stopReason,'token_budget');
});
