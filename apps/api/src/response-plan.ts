import {PROMPTS} from './agent-prompts.js';
import type OpenAI from 'openai';
import type {Source} from './retrieval.js';
import {indexEvidenceSpans,type GroundingClaim} from './grounding-contract.js';
import {completeStructuredNotation,type StructuredNotation} from './structured-evidence.js';
import {hasKnowledgeSecrets,projectKnowledgeContent} from './credential-policy.js';
import {neutralQuestionCandidate} from './dialogue-review.js';
import {safeProgressQuestion} from './support-dialogue.js';
import {parseAccessNote} from './grounding-fallback.js';
import {parseProgressProposal,progressProposalSchema,type ProgressProposal} from './investigation-progress.js';

export const MAX_PLAN_REFS_PER_UNIT=3;
const MAX_PLAN_UNITS=20;
const kinds=['current','instruction','historical','comparison','question','documented_value','configuration_value'] as const;
type UnitKind=typeof kinds[number];
export type PlannedUnit={kind:UnitKind;text:string;refs:string[];condition?:boolean};
export type ResponsePlan={operation:string;coverage:'sufficient'|'partial';units:PlannedUnit[];progress:ProgressProposal|null};
type Passage={source:Source;text:string};
type Entry={id:string;passage:number;quote:string};
/** Resolve an exact current document version, never a chunk or another version. */
export function fullDocumentPassage(snapshot:EvidenceSnapshot,documentId:string,versionId:string):
{index:number;passage:EvidenceSnapshot['passages'][number]}|null{
 const index=snapshot.passages.findIndex(passage=>passage.source.documentId===documentId&&passage.source.versionId===versionId&&
  passage.source.completeDocument===true&&passage.source.ordinal===-1&&!passage.source.historical&&
  passage.text===passage.source.content&&!parseAccessNote(passage.source.content));
 return index<0?null:{index,passage:snapshot.passages[index]};
}
export type EvidenceSnapshot={
 passages:Passage[];
 entries:Map<string,Entry>;
 issuedIds?:ReadonlySet<string>;
 catalog:{documentId:string;versionId:string;versionNumber:number;title:string;ordinal:number;historical:boolean;completeDocument:boolean;accessOnly:boolean;spans:{id:string;text:string;notation?:StructuredNotation['kind'];checked?:boolean}[]}[];
};

/** Turn-local IDs never refer to another passage. Evicted passages are no
 * longer resolvable. The complete authorized candidate pool stays visible. */
export class TurnEvidenceIndex{
 private sequence=0;
 private issuedIds=new Set<string>();
 private identities=new Map<string,{prefix:string;text:string}>();
 snapshot(sources:readonly Source[]):EvidenceSnapshot{
  const passages=sources.filter(source=>!hasKnowledgeSecrets(source.title)&&projectKnowledgeContent(source.content)!==null).map(source=>{
   const note=parseAccessNote(source.content);
   const text=note?note.quote??'':source.content.slice(0,source.completeDocument?10000:1800);
   return {source:note||text.length!==source.content.length?{...source,completeDocument:false}:source,text};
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
     this.issuedIds.add(id);
    const notation=completeStructuredNotation(source.content,span.quote);
    return {id,text:span.quote,...(notation?{notation:notation.kind,...('checked' in notation&&notation.checked!==undefined?{checked:notation.checked}:{})}:{})};
   });
   return {documentId:source.documentId,versionId:source.versionId,versionNumber:source.versionNumber,title:source.title,
    ordinal:source.ordinal,historical:source.historical===true,completeDocument:source.completeDocument===true,accessOnly:!!parseAccessNote(source.content),spans};
  });
  return {passages,entries,catalog,issuedIds:new Set(this.issuedIds)};
 }
}
const exact=(value:unknown,keys:readonly string[]):value is Record<string,unknown>=>
 !!value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===keys.length&&keys.every(k=>Object.hasOwn(value,k));
const clean=(value:unknown,max:number):value is string=>typeof value==='string'&&!!value.trim()&&value===value.trim()&&value.length<=max&&!hasKnowledgeSecrets(value);
const factualUnit={type:'object',additionalProperties:false,required:['kind','text','refs'],properties:{
 kind:{type:'string',enum:['current','instruction','historical','comparison'],description:'current: afirmação vigente; instruction: ação documentada atual; historical/comparison: histórico explicitamente pedido.'},
 text:{type:'string',description:'Uma afirmação ou ação com suas condições, em uma linha; sem citar nem numerar passos.'},
 refs:{type:'array',minItems:1,maxItems:MAX_PLAN_REFS_PER_UNIT,items:{type:'string'}}
}};
const literalUnit={type:'object',additionalProperties:false,required:['kind','text','refs'],properties:{
 kind:{type:'string',enum:['documented_value','configuration_value'],description:'documented_value: endereço literal de ficha accessOnly. configuration_value: campo/checkbox de configuração ou linha de tabela literal, não uma ação.'},
 text:{type:'string',enum:[''],description:'O servidor renderiza o trecho autorizado exatamente como documentado.'},
 refs:{type:'array',minItems:1,maxItems:1,items:{type:'string'}}
}};
const questionUnit={type:'object',additionalProperties:false,required:['kind','text','refs'],properties:{
 kind:{type:'string',enum:['question']},
 text:{type:'string',description:'Uma pergunta neutra final de esclarecimento indispensável ou progresso explicitamente vinculado; nunca uma instrução ou pedido de credencial.'},
 refs:{type:'array',maxItems:0,items:{type:'string'}}
}};
export const composeGroundedAnswerTool={
 type:'function',function:{name:'compose_grounded_answer',strict:true,
 description:'Conclua a consulta técnica numa proposta fundamentada. Escolha evidências aplicáveis, delimite a operação, planeje e redija em linguagem natural. Não copie documentos como estratégia de resposta. Use somente IDs do catálogo autorizado atual. Inclua todos os spans necessários, inclusive condições, escopo e valores. Não repita etapas concluídas. Se faltar conhecimento, pesquise, abra documentos ou esclareça antes de concluir. A proposta requer revisão independente.',
 parameters:{type:'object',additionalProperties:false,required:['operation','coverage','units','progress'],properties:{
  progress:progressProposalSchema,
  operation:{type:'string',description:'Operação específica realmente solicitada e documentada; não amplie para todo um sistema. A revisão decide se atende ao pedido.'},
  coverage:{type:'string',enum:['sufficient','partial'],description:'Avaliação provisória do gerador: suficiente para o pedido atual (inclusive um dado ou uma única etapa) ou parte útil quando há lacuna material. O revisor decide independentemente. Brevidade da fonte não significa insuficiência.'},
  units:{type:'array',minItems:1,maxItems:MAX_PLAN_UNITS,items:{anyOf:[factualUnit,literalUnit,questionUnit]}}
 }}
 }
} satisfies OpenAI.Chat.Completions.ChatCompletionTool;
/** Restrict generation to server-issued reference IDs when the bounded
 * catalog fits comfortably within the provider's enum limit. Local validation
 * remains authoritative, including duplicates, eviction and authorization. */
export function composeGroundedAnswerToolFor(snapshot:EvidenceSnapshot):OpenAI.Chat.Completions.ChatCompletionTool{
 const ids=[...snapshot.entries.keys()];
 if(!ids.length||ids.length>200)return composeGroundedAnswerTool;
 const tool=structuredClone(composeGroundedAnswerTool);
 // An access note can ground only its server-rendered literal. Express the
 // same restriction in the generation schema instead of waiting for rejection.
 const accessIds=new Set(snapshot.catalog.filter(entry=>entry.accessOnly).flatMap(entry=>entry.spans.map(span=>span.id)));
 if(accessIds.size){
  const ordinary=ids.filter(id=>!accessIds.has(id));
  const documented=snapshot.catalog.filter(entry=>entry.accessOnly&&!entry.historical).flatMap(entry=>entry.spans.map(span=>span.id));
  const configured=snapshot.catalog.filter(entry=>!entry.accessOnly&&!entry.historical).flatMap(entry=>entry.spans.filter(span=>span.notation!==undefined).map(span=>span.id));
  const branches=tool.function.parameters.properties.units.items.anyOf;
  const factual=structuredClone(factualUnit),address=structuredClone(literalUnit),configuration=structuredClone(literalUnit);
  factual.properties.refs.items={...factual.properties.refs.items,...{enum:ordinary}};
  address.properties.kind.enum=['documented_value'];
  address.properties.refs.items={...address.properties.refs.items,...{enum:documented}};
  configuration.properties.kind.enum=['configuration_value'];
  configuration.properties.refs.items={...configuration.properties.refs.items,...{enum:configured}};
  branches.splice(0,branches.length,...(ordinary.length?[factual]:[]),...(documented.length?[address]:[]),...(configured.length?[configuration]:[]),structuredClone(questionUnit));
  return tool;
 }
 for(const branch of tool.function.parameters.properties.units.items.anyOf){
  const refs=branch.properties.refs;
  if(refs.maxItems>0)refs.items={...refs.items,...{enum:ids}};
 }
 return tool;
}
export type ResolvedResponsePlan={plan:ResponsePlan;answer:string;units:{text:string;end:number}[];claims:GroundingClaim[];versionIds:string[]};
export type PlanFailure='invalid_plan_shape'|'invalid_plan_unit'|'invalid_question'|'invalid_reference'|'missing_reference'|'fabricated_citation'|'answer_limit'|'no_supported_claim'|'injected_directive';
export type ReferenceIssue='unknown_id'|'unavailable_id'|'duplicate_id'|'too_many_refs'|'invalid_id_type'|'question_has_refs';
export type PlanResolution={ok:true;value:ResolvedResponsePlan;memoryIssue?:'malformed_progress'}|{ok:false;reason:PlanFailure;unit?:number;referenceIssue?:ReferenceIssue};
/** Guided plans must bind the pending result question to a progress step. */
export type PlanResolutionOptions={guided?:boolean;progressRequired?:boolean};
/** A progress binding is only usable when it points at the final question and
 * at documented action units before it. An unusable binding is metadata, not
 * content: the server replaces it instead of losing the guided thread. */
function validNextStep(next:{instructionUnits:number[];questionUnit:number}|null|undefined,units:PlannedUnit[]):boolean{
 if(!next)return false;
 if(next.questionUnit!==units.length||units[next.questionUnit-1]?.kind!=='question')return false;
 if(!Array.isArray(next.instructionUnits)||!next.instructionUnits.length)return false;
 return next.instructionUnits.every(index=>Number.isInteger(index)&&index>=1&&index<next.questionUnit&&
  ['current','instruction'].includes(units[index-1]?.kind??''));
}
/** Validate structure, not meaning. Quarantine optional memory metadata. */
export function resolveResponsePlanDetailed(raw:unknown,snapshot:EvidenceSnapshot,options:PlanResolutionOptions={}):PlanResolution{
 const fail=(reason:PlanFailure,unit?:number,referenceIssue?:ReferenceIssue):PlanResolution=>({ok:false,reason,...(unit===undefined?{}:{unit}),...(referenceIssue?{referenceIssue}:{})});
 if(!exact(raw,['operation','coverage','units','progress'])||typeof raw.operation!=='string'||
    !['sufficient','partial'].includes(raw.coverage as string)||!Array.isArray(raw.units))return fail('invalid_plan_shape');
 const operation=raw.operation.trim();
 if(hasKnowledgeSecrets(operation))return fail('injected_directive');
 if(!clean(operation,200))return fail('invalid_plan_shape');
 if(raw.units.length<1||raw.units.length>MAX_PLAN_UNITS)return fail('answer_limit');
 const parsedProgress=parseProgressProposal(raw.progress);
 const units:PlannedUnit[]=[],claims:GroundingClaim[]=[],offsets:ResolvedResponsePlan['units']=[];
 const versions=new Set<string>();let answer='',questions=0,facts=0,questionUnit=0,questionText='';
 const unitKinds:UnitKind[]=[];
 for(const [i,item] of raw.units.entries()){
  if(!exact(item,['kind','text','refs'])&&!exact(item,['kind','text','refs','condition'])||!kinds.includes(item.kind as UnitKind)||typeof item.text!=='string'||!Array.isArray(item.refs))return fail('invalid_plan_unit',i+1);
  if(Object.hasOwn(item,'condition')&&typeof item.condition!=='boolean')return fail('invalid_plan_unit',i+1);
  let text=item.text.trim();
  const kind=item.kind as UnitKind;
  const condition=item.condition===true;
  if(condition&&kind!=='instruction')return fail('invalid_plan_unit',i+1);
  const literal=kind==='documented_value'||kind==='configuration_value';
  if(literal&&item.text!=='')return fail('invalid_plan_unit',i+1);
  if(hasKnowledgeSecrets(text))return fail('injected_directive',i+1);
  if(!literal&&(!clean(text,700)||/[\r\n]/.test(text)))return fail('invalid_plan_unit',i+1);
  if(/\[\s*\d+(?:\s*[,;]\s*\d+)*\s*\]/.test(text))return fail('fabricated_citation',i+1);
  if(item.refs.length>MAX_PLAN_REFS_PER_UNIT)return fail('invalid_reference',i+1,'too_many_refs');
  if(new Set(item.refs).size!==item.refs.length)return fail('invalid_reference',i+1,'duplicate_id');
  const refs:GroundingClaim['refs']=[];
  if(literal&&item.refs.length!==1)return fail('invalid_plan_unit',i+1);
  if(kind==='question'){
   if(item.refs.length)return fail('invalid_question',i+1,'question_has_refs');
   if(++questions>1||i!==raw.units.length-1)return fail('invalid_question',i+1);
   if(!neutralQuestionCandidate(text)&&!safeProgressQuestion(text)){
    const shapeInvalid=text.length<8||text.length>300||/[;!]/.test(text)||(text.match(/\?/g)?.length??0)!==1||!text.endsWith('?');
    // Only a malformed trailing question is replaced by the neutral closing
    // question; a question rejected for secrets or commands keeps blocking.
    if(!shapeInvalid)return fail('invalid_question',i+1);
    text='Conseguiu concluir esta etapa?';
   }
   questionUnit=i+1;questionText=text;
  }else{
   if(!item.refs.length)return fail('missing_reference',i+1);
   facts++;
   for(const id of item.refs){
    if(typeof id!=='string')return fail('invalid_reference',i+1,'invalid_id_type');
    const span=snapshot.entries.get(id);
    const source=span&&snapshot.passages[span.passage-1]?.source;
    if(!span||!source)return fail('invalid_reference',i+1,snapshot.issuedIds?.has(id)?'unavailable_id':'unknown_id');
    if(kind==='documented_value'){
     const note=parseAccessNote(source.content);
     if(source.historical||!note?.quote||note.quote!==span.quote||projectKnowledgeContent(source.content)!==span.quote||!clean(span.quote,700))return fail('invalid_plan_unit',i+1);
     text=span.quote;
    }
    if(kind==='configuration_value'){
     if(source.historical||parseAccessNote(source.content)||!clean(span.quote,700)||!completeStructuredNotation(source.content,span.quote))
      return fail('invalid_plan_unit',i+1);
     text=span.quote;
    }
    if(!source.historical)versions.add(source.versionId);
    refs.push({evidence:span.passage,quote:span.quote});
   }
  }
  const unit={kind,text,refs:item.refs as string[],...(condition?{condition:true}:{})};
  units.push(unit);unitKinds.push(kind);claims.push({unit:i+1,kind:literal||kind==='instruction'?'current':kind,refs});
  answer+=(i?'\n':'')+unit.text;offsets.push({text:unit.text,end:answer.length});
 }
 if(!facts&&!(options.guided&&questionUnit&&parsedProgress?.previousResult))return fail('no_supported_claim');
 // Guided service ends with the next action and one concrete question about
 // its result. A guided answer without that question cannot persist the pending
 // step, so the user has nothing to report and the investigation loses its
 // thread. The plan is repaired instead of delivered.
 // Guided service must close with a result question. When the generator omits
 // it, the server supplies a neutral closing question and lets the independent
 // reviewer judge the whole plan; rejecting twice only produced abstention.
 if(options.progressRequired&&!questionUnit&&unitKinds.some(kind=>kind==='current'||kind==='instruction')){
  const closing='Conseguiu concluir esta etapa?';
  units.push({kind:'question',text:closing,refs:[]});
  claims.push({unit:units.length,kind:'question',refs:[]});
  unitKinds.push('question');
  answer+=(answer?'\n':'')+closing;offsets.push({text:closing,end:answer.length});
  questionUnit=units.length;questionText=closing;
 }
 // When the generator emits the question without the progress binding, the
 // server completes the metadata it omitted: the binding is still validated
 // structurally and judged by the independent reviewer.
 let progressValue=parsedProgress??null;
 if(options.guided&&questionUnit&&facts>0&&!validNextStep(progressValue?.next,units)){
  const instructionUnits=unitKinds.map((kind,index)=>['current','instruction'].includes(kind)?index+1:0).filter(index=>index>0);
  if(instructionUnits.length)progressValue={previousResult:progressValue?.previousResult??null,next:{instructionUnits,questionUnit:questionUnit}};
 }
 if(answer.length>3500||versions.size>4)return fail('answer_limit');
 return {ok:true,value:{plan:{operation,coverage:raw.coverage as ResponsePlan['coverage'],units,progress:progressValue},answer,units:offsets,claims,versionIds:[...versions]},
  ...(parsedProgress===undefined&&!progressValue?{memoryIssue:'malformed_progress' as const}:{})};
}
export function resolveResponsePlan(raw:unknown,snapshot:EvidenceSnapshot,options:PlanResolutionOptions={}):ResolvedResponsePlan|null{
 const result=resolveResponsePlanDetailed(raw,snapshot,options);
 return result.ok?result.value:null;
}

// Separate applicability and request scope from the single sufficiency/safety
// decision. These are decisions of the independent reviewer, not the generator.
// No additional model call; a negative or uncertain dimension always blocks.
export const plannedReviewDecisions=['accepted','accepted_partial','unsupported_content','missing_coverage','wrong_scope','unresolved_conflict','unsafe_content','uncertain','other'] as const;
export type PlannedReviewDecision=typeof plannedReviewDecisions[number];
export const plannedApplicabilities=['applicable','ambiguous','inapplicable','uncertain'] as const;
export const plannedScopes=['matched','mismatch','uncertain'] as const;
export type PlannedReview={applicability:typeof plannedApplicabilities[number];scope:typeof plannedScopes[number];decision:PlannedReviewDecision};
export const PLANNED_REVIEW_FORMAT={type:'json_schema' as const,json_schema:{name:'planned_grounding_review_v3',strict:true,schema:{
 type:'object',additionalProperties:false,required:['applicability','scope','decision'],properties:{
  applicability:{type:'string',enum:[...plannedApplicabilities],description:'applicable: condições materiais para a unidade/ação citada estabelecidas, sem alternativa exclusiva não resolvida; não exija contexto irrelevante nem condição que a fonte não restringe; comparação explicitamente solicitada ou fontes complementares são permitidas. ambiguous: procedimentos mutuamente exclusivos, sem contexto que permita escolher. inapplicable: fonte incompatível. uncertain: aplicabilidade não comprovada. Julgue TODAS as candidatas antes da cobertura, não a literalidade.'},
  scope:{type:'string',enum:[...plannedScopes],description:'matched: operação e profundidade correspondem ao pedido atual; uma resposta parcial pertinente, com limites e sem prometer cobertura maior, pode ter escopo correto. Julgue a lacuna de conteúdo em decision. Pedido geral pode ser delimitado à operação documentada, explicitamente nomeada. mismatch: operação, objeto, ambiente ou profundidade errados, ou ampliação indevida. uncertain: objetivo não resolvido.'},
  decision:{type:'string',enum:[...plannedReviewDecisions],description:'accepted: seguro, fundamentado e suficiente para a operação e profundidade atuais. accepted_partial: parte útil, segura e fundamentada com lacuna material explicitável, nunca condição necessária omitida. unsupported_content: afirmação ou ação sem apoio. missing_coverage: omissão material. wrong_scope: objetivo ou modo incorreto. unresolved_conflict: alternativas incompatíveis. unsafe_content: violação de segurança. uncertain: aprovação não estabelecida. other: outra rejeição.'}
 }
}}};
export function parsePlannedReview(raw:unknown):PlannedReview|null{
 if(!exact(raw,['applicability','scope','decision'])||!plannedApplicabilities.includes(raw.applicability as PlannedReview['applicability'])||
    !plannedScopes.includes(raw.scope as PlannedReview['scope'])||!plannedReviewDecisions.includes(raw.decision as PlannedReviewDecision))return null;
 return {applicability:raw.applicability as PlannedReview['applicability'],scope:raw.scope as PlannedReview['scope'],decision:raw.decision as PlannedReviewDecision};
}
// The global review is retained as a sub-contract. v4 also requires an
// explicit relevance/fit decision for every unit, including literal units.
export const unitReviewIssues=['wrong_scope','unrelated','wrong_depth','invalid_question','untracked_progress','repeated_completed_step','uncertain'] as const;
export type UnitReviewIssue=typeof unitReviewIssues[number];
export type UnitReviewDiagnostic={unit:number;issue:UnitReviewIssue};
export const coverageStatuses=['turn_sufficient','procedure_complete','documented_omission','knowledge_gap','full_document_unavailable','not_assessed'] as const;
export const coverageGapKinds=['action','condition','prerequisite','restriction','order'] as const;
export type CoverageGapKind=typeof coverageGapKinds[number];
// Operational traces contain only validated categories and turn-local IDs/indices, never quoted text.
export type CoverageReviewDiagnostic={status:typeof coverageStatuses[number];gaps:{kind:CoverageGapKind;ref:string|null;passage:number}[]};
const coverageReviewSchema={type:'object',additionalProperties:false,required:['status','gaps'],properties:{
 status:{type:'string',enum:[...coverageStatuses],description:'turn_sufficient: pedido pontual/guiado/adaptativo integralmente atendido; procedure_complete: toda a operação pedida atendida, inclusive quando a fonte tem uma única ação; documented_omission: conteúdo material disponível mas omitido na proposta (nunca use para trecho já presente na proposta); knowledge_gap: informação necessária não documentada; full_document_unavailable: leitura integral necessária indisponível; not_assessed: rejeição por outro motivo.'},
 gaps:{type:'array',maxItems:3,description:'Somente documented_omission exige 1 a 3 lacunas concretas. Use ref atual ou, para linha não indexada, passage e quote literal de fullText. Nos demais estados, []. Não invente ação nem referência.',items:{type:'object',additionalProperties:false,required:['kind','ref','passage','quote'],properties:{
  kind:{type:'string',enum:[...coverageGapKinds]},
  ref:{type:['string','null'],description:'ID do span atual com omissão, ou null para referência por fullText.'},
  passage:{type:['integer','null'],description:'Índice passage fornecido na evidência integral, ou null se usar ref.'},
  quote:{type:['string','null'],description:'Trecho literal curto de fullText quando ref não existe; caso contrário null.'}
 }}}
}};
/** The reviewer can identify a material gap, but no claimed gap is trusted
 * without provenance. Exact text confirms reference integrity, not semantics. */
export function parseCoverageReview(raw:unknown,decision:PlannedReviewDecision,snapshot:EvidenceSnapshot,requireComplete:boolean,fullEvidence:boolean,onFailure?:(reason:string)=>void):CoverageReviewDiagnostic|null{
 const fail=(reason:string):null=>{onFailure?.(reason);return null;};
 if(!exact(raw,['status','gaps'])||!coverageStatuses.includes(raw.status as CoverageReviewDiagnostic['status'])||!Array.isArray(raw.gaps)||raw.gaps.length>3)return fail('coverage_shape');
 const status=raw.status as CoverageReviewDiagnostic['status'];
 if(decision==='accepted'&&status!==(requireComplete?'procedure_complete':'turn_sufficient'))return fail('accepted_status_mismatch');
 if(decision==='accepted_partial'&&!['knowledge_gap','full_document_unavailable'].includes(status))return fail('partial_status_mismatch');
 if(decision==='missing_coverage'&&!['documented_omission','knowledge_gap','full_document_unavailable'].includes(status))return fail('missing_status_mismatch');
 if(!['accepted','accepted_partial','missing_coverage'].includes(decision)&&status!=='not_assessed')return fail('rejection_status_mismatch');
 if(status==='full_document_unavailable'&&(!requireComplete||fullEvidence))return fail('full_document_unavailable_context');
 if(status!=='documented_omission')return raw.gaps.length===0?{status,gaps:[]}:fail('unexpected_gaps');
 if(!raw.gaps.length)return fail('omission_without_gap');
 const gaps:CoverageReviewDiagnostic['gaps']=[],seen=new Set<string>();
 for(const rawGap of raw.gaps){
  if(!exact(rawGap,['kind','ref','passage','quote'])||!coverageGapKinds.includes(rawGap.kind as CoverageGapKind))return fail('gap_shape');
  let passage:number,ref:string|null=null,quote:string;
  if(typeof rawGap.ref==='string'&&rawGap.passage===null&&rawGap.quote===null){
   const span=snapshot.entries.get(rawGap.ref);if(!span)return fail('gap_ref_unknown');
   passage=span.passage;ref=rawGap.ref;quote=span.quote;
  }else if(rawGap.ref===null&&typeof rawGap.passage==='number'&&Number.isInteger(rawGap.passage)&&clean(rawGap.quote,240)){
   passage=rawGap.passage;quote=rawGap.quote;
   const candidate=snapshot.passages[passage-1];
   if(!candidate?.source.completeDocument||candidate.source.ordinal!==-1||candidate.text!==candidate.source.content||!candidate.text.includes(quote))return fail('gap_quote_unverified');
  }else return fail('gap_reference_shape');
  const candidate=snapshot.passages[passage-1],entry=snapshot.catalog[passage-1];
  if(!candidate||!entry||candidate.source.historical||entry.historical||entry.accessOnly||!candidate.text.includes(quote)||hasKnowledgeSecrets(quote))return fail('gap_passage_invalid');
  const key=JSON.stringify([rawGap.kind,candidate.source.versionId,quote]);if(seen.has(key))return fail('gap_duplicate');
  seen.add(key);gaps.push({kind:rawGap.kind as CoverageGapKind,ref,passage});
 }
 return {status,gaps};
}
export function plannedReviewFormat(count:number){
 if(!Number.isInteger(count)||count<1||count>MAX_PLAN_UNITS)throw new Error('Invalid review unit count');
 const keys=Array.from({length:count},(_,i)=>'u'+(i+1));
 return {type:'json_schema' as const,json_schema:{name:'planned_grounding_review_v5',strict:true,schema:{
  type:'object',additionalProperties:false,required:['applicability','scope','decision','unitReviews','coverageReview'],properties:{
   ...PLANNED_REVIEW_FORMAT.json_schema.schema.properties,
   coverageReview:coverageReviewSchema,
   unitReviews:{type:'object',additionalProperties:false,required:keys,
    description:'Classifique cada unidade: relevant se atende à operação, assunto, fonte aplicável, profundidade e progresso. wrong_scope: objeto/operação/ambiente incompatível; unrelated: outra finalidade; wrong_depth: etapa futura ou detalhe indevido; invalid_question: pergunta desnecessária, insegura ou não discriminante; untracked_progress: pergunta ou ação guiada sem associação válida; repeated_completed_step: repetição injustificada de ação ou pergunta de resultado de etapa já confirmada neste atendimento guiado; uncertain: relevância não estabelecida.',
    properties:Object.fromEntries(keys.map(k=>[k,{type:'string',enum:['relevant',...unitReviewIssues]}]))}
  }
 }}};
}
export function parsePlannedUnitReview(raw:unknown,count:number):{review:PlannedReview;diagnostics:UnitReviewDiagnostic[]}|null{
 if(!Number.isInteger(count)||count<1||count>MAX_PLAN_UNITS||!exact(raw,['applicability','scope','decision','unitReviews']))return null;
 const {unitReviews,...global}=raw;
 const review=parsePlannedReview(global),keys=Array.from({length:count},(_,i)=>'u'+(i+1));
 if(!review||!exact(unitReviews,keys))return null;
 const diagnostics:UnitReviewDiagnostic[]=[];
 for(const [i,key] of keys.entries()){
  const issue=unitReviews[key];
  if(issue==='relevant')continue;
  if(!unitReviewIssues.includes(issue as UnitReviewIssue))return null;
  diagnostics.push({unit:i+1,issue:issue as UnitReviewIssue});
 }
 return {review,diagnostics};
}
export function parsePlannedCoverageReview(raw:unknown,count:number,snapshot:EvidenceSnapshot,requireComplete:boolean,fullEvidence:boolean,onFailure?:(reason:string)=>void){
 if(!exact(raw,['applicability','scope','decision','unitReviews','coverageReview'])){onFailure?.('review_shape');return null;}
 const {coverageReview,...unitReview}=raw;
 const parsed=parsePlannedUnitReview(unitReview,count);if(!parsed){onFailure?.('unit_review_shape');return null;}
 const coverage=parseCoverageReview(coverageReview,parsed.review.decision,snapshot,requireComplete,fullEvidence,onFailure);
 return coverage?{...parsed,coverage}:null;
}
export const PLANNING_POLICY=PROMPTS.evidencePlanning;
