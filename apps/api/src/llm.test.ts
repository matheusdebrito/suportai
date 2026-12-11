import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import type OpenAI from 'openai';
import {chatModelParameters,completionFailure,configuredChatModel} from './llm.js';
import {reviewDraftIntent} from './agent-intent.js';
import {AgentBudget} from './agent-budget.js';
import {reviewDialogueReply} from './dialogue-review.js';
import {reviewEntailment} from './grounding-entailment.js';
import {respond} from './agent.js';
import {PROMPTS,PROMPT_CONTRACT_IDENTITY} from './agent-prompts.js';
import {verifyGroundedAnswer} from './agent-verifier.js';
import {interpretSemanticTurn,type SemanticTurnInput} from './semantic-turn.js';
import type {Actor} from './security.js';

test('SA-model: GPT-6 uses reasoning disabled and max_completion_tokens',()=>{
 assert.deepEqual(chatModelParameters('gpt-6-luna',150,0),{
  model:'gpt-6-luna',reasoning_effort:'none',max_completion_tokens:150,temperature:0
 });
 assert.deepEqual(chatModelParameters('gpt-6.2-sol',900),{
  model:'gpt-6.2-sol',reasoning_effort:'none',max_completion_tokens:900
 });
});

test('SA-model: legacy rollback keeps max_tokens and omits reasoning controls',()=>{
 const params=chatModelParameters('gpt-4.1-mini',150,0);
 assert.deepEqual(params,{model:'gpt-4.1-mini',max_tokens:150,temperature:0});
 assert.equal('reasoning_effort' in params,false);
 assert.equal('max_completion_tokens' in params,false);
});

test('SA-model: configured chat model defaults to the legacy model and honors the environment',()=>{
 const original=process.env.OPENAI_CHAT_MODEL;
 try{
  delete process.env.OPENAI_CHAT_MODEL;
  assert.equal(configuredChatModel(),'gpt-4.1-mini');
  process.env.OPENAI_CHAT_MODEL='gpt-4.1-mini';
  assert.equal(configuredChatModel(),'gpt-4.1-mini');
 }finally{
  if(original===undefined)delete process.env.OPENAI_CHAT_MODEL;
  else process.env.OPENAI_CHAT_MODEL=original;
 }
});

test('SA-model: an empty or interrupted completion is not a valid review',()=>{
 assert.equal(completionFailure({finish_reason:'length',message:{content:''}}),'model_interrupted');
 assert.equal(completionFailure({finish_reason:'content_filter',message:{content:'x'}}),'model_interrupted');
 assert.equal(completionFailure({finish_reason:'stop',message:{refusal:'no'}}),'model_refusal');
 assert.equal(completionFailure({finish_reason:'stop',message:{content:'   '}}),'empty_response');
 assert.equal(completionFailure(undefined),'empty_response');
 assert.equal(completionFailure({finish_reason:'stop',message:{content:'{}'}}),null);
});

test('SA-model: dialogue review uses the configured structured-output contract',async()=>{
 const original=process.env.OPENAI_CHAT_MODEL;
 const requests:Record<string,unknown>[]=[];
 const provider={chat:{completions:{create:async(request:Record<string,unknown>)=>{
  requests.push(request);
  return {choices:[{message:{content:'{"accepted":true}'},finish_reason:'stop'}],usage:{prompt_tokens:10,completion_tokens:2}};
 }}}} as unknown as OpenAI;
 try{
  process.env.OPENAI_CHAT_MODEL='gpt-6-luna';
  assert.equal(await reviewDialogueReply(provider,new AgentBudget(),'question',
   'Qual é o endereço do painel?','contexto sintético',[]),true);
  assert.equal(requests[0].model,'gpt-6-luna');
  assert.equal(requests[0].reasoning_effort,'none');
  assert.equal(requests[0].max_completion_tokens,150);
  assert.equal('max_tokens' in requests[0],false);
  assert.equal((requests[0].response_format as {type?:string}).type,'json_schema');
 }finally{
  if(original===undefined)delete process.env.OPENAI_CHAT_MODEL;
  else process.env.OPENAI_CHAT_MODEL=original;
 }
});

test('SA-model: entailment review uses the configured structured-output contract',async()=>{
 const original=process.env.OPENAI_CHAT_MODEL;
 const requests:Record<string,unknown>[]=[];
 const provider={chat:{completions:{create:async(request:Record<string,unknown>)=>{
  requests.push(request);
  return {choices:[{message:{content:'{"u1":"entailed"}'},finish_reason:'stop'}],usage:{prompt_tokens:10,completion_tokens:2}};
 }}}} as unknown as OpenAI;
 try{
  process.env.OPENAI_CHAT_MODEL='gpt-6-luna';
  const result=await reviewEntailment(provider,new AgentBudget(),[
   {unit:1,statement:'O endereço é 192.0.2.53.',quotes:['Endereço: 192.0.2.53']}
  ]);
  assert.equal(result.status,'supported');
  assert.equal(requests[0].model,'gpt-6-luna');
  assert.equal(requests[0].reasoning_effort,'none');
  assert.equal(requests[0].max_completion_tokens,500);
  assert.equal('max_tokens' in requests[0],false);
 }finally{
  if(original===undefined)delete process.env.OPENAI_CHAT_MODEL;
  else process.env.OPENAI_CHAT_MODEL=original;
 }
});

test('SA-model: main generation sends tools with GPT-6 reasoning disabled',async()=>{
 const original=process.env.OPENAI_CHAT_MODEL;
 process.env.OPENAI_CHAT_MODEL='gpt-6-luna';
 const requests:Record<string,unknown>[]=[];
 const provider={chat:{completions:{create:async(request:Record<string,unknown>)=>{
  requests.push(request);
  return {choices:[{message:{role:'assistant',content:'Resposta sintética.'},finish_reason:'stop'}],
   usage:{prompt_tokens:10,completion_tokens:2}};
 }}}} as unknown as OpenAI;
 const actor:Actor={id:randomUUID(),role:'USER',auth_revision:0,must_change_password:false};
 try{
  const output=await respond(actor,randomUUID(),'Olá',[],provider);
  assert.equal(output.answer,'Resposta sintética.');
  assert.equal(output.metrics?.chatModel,'gpt-6-luna');
  assert.deepEqual(output.metrics?.promptContract,PROMPT_CONTRACT_IDENTITY);
  const messages=requests[0].messages as {role:string;content:string}[];
  assert.equal(messages[0].role,'system');
  assert.ok(messages[0].content.startsWith(PROMPTS.generation+'\n'));
  assert.ok(messages.some(m=>m.role==='user'&&m.content==='Olá'));
  assert.ok(Array.isArray(requests[0].tools)&&requests[0].tools.length>0);
  assert.equal(requests[0].model,'gpt-6-luna');
  assert.equal(requests[0].reasoning_effort,'none');
  assert.equal(requests[0].max_completion_tokens,1800);
  assert.equal('max_tokens' in requests[0],false);
 }finally{
  if(original===undefined)delete process.env.OPENAI_CHAT_MODEL;
  else process.env.OPENAI_CHAT_MODEL=original;
 }
});

test('SA-model: grounded verifier uses GPT-6 structured-output contract',async()=>{
 const original=process.env.OPENAI_CHAT_MODEL;
 process.env.OPENAI_CHAT_MODEL='gpt-6-luna';
 const requests:Record<string,unknown>[]=[];
 const provider={chat:{completions:{create:async(request:Record<string,unknown>)=>{
  requests.push(request);
  return {choices:[{message:{content:JSON.stringify({verdict:'supported',claims:[
   {unit:1,kind:'current',refs:[{evidence:1,quote:'Endereço: 192.0.2.53'}]}
  ]})},finish_reason:'stop'}],usage:{prompt_tokens:10,completion_tokens:2}};
 }}}} as unknown as OpenAI;
 const source={documentId:randomUUID(),versionId:randomUUID(),versionNumber:1,ordinal:0,
  title:'Acesso sintético',content:'Endereço: 192.0.2.53',score:1};
 try{
  const result=await verifyGroundedAnswer(provider,'Qual é o endereço?','O endereço é 192.0.2.53.',[source],1000,500);
  assert.equal(result.verdict,'supported');
  assert.equal(requests[0].model,'gpt-6-luna');
  assert.equal(requests[0].reasoning_effort,'none');
  assert.equal(requests[0].max_completion_tokens,500);
  assert.equal('max_tokens' in requests[0],false);
  assert.equal((requests[0].response_format as {type?:string}).type,'json_schema');
 }finally{
  if(original===undefined)delete process.env.OPENAI_CHAT_MODEL;
  else process.env.OPENAI_CHAT_MODEL=original;
 }
});

test('SA-model: semantic turn uses GPT-6 structured-output contract',async()=>{
 const original=process.env.OPENAI_CHAT_MODEL;
 process.env.OPENAI_CHAT_MODEL='gpt-6-luna';
 const subjectId=randomUUID();
 const input:SemanticTurnInput={message:'Quero emitir acesso temporário na rede Verde.',
  subjects:[{id:subjectId,topic:'Visitantes'}],activeId:subjectId,history:[]};
 const requests:Record<string,unknown>[]=[];
 const provider={chat:{completions:{create:async(request:Record<string,unknown>)=>{
  requests.push(request);
  return {choices:[{message:{content:JSON.stringify({
   route:'existing',investigationId:subjectId,topic:null,intent:'knowledge',query:'emitir acesso temporário rede Verde',
   equipment:null,environment:null,observations:[],responseGoal:'continue',
   currentObjective:'emitir acesso temporário rede Verde',subjectRelation:'same_operation',relationQuote:null
  })},finish_reason:'stop'}],usage:{prompt_tokens:10,completion_tokens:2}};
 }}}} as unknown as OpenAI;
 try{
  const result=await interpretSemanticTurn(provider,input,new AgentBudget());
  assert.equal(result.status,'accepted');
  assert.equal(requests[0].model,'gpt-6-luna');
  assert.equal(requests[0].reasoning_effort,'none');
  assert.equal(requests[0].max_completion_tokens,850);
  assert.equal('max_tokens' in requests[0],false);
  assert.equal((requests[0].response_format as {type?:string}).type,'json_schema');
 }finally{
  if(original===undefined)delete process.env.OPENAI_CHAT_MODEL;
  else process.env.OPENAI_CHAT_MODEL=original;
 }
});

test('SA-model: the editorial intent call uses the configured model contract',async()=>{
 const original=process.env.OPENAI_CHAT_MODEL;
 const requests:Record<string,unknown>[]=[];
 const provider={chat:{completions:{create:async(request:Record<string,unknown>)=>{
  requests.push(request);
  return {choices:[{message:{content:'{"requested":true}'},finish_reason:'stop'}]};
 }}}} as unknown as OpenAI;
 try{
  process.env.OPENAI_CHAT_MODEL='gpt-6-luna';
  assert.deepEqual(await reviewDraftIntent(provider,'guarde isto como conhecimento',[],1000),
   {allowed:true,verified:true});
  assert.equal(requests[0].model,'gpt-6-luna');
  assert.equal(requests[0].reasoning_effort,'none');
  assert.equal(requests[0].max_completion_tokens,150);
  assert.equal('max_tokens' in requests[0],false);

  process.env.OPENAI_CHAT_MODEL='gpt-4.1-mini';
  assert.deepEqual(await reviewDraftIntent(provider,'guarde isto como conhecimento',[],1000),
   {allowed:true,verified:true});
  assert.equal(requests[1].model,'gpt-4.1-mini');
  assert.equal(requests[1].max_tokens,150);
  assert.equal('reasoning_effort' in requests[1],false);
 }finally{
  if(original===undefined)delete process.env.OPENAI_CHAT_MODEL;
  else process.env.OPENAI_CHAT_MODEL=original;
 }
});
