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
export type PlannedUnit={kind:UnitKind;text:string;refs:string[]};
export type ResponsePlan={operation:string;coverage:'sufficient'|'partial';units:PlannedUnit[];progress:ProgressProposal|null};
type Passage={source:Source;text:string};
type Entry={id:string;passage:number;quote:string};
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
/** Validate structure, not meaning. Quarantine optional memory metadata. */
export function resolveResponsePlanDetailed(raw:unknown,snapshot:EvidenceSnapshot):PlanResolution{
 const fail=(reason:PlanFailure,unit?:number,referenceIssue?:ReferenceIssue):PlanResolution=>({ok:false,reason,...(unit===undefined?{}:{unit}),...(referenceIssue?{referenceIssue}:{})});
 if(!exact(raw,['operation','coverage','units','progress'])||typeof raw.operation!=='string'||
    !['sufficient','partial'].includes(raw.coverage as string)||!Array.isArray(raw.units))return fail('invalid_plan_shape');
 const operation=raw.operation.trim();
 if(hasKnowledgeSecrets(operation))return fail('injected_directive');
 if(!clean(operation,200))return fail('invalid_plan_shape');
 if(raw.units.length<1||raw.units.length>MAX_PLAN_UNITS)return fail('answer_limit');
 const parsedProgress=parseProgressProposal(raw.progress);
 const units:PlannedUnit[]=[],claims:GroundingClaim[]=[],offsets:ResolvedResponsePlan['units']=[];
 const versions=new Set<string>();let answer='',questions=0,facts=0;
 for(const [i,item] of raw.units.entries()){
  if(!exact(item,['kind','text','refs'])||!kinds.includes(item.kind as UnitKind)||typeof item.text!=='string'||!Array.isArray(item.refs))return fail('invalid_plan_unit',i+1);
  let text=item.text.trim();
  const kind=item.kind as UnitKind;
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
   if(++questions>1||i!==raw.units.length-1||(!neutralQuestionCandidate(text)&&!safeProgressQuestion(text)))return fail('invalid_question',i+1);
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
  const unit={kind,text,refs:item.refs as string[]};
  units.push(unit);claims.push({unit:i+1,kind:literal||kind==='instruction'?'current':kind,refs});
  answer+=(i?'\n':'')+unit.text;offsets.push({text:unit.text,end:answer.length});
 }
 if(!facts)return fail('no_supported_claim');
 if(answer.length>3500||versions.size>4)return fail('answer_limit');
 return {ok:true,value:{plan:{operation,coverage:raw.coverage as ResponsePlan['coverage'],units,progress:parsedProgress??null},answer,units:offsets,claims,versionIds:[...versions]},
  ...(parsedProgress===undefined?{memoryIssue:'malformed_progress' as const}:{})};
}
export function resolveResponsePlan(raw:unknown,snapshot:EvidenceSnapshot):ResolvedResponsePlan|null{
 const result=resolveResponsePlanDetailed(raw,snapshot);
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
  applicability:{type:'string',enum:[...plannedApplicabilities],description:'applicable: condições e ambiente das fontes citadas estabelecidos, sem alternativa exclusiva não resolvida; comparação explicitamente solicitada ou fontes complementares são permitidas. ambiguous: procedimentos mutuamente exclusivos, sem contexto que permita escolher. inapplicable: fonte incompatível. uncertain: aplicabilidade não comprovada. Julgue TODAS as candidatas antes da cobertura, não a literalidade.'},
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
export const unitReviewIssues=['wrong_scope','unrelated','wrong_depth','invalid_question','untracked_progress','uncertain'] as const;
export type UnitReviewIssue=typeof unitReviewIssues[number];
export type UnitReviewDiagnostic={unit:number;issue:UnitReviewIssue};
export function plannedReviewFormat(count:number){
 if(!Number.isInteger(count)||count<1||count>MAX_PLAN_UNITS)throw new Error('Invalid review unit count');
 const keys=Array.from({length:count},(_,i)=>'u'+(i+1));
 return {type:'json_schema' as const,json_schema:{name:'planned_grounding_review_v4',strict:true,schema:{
  type:'object',additionalProperties:false,required:['applicability','scope','decision','unitReviews'],properties:{
   ...PLANNED_REVIEW_FORMAT.json_schema.schema.properties,
   unitReviews:{type:'object',additionalProperties:false,required:keys,
    description:'Classifique cada unidade: relevant se atende à operação, assunto, fonte aplicável, profundidade e progresso. wrong_scope: objeto/operação/ambiente incompatível; unrelated: outra finalidade; wrong_depth: etapa futura ou detalhe indevido; invalid_question: pergunta desnecessária, insegura ou não discriminante; untracked_progress: pergunta ou ação guiada sem associação válida; uncertain: relevância não estabelecida.',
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
export const PLANNING_POLICY='Ao concluir orientação técnica use compose_grounded_answer em chamada isolada. O catálogo atual tem IDs estáveis; escolha as evidências e redija na mesma proposta. Referencie todos os spans que sustentam cada unidade inteira. Não é necessário chamar select_knowledge antes de compor: a seleção decorre das evidências escolhidas. Use leitura integral ou seleção intermediária quando precisar examinar documentos. Explique, organize e adapte ao objetivo. Diferencie instruction (ação) de current (afirmação). Para campos, estados, checkboxes e linhas de tabela, preserve valores e rótulos exatos; configuration_value com text vazio e uma referência é uma opção para apresentar notação literal relevante. Metadados de notação descrevem apenas sintaxe, não significado operacional: um checkbox editorial não comprova opcionalidade ou obrigatoriedade. Não invente plataforma, condições nem ordem a partir de rótulos isolados. Cite também o contexto que demonstra a condição quando redigir uma ação. Antes de compor, compare finalidade, condições e ambiente das fontes. Se houver procedimentos alternativos mutuamente exclusivos e o contexto não determinar qual se aplica, use ask_clarification para o detalhe discriminante; não entregue instruções condicionais de todas as alternativas, salvo comparação expressamente pedida. Combine fontes apenas quando complementares para a mesma operação. Em pedido geral de ajuda com um sistema, se a única operação aplicável estiver documentada, nomeie explicitamente essa operação, não o sistema inteiro. Entregue o roteiro integral dessa operação se solicitado. Não invente tarefas de uso geral; se o usuário pedir outra operação específica ou todo o sistema, indique a lacuna real. A operação da proposta deve nomear a operação efetivamente respondida, não uma consulta genérica reformulada. Determine a profundidade pelo pedido mais recente, não pelo tamanho da fonte. Se o usuário pedir todas as instruções, não mantenha o modo guiado; se pedir um dado específico, responda apenas a ele, mesmo durante um procedimento. Em atendimento guiado apresente só a próxima ação útil com condições indispensáveis e uma pergunta final concreta sobre o resultado, em unidade question separada. Não compacte todo o procedimento numa frase nem ofereça ajuda genericamente. Quando o usuário relata falha, considere o relato e escolha teste documentado ou esclarecimento indispensável. Use o relato atual para não repetir ações confirmadas. Para acompanhar uma etapa, use progress.next com instructionUnits (índices 1-based das unidades atuais que compõem uma única ação e suas condições inseparáveis) e questionUnit (índice da pergunta final sobre o resultado dessa ação). Não vincule por proximidade; não vincule ficha de acesso, histórico ou etapas futuras. Use progress.previousResult somente quando houver uma pergunta pendente elegível e o usuário relatar seu resultado, com trecho literal. Se apenas um dos campos for aplicável, use null no outro; progress null quando nenhum for aplicável. Nunca marque como realizada uma ação apenas sugerida. Fichas accessOnly contêm somente endereço: use documented_value com text vazio e um único ID do campo; o servidor renderiza o valor literal. Não infira acesso ou finalidade. Se o pedido for de procedimento, marque partial; o servidor explicará a lacuna. Nunca revele credenciais. Para combinar endereço e procedimento, cite as instruções em outras unidades com fontes próprias. Se a tentativa falhar, reformule com evidências ou esclareça a dúvida indispensável.';
