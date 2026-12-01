import type {PreparedIngestion} from './ingestion-strategy.js';
import {hasKnowledgeSecrets} from './credential-policy.js';
import {embedTextOutcome,type EmbeddingOutcome} from './llm.js';

export type IndexEmbeddingSummary={mode:'disabled'|'complete'|'partial'|'failed';totalChunks:number;embeddedChunks:number;disabledChunks:number;failedChunks:number;missingChunks:number};

/** A lexical index remains usable when vectors are missing. Keep the reason
 * separate from READY (which describes successful text/chunk persistence).
 * Abort without publishing anything if the worker lost its lease. */
export async function collectIndexEmbeddings(parts:readonly string[],renew:()=>Promise<boolean>,
 embed:(text:string)=>Promise<EmbeddingOutcome>=embedTextOutcome):Promise<{vectors:(number[]|null)[];summary:IndexEmbeddingSummary}|null>{
 const vectors:(number[]|null)[]=[];
 let embeddedChunks=0,disabledChunks=0,failedChunks=0;
 for(const part of parts){
  if(!await renew())return null;
  const result=await embed(part);
  if(result.status==='available'){vectors.push(result.vector);embeddedChunks++;}
  else{vectors.push(null);if(result.status==='disabled')disabledChunks++;else failedChunks++;}
 }
 const totalChunks=parts.length;
 const mode=embeddedChunks===totalChunks?'complete':disabledChunks===totalChunks?'disabled':embeddedChunks>0?'partial':'failed';
 return {vectors,summary:{mode,totalChunks,embeddedChunks,disabledChunks,failedChunks,missingChunks:totalChunks-embeddedChunks}};
}

/** Keep the evidence strings separate from the provider inputs. Do not
 * persist candidate vectors into a legacy index: the worker selects only the
 * active baseline, and future activation requires a stored identity. */
export async function collectPreparedIndexEmbeddings(prepared:PreparedIngestion,renew:()=>Promise<boolean>,
 embed:(text:string)=>Promise<EmbeddingOutcome>=embedTextOutcome){
 const inputs=prepared.chunks.map(chunk=>chunk.embeddingInput);
 if(inputs.some(input=>hasKnowledgeSecrets(input)))throw new Error('Possível credencial detectada; revisão necessária');
 return collectIndexEmbeddings(inputs,renew,embed);
}
