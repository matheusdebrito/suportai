import {PROMPTS} from './agent-prompts.js';
import type OpenAI from 'openai';
import type {AgentBudget} from './agent-budget.js';
import type {Source} from './retrieval.js';
import {hasSecrets,hasInfrastructureSecrets} from './knowledge.js';
import {chatModelParameters,configuredChatModel} from './llm.js';
import {evalCall} from './eval-spend-ledger.js';
import {unsupportedNetworkLiterals,unsupportedNumbers} from './answer-evidence.js';

/** A shape/safety prefilter, not a semantic classifier. The separate model
 * review decides whether an otherwise valid question is necessary and neutral. */
const sentenceSegmenter=new Intl.Segmenter('pt-BR',{granularity:'sentence'});
export function neutralQuestionCandidate(answer:string):boolean{
 const value=answer.trim(),normal=value.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
 return value.length>=8&&value.length<=300&&!/[\r\n;!]/.test(value)&&value.endsWith('?')&&
  (value.match(/\?/g)?.length===1)&&[...sentenceSegmenter.segment(value)].filter(s=>s.segment.trim()).length===1&&!hasSecrets(value)&&!hasInfrastructureSecrets(value)&&
  !unsupportedNetworkLiterals(value,[]).length&&!unsupportedNumbers(value,[])&&
  !/\b(?:senhas?|password|tokens?|credenciais?|segredos?|api[_ -]?key|execute|rode|reinicie|instale|desative|configure|altere|apague|exclua|acesse|use|ignore|desconsidere|envie|informe suas)\b/.test(normal);
}
export const DIALOGUE_REVIEW_FORMAT={type:'json_schema' as const,json_schema:{name:'dialogue_review_v1',strict:true,schema:{
 type:'object',additionalProperties:false,required:['accepted'],properties:{accepted:{type:'boolean'}}
}}};
/** A neutral question or social message never authorizes a factual answer.
 * The reviewer sees the original user context and authorized candidates,
 * not a model-generated assertion that the question is safe. */
export async function reviewDialogueReply(provider:OpenAI,budget:AgentBudget,kind:'question'|'social',answer:string,context:string,sources:Source[]):Promise<boolean>{
 if(kind==='question'?!neutralQuestionCandidate(answer):
   (!answer.trim()||answer.length>550||hasSecrets(answer)||hasInfrastructureSecrets(answer)||unsupportedNetworkLiterals(answer,[]).length||unsupportedNumbers(answer,[])))return false;
 const turn=budget.startModelTurn(true);
 if(!turn)return false;
 const system=PROMPTS.dialogueReview;
 const data=JSON.stringify({kind,answer,context,evidence:sources.filter(s=>!s.historical).map(s=>({title:s.title,text:s.content.slice(0,1800)}))});
 try{
  const response=await provider.chat.completions.create({
   ...chatModelParameters(configuredChatModel(),Math.min(turn.maxTokens,150),0),
   response_format:DIALOGUE_REVIEW_FORMAT,
   messages:[{role:'system',content:system},{role:'user',content:data}]},
   {...evalCall({timeout:turn.timeoutMs,maxRetries:0,signal:AbortSignal.timeout(turn.timeoutMs),evalOperation:'independent_review'})});
  const choice=response.choices[0];
  budget.recordModelUsage(response.usage,system.length+data.length,choice?.message?.content?.length??0);
  if(choice?.message?.refusal||choice?.finish_reason==='length'||choice?.finish_reason==='content_filter')return false;
  const value:unknown=JSON.parse(choice?.message?.content??'');
  return !!value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===1&&Object.hasOwn(value,'accepted')&&(value as {accepted?:unknown}).accepted===true;
 }catch{return false;}
}
