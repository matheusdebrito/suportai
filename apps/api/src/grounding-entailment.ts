import {chatModelParameters,configuredChatModel} from './llm.js';
import {evalCall} from './eval-spend-ledger.js';
import {PROMPTS} from './agent-prompts.js';
import {hasKnowledgeSecrets} from './credential-policy.js';
import type OpenAI from 'openai';
import type {AgentBudget} from './agent-budget.js';

/** Material units already accepted by the scope/citation reviewer, but not
 * textually identical to their references. Never use conversation memory as
 * evidence for this second, narrower decision. */
export type EntailmentUnit={unit:number;statement:string;quotes:readonly string[];sourceContext?:readonly {title:string;versionNumber:number;historical:boolean;documentId?:string;versionId?:string}[]};
// Compact, closed per-unit verdict: one value, no free-form reasoning or quoted secrets.
export const entailmentIssues=['unsupported','uncertain','value_mismatch','invented_condition','state_mismatch','undocumented_action','unsupported_scope','insufficient_reference','invented_order'] as const;
export type EntailmentIssue=typeof entailmentIssues[number];
type Decision='entailed'|EntailmentIssue;
export type EntailmentDiagnostic={unit:number;issue:EntailmentIssue};
export type EntailmentResult={status:'supported'|'unsupported'|'unavailable';attempted:boolean;rejectedUnits:number[];diagnostics?:EntailmentDiagnostic[];usageObserved:boolean};

/** Preserve case, negations, punctuation, internal whitespace and field
 * values. Only trim framing and a leading list marker. */
export function sameDocumentedStatement(statement:string,quote:string):boolean{
 const canonical=(s:string)=>s.trim().replace(/^(?:\d+[.)]|[-*+])\s+/,'');
 return canonical(statement)===canonical(quote);
}
/**
 * A statement composed only of documented sentences, in the same order they
 * appear in the cited quotes, is literal: every word and every step comes from
 * the authorized source. Literal identity is a stronger guarantee than a
 * semantic entailment judgment, so such a statement does not need the auditor.
 */
export function literalComposition(statement:string,quotes:readonly string[]):boolean{
 const canonical=(s:string)=>s.trim().replace(/^(?:\d+[.)]|[-*+])\s+/,'').replace(/\s+/g,' ');
 const source=canonical(quotes.join(' '));
 if(!source)return false;
 const sentences=statement.split(/(?<=[.!?])\s+/).map(canonical).filter(sentence=>sentence.length>=12);
 if(!sentences.length)return false;
 let cursor=0;
 for(const sentence of sentences){
  const index=source.indexOf(sentence,cursor);
  if(index<0)return false;
  cursor=index+sentence.length;
 }
 return true;
}
function validUnits(units:readonly EntailmentUnit[]):boolean{
 return units.length>0&&units.length<=20&&new Set(units.map(u=>u.unit)).size===units.length&&
  units.every(u=>Number.isInteger(u.unit)&&u.unit>=1&&u.unit<=20&&u.statement.trim().length>0&&u.statement.length<=3500&&
   u.quotes.length>=1&&u.quotes.length<=3&&u.quotes.every(q=>typeof q==='string'&&q.trim().length>=4&&q.length<=240)&&
   (u.sourceContext===undefined||(Array.isArray(u.sourceContext)&&u.sourceContext.length===u.quotes.length&&u.sourceContext.every(c=>c&&typeof c.title==='string'&&c.title.trim().length>0&&c.title.length<=500&&!hasKnowledgeSecrets(c.title)&&Number.isInteger(c.versionNumber)&&c.versionNumber>=1&&typeof c.historical==='boolean'))));
}
export function entailmentFormat(units:readonly EntailmentUnit[]){
 if(!validUnits(units))throw new Error('Invalid entailment units');
 const keys=units.map(u=>'u'+u.unit);
 return {type:'json_schema' as const,json_schema:{name:'grounding_entailment_v2',strict:true,schema:{
  type:'object',additionalProperties:false,required:keys,
  properties:Object.fromEntries(keys.map(key=>[key,{type:'string',enum:['entailed',...entailmentIssues]}]))
 }}};
}
export function parseEntailment(value:unknown,units:readonly EntailmentUnit[]):Decision[]|null{
 if(!validUnits(units)||!value||typeof value!=='object'||Array.isArray(value))return null;
 const object=value as Record<string,unknown>;
 if(Object.keys(object).length!==units.length)return null;
 const decisions:Decision[]=[];
 for(const u of units){
  const key='u'+u.unit;
  if(!Object.hasOwn(object,key)||!['entailed',...entailmentIssues].includes(object[key] as string))return null;
  decisions.push(object[key] as Decision);
 }
 return decisions;
}

/** A valid quotation is not entailment. This independent audit sees only
 * each nonliteral unit and its own previously validated quotations, not
 * the answer generator's reasoning, previous verdict or conversation. */
export async function reviewEntailment(provider:OpenAI,budget:AgentBudget,units:readonly EntailmentUnit[]):Promise<EntailmentResult>{
 let usageObserved=false;
 const unavailable=(attempted:boolean):EntailmentResult=>({status:'unavailable',attempted,rejectedUnits:[],usageObserved});
 if(!validUnits(units))return unavailable(false);
 const turn=budget.startModelTurn(true);
 if(!turn)return unavailable(false);
 const system=PROMPTS.entailment;
 const data=JSON.stringify(units.map(u=>({key:'u'+u.unit,statement:u.statement,quotes:u.quotes,...(u.sourceContext?{sourceContext:u.sourceContext}:{})})));
 try{
  const response=await provider.chat.completions.create({
   ...chatModelParameters(configuredChatModel(),Math.min(turn.maxTokens,500),0),response_format:entailmentFormat(units),
   messages:[{role:'system',content:system},{role:'user',content:data}]},
   {...evalCall({timeout:Math.min(turn.timeoutMs,10000),maxRetries:0,signal:AbortSignal.timeout(Math.min(turn.timeoutMs,10000)),evalOperation:'entailment_audit'})});
  const choice=response.choices[0];
  usageObserved=typeof response.usage?.prompt_tokens==='number'&&typeof response.usage?.completion_tokens==='number';
  budget.recordModelUsage(response.usage,system.length+data.length,choice?.message?.content?.length??0);
  if(choice?.message?.refusal||choice?.finish_reason==='length'||choice?.finish_reason==='content_filter')return unavailable(true);
  let raw:unknown;
  try{raw=JSON.parse(choice?.message?.content??'');}catch{return unavailable(true);}
  const decisions=parseEntailment(raw,units);
  if(!decisions)return unavailable(true);
  const diagnostics:EntailmentDiagnostic[]=decisions.flatMap((issue,i)=>issue==='entailed'?[]:[{unit:units[i].unit,issue}]);
  const rejectedUnits=diagnostics.map(d=>d.unit);
  return {status:rejectedUnits.length?'unsupported':'supported',attempted:true,rejectedUnits,...(diagnostics.length?{diagnostics}:{}),usageObserved};
 }catch{return unavailable(true);}
}
