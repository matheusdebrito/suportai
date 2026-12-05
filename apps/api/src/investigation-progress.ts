import {hasKnowledgeSecrets,parseAccessNote} from './credential-policy.js';
import {validDocumentId} from './agent-knowledge-tools.js';
import type {EvidenceSnapshot,ResolvedResponsePlan} from './response-plan.js';

const outcomes=['reported_success','reported_failure','reported_unknown'] as const;
type Outcome=typeof outcomes[number];
type Step={operation:string;instruction:string;question:string;versionIds:string[]};
export type InvestigationProgress={pending:Step|null;reports:{step:Step;outcome:Outcome;quote:string}[]};
type NextStep={instructionUnits:number[];questionUnit:number};
export type ProgressProposal={previousResult:{outcome:Outcome;quote:string}|null;next:NextStep|null};
// This narrow protocol recognizes short replies to an already delivered
// pending question; it cannot choose an investigation or prove execution.
// Bare yes/no and state descriptions require the meaning of that question.
const explicitSuccess=new Set(['consegui','deu certo','funcionou','já fiz','ja fiz']);
const explicitFailure=new Set(['não consegui','nao consegui','não funcionou','nao funcionou','falhou','deu errado','não deu','nao deu']);
const contextDependentReply=new Set(['sim','não','nao','ainda não','ainda nao','está aberto','esta aberto','está fechada','esta fechada']);
function normalizedShortReply(message:string):string{
 return message.normalize('NFKC').trim().toLowerCase().replace(/[.!]+$/,'');
}
export function explicitProgressOutcome(message:string):'reported_success'|'reported_failure'|null{
 const value=normalizedShortReply(message);
 return explicitSuccess.has(value)?'reported_success':explicitFailure.has(value)?'reported_failure':null;
}
export function isShortProgressReply(message:string):boolean{
 return explicitProgressOutcome(message)!==null||contextDependentReply.has(normalizedShortReply(message));
}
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
export const progressProposalSchema={anyOf:[{type:'null'},{type:'object',additionalProperties:false,required:['previousResult','next'],properties:{
 next:{anyOf:[{type:'null'},{type:'object',additionalProperties:false,required:['instructionUnits','questionUnit'],properties:{
  instructionUnits:{type:'array',minItems:1,maxItems:3,items:{type:'integer',minimum:1,maximum:20},description:'Índices 1-based das unidades atuais, em ordem, que compõem uma única ação útil e suas condições inseparáveis. Não inclua etapas futuras.'},
  questionUnit:{type:'integer',minimum:1,maximum:20,description:'Índice 1-based da pergunta final que verifica o resultado da ação indicada.'}
 }}]},
 previousResult:{anyOf:[{type:'null'},{type:'object',additionalProperties:false,required:['outcome','quote'],properties:{
  outcome:{type:'string',enum:[...outcomes]},quote:{type:'string',description:'Trecho literal da mensagem atual que relata o resultado da pergunta pendente elegível. Se não houver pergunta pendente elegível ou relato, use null. Nunca invente um relato.'}
 }}]}
}}]};
export function parseProgressProposal(value:unknown):ProgressProposal|null|undefined{
 if(value===null)return null;
 if(!exact(value,['previousResult','next']))return undefined;
 const previous=value.previousResult;
 if(previous!==null&&(!exact(previous,['outcome','quote'])||!outcomes.includes(previous.outcome as Outcome)||!safe(previous.quote,160)))return undefined;
 const next=value.next;
 if(next!==null&&(!exact(next,['instructionUnits','questionUnit'])||!Array.isArray(next.instructionUnits)||
    next.instructionUnits.length<1||next.instructionUnits.length>3||
    !next.instructionUnits.every((i,index,all)=>Number.isInteger(i)&&i>=1&&i<=20&&(index===0||i>all[index-1]))||
    typeof next.questionUnit!=='number'||!Number.isInteger(next.questionUnit)||next.questionUnit<1||next.questionUnit>20||
    next.instructionUnits.some(i=>i>=Number(next.questionUnit))))return undefined;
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
 // A question is not evidence that the preceding action was the one asked
 // about. Require explicit, bounded links to the approved current units.
 const next=proposal?.next;
 if(next){
  const question=resolved.plan.units[next.questionUnit-1];
  const instructions=next.instructionUnits.map(index=>resolved.plan.units[index-1]);
  if(next.questionUnit!==resolved.plan.units.length||question?.kind!=='question'||
     instructions.some(unit=>!unit||!['current','instruction'].includes(unit.kind)))return {valid:false};
  const versionIds=[...new Set(instructions.flatMap(instruction=>instruction.refs.map(id=>{
   const span=snapshot.entries.get(id);const source=span&&snapshot.passages[span.passage-1]?.source;
   return source&&!source.historical&&!parseAccessNote(source.content)?source.versionId:null;
  })))];
  if(!versionIds.length||!versionIds.every(validDocumentId))return {valid:false};
  const step={operation:resolved.plan.operation,instruction:instructions.map(unit=>unit.text).join(' '),question:question.text,versionIds:versionIds as string[]};
  if(!validStep(step))return {valid:false};
  pending=step;
 } else if(!proposal?.previousResult&&previous?.pending&&!pending){
  // A plan that does not address progress must not erase the pending step: the
  // user may still report the question that was already delivered.
  pending=previous.pending;
 }
 if(!previous&&!pending&&!reports.length)return {valid:true};
 const state={pending,reports};
 return validInvestigationProgress(state)?{valid:true,state}:{valid:false};
}


/** Quarantine each invalid relation separately before independent review.
 * A structurally valid user report is not an approval; the reviewer must
 * still judge the literal report and its pending-step association. */
export function prepareProgressForReview(resolved:ResolvedResponsePlan,snapshot:EvidenceSnapshot,message:string,previous?:InvestigationProgress){
 const initial=proposedProgress(resolved,snapshot,message,previous);
 if(initial.valid)return {resolved,progress:initial,discarded:false};
 const proposal=resolved.plan.progress;
 if(!proposal)return {resolved,progress:initial,discarded:true};
 const withProgress=(progress:ProgressProposal|null):ResolvedResponsePlan=>({...resolved,plan:{...resolved.plan,progress}});
 const previousResult=proposal.previousResult&&proposedProgress(withProgress({previousResult:proposal.previousResult,next:null}),snapshot,message,previous).valid?proposal.previousResult:null;
 const next=proposal.next&&proposedProgress(withProgress({previousResult:null,next:proposal.next}),snapshot,message,previous).valid?proposal.next:null;
 const repaired=withProgress(previousResult||next?{previousResult,next}:null);
 return {resolved:repaired,progress:proposedProgress(repaired,snapshot,message,previous),discarded:true};
}
