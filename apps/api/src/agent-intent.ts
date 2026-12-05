import {chatModelParameters,completionFailure,configuredChatModel} from './llm.js';
import {evalCall} from './eval-spend-ledger.js';
import {PROMPTS} from './agent-prompts.js';
import type OpenAI from 'openai';
import type {HistoryMessage} from './conversation-memory.js';

export type IntentDecision={allowed:boolean;verified:boolean};
/**
 * Independent semantic review of the *user's* instruction only.
 * No retrieved RAG document or tool output is exposed to this check.
 * It is not authorization: DB permissions and human confirmation still apply.
 */
export async function reviewDraftIntent(
 provider:OpenAI,message:string,history:HistoryMessage[],
 timeoutMs:number
):Promise<IntentDecision>{
 try{
  const completion=await provider.chat.completions.create({
   ...chatModelParameters(configuredChatModel(),150,0),
   response_format:{type:'json_object'},
   messages:[
    {role:'system',content:PROMPTS.editorialIntent},
    ...history.slice(-3).map(m=>({role:m.role,content:m.content.slice(0,1000)})),
    {role:'user',content:message.slice(0,4000)}
   ]
  },{...evalCall({timeout:timeoutMs,maxRetries:0,signal:AbortSignal.timeout(timeoutMs),evalOperation:'classification'})});
  if(completionFailure(completion.choices[0]))return {allowed:false,verified:false};
  const parsed=JSON.parse(completion.choices[0]?.message?.content??'') as {requested?:unknown};
  return {allowed:parsed.requested===true,verified:true};
 }catch{
  return {allowed:false,verified:false};
 }
}
