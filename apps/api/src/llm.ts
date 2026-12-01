import OpenAI from 'openai';
import {externalAIApproved} from './llm-policy.js';

// Knowledge excerpts and user questions can contain internal information.
// Configuring a key alone must not authorize external data transfer.
const apiKey=process.env.OPENAI_API_KEY;
export const client=externalAIApproved(apiKey,process.env.ALLOW_EXTERNAL_AI_DATA_PROCESSING)
 ? new OpenAI({apiKey,timeout:20_000,maxRetries:1}) : null;

export type EmbeddingOutcome=
 {status:'available';vector:number[]}|
 {status:'disabled'}|
 {status:'failed';reason:'provider_error'|'invalid_response'};

/** A valid vector has the same dimensions as the existing PostgreSQL index.
 * Never treat malformed provider data as an available semantic index. */
export function validEmbedding(value:unknown):value is number[]{
 return Array.isArray(value)&&value.length===1536&&value.every(n=>typeof n==='number'&&Number.isFinite(n))&&value.some(n=>n!==0);
}
export async function embedTextOutcome(text:string,provider:Pick<OpenAI,'embeddings'>|null=client):Promise<EmbeddingOutcome>{
 if(!provider)return {status:'disabled'};
 try{
  const r=await provider.embeddings.create({model:process.env.OPENAI_EMBED_MODEL||'text-embedding-3-small',input:text,dimensions:1536});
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
