import {hasKnowledgeSecrets,parseAccessNote} from './credential-policy.js';
import {validDocumentId} from './agent-knowledge-tools.js';
import type {EvidenceSnapshot,ResolvedResponsePlan} from './response-plan.js';

const outcomes=['reported_success','reported_failure','reported_unknown'] as const;
type Outcome=typeof outcomes[number];
type Step={operation:string;instruction:string;question:string;versionIds:string[]};
export type InvestigationProgress={pending:Step|null;reports:{step:Step;outcome:Outcome;quote:string}[]};
export type ProgressProposal={previousResult:{outcome:Outcome;quote:string}|null};
const exact=(v:unknown,keys:readonly string[]):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v)&&
 Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
// Do not store proposed/observed credentials in long-lived step state.
const credentialWords=/\b(?:senhas?|password|tokens?|segredos?|secrets?|credencia(?:l|is)|api[_ -]?key|login)\b/i;
function safe(value:unknown,max:number):value is string{
 return typeof value==='string'&&value.length<=max&&!!value.trim()&&!hasKnowledgeSecrets(value)&&
  !credentialWords.test(value)&&!/(?:^|\n)\s*%PDF-/.test(value);
}
function validStep(value:unknown):value is Step{
 return exact(value,['operation','instruction','question','versionIds'])&&safe(value.operation,200)&&safe(value.instruction,400)&&
  safe(value.question,300)&&Array.isArray(value.versionIds)&&value.versionIds.length>=1&&value.versionIds.length<=3&&
  value.versionIds.every(validDocumentId)&&new Set(value.versionIds).size===value.versionIds.length;
}
export function validInvestigationProgress(value:unknown):value is InvestigationProgress{
 return exact(value,['pending','reports'])&&(value.pending===null||validStep(value.pending))&&Array.isArray(value.reports)&&value.reports.length<=4&&
  value.reports.every(r=>exact(r,['step','outcome','quote'])&&validStep(r.step)&&outcomes.includes(r.outcome as Outcome)&&safe(r.quote,160));
}
export function progressSourceVersions(progress:InvestigationProgress):string[]{
 return [...new Set([...(progress.pending?.versionIds??[]),...progress.reports.flatMap(r=>r.step.versionIds)])];
}
export const progressProposalSchema={anyOf:[{type:'null'},{type:'object',additionalProperties:false,required:['previousResult'],properties:{
 previousResult:{anyOf:[{type:'null'},{type:'object',additionalProperties:false,required:['outcome','quote'],properties:{
  outcome:{type:'string',enum:[...outcomes]},quote:{type:'string',description:'Trecho literal da mensagem atual que relata o resultado da pergunta pendente elegível. Se não houver pergunta pendente elegível ou relato, use null. Nunca invente um relato.'}
 }}]}
}}]};
export function parseProgressProposal(value:unknown):ProgressProposal|null|undefined{
 if(value===null)return null;
 if(!exact(value,['previousResult']))return undefined;
 const previous=value.previousResult;
 if(previous!==null&&(!exact(previous,['outcome','quote'])||!outcomes.includes(previous.outcome as Outcome)||!safe(previous.quote,160)))return undefined;
 return value as ProgressProposal;
}

/** Match the exact last delivered question; not a lexical guess about intent. */
export function pendingMatchesReply(progress:InvestigationProgress|undefined,reply:string|undefined):boolean{
 if(!progress?.pending||!reply||!validInvestigationProgress(progress))return false;
 const lines=reply.trimEnd().split('\n').filter(line=>line.trim());
 while(lines.at(-1)==='A orientação se limita à parte documentada do pedido.'||
       lines.at(-1)==='Parte da consulta ficou indisponível. A resposta se limita às fontes verificadas.')lines.pop();
 return lines.at(-1)?.trim()===progress.pending.question;
}

/** Only derive a snapshot from an independently approved proposal. Structural
 * validation is repeated before the review. The model judges what the user
 * meant; the server proves origin of the report and step/evidence references. */
export function proposedProgress(resolved:ResolvedResponsePlan,snapshot:EvidenceSnapshot,message:string,previous?:InvestigationProgress):
 {valid:boolean;state?:InvestigationProgress}{
 const proposal=resolved.plan.progress;
 if(previous&&!validInvestigationProgress(previous))return {valid:false};
 let pending:Step|null=null;
 let reports=[...(previous?.reports??[])];
 if(proposal?.previousResult){
  if(!previous?.pending||!message.includes(proposal.previousResult.quote)||!safe(proposal.previousResult.quote,160))return {valid:false};
  reports=[...reports,{step:previous.pending,outcome:proposal.previousResult.outcome,quote:proposal.previousResult.quote}].slice(-4);
 }
 // A final progress question binds to the immediately preceding factual unit.
 // The independent reviewer must approve the association and reported outcome.
 const question=resolved.plan.units.at(-1),instruction=resolved.plan.units.at(-2);
 if(question?.kind==='question'&&instruction?.kind==='current'){
  const versionIds=[...new Set(instruction.refs.map(id=>{
   const span=snapshot.entries.get(id);const source=span&&snapshot.passages[span.passage-1]?.source;
   return source&&!source.historical&&!parseAccessNote(source.content)?source.versionId:null;
  }))];
  if(versionIds.length&&versionIds.every(validDocumentId)){
   const step={operation:resolved.plan.operation,instruction:instruction.text,question:question.text,versionIds:versionIds as string[]};
   if(validStep(step))pending=step;
  }
 }
 if(!previous&&!pending&&!reports.length)return {valid:true};
 const state={pending,reports};
 return validInvestigationProgress(state)?{valid:true,state}:{valid:false};
}
