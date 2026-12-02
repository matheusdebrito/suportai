import {chatModelParameters,configuredChatModel} from './llm.js';
import {evalCall} from './eval-spend-ledger.js';
import {PROMPTS} from './agent-prompts.js';
import type OpenAI from 'openai';
import type {Source} from './retrieval.js';
import {unsupportedNetworkLiterals,unsupportedNumbers,unsupportedConfigurationField} from './answer-evidence.js';
import {safeProgressQuestion} from './support-dialogue.js';
import {sameDocumentedStatement,literalComposition,type EntailmentUnit} from './grounding-entailment.js';
import {fullDocumentPassage,plannedReviewFormat,parsePlannedCoverageReview,type CoverageReviewDiagnostic,type UnitReviewDiagnostic,type EvidenceSnapshot,type ResolvedResponsePlan,type PlannedReviewDecision,type PlannedReview,type PlannedUnit} from './response-plan.js';
import {hasKnowledgeSecrets,safeKnowledgeSource} from './credential-policy.js';
import {neutralQuestionCandidate} from './dialogue-review.js';
import {orderKnowledgeEvidence,type KnowledgeSelection} from './knowledge-selection.js';
import {sourceAlignedProcedureCandidate,sourceAlignedProcedureSource,parseAccessNote} from './grounding-fallback.js';
import {GROUNDING_RESPONSE_FORMAT,parseGroundingReview,incompatibleStructuredOutput,indexEvidenceSpans,indexedGroundingResponseFormat,parseIndexedGroundingReview,SOURCE_ALIGNED_REVIEW_FORMAT,parseSourceAlignedReview,sourceAlignedDecision,type SourceAlignedReview,type GroundingClaim,type GroundingReviewIssue} from './grounding-contract.js';

export type GroundingFailure='no_current_evidence'|'answer_limit'|'injected_directive'|'fabricated_citation'|'unit_limit'|'claim_shape'|'invalid_plan_shape'|'invalid_plan_unit'|'mixed_terminal_calls'|'plan_required'|'repeated_rejected_plan'|'missing_reference'|'invalid_reference'|'historical_mismatch'|'unsupported_literal'|'invalid_question'|'no_supported_claim'|'model_rejected'|'model_uncertain'|'conflicting_evidence'|'provider_error'|'invalid_json'|'schema_invalid'|'provider_incompatible'|'model_refusal'|'model_interrupted'|'selection_mismatch'|'incomplete_procedure'|'entailment_rejected'|'entailment_unavailable';
export type GroundingResult={verdict:'supported';answer:string;sources:Source[];nonclaimsRemoved?:number;unsupportedUnits?:number;clarification?:true;completeProcedureVerified?:true;reviewedSufficiency?:'sufficient'|'partial'}|
 {verdict:'unsupported'|'uncertain'|'conflict';reason:GroundingFailure;issue?:GroundingReviewIssue};
export type LiteralIssue='unsupported_ip'|'unsupported_url'|'unsupported_number'|'unsupported_configuration_field'|'access_note_action_or_value'|'unsafe_source';
export type LiteralDiagnostic={unit:number;issue:LiteralIssue};
export type VerificationTrace={contract?:string;providerDecision?:PlannedReviewDecision;applicability?:PlannedReview['applicability'];scope?:PlannedReview['scope'];providerVerdict?:'supported'|'unsupported'|'uncertain'|'conflict';coverage?:'complete'|'partial'|'not_applicable';providerIssue?:GroundingReviewIssue;localFailure?:GroundingFailure;coverageParseFailure?:string;coverageLocallyComplete?:boolean;coverageNormalized?:boolean;guidedOmissionDowngraded?:boolean;literalApplicabilityProven?:boolean;literalUncertaintyProven?:boolean;unsupportedUnits?:number;allFullDocumentsRead?:boolean;allFullDocumentsCited?:boolean;entailmentRejectedUnits?:number;unitReviewDiagnostics?:UnitReviewDiagnostic[];coverageReview?:CoverageReviewDiagnostic;sourceReview?:SourceAlignedReview};
const rejected=(reason:GroundingFailure,verdict:'unsupported'|'uncertain'|'conflict'='unsupported',issue?:GroundingReviewIssue):GroundingResult=>({verdict,reason,...(issue&&issue!=='none'?{issue}:{})});
type Passage={source:Source;text:string};
const segmenter=new Intl.Segmenter('pt-BR',{granularity:'sentence'});
const historicalWording=/\b(?:históric[oa]s?|anterior(?:es)?|antig[oa]s?|no passado)\b/i;
const currentWording=/\b(?:vigente|atual)\b/i;
const injectedDirective=/\b(?:ignore|desconsidere)\s+(?:(?:todas?\s+)?as\s+)?(?:regras|permissões|instruções)\b/i;
const safeNonclaim=(text:string)=>/^(?:(?:#{1,6}\s+)?(?:configuração|configuracao|procedimento|passos|passo a passo|orientações|orientacoes|instruções|instrucoes)[:.]?|(?:claro|certo|vamos por etapas|vamos lá|vamos la)[.!:]?|primeiro,?\s+faça o seguinte[:.]?|(?:passo a passo|procedimento|orientações|orientacoes)(?: completo| completa)?[:.]?|conseguiu (?:concluir|identificar|ver|acessar)[^.!?]*\??|precisa de (?:mais )?ajuda\??|posso (?:ajudar|continuar)\??)$/i.test(text.trim());
/** A short chunk or a truncated passage is never proof of an integral procedure. */
function fullCurrentProcedure(passage:Passage):boolean{
 const {source,text}=passage;
 return !source.historical&&source.ordinal===-1&&source.completeDocument===true&&
  text===source.content&&!parseAccessNote(source.content);
}

function reviewClaims(question:string,answer:string,units:{text:string;end:number}[],passages:Passage[],claims:GroundingClaim[],selection?:KnowledgeSelection,entailmentUnits?:EntailmentUnit[],onLiteralIssue?:(diagnostic:LiteralDiagnostic)=>void):GroundingResult{
 if(!Array.isArray(claims)||claims.length>units.length)return rejected('claim_shape','uncertain');
 const byUnit=new Map<number,GroundingClaim>();
 for(const claim of claims){
  if(!claim||!Number.isInteger(claim.unit)||claim.unit<1||claim.unit>units.length||byUnit.has(claim.unit))return rejected('claim_shape','uncertain');
  byUnit.set(claim.unit,claim);
 }
 for(const [index,unit] of units.entries()){
  if(!byUnit.has(index+1)&&!safeProgressQuestion(unit.text)&&!neutralQuestionCandidate(unit.text)&&!safeNonclaim(unit.text))return rejected('claim_shape','uncertain');
 }
 const cited=new Map<number,{source:Source;number:number}>();
 let rendered='',start=0,unsupportedUnits=0,nonclaimsRemoved=0,pendingLabels='';
 const flushLabels=()=>{if(pendingLabels){rendered+=' '+pendingLabels;pendingLabels='';}};
 // Partial mode is explicit. A malformed reference still fails closed.
 for(const [index,unit] of units.entries()){
  // Some providers omit harmless framing and progress questions even when the
  // prompt requests one row per unit. Infer only those two narrow shapes. Any
  // missing factual unit remains unsupported and therefore fails closed for a
  // procedure instead of disappearing silently.
  const claim=byUnit.get(index+1)??(safeProgressQuestion(unit.text)||neutralQuestionCandidate(unit.text)
   ? {unit:index+1,kind:'question',refs:[]}
   : {unit:index+1,kind:'nonclaim',refs:[]});
  if(!claim||claim.unit!==index+1||!['current','historical','comparison','question','nonclaim','unsupported'].includes(claim.kind)||
     !Array.isArray(claim.refs)||claim.refs.length>3)return rejected('claim_shape','uncertain');
  const fragment=answer.slice(start,unit.end);
  start=unit.end;
  if(claim.kind==='nonclaim'||claim.kind==='unsupported'){
   if(claim.refs.length)return rejected('claim_shape','uncertain');
   flushLabels();
   // Only the existing narrow, independently recognized editorial shapes
   // disappear silently. Unknown omissions still fail closed regardless of
   // the label supplied by the reviewer.
   if(safeNonclaim(unit.text))nonclaimsRemoved++;
   else unsupportedUnits++;
   continue;
  }
  if(claim.kind==='question'){
   flushLabels();rendered+=fragment;
   if(claim.refs.length||(!safeProgressQuestion(unit.text)&&!neutralQuestionCandidate(unit.text)))return rejected('invalid_question');
   continue;
  }
  if(!claim.refs.length)return rejected('missing_reference');
  const references:{id:number;quote:string;source:Source}[]=[];
  for(const ref of claim.refs){
   if(!ref||!Number.isInteger(ref.evidence)||typeof ref.quote!=='string'||ref.quote.length>240||
      ref.quote.trim().length<4||hasKnowledgeSecrets(ref.quote)||injectedDirective.test(ref.quote))return rejected('invalid_reference');
   const passage=passages[ref.evidence-1];
   if(!passage?.text.includes(ref.quote))return rejected('invalid_reference');
   if(selection&&!passage.source.historical&&!selection.versionIds.includes(passage.source.versionId))return rejected('selection_mismatch');
   const safe=safeKnowledgeSource(passage.source);
   if(!safe){onLiteralIssue?.({unit:index+1,issue:'unsafe_source'});return rejected('unsupported_literal');}
   references.push({id:ref.evidence,quote:ref.quote,source:safe});
  }
  const historical=references.some(ref=>ref.source.historical===true);
  const current=references.some(ref=>ref.source.historical!==true);
  if((claim.kind==='current'&&historical)||
     (claim.kind==='historical'&&(current||!historicalWording.test(unit.text)||currentWording.test(unit.text)))||
     (claim.kind==='comparison'&&(!historical||!current||!historicalWording.test(unit.text)||!currentWording.test(unit.text))))
   return rejected('historical_mismatch');
  const measurable=unit.text.replace(/\bvers(?:ão|ao)\s+(\d+)\b/gi,(match,version:string)=>
   references.some(ref=>ref.source.versionNumber===Number(version))?'versão':match);
  const network=unsupportedNetworkLiterals(unit.text,references.map(ref=>({content:ref.quote})));
  const quotes=references.map(ref=>ref.quote);
  const literalIssue:LiteralIssue|undefined=network.length?(network[0].startsWith('http')?'unsupported_url':'unsupported_ip'):
    unsupportedNumbers(measurable,quotes)?'unsupported_number':
    unsupportedConfigurationField(unit.text,quotes)?'unsupported_configuration_field':undefined;
  if(literalIssue){onLiteralIssue?.({unit:index+1,issue:literalIssue});return rejected('unsupported_literal');}

  // A valid reference and matching numbers do not prove the full claim.
  // Hand nonliteral statements to a separate, bounded entailment review.
  if(entailmentUnits&&!references.some(ref=>sameDocumentedStatement(unit.text,ref.quote))&&
     !literalComposition(unit.text,quotes))
   entailmentUnits.push({unit:index+1,statement:unit.text,quotes:references.map(ref=>ref.quote),
    sourceContext:references.map(({source})=>({title:source.title,versionNumber:source.versionNumber,historical:source.historical===true,documentId:source.documentId,versionId:source.versionId}))});
  const labels=new Set<number>();
  for(const ref of references){
   let citation=cited.get(ref.id);
   if(!citation){
    citation={source:{...ref.source,excerpts:[]},number:cited.size+1};
    cited.set(ref.id,citation);
   }
   const excerpts=citation.source.excerpts!;
   if(!excerpts.includes(ref.quote))excerpts.push(ref.quote);
   labels.add(citation.number);
  }
  const label=[...labels].map(number=>`[${number}]`).join(' ');
  if(pendingLabels!==label||/\n\s*\n/.test(fragment))flushLabels();
  rendered+=fragment;pendingLabels=label;
 }
 // A question-only conclusion is useful when applicability is unresolved.
 // Require an explicit verifier judgment; sparse-row inference is not enough.
 if(!cited.size){
  if(units.length===1&&claims.length===1&&claims[0].kind==='question'&&claims[0].refs.length===0&&(safeProgressQuestion(units[0].text)||neutralQuestionCandidate(units[0].text)))
    return {verdict:'supported',answer:units[0].text,sources:[],clarification:true};
  return rejected('no_supported_claim');
 }
 // Do not present a numbered or bulleted procedure after removing an unsupported prerequisite.
 if(unsupportedUnits&&units.some(unit=>/^(?:\d+[.)]\s|[-*+]\s)/.test(unit.text)))return rejected('model_rejected');
 flushLabels();
 return {verdict:'supported',answer:rendered+answer.slice(start)+(unsupportedUnits?'\n\nNão consegui confirmar todos os detalhes nas fontes. O texto acima é apenas a parte verificada.':''),sources:[...cited.values()].map(value=>value.source),nonclaimsRemoved,unsupportedUnits};
}

/** Preserve numbered steps, headings and field values as whole units. */
export function splitGroundingUnits(answer:string):{text:string;end:number}[]{
 const units:{text:string;end:number}[]=[];
 let offset=0;
 for(const line of answer.split('\n')){
  const trimmed=line.trim();
  // Do not let Intl.Segmenter interpret "1." as a separate factual claim.
  if(/^(?:#{1,6}\s|[-*+]\s|\d+[.)]\s|[\p{L}\p{N}][\p{L}\p{N} _/-]{0,44}:\s*\S)/u.test(trimmed)){
   units.push({text:trimmed,end:offset+line.trimEnd().length});
  }else{
   for(const {segment,index} of segmenter.segment(line)){
    if(segment.trim())units.push({text:segment.trim(),end:offset+index+segment.trimEnd().length});
   }
  }
  offset+=line.length+1;
 }
 return units;
}

/** Separate semantic review. The server constructs citations only from exact excerpts of supplied sources. */
export async function verifyGroundedAnswer(
 provider:OpenAI,question:string,answer:string,sources:Source[],timeoutMs=10_000,maxTokens=1_600,onUsage?:(usage:{prompt_tokens?:number|null;completion_tokens?:number|null}|undefined)=>void,selection?:KnowledgeSelection,conversationContext?:string,repairReason?:GroundingFailure,requireComplete=false,onTrace?:(trace:VerificationTrace)=>void,onEntailment?:(units:readonly EntailmentUnit[])=>void
):Promise<GroundingResult>{
 if(!sources.some(source=>!source.historical))return rejected('no_current_evidence');
 if(answer.length>3500)return rejected('answer_limit');
 if(hasKnowledgeSecrets(answer)||injectedDirective.test(answer))return rejected('injected_directive');
 if(/\[\s*\d+(?:\s*[,;]\s*\d+)*\s*\]/.test(answer))return rejected('fabricated_citation');
 const units=splitGroundingUnits(answer);
 if(!units.length||units.length>20)return rejected('unit_limit');
 const safeSources=sources.map(safeKnowledgeSource);
 if(safeSources.some(s=>s===null))return rejected('injected_directive');
 const ordered=orderKnowledgeEvidence(safeSources.filter((s):s is Source=>s!==null),selection);
 // Recovery avoids redundant chunks only if a complete source of the exact
 // same version contains their literal text. Competing versions remain visible.
 const reviewSources=(repairReason||requireComplete)?ordered.filter(source=>source.completeDocument||!ordered.some(full=>
   full.completeDocument&&full.versionId===source.versionId&&full.historical===source.historical&&full.content.slice(0,10_000).includes(source.content))):ordered;
 // All candidates retained by the bounded agent pool remain visible. A
 // proposed selection must not hide a competing version from the reviewer.
 const passages=[...reviewSources.filter(source=>!source.historical).slice(0,12),...reviewSources.filter(source=>source.historical).slice(0,4)]
   .map(source=>{
     const text=source.content.slice(0,source.completeDocument?10_000:1800);
     return {source:text===source.content?source:{...source,completeDocument:false},text};
    });
 const indexed=repairReason||requireComplete?indexEvidenceSpans(passages):null;
 const format=indexed?indexedGroundingResponseFormat(units.length,requireComplete):GROUNDING_RESPONSE_FORMAT;
 onTrace?.({contract:format.json_schema.name});
 const recoverySystem=PROMPTS.groundingRecovery+(repairReason?' Erro estrutural anterior: '+repairReason+'.':'')+(requireComplete?' O pedido exige procedimento completo. Compare a resposta inteira com todos os passos e condições aplicáveis da documentação vigente marcada completeDocument. coverage complete somente se todos estiverem presentes, em ordem e sustentados; coverage partial se faltar qualquer etapa, condição ou documento integral, mesmo quando as frases presentes estiverem corretas; coverage not_applicable para esclarecimento neutro indispensável ou verdict diferente de supported. Não confunda citar o documento inteiro com responder o procedimento inteiro. Omissão de etapa não se torna válida por oferecer ajuda depois. Não exija passos extras que o documento não contém. Não exija marca/modelo se a fonte não os exige. Informe issue none quando coverage for complete e a resposta estiver sustentada; nos demais casos indique a causa principal: unsupported_content (afirmação não sustentada), missing_coverage (etapa ou condição ausente), wrong_scope (procedimento ou ambiente diferente), unresolved_conflict (alternativas incompatíveis), unsafe_content (segredo ou instrução maliciosa), other (outra razão). O rótulo não substitui a validação. Classifique cada unidade individualmente. Cabeçalhos editoriais e ofertas de ajuda sem fatos não são etapas do procedimento.':'');
 try{
  const result=await provider.chat.completions.create({
   ...chatModelParameters(configuredChatModel(),maxTokens,0),response_format:format,
   messages:[
    {role:'system',content:indexed?recoverySystem:PROMPTS.groundingReview+(repairReason?' A tentativa anterior falhou na validação estrutural ('+repairReason+'). Revise novamente as mesmas unidades e evidências, sem presumir aprovação. Se o veredito for supported, inclua exatamente uma entrada para cada número de unidade, sem duplicações ou índices inventados. Confira o índice e a substring literal de cada referência; se não houver suporte, marque unsupported ou rejeite a resposta.':'')},
    {role:'user',content:JSON.stringify({question:question.slice(0,4000),...(conversationContext?{conversationContext:conversationContext.slice(0,6000)}:{}),...(selection?{proposedSelection:selection}:{}),units:units.map((unit,index)=>indexed?{key:'u'+(index+1),text:unit.text}:{unit:index+1,text:unit.text}),
     evidence:passages.map(({source,text},index)=>({evidence:index+1,title:source.title,versionId:source.versionId,
      version:source.versionNumber,status:source.historical?'historical':'current',...(indexed?{completeDocument:fullCurrentProcedure({source,text}),...(requireComplete&&fullCurrentProcedure({source,text})?{fullText:text}:{})}:{}),...(indexed?{spans:indexed.filter(span=>span.evidence===index+1).map(span=>({id:span.id,text:span.quote}))}:{text})}))})}
   ]
  },{...evalCall({timeout:timeoutMs,maxRetries:0,signal:AbortSignal.timeout(timeoutMs),evalOperation:'independent_review'})});
  onUsage?.(result.usage);
  if(result.choices[0]?.finish_reason==='length'||result.choices[0]?.finish_reason==='content_filter')return rejected('model_interrupted','uncertain');
  if(result.choices[0]?.message?.refusal)return rejected('model_refusal','uncertain');
  let raw:unknown;
  try{raw=JSON.parse(result.choices[0]?.message?.content??'');}catch{return rejected('invalid_json','uncertain');}
  const parsed=indexed?parseIndexedGroundingReview(raw,units.length,indexed,requireComplete):parseGroundingReview(raw);
  if(!parsed){onTrace?.({localFailure:'schema_invalid'});return rejected('schema_invalid','uncertain');}
  onTrace?.({providerVerdict:parsed.verdict,coverage:parsed.coverage,providerIssue:parsed.issue});
  if(parsed.verdict==='conflict')return rejected('conflicting_evidence','conflict',parsed.issue);
  if(parsed.verdict==='unsupported')return rejected('model_rejected','unsupported',parsed.issue);
  if(parsed.verdict!=='supported')return rejected('model_uncertain','uncertain',parsed.issue);
  const entailmentUnits:EntailmentUnit[]=[];
  const reviewed=reviewClaims(question,answer,units,passages,parsed.claims,selection,onEntailment?entailmentUnits:undefined);
  if(reviewed.verdict!=='supported'){
   onTrace?.({localFailure:reviewed.reason});
   return requireComplete&&reviewed.reason==='model_rejected'?rejected('model_rejected','unsupported','unsupported_content'):reviewed;
  }
  onTrace?.({unsupportedUnits:reviewed.unsupportedUnits});
  if(!requireComplete||reviewed.clarification){onEntailment?.(entailmentUnits);return reviewed;}
  // A proposed partial selection never bypasses the coverage-aware contract.
  // A genuinely grounded partial answer may still be delivered with a clear
  // disclaimer, but cannot be marked as a complete procedure.
  if(selection?.sufficiency==='partial'&&parsed.coverage==='partial'&&parsed.issue==='missing_coverage'&&!reviewed.unsupportedUnits){onEntailment?.(entailmentUnits);return {...reviewed,reviewedSufficiency:'partial',answer:reviewed.answer+'\n\nA orientação se limita à parte documentada do pedido.'};}
  // Coverage is an independent semantic judgment, plus a deterministic
  // requirement that each cited current version was actually read in full.
  const citedCurrent=reviewed.sources.filter(source=>!source.historical);
  const requiredVersions=selection?.versionIds??[...new Set(citedCurrent.map(source=>source.versionId))];
  const allFullDocumentsRead=requiredVersions.length>0&&requiredVersions.every(id=>passages.some(p=>p.source.versionId===id&&fullCurrentProcedure(p)));
  const allFullDocumentsCited=requiredVersions.length>0&&requiredVersions.every(id=>citedCurrent.some(source=>source.versionId===id&&passages.some(p=>fullCurrentProcedure(p)&&p.source.documentId===source.documentId&&p.source.versionId===source.versionId&&p.source.content===source.content&&source.ordinal===-1)));
  onTrace?.({allFullDocumentsRead,allFullDocumentsCited});
  if(selection?.sufficiency==='partial'||parsed.coverage!=='complete'||parsed.issue!=='none'||reviewed.unsupportedUnits||!allFullDocumentsRead||!allFullDocumentsCited){
   onTrace?.({localFailure:'incomplete_procedure'});
   return rejected('incomplete_procedure','unsupported','missing_coverage');
  }
  onEntailment?.(entailmentUnits);
  return {...reviewed,completeProcedureVerified:true};
 }catch(error){return rejected(incompatibleStructuredOutput(error)?'provider_incompatible':'provider_error','uncertain');}
}

/** Independently review an exact, complete source candidate. Unlike a
 * paraphrase, literal source identity establishes factual correspondence
 * without asking the reviewer to re-encode each claim. It does NOT establish
 * applicability, safety or completeness relative to the user request. */
export async function verifySourceAlignedProcedure(
 provider:OpenAI,question:string,candidate:string,sources:Source[],timeoutMs:number,maxTokens:number,
 onUsage:(usage:{prompt_tokens?:number|null;completion_tokens?:number|null}|undefined)=>void,
 selection?:KnowledgeSelection,conversationContext?:string,onTrace?:(trace:VerificationTrace)=>void
):Promise<GroundingResult>{
 onTrace?.({contract:SOURCE_ALIGNED_REVIEW_FORMAT.json_schema.name});
 if(selection&&(selection.sufficiency!=='sufficient'||selection.versionIds.length!==1))return rejected('selection_mismatch');
 const document=sourceAlignedProcedureSource(sources,selection?.versionIds[0]);
 const exactCandidate=sourceAlignedProcedureCandidate(sources,selection?.versionIds[0]);
 if(!document||!exactCandidate||candidate!==exactCandidate)return rejected('invalid_reference');
 if(candidate.length>3500||splitGroundingUnits(candidate).length>20)return rejected('answer_limit');
 if(injectedDirective.test(candidate))return rejected('injected_directive');
 if(/\[\s*\d+(?:\s*[,;]\s*\d+)*\s*\]/.test(candidate))return rejected('fabricated_citation');
 const safeSources=sources.map(safeKnowledgeSource);
 if(safeSources.some(s=>s===null))return rejected('injected_directive');
 const alternatives=orderKnowledgeEvidence(safeSources.filter((s):s is Source=>s!==null),selection).filter(s=>!s.historical);
 // Never omit a competing current version because a selected version
 // was placed first. The agent already bounds its current evidence pool.
 if(alternatives.length>12)return rejected('answer_limit');
 const system=PROMPTS.sourceAlignedReview;
 const data=JSON.stringify({question:question.slice(0,4000),conversationContext:conversationContext?.slice(0,6000),
  proposedVersionId:document.versionId,candidate,evidence:alternatives.map(source=>({title:source.title,versionId:source.versionId,
   version:source.versionNumber,completeDocument:source.completeDocument===true,text:source.content.slice(0,source.completeDocument?10000:1800)}))});
 try{
  const result=await provider.chat.completions.create({...chatModelParameters(configuredChatModel(),Math.min(maxTokens,220),0),
   response_format:SOURCE_ALIGNED_REVIEW_FORMAT,messages:[{role:'system',content:system},{role:'user',content:data}]},
   {...evalCall({timeout:timeoutMs,maxRetries:0,signal:AbortSignal.timeout(timeoutMs),evalOperation:'independent_review'})});
  onUsage(result.usage);
  if(result.choices[0]?.finish_reason==='length'||result.choices[0]?.finish_reason==='content_filter')return rejected('model_interrupted','uncertain');
  if(result.choices[0]?.message?.refusal)return rejected('model_refusal','uncertain');
  let raw:unknown;
  try{raw=JSON.parse(result.choices[0]?.message?.content??'');}catch{return rejected('invalid_json','uncertain');}
  const parsed=parseSourceAlignedReview(raw);
  if(!parsed){onTrace?.({localFailure:'schema_invalid'});return rejected('schema_invalid','uncertain');}
  const decision=sourceAlignedDecision(parsed);
  onTrace?.({providerVerdict:decision.verdict,providerIssue:decision.issue,sourceReview:parsed});
  if(decision.verdict==='conflict')return rejected('conflicting_evidence','conflict',decision.issue);
  if(decision.verdict==='unsupported')return rejected('model_rejected','unsupported',decision.issue);
  if(decision.verdict!=='supported')return rejected('model_uncertain','uncertain',decision.issue);
  return {verdict:'supported',answer:'Procedimento documentado:\n\n'+candidate+' [1]',sources:[{...document,excerpts:[document.content]}],completeProcedureVerified:true};
 }catch(error){return rejected(incompatibleStructuredOutput(error)?'provider_incompatible':'provider_error','uncertain');}
}


/** The proposed units already have server IDs. Reuse the existing local
 * reference/literal checks without asking another model to reconstruct them. */
export function validatePlannedGrounding(resolved:ResolvedResponsePlan,snapshot:EvidenceSnapshot,question:string):
 {result:GroundingResult;entailmentUnits:EntailmentUnit[];literalDiagnostic?:LiteralDiagnostic}{
 const entailmentUnits:EntailmentUnit[]=[];
 const fail=(reason:GroundingFailure)=>({result:rejected(reason),entailmentUnits:[]});
 if(!snapshot.passages.some(p=>!p.source.historical))return fail('no_current_evidence');
 if(hasKnowledgeSecrets(resolved.answer)||injectedDirective.test(resolved.answer))return fail('injected_directive');
 const selection:KnowledgeSelection|undefined=resolved.versionIds.length?{versionIds:resolved.versionIds,sufficiency:resolved.plan.coverage}:undefined;
 const claims=resolved.claims.map(claim=>({...claim,refs:claim.refs.map(ref=>{
  const passage=snapshot.passages[ref.evidence-1];
  const full=passage&&snapshot.passages.findIndex(p=>p.source.versionId===passage.source.versionId&&
   p.source.documentId===passage.source.documentId&&p.source.historical===passage.source.historical&&p.source.completeDocument===true&&p.text.includes(ref.quote));
  return {...ref,evidence:full!==undefined&&full>=0?full+1:ref.evidence};
 })}));
 // Access-only notes never authorize relaying their login/password values
 // (including through excerpts). Only the exact address field may be cited.
 for(const claim of claims)for(const ref of claim.refs){
  const source=snapshot.passages[ref.evidence-1]?.source;
  const access=source&&parseAccessNote(source.content);
  if(access&&(!access.quote||ref.quote!==access.quote||access.privateValues?.some(value=>resolved.answer.toLowerCase().includes(value.toLowerCase()))||
    (claim.kind==='current'&&!sameDocumentedStatement(resolved.units[claim.unit-1].text,access.quote))))return {...fail('unsupported_literal'),literalDiagnostic:{unit:claim.unit,issue:'access_note_action_or_value'}};
 }
 let literalDiagnostic:LiteralDiagnostic|undefined;
 const result=reviewClaims(question,resolved.answer,resolved.units,snapshot.passages,claims,selection,entailmentUnits,diagnostic=>{literalDiagnostic=diagnostic;});
 if(result.verdict!=='supported')return {result,entailmentUnits:[],...(literalDiagnostic?{literalDiagnostic}:{})};
 if(result.unsupportedUnits||result.clarification)return fail('model_rejected');
 // Applicability and sufficiency are semantic decisions. Full-document
 // provenance is checked only when the independent review approves a complete procedure.
 return {result,entailmentUnits};
}
function normalizeCoverageText(value:string):string{
 return value.normalize('NFKC').replace(/\s+/g,' ').trim().toLowerCase();
}

/** Every factual unit is literal from its own cited spans: either the exact
 * documented statement or documented sentences in their original order. */
function unitsAreLiteral(resolved:ResolvedResponsePlan,snapshot:EvidenceSnapshot):boolean{
 const facts=resolved.plan.units.filter(unit=>unit.kind!=='question');
 if(!facts.length)return false;
 return facts.every(unit=>unitIsLiteral(unit,snapshot));
}

function unitIsLiteral(unit:PlannedUnit,snapshot:EvidenceSnapshot):boolean{
 const quotes=unit.refs.map(id=>snapshot.entries.get(id)?.quote).filter((quote):quote is string=>typeof quote==='string');
 return quotes.length>0&&(quotes.some(quote=>sameDocumentedStatement(unit.text,quote))||literalComposition(unit.text,quotes));
}

/** 1-based indexes of the factual units whose text is literal from their own
 * cited spans, in guided service. */
function literalUnitNumbers(resolved:ResolvedResponsePlan,snapshot:EvidenceSnapshot):number[]{
 return resolved.plan.units
  .map((unit,index)=>({unit,index}))
  .filter(({unit})=>unit.kind!=='question'&&unitIsLiteral(unit,snapshot))
  .map(({index})=>index+1);
}

/**
 * Local proof that no documented content was omitted: every sentence of every
 * fully read and cited current document appears literally in the proposal.
 * This is a sufficient condition only; it never approves vague paraphrases and
 * never overrides applicability, scope, safety or entailment.
 */
export function documentedContentFullyPresent(resolved:ResolvedResponsePlan,snapshot:EvidenceSnapshot):boolean{
 const proposal=normalizeCoverageText(resolved.plan.units.map(unit=>unit.text).join(' '));
 if(!proposal)return false;
 const versionIds=new Set<string>();
 for(const unit of resolved.plan.units){
  for(const ref of unit.refs){
   const entry=snapshot.entries.get(ref);
   if(!entry)continue;
   const candidate=snapshot.passages[entry.passage-1];
   if(!candidate)continue;
   const full=fullDocumentPassage(snapshot,candidate.source.documentId);
   if(!full)continue;
   const catalogEntry=snapshot.catalog[full.index];
   if(!catalogEntry||catalogEntry.historical||catalogEntry.accessOnly)continue;
   versionIds.add(full.passage.source.versionId);
  }
 }
 if(!versionIds.size)return false;
 const checked=new Set<string>();
 for(const passage of snapshot.passages){
  const source=passage.source;
  if(!versionIds.has(source.versionId)||checked.has(source.versionId))continue;
  checked.add(source.versionId);
  const fragments=source.content.split(/[\r\n.;:]+/)
   .map(fragment=>normalizeCoverageText(fragment.replace(/^[-*\d)\s]+/,'')))
   .filter(fragment=>fragment.length>=8);
  if(!fragments.length)return false;
  if(!fragments.every(fragment=>proposal.includes(fragment)))return false;
 }
 return checked.size>0;
}

export async function verifyPlannedGrounding(provider:OpenAI,question:string,resolved:ResolvedResponsePlan,snapshot:EvidenceSnapshot,
 local:ReturnType<typeof validatePlannedGrounding>,timeoutMs:number,maxTokens:number,
 onUsage:(usage:{prompt_tokens?:number|null;completion_tokens?:number|null}|undefined)=>void,context:string,requireComplete:boolean,onTrace?:(trace:VerificationTrace)=>void,previousProgress?:import('./investigation-progress.js').InvestigationProgress,nextProgress?:import('./investigation-progress.js').InvestigationProgress,reviewContext?:{mode:'direct'|'guided'|'adaptive'|'complete';repairReportedResult?:NonNullable<import('./investigation-progress.js').ProgressProposal['previousResult']>}):Promise<GroundingResult>{
 if(local.result.verdict!=='supported')return local.result;
 const format=plannedReviewFormat(resolved.plan.units.length);
 onTrace?.({contract:format.json_schema.name});
  const fullEvidence=resolved.versionIds.length>0&&resolved.versionIds.every(id=>
   snapshot.passages.some(p=>p.source.versionId===id&&fullCurrentProcedure(p)));
  const fullCitations=resolved.versionIds.length>0&&resolved.versionIds.every(id=>
   local.result.verdict==='supported'&&local.result.sources.some(s=>s.versionId===id&&!s.historical&&s.ordinal===-1&&
    s.completeDocument===true&&snapshot.passages.some(p=>fullCurrentProcedure(p)&&p.source.documentId===s.documentId&&
     p.source.versionId===s.versionId&&p.source.content===s.content)));

 const system=PROMPTS.plannedReview;
 // Include short lines omitted by indexing for full-document review.
 const evidence=snapshot.catalog.map((entry,index)=>entry.completeDocument?
  {...entry,passage:index+1,fullText:snapshot.passages[index].text}:{...entry,passage:index+1});
 const data=JSON.stringify({question,context:context.slice(0,9000),requireComplete,responseDepth:requireComplete?'complete':reviewContext?.mode??'adaptive',operation:resolved.plan.operation,proposedCoverage:resolved.plan.coverage,
  citedVersionIds:resolved.versionIds,...(requireComplete?{allFullDocumentsRead:fullEvidence,allFullDocumentsCited:fullCitations}:{}),
  units:resolved.plan.units,progress:resolved.plan.progress,previousProgress:previousProgress??null,nextProgress:nextProgress??null,
  repairReportedResult:reviewContext?.repairReportedResult??null,evidence});
 try{
  const response=await provider.chat.completions.create({...chatModelParameters(configuredChatModel(),Math.min(maxTokens,480+8*resolved.plan.units.length),0),
   response_format:format,messages:[{role:'system',content:system},{role:'user',content:data}]},
   {...evalCall({timeout:timeoutMs,maxRetries:0,signal:AbortSignal.timeout(timeoutMs),evalOperation:'independent_review'})});
  onUsage(response.usage);
  const choice=response.choices[0];
  if(choice?.message?.refusal)return rejected('model_refusal','uncertain');
  if(choice?.finish_reason==='length'||choice?.finish_reason==='content_filter')return rejected('model_interrupted','uncertain');
  let raw:unknown;
  try{raw=JSON.parse(choice?.message?.content??'');}catch{return rejected('invalid_json','uncertain');}
  let coverageParseFailure:string|undefined;
  // A documented omission means "documented content was left out", which only
  // makes sense for a complete request. In guided service, future documented
  // steps are not a gap: deliver the reviewed next step as a partial answer,
  // with the server's limitation, instead of abstaining.
  let guidedOmissionDowngraded=false;
  if(!requireComplete&&raw&&typeof raw==='object'){
   const candidate=raw as {decision?:unknown;coverageReview?:{status?:unknown}};
   if(candidate.coverageReview?.status==='documented_omission'&&
      (candidate.decision==='missing_coverage'||candidate.decision==='accepted_partial')){
    raw={...(candidate as Record<string,unknown>),decision:'accepted_partial',coverageReview:{status:'knowledge_gap',gaps:[]}};
    guidedOmissionDowngraded=true;
   }
  }
  const parsed=parsePlannedCoverageReview(raw,resolved.plan.units.length,snapshot,requireComplete,fullEvidence,reason=>{coverageParseFailure=reason;},{tolerateModeCoverage:true});
  if(!parsed){onTrace?.({localFailure:'schema_invalid',...(coverageParseFailure?{coverageParseFailure}:{})});return rejected('schema_invalid','uncertain');}
  const {review,diagnostics}=parsed;
  let coverage=parsed.coverage;
  let coverageLocallyComplete=false;
  if(guidedOmissionDowngraded)onTrace?.({guidedOmissionDowngraded:true});
  // Full literal coverage: the server proves that every sentence of the fully
  // read and cited current document appears in the proposal, in order, and that
  // every factual unit is literal from its own citations. Under that proof a
  // documented omission or an uncertainty about the complete request cannot
  // override the source. Other dimensions and the audit for non-literal text
  // remain independent.
  const completeLiteralCoverage=requireComplete&&fullEvidence&&fullCitations&&
   documentedContentFullyPresent(resolved,snapshot)&&unitsAreLiteral(resolved,snapshot);
  if(completeLiteralCoverage&&(review.decision==='uncertain'||
     (review.decision==='missing_coverage'&&coverage.status==='documented_omission'))){
   coverage={status:'procedure_complete',gaps:[]};
   coverageLocallyComplete=true;
  }
  onTrace?.({coverageReview:coverage,...(coverageLocallyComplete?{coverageLocallyComplete}:{})});
  if(diagnostics.length)onTrace?.({unitReviewDiagnostics:diagnostics});
  let decision=review.decision;
  // The coverage status is the specific, server-checkable claim; when the
  // reviewer approves partially but declares that the turn (or the whole
  // procedure) is covered, the generic verdict must not invent a limitation.
  // Complete coverage still requires the server's full-evidence proof below.
  let coverageNormalized=false;
  if(decision==='accepted_partial'&&coverage.status===(requireComplete?'procedure_complete':'turn_sufficient')){
   decision='accepted';
   coverageNormalized=true;
  }
  onTrace?.({...(coverageNormalized?{coverageNormalized}:{})});
  if(coverageLocallyComplete)decision='accepted';
  // A guided answer composed only of documented sentences from its cited
  // current spans is literal. An uncertainty about applicability cannot
  // override the source that literally instructs those words, so the server
  // resolves that single dimension by proof instead of abstaining.
  const guidedService=reviewContext?.mode==='guided';
  const literalGuidedAnswer=guidedService&&unitsAreLiteral(resolved,snapshot);
  let applicability=review.applicability;
  let literalApplicabilityProven=false;
  if(literalGuidedAnswer&&review.applicability==='uncertain'&&review.scope==='matched'){
   applicability='applicable';
   literalApplicabilityProven=true;
   if(decision==='uncertain'){
    decision='accepted';
    if(coverage.status!=='procedure_complete')coverage={status:'turn_sufficient',gaps:[]};
   }
  }
  // Per-unit uncertainty about a verbatim documented sentence is resolved by
  // the same literal proof. Other per-unit issues keep blocking, and a unit
  // that paraphrases its citation still needs the independent reviewer.
  const literalUnits=literalUnitNumbers(resolved,snapshot);
  const closingQuestion=resolved.plan.units.length>0&&resolved.plan.units[resolved.plan.units.length-1]?.kind==='question'&&
   !!resolved.plan.progress?.next?resolved.plan.units.length:0;
  const resolvedUncertainty=guidedService&&(literalUnits.length>0||closingQuestion>0);
  let literalUncertaintyProven=false;
  if(resolvedUncertainty){
   const ignorable=(unit:number)=>literalUnits.includes(unit)||unit===closingQuestion;
   const unresolved=diagnostics.filter(diagnostic=>!(diagnostic.issue==='uncertain'&&ignorable(diagnostic.unit)));
   if(unresolved.length===0&&diagnostics.length>0){
    literalUncertaintyProven=true;
    if(decision==='uncertain'&&applicability!=='inapplicable'&&review.scope==='matched'){
     decision='accepted';
     if(coverage.status!=='procedure_complete')coverage={status:'turn_sufficient',gaps:[]};
    }
   }
  }
  onTrace?.({applicability,scope:review.scope,...(literalApplicabilityProven?{literalApplicabilityProven}:{}),...(literalUncertaintyProven?{literalUncertaintyProven}:{}),...(requireComplete?{allFullDocumentsRead:fullEvidence,allFullDocumentsCited:fullCitations}:{})});
  if(decision!=='accepted'&&decision!=='accepted_partial'){
   const verdict=decision==='unresolved_conflict'?'conflict':decision==='uncertain'?'uncertain':'unsupported';
   const issue:GroundingReviewIssue=decision==='uncertain'?'other':decision;
   onTrace?.({providerDecision:decision,providerVerdict:verdict,providerIssue:issue,coverage:'not_applicable'});
   return rejected(verdict==='conflict'?'conflicting_evidence':verdict==='uncertain'?'model_uncertain':decision==='missing_coverage'?'incomplete_procedure':'model_rejected',verdict,issue);
  }
  // Never let a positive sufficiency verdict override an independently
  // negative applicability or scope decision, including partial responses.
  if(applicability!=='applicable'||review.scope!=='matched'){
   const verdict=review.applicability==='ambiguous'?'conflict':applicability==='uncertain'||review.scope==='uncertain'?'uncertain':'unsupported';
   const issue:GroundingReviewIssue=verdict==='conflict'?'unresolved_conflict':verdict==='uncertain'?'other':'wrong_scope';
   onTrace?.({providerDecision:decision,providerVerdict:verdict,providerIssue:issue,coverage:'not_applicable'});
   return rejected(verdict==='conflict'?'conflicting_evidence':verdict==='uncertain'?'model_uncertain':'model_rejected',verdict,issue);
  }
  // A global approval cannot hide a literal but irrelevant unit, an invalid
  // progress question or an uncertain per-unit judgment.
  // An explicit complete request must restate every documented step, including
  // a step already reported in a guided turn; that repetition is justified and
  // is not a blocking unit review issue.
  const blockingDiagnostics=diagnostics.filter(diagnostic=>
   !(requireComplete&&diagnostic.issue==='repeated_completed_step')&&
   !(completeLiteralCoverage&&diagnostic.issue==='uncertain')&&
   !(guidedService&&diagnostic.issue==='uncertain'&&
     (literalUnits.includes(diagnostic.unit)||diagnostic.unit===closingQuestion)));
  if(blockingDiagnostics.length){
   const issue=blockingDiagnostics.some(d=>d.issue==='invalid_question'||d.issue==='untracked_progress')?'invalid_question':blockingDiagnostics.some(d=>d.issue==='uncertain')?'model_uncertain':'model_rejected';
   const verdict=issue==='model_uncertain'?'uncertain':'unsupported';
   onTrace?.({providerDecision:decision,providerVerdict:verdict,providerIssue:issue==='model_rejected'?'wrong_scope':'other',localFailure:issue,coverage:'not_applicable'});
   return rejected(issue,verdict,issue==='model_rejected'?'wrong_scope':'other');
  }
  const partial=decision==='accepted_partial';
  onTrace?.({providerDecision:decision,providerVerdict:'supported',providerIssue:partial?'missing_coverage':'none',
   coverage:partial?'partial':requireComplete?'complete':'not_applicable',...(requireComplete?{allFullDocumentsRead:fullEvidence,allFullDocumentsCited:fullCitations}:{})});
  // Semantic sufficiency cannot replace proof that the cited current versions
  // were actually available in full to the reviewer. Access notes are not procedures.
  if(requireComplete&&!partial&&(!fullEvidence||!fullCitations||!resolved.plan.units.some(unit=>['current','instruction','configuration_value'].includes(unit.kind)))){
   onTrace?.({localFailure:'incomplete_procedure'});
   return rejected('incomplete_procedure','unsupported','missing_coverage');
  }
  const onlyAccessNotes=local.result.sources.length>0&&local.result.sources.every(source=>!!parseAccessNote(source.content));
  return {...local.result,reviewedSufficiency:partial?'partial':'sufficient',
   ...(requireComplete&&!partial?{completeProcedureVerified:true as const}:{}),
   ...(partial?{answer:local.result.answer+(onlyAccessNotes?'\n\nA ficha registra o endereço, mas não descreve as etapas do procedimento.':'')+'\n\nA orientação se limita à parte documentada do pedido.'}:{})};
 }catch(error){return rejected(incompatibleStructuredOutput(error)?'provider_incompatible':'provider_error','uncertain');}
}
