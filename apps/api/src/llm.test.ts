import {test} from 'node:test';
import assert from 'node:assert/strict';
import type OpenAI from 'openai';
import {chatModelParameters,completionFailure,configuredChatModel} from './llm.js';
import {reviewDraftIntent} from './agent-intent.js';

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

test('SA-model: configured chat model defaults to GPT-6 Luna and honors the environment',()=>{
 const original=process.env.OPENAI_CHAT_MODEL;
 try{
  delete process.env.OPENAI_CHAT_MODEL;
  assert.equal(configuredChatModel(),'gpt-6-luna');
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
