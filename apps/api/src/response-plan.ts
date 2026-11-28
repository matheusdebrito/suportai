import type OpenAI from 'openai';
import type {Source} from './retrieval.js';
import {indexEvidenceSpans,type GroundingClaim,type GroundingReviewIssue,reviewIssues} from './grounding-contract.js';
import {hasInfrastructureSecrets,hasSecrets} from './knowledge.js';
import {neutralQuestionCandidate} from './dialogue-review.js';
import {safeProgressQuestion} from './support-dialogue.js';
import {parseAccessNote} from './grounding-fallback.js';
import {parseProgressProposal,progressProposalSchema,type ProgressProposal} from './investigation-progress.js';

const kinds=['current','historical','comparison','question'] as const;
type UnitKind=typeof kinds[number];
export type PlannedUnit={kind:UnitKind;text:string;refs:string[]};
export type ResponsePlan={operation:string;coverage:'sufficient'|'partial';units:PlannedUnit[];progress:ProgressProposal|null};
type Passage={source:Source;text:string};
type Entry={id:string;passage:number;quote:string};
export type EvidenceSnapshot={
 passages:Passage[];
 entries:Map<string,Entry>;
 catalog:{documentId:string;versionId:string;versionNumber:number;title:string;ordinal:number;historical:boolean;completeDocument:boolean;accessOnly:boolean;spans:{id:string;text:string}[]}[];
};

/** Turn-local IDs never refer to another passage. Evicted passages are no
 * longer resolvable. The complete authorized candidate pool stays visible. */
export class TurnEvidenceIndex{
 private sequence=0;
 private identities=new Map<string,{prefix:string;text:string}>();
 snapshot(sources:readonly Source[]):EvidenceSnapshot{
  const passages=sources.map(source=>{
   const note=parseAccessNote(source.content);
   return {source:note?{...source,completeDocument:false}:source,text:note?note.quote??'':source.content.slice(0,source.completeDocument?10000:1800)};
  });
  const entries=new Map<string,Entry>();
  const catalog=passages.map(({source,text},index)=>{
   const key=JSON.stringify([source.documentId,source.versionId,source.ordinal,source.historical===true]);
   let identity=this.identities.get(key);
   if(!identity||identity.text!==text){
    identity={prefix:'e'+(++this.sequence),text};
    this.identities.set(key,identity);
   }
   const spans=indexEvidenceSpans([{text}]).map(span=>{
    const id=identity!.prefix+span.id.slice(2);
    entries.set(id,{id,passage:index+1,quote:span.quote});
    return {id,text:span.quote};
   });
   return {documentId:source.documentId,versionId:source.versionId,versionNumber:source.versionNumber,title:source.title,
    ordinal:source.ordinal,historical:source.historical===true,completeDocument:source.completeDocument===true,accessOnly:!!parseAccessNote(source.content),spans};
  });
  return {passages,entries,catalog};
 }
}
const exact=(value:unknown,keys:readonly string[]):value is Record<string,unknown>=>
 !!value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===keys.length&&keys.every(k=>Object.hasOwn(value,k));
const clean=(value:unknown,max:number):value is string=>typeof value==='string'&&!!value.trim()&&value===value.trim()&&value.length<=max&&!hasInfrastructureSecrets(value);
export const composeGroundedAnswerTool={
 type:'function',function:{name:'compose_grounded_answer',strict:true,
 description:'Conclua a consulta técnica numa proposta fundamentada. Escolha evidências aplicáveis, delimite a operação, planeje e redija em linguagem natural. Não copie documentos como estratégia de resposta. Use somente IDs do catálogo autorizado atual. Inclua todos os spans necessários, inclusive condições, escopo e valores. Não repita etapas concluídas. Se faltar conhecimento, pesquise, abra documentos ou esclareça antes de concluir. A proposta requer revisão independente.',
 parameters:{type:'object',additionalProperties:false,required:['operation','coverage','units','progress'],properties:{
  progress:progressProposalSchema,
  operation:{type:'string',description:'Operação específica realmente solicitada e documentada; não amplie para todo um sistema. A revisão decide se atende ao pedido.'},
  coverage:{type:'string',enum:['sufficient','partial'],description:'Suficiente para o objetivo atual ou parte confirmada de um pedido maior. Brevidade da fonte não significa insuficiência.'},
  units:{type:'array',items:{type:'object',additionalProperties:false,required:['kind','text','refs'],properties:{
   kind:{type:'string',enum:[...kinds],description:'current para orientação vigente; historical/comparison para histórico explícito; question para pergunta neutra de progresso.'},
   text:{type:'string',description:'Uma unidade semântica em uma linha, escrita para o usuário. Frases naturais, passos ou parágrafos curtos. Sem números de citação ou oferta genérica de ajuda.'},
   refs:{type:'array',items:{type:'string'},description:'Um a três IDs de spans que sustentam a unidade factual inteira; vazio somente para pergunta neutra.'}
  }}}
 }}
 }
} satisfies OpenAI.Chat.Completions.ChatCompletionTool;
export type ResolvedResponsePlan={plan:ResponsePlan;answer:string;units:{text:string;end:number}[];claims:GroundingClaim[];versionIds:string[]};
export function resolveResponsePlan(raw:unknown,snapshot:EvidenceSnapshot):ResolvedResponsePlan|null{
 if(!exact(raw,['operation','coverage','units','progress'])||!clean(raw.operation,200)||hasSecrets(raw.operation)||
    !['sufficient','partial'].includes(raw.coverage as string)||!Array.isArray(raw.units)||raw.units.length<1||raw.units.length>20)return null;
 const progress=parseProgressProposal(raw.progress);
 if(progress===undefined)return null;
 const units:PlannedUnit[]=[],claims:GroundingClaim[]=[],offsets:ResolvedResponsePlan['units']=[];
 const versions=new Set<string>();let answer='',questions=0,facts=0;
 for(const [i,item] of raw.units.entries()){
  if(!exact(item,['kind','text','refs'])||!kinds.includes(item.kind as UnitKind)||!clean(item.text,700)||
     /[\r\n]/.test(item.text)||/\[\s*\d+(?:\s*[,;]\s*\d+)*\s*\]/.test(item.text)||
     !Array.isArray(item.refs)||item.refs.length>3||new Set(item.refs).size!==item.refs.length)return null;
  const kind=item.kind as UnitKind,refs:GroundingClaim['refs']=[];
  if(kind==='question'){
   if(item.refs.length||++questions>1||i!==raw.units.length-1||(!neutralQuestionCandidate(item.text)&&!safeProgressQuestion(item.text)))return null;
  }else{
   if(!item.refs.length)return null;
   facts++;
   for(const id of item.refs){
    if(typeof id!=='string')return null;
    const span=snapshot.entries.get(id);
    const source=span&&snapshot.passages[span.passage-1]?.source;
    if(!span||!source)return null;
    if(!source.historical)versions.add(source.versionId);
    refs.push({evidence:span.passage,quote:span.quote});
   }
  }
  const unit={kind,text:item.text,refs:item.refs as string[]};
  units.push(unit);claims.push({unit:i+1,kind,refs});
  answer+=(i?'\n':'')+unit.text;offsets.push({text:unit.text,end:answer.length});
 }
 if(!facts||answer.length>3500||versions.size>4)return null;
 return {plan:{operation:raw.operation,coverage:raw.coverage as ResponsePlan['coverage'],units,progress},answer,units:offsets,claims,versionIds:[...versions]};
}

const verdicts=['supported','unsupported','uncertain','conflict'] as const;
const coverage=['complete','partial','not_applicable'] as const;
export type PlannedReview={verdict:typeof verdicts[number];issue:GroundingReviewIssue;coverage:typeof coverage[number]};
export const PLANNED_REVIEW_FORMAT={type:'json_schema' as const,json_schema:{name:'planned_grounding_review_v1',strict:true,schema:{
 type:'object',additionalProperties:false,required:['verdict','issue','coverage'],properties:{
  verdict:{type:'string',enum:[...verdicts]},issue:{type:'string',enum:[...reviewIssues]},coverage:{type:'string',enum:[...coverage]}
 }
}}};
export function parsePlannedReview(raw:unknown):PlannedReview|null{
 if(!exact(raw,['verdict','issue','coverage'])||!verdicts.includes(raw.verdict as PlannedReview['verdict'])||
    !reviewIssues.includes(raw.issue as GroundingReviewIssue)||!coverage.includes(raw.coverage as PlannedReview['coverage']))return null;
 const result=raw as PlannedReview;
 if(result.verdict==='supported'){
  if(result.coverage==='partial'?result.issue!=='missing_coverage':result.issue!=='none')return null;
 }else if(result.issue==='none'||result.coverage!=='not_applicable')return null;
 return result;
}
export const PLANNING_POLICY='Ao concluir orientação técnica use compose_grounded_answer em chamada isolada. O catálogo atual tem IDs estáveis; escolha as evidências e redija na mesma proposta. Referencie todos os spans que sustentam cada unidade inteira. Não é necessário chamar select_knowledge antes de compor: a seleção decorre das evidências escolhidas. Use leitura integral ou seleção intermediária quando precisar examinar documentos. Explique, organize e adapte ao objetivo. Em pedidos amplos identifique a operação específica encontrada e preserve seu escopo, sem prometer configurar todo o sistema. Todos os passos referem-se à operação pertinente. Em atendimento guiado apresente só a próxima ação útil com condições indispensáveis e pergunta concreta de progresso, não oferta genérica. Responda diretamente ao dado pontual. Use progress.previousResult apenas quando a mensagem atual realmente responder à pergunta pendente, com trecho literal e resultado relatado; progress.next relaciona uma única orientação e a pergunta que aguarda seu resultado. Nunca marque como realizada uma ação apenas sugerida. Fichas accessOnly contêm somente endereço e não instruem a operação; podem sustentar resposta parcial com limites, nunca credenciais. Se a tentativa falhar, reformule com evidências ou esclareça a dúvida indispensável.';
