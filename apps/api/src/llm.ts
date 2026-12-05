import OpenAI from 'openai';
import {externalAIApproved} from './llm-policy.js';
import {withEvalSpendGuard} from './eval-spend-ledger.js';

// Knowledge excerpts and user questions can contain internal information.
// Configuring a key alone must not authorize external data transfer.
const apiKey=process.env.OPENAI_API_KEY;
// Real evaluations enable the cumulative spend guard; production does not, so
// the client keeps its current behavior. When enabled, every physical request
// reserves its conservative maximum cost before reaching the provider.
const baseClient=externalAIApproved(apiKey,process.env.ALLOW_EXTERNAL_AI_DATA_PROCESSING)
 ? new OpenAI({apiKey,timeout:20_000,maxRetries:1}) : null;
export const client=baseClient?withEvalSpendGuard(baseClient):null;

export type EmbeddingOutcome=
 {status:'available';vector:number[]}|
 {status:'disabled'}|
 {status:'failed';reason:'provider_error'|'invalid_response'};

// GPT-6 Luna accepts function calling on Chat Completions only with reasoning
// disabled; the same setting keeps the existing deterministic temperatures.
// Keep the legacy contract for gpt-4.1-mini so an environment rollback still
// works without a code revert.
export const DEFAULT_CHAT_MODEL='gpt-6-luna';
export function configuredChatModel(){return process.env.OPENAI_CHAT_MODEL||DEFAULT_CHAT_MODEL;}
type ChatCreateParams=OpenAI.Chat.Completions.ChatCompletionCreateParams;
// The pinned SDK predates the `none` effort accepted by GPT-6. Keep the cast
// local until a dependency review authorizes a wider SDK upgrade.
const GPT6_REASONING_NONE='none' as unknown as ChatCreateParams['reasoning_effort'];
export type ChatModelParameters=Pick<ChatCreateParams,
 'model'|'temperature'|'max_tokens'|'max_completion_tokens'|'reasoning_effort'>;
export function chatModelParameters(model:string,maxOutputTokens:number,
 temperature?:number):ChatModelParameters{
 const gpt6=/^gpt-6(?:[.-]|$)/.test(model);
 return {
  model,
  ...(gpt6
   ? {reasoning_effort:GPT6_REASONING_NONE,max_completion_tokens:maxOutputTokens}
   : {max_tokens:maxOutputTokens}),
  ...(temperature===undefined?{}:{temperature})
 };
}
export type CompletionFailure='model_interrupted'|'model_refusal'|'empty_response';
/** Guard for non-tool JSON/review calls: a successful HTTP status is not a
 * valid answer when the model returned no content or stopped on its limit. */
export function completionFailure(choice:{finish_reason?:string|null;
 message?:{content?:string|null;refusal?:unknown}}|undefined):CompletionFailure|null{
 if(!choice)return 'empty_response';
 if(choice.finish_reason==='length'||choice.finish_reason==='content_filter')return 'model_interrupted';
 if(choice.message?.refusal)return 'model_refusal';
 if(!String(choice.message?.content??'').trim())return 'empty_response';
 return null;
}

// The PostgreSQL column is vector(1536); the provider request below pins the
// same dimension. A different model must not silently reuse this index.
export const EMBEDDING_DIMENSIONS=1536;
export const DEFAULT_EMBEDDING_MODEL='text-embedding-3-small';
export function configuredEmbeddingModel(){return process.env.OPENAI_EMBED_MODEL||DEFAULT_EMBEDDING_MODEL;}

/** A valid vector has the same dimensions as the existing PostgreSQL index.
 * Never treat malformed provider data as an available semantic index. */
export function validEmbedding(value:unknown):value is number[]{
 return Array.isArray(value)&&value.length===EMBEDDING_DIMENSIONS&&value.every(n=>typeof n==='number'&&Number.isFinite(n))&&value.some(n=>n!==0);
}
export async function embedTextOutcome(text:string,provider:Pick<OpenAI,'embeddings'>|null=client):Promise<EmbeddingOutcome>{
 if(!provider)return {status:'disabled'};
 try{
  const r=await provider.embeddings.create({model:configuredEmbeddingModel(),input:text,dimensions:EMBEDDING_DIMENSIONS});
  const vector=r.data?.[0]?.embedding;
  return validEmbedding(vector)?{status:'available',vector}:{status:'failed',reason:'invalid_response'};
 }catch{
  return {status:'failed',reason:'provider_error'};
 }
}
// Preserve the array/null contract used by existing evaluation and similarity
// consumers; a provider failure remains an exception, never a disabled mode.
export async function embedText(text:string):Promise<number[]|null>{
 const result=await embedTextOutcome(text);
 if(result.status==='failed')throw new Error('Embedding unavailable: '+result.reason);
 return result.status==='available'?result.vector:null;
}
export function isModelConfigured(){return Boolean(client);}
