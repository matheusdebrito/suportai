import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import type OpenAI from 'openai';
import type {Source} from './retrieval.js';
import {fullDocumentPassage,TurnEvidenceIndex,composeGroundedAnswerToolFor,resolveResponsePlan,resolveResponsePlanDetailed,parsePlannedReview,parsePlannedUnitReview,parsePlannedCoverageReview,parseCoverageReview,plannedReviewFormat,plannedReviewDecisions} from './response-plan.js';
import {validatePlannedGrounding,verifyPlannedGrounding} from './agent-verifier.js';
const source=(title:string,content:string,completeDocument=false):Source=>({documentId:randomUUID(),versionId:randomUUID(),versionNumber:1,title,ordinal:completeDocument?-1:0,content,score:1,completeDocument});
const proposal=(text:string,refs:string[],coverage:'sufficient'|'partial'='sufficient')=>({operation:'Inspeção',coverage,units:[{kind:'current',text,refs}],progress:null});
// Existing cases exercise global verdicts with an explicitly successful unit review.
const provider=(value:unknown,calls:any[]=[],raw=false)=>({chat:{completions:{create:async(req:any)=>{
 calls.push(req);
 const data=JSON.parse(req.messages[1].content),decision=(value as {decision?:string})?.decision;
 const coverageReview=decision==='accepted'?{status:data.requireComplete?'procedure_complete':'turn_sufficient',gaps:[]}:
  decision==='accepted_partial'?{status:'knowledge_gap',gaps:[]}:
  decision==='missing_coverage'?{status:'documented_omission',gaps:[{kind:'action',ref:data.evidence[0].spans.at(-1).id,passage:null,quote:null}]}:
  {status:'not_assessed',gaps:[]};
 const review=raw?value:{...value as object,coverageReview,unitReviews:Object.fromEntries(data.units.map((_:unknown,i:number)=>['u'+(i+1),'relevant']))};
 return {choices:[{message:{content:JSON.stringify(review)},finish_reason:'stop'}]};
}}}}) as unknown as OpenAI;
test('the fully read document passage is resolved by document identity, not by position',()=>{
 const full=source('Impressora de etiquetas','Antes da calibração, confirme que a impressora pertence ao laboratório.\nConfira o alinhamento.\nFeche a tampa.',true);
 const indexed={...full,ordinal:0,completeDocument:false,content:'Confira o alinhamento.'};
 const snap=new TurnEvidenceIndex().snapshot([indexed,full]);
 const found=fullDocumentPassage(snap,full.documentId,full.versionId);
 assert.ok(found);
 assert.equal(found?.passage.source.documentId,full.documentId);
 assert.equal(found?.passage.source.ordinal,-1);
 assert.equal(found?.passage.source.completeDocument,true);
 assert.equal(fullDocumentPassage(snap,'documento-inexistente',full.versionId),null);
 assert.equal(fullDocumentPassage(snap,full.documentId,randomUUID()),null);
});
test('evidence identifiers survive reordering but never grant access to evicted or replaced passages',()=>{
 const index=new TurnEvidenceIndex(),a=source('A','Abra o painel.'),b=source('B','Confira a proteção.');
 const first=index.snapshot([a,b]),id=first.catalog[0].spans[0].id;
 assert.equal(index.snapshot([b,a]).catalog[1].spans[0].id,id);
 assert.equal(resolveResponsePlan(proposal('Abra o painel.',[id]),index.snapshot([b])),null);
 assert.equal(resolveResponsePlan(proposal('Abra o painel.',[id]),index.snapshot([{...a,content:'Feche o painel.'}])),null);
});
test('plans resolve exact references and reject fabricated or unsupported structure',()=>{
 const snap=new TurnEvidenceIndex().snapshot([source('A','Abra o painel.')]);
 const id=snap.catalog[0].spans[0].id;
 const resolved=resolveResponsePlan(proposal('Entre no painel.',[id]),snap)!;
 assert.deepEqual(resolved.claims,[{unit:1,kind:'current',refs:[{evidence:1,quote:'Abra o painel.'}]}]);
 for(const raw of [proposal('Entre no painel. [1]',[id]),proposal('Entre no painel.',[]),proposal('Entre no painel.',['unknown']),proposal('Entre no painel.',[id,id]),{...proposal('Entre no painel.',[id]),extra:true}])assert.equal(resolveResponsePlan(raw,snap),null);
 const local=validatePlannedGrounding(resolved,snap,'Como faço a inspeção?');
 assert.equal(local.result.verdict,'supported');assert.equal(local.entailmentUnits.length,1);
});
test('complete procedure requires actual full evidence, not a generator or reviewer assertion',async()=>{
 const doc=source('A','Abra o painel.');
 const snap=new TurnEvidenceIndex().snapshot([doc]);
 for(const coverage of ['sufficient','partial'] as const){
  const resolved=resolveResponsePlan(proposal('Abra o painel.',[snap.catalog[0].spans[0].id],coverage),snap)!;
  const local=validatePlannedGrounding(resolved,snap,'Me passe tudo');
  assert.equal(local.result.verdict,'supported');
  const result=await verifyPlannedGrounding(provider({applicability:'applicable',scope:'matched',decision:'accepted'}),'Me passe tudo',resolved,snap,local,1000,1000,()=>{},'Me passe tudo',true);
  assert.deepEqual(result,{verdict:'unsupported',reason:'incomplete_procedure',issue:'missing_coverage'});
 }
});
test('independent reviewer sees alternatives and can reject a perfectly cited wrong-scope plan',async()=>{
 const a=source('Bancada Coral','Abra o painel Coral.'),b=source('Bancada Jade','Abra o painel Jade.');
 const snap=new TurnEvidenceIndex().snapshot([a,b]),calls:any[]=[];
 const resolved=resolveResponsePlan(proposal('Abra o painel Coral.',[snap.catalog[0].spans[0].id]),snap)!;
 const result=await verifyPlannedGrounding(provider({applicability:'inapplicable',scope:'mismatch',decision:'wrong_scope'},calls),
 'Bancada Jade',resolved,snap,validatePlannedGrounding(resolved,snap,'Bancada Jade'),1000,1000,()=>{},'Bancada Jade',false);
 assert.deepEqual(result,{verdict:'unsupported',reason:'model_rejected',issue:'wrong_scope'});
 assert.deepEqual(JSON.parse(calls[0].messages[1].content).evidence.map((s:any)=>s.versionId),[a.versionId,b.versionId]);
});
test('planned access-only note cannot disclose a login or password through answer or excerpt',()=>{
 const snap=new TurnEvidenceIndex().snapshot([source('Acesso','IP: 192.0.2.40 login: conta-fixture senha: valor-fixture')]);
 assert.deepEqual(snap.catalog[0].spans.map(s=>s.text),['IP: 192.0.2.40']);
 assert.equal(snap.catalog[0].accessOnly,true);
 assert.doesNotMatch(JSON.stringify(snap.catalog),/conta-fixture|valor-fixture/);
 const resolved=resolveResponsePlan(proposal('Use valor-fixture.',[snap.catalog[0].spans[0].id]),snap)!;
 assert.deepEqual(validatePlannedGrounding(resolved,snap,'Como acesso?').result,{verdict:'unsupported',reason:'unsupported_literal'});
});
test('planned review requires explicit applicability, scope and a single sufficiency decision; old or malformed objects fail closed',()=>{
 for(const decision of plannedReviewDecisions){const review={applicability:'applicable',scope:'matched',decision};assert.deepEqual(parsePlannedReview(review),review);}
 assert.equal(parsePlannedReview({decision:'accepted'}),null);
 assert.equal(parsePlannedReview({applicability:'maybe',scope:'matched',decision:'accepted'}),null);
 for(const value of [null,{}, {decision:'probably'}, {decision:'accepted',issue:'unsafe_content'},
  {verdict:'supported',coverage:'complete',issue:'missing_coverage'},
  {verdict:'unsupported',coverage:'not_applicable',issue:'none'}])assert.equal(parsePlannedReview(value),null);
});
test('independent review decides sufficiency for the current question, not agreement with generator coverage',async()=>{
 const snap=new TurnEvidenceIndex().snapshot([source('Inspeção','Abra o painel.')]);
 for(const [hint,decision,expected] of [['partial','accepted','sufficient'],['sufficient','accepted_partial','partial']] as const){
  const resolved=resolveResponsePlan(proposal('Abra o painel.',[snap.catalog[0].spans[0].id],hint),snap)!;
  const local=validatePlannedGrounding(resolved,snap,'Qual a primeira ação?');
  const result=await verifyPlannedGrounding(provider({applicability:'applicable',scope:'matched',decision}),'Qual a primeira ação?',resolved,snap,local,1000,1000,()=>{},'Pedido pontual',false);
  assert.equal(result.verdict,'supported');if(result.verdict!=='supported')throw Error('Expected supported');
  assert.equal(result.reviewedSufficiency,expected);assert.equal(result.completeProcedureVerified,undefined);
  assert.equal(result.answer.includes('parte documentada'),expected==='partial');
 }
});
test('a reviewer-approved partial full-procedure request never certifies completeness',async()=>{
 const snap=new TurnEvidenceIndex().snapshot([source('Inspeção','Abra o painel.')]);
 const resolved=resolveResponsePlan(proposal('Abra o painel.',[snap.catalog[0].spans[0].id]),snap)!;
 const local=validatePlannedGrounding(resolved,snap,'Me passe tudo');
 const result=await verifyPlannedGrounding(provider({applicability:'applicable',scope:'matched',decision:'accepted_partial'}),'Me passe tudo',resolved,snap,local,1000,1000,()=>{},'Me passe tudo',true);
 assert.equal(result.verdict,'supported');if(result.verdict!=='supported')throw Error('Expected supported');
 assert.equal(result.reviewedSufficiency,'partial');assert.equal(result.completeProcedureVerified,undefined);assert.match(result.answer,/parte documentada/);
});

test('local plan diagnostics distinguish malformed units, unknown spans and unsafe questions',()=>{
 const snap=new TurnEvidenceIndex().snapshot([source('Inspeção','Abra o painel.')]);
 const id=snap.catalog[0].spans[0].id;
 assert.deepEqual(resolveResponsePlanDetailed(proposal('Abra o painel.',['unknown']),snap),{ok:false,reason:'invalid_reference',unit:1,referenceIssue:'unknown_id'});
 assert.deepEqual(resolveResponsePlanDetailed(proposal('Abra o painel.',[]),snap),{ok:false,reason:'missing_reference',unit:1});
 assert.deepEqual(resolveResponsePlanDetailed(proposal('Abra o painel. [1]',[id]),snap),{ok:false,reason:'fabricated_citation',unit:1});
 assert.deepEqual(resolveResponsePlanDetailed({...proposal('Abra o painel.',[id]),units:[{kind:'current',text:'Abra o painel.',refs:[id]},{kind:'question',text:'Qual é sua senha?',refs:[]}]},snap),{ok:false,reason:'invalid_question',unit:2});
 const good=resolveResponsePlanDetailed({...proposal(' Abra o painel. ',[id]),progress:{previousResult:'invalid'}},snap);
 assert.ok(good.ok);assert.equal(good.memoryIssue,'malformed_progress');assert.equal(good.value.plan.progress,null);assert.equal(good.value.answer,'Abra o painel.');
});
test('full document review sees unindexed short lines and cannot certify a truncated document',async()=>{
 const doc=source('Rotina','Abra o painel.\nOK\nFeche a proteção.',true);
 const snap=new TurnEvidenceIndex().snapshot([doc]),calls:any[]=[];
 const resolved=resolveResponsePlan(proposal('Abra o painel.',[snap.catalog[0].spans[0].id]),snap)!;
 await verifyPlannedGrounding(provider({applicability:'applicable',scope:'matched',decision:'missing_coverage'},calls),'Tudo',resolved,snap,validatePlannedGrounding(resolved,snap,'Tudo'),1000,1000,()=>{},'Tudo',true);
 assert.equal(JSON.parse(calls[0].messages[1].content).evidence[0].fullText,doc.content);
 const truncated=new TurnEvidenceIndex().snapshot([{...doc,content:'Abra o painel.\n'+'x'.repeat(10000)}]);
 assert.equal(truncated.catalog[0].completeDocument,false);
 const r=resolveResponsePlan(proposal('Abra o painel.',[truncated.catalog[0].spans[0].id]),truncated)!;
 const result=await verifyPlannedGrounding(provider({applicability:'applicable',scope:'matched',decision:'accepted'}),'Tudo',r,truncated,validatePlannedGrounding(r,truncated,'Tudo'),1000,1000,()=>{},'Tudo',true);
 assert.equal(result.verdict,'unsupported');
});

test('a short integral procedure can be certified, but an access-only record cannot',async()=>{
 const cases=[
  {doc:source('Inspeção','Abra o painel.',true),text:'Abra o painel.',complete:true},
  {doc:source('Acesso','IP: 192.0.2.53',true),text:'IP: 192.0.2.53',complete:false}
 ];
 for(const {doc,text,complete} of cases){
  const snap=new TurnEvidenceIndex().snapshot([doc]);
  const resolved=resolveResponsePlan(proposal(text,[snap.catalog[0].spans[0].id]),snap)!;
  const local=validatePlannedGrounding(resolved,snap,'Me passe tudo');
  const calls:any[]=[];
  const result=await verifyPlannedGrounding(provider({applicability:'applicable',scope:'matched',decision:'accepted'},calls),'Me passe tudo',resolved,snap,local,1000,1000,()=>{},'Tudo',true);
  if(complete){
   assert.equal(result.verdict,'supported');
   if(result.verdict==='supported')assert.equal(result.completeProcedureVerified,true);
   assert.equal(JSON.parse(calls[0].messages[1].content).evidence[0].fullText,doc.content);
  }else assert.deepEqual(result,{verdict:'unsupported',reason:'incomplete_procedure',issue:'missing_coverage'});
 }
});
test('complete plans require integral proof for every cited version, not just the first',async()=>{
 const a=source('Inspeção','Abra o painel.',true),b=source('Proteção','Feche a proteção.');
 const snap=new TurnEvidenceIndex().snapshot([a,b]);
 const resolved=resolveResponsePlan({...proposal(a.content,[snap.catalog[0].spans[0].id]),
  units:[{kind:'current',text:a.content,refs:[snap.catalog[0].spans[0].id]},
   {kind:'current',text:b.content,refs:[snap.catalog[1].spans[0].id]}]},snap)!;
 const local=validatePlannedGrounding(resolved,snap,'Tudo');
 assert.equal(local.result.verdict,'supported');
 const result=await verifyPlannedGrounding(provider({applicability:'applicable',scope:'matched',decision:'accepted'}),'Tudo',resolved,snap,local,1000,1000,()=>{},'Tudo',true);
 assert.deepEqual(result,{verdict:'unsupported',reason:'incomplete_procedure',issue:'missing_coverage'});
});

test('mixed credential-bearing knowledge never appears in the evidence catalog',()=>{
 const bad=source('Configuração','Abra o painel.\nSenha padrão: fixture-short',true);
 const good=source('Inspeção','Confira a luz de estado.',true);
 const snap=new TurnEvidenceIndex().snapshot([bad,good]);
 assert.deepEqual(snap.catalog.map(s=>s.versionId),[good.versionId]);
 assert.doesNotMatch(JSON.stringify(snap.catalog),/fixture-short/);
 assert.equal(resolveResponsePlan(proposal('Senha padrão: fixture-short',[snap.catalog[0].spans[0].id]),snap),null);
});

test('reference diagnostics distinguish stale, duplicate and excessive IDs; schema contains only active IDs',()=>{
 const index=new TurnEvidenceIndex(),a=source('A','Abra o painel.'),b=source('B','Feche a proteção.');
 const first=index.snapshot([a,b]),old=first.catalog[0].spans[0].id;
 const current=index.snapshot([b]),id=current.catalog[0].spans[0].id;
 assert.deepEqual(resolveResponsePlanDetailed(proposal('Abra o painel.',[old]),current),{ok:false,reason:'invalid_reference',unit:1,referenceIssue:'unavailable_id'});
 assert.deepEqual(resolveResponsePlanDetailed(proposal('Feche a proteção.',[id,id]),current),{ok:false,reason:'invalid_reference',unit:1,referenceIssue:'duplicate_id'});
 assert.deepEqual(resolveResponsePlanDetailed(proposal('Feche a proteção.',[id,id,id,id]),current),{ok:false,reason:'invalid_reference',unit:1,referenceIssue:'too_many_refs'});
 const schema=composeGroundedAnswerToolFor(current);
 assert.ok(JSON.stringify(schema).includes(JSON.stringify([id])));
 assert.ok(!JSON.stringify(schema).includes(JSON.stringify(old)));
});

test('an accepted or partial verdict cannot override unresolved applicability or mismatched scope',async()=>{
 const a=source('Terminal Safira','Somente na edição Safira. Abra o painel.'),b=source('Terminal Topázio','Somente na edição Topázio. Feche a proteção.');
 const snap=new TurnEvidenceIndex().snapshot([a,b]);
 const resolved=resolveResponsePlan(proposal('Abra o painel.',[snap.catalog[0].spans.at(-1)!.id]),snap)!;
 const local=validatePlannedGrounding(resolved,snap,'Como configuro o terminal?');
 assert.equal(local.result.verdict,'supported');
 for(const decision of ['accepted','accepted_partial']){
  const result=await verifyPlannedGrounding(provider({applicability:'ambiguous',scope:'matched',decision}),'Como configuro o terminal?',resolved,snap,local,1000,1000,()=>{},'Sem edição informada',false);
  assert.deepEqual(result,{verdict:'conflict',reason:'conflicting_evidence',issue:'unresolved_conflict'});
  const wrong=await verifyPlannedGrounding(provider({applicability:'applicable',scope:'mismatch',decision}),'Como configuro o terminal?',resolved,snap,local,1000,1000,()=>{},'Outro objetivo',false);
  assert.deepEqual(wrong,{verdict:'unsupported',reason:'model_rejected',issue:'wrong_scope'});
 }
});
test('access records ground only the exact literal address, never an action',()=>{
 const snap=new TurnEvidenceIndex().snapshot([source('Ficha de acesso','IP: 192.0.2.53')]);
 const id=snap.catalog[0].spans[0].id;
 const bad=resolveResponsePlan(proposal('Acesse o sistema em 192.0.2.53.',[id]),snap)!;
 assert.deepEqual(validatePlannedGrounding(bad,snap,'Como faço o procedimento?').result,{verdict:'unsupported',reason:'unsupported_literal'});
 const good=resolveResponsePlan(proposal('IP: 192.0.2.53',[id],'partial'),snap)!;
 assert.equal(validatePlannedGrounding(good,snap,'Como faço o procedimento?').result.verdict,'supported');
});

test('tool schema enforces the same bounded units and references as the resolver',()=>{
 const snap=new TurnEvidenceIndex().snapshot([source('Inspeção','Abra o painel.\nFeche a proteção.\nConfira o indicador.\nRegistre o resultado.')]);
 const tool=composeGroundedAnswerToolFor(snap);
 assert.equal(tool.type,'function');
 if(tool.type!=='function')throw Error('Expected function tool');
 const schema=tool.function.parameters as any;
 assert.equal(schema.properties.units.minItems,1);
 assert.equal(schema.properties.units.maxItems,20);
 const branches=schema.properties.units.items.anyOf;
 assert.equal(branches[0].properties.refs.maxItems,3);
 assert.equal(branches[0].properties.refs.minItems,1);
 assert.equal(branches[1].properties.refs.maxItems,1);
 assert.deepEqual(branches[1].properties.text.enum,['']);
 assert.equal(branches[2].properties.refs.maxItems,0);
 const spans=snap.catalog[0].spans;
 assert.equal(spans.length,4);
 const invalid=proposal(spans.map(s=>s.text).join(' '),spans.map(s=>s.id));
 assert.deepEqual(resolveResponsePlanDetailed(invalid,snap),{ok:false,reason:'invalid_reference',unit:1,referenceIssue:'too_many_refs'});
 const valid=resolveResponsePlan({...invalid,units:spans.map(s=>({kind:'current',text:s.text,refs:[s.id]}))},snap)!;
 assert.equal(valid.claims.length,4);
 const local=validatePlannedGrounding(valid,snap,'Me passe todos os passos');
 assert.equal(local.result.verdict,'supported');
 assert.equal(local.entailmentUnits.length,0);
});

test('documented values are rendered by the server and never carry an invented action or private value',async()=>{
 const note=source('Ficha de acesso','IP: 192.0.2.53 login: conta-fixture senha: valor-fixture');
 const doc=source('Inspeção','Abra o painel.');
 const snapshot=new TurnEvidenceIndex().snapshot([note,doc]);
 const id=snapshot.catalog[0].spans[0].id;
 const raw={operation:'Inspeção',coverage:'partial',units:[{kind:'documented_value',text:'',refs:[id]}],progress:null};
 const resolved=resolveResponsePlan(raw,snapshot)!;
 assert.equal(resolved.answer,'IP: 192.0.2.53');
 assert.equal(resolved.plan.units[0].kind,'documented_value');
 assert.equal(resolved.claims[0].kind,'current');
 assert.doesNotMatch(JSON.stringify(resolved),/conta-fixture|valor-fixture/);
 const local=validatePlannedGrounding(resolved,snapshot,'Qual o procedimento?');
 assert.equal(local.result.verdict,'supported');
 assert.equal(local.entailmentUnits.length,0);
 const result=await verifyPlannedGrounding(provider({applicability:'applicable',scope:'matched',decision:'accepted_partial'}),'Qual o procedimento?',resolved,snapshot,local,1000,1000,()=>{},'Inspeção',true);
 assert.equal(result.verdict,'supported');
 if(result.verdict==='supported'){assert.equal(result.completeProcedureVerified,undefined);assert.match(result.answer,/não descreve as etapas/);}
 const conflict=await verifyPlannedGrounding(provider({applicability:'ambiguous',scope:'matched',decision:'accepted_partial'}),'Qual o procedimento?',resolved,snapshot,local,1000,1000,()=>{},'Inspeção',false);
 assert.equal(conflict.verdict,'conflict');
 for(const unit of [{kind:'documented_value',text:'Acesse o sistema',refs:[id]},
  {kind:'documented_value',text:'',refs:[snapshot.catalog[1].spans[0].id]},
  {kind:'documented_value',text:'',refs:[id,id]},
  {kind:'documented_value',text:'',refs:['unknown']}])assert.equal(resolveResponsePlan({...raw,units:[unit]},snapshot),null);
 const historical=new TurnEvidenceIndex().snapshot([{...note,historical:true}]);
 assert.equal(resolveResponsePlan({...raw,units:[{kind:'documented_value',text:'',refs:[historical.catalog[0].spans[0].id]}]},historical),null);
});
test('literal diagnostics identify the failing unit without leaking the rejected value',()=>{
 const snapshot=new TurnEvidenceIndex().snapshot([source('Rede','Porta 5070. IP: 192.0.2.53.')]);
 const spans=snapshot.catalog[0].spans;
 const r=resolveResponsePlan(proposal('Use a porta 5071.',spans.map(s=>s.id)),snapshot)!;
 const local=validatePlannedGrounding(r,snapshot,'Qual a porta?');
 assert.deepEqual(local.result,{verdict:'unsupported',reason:'unsupported_literal'});
 assert.deepEqual(local.literalDiagnostic,{unit:1,issue:'unsupported_number'});
 assert.doesNotMatch(JSON.stringify(local),/5071/);
});

test('an access-only value never certifies a procedure even when the full version contains other instructions',async()=>{
 const full=source('Inspeção','IP: 192.0.2.53\nAbra o painel.',true);
 const partial={...full,ordinal:0,completeDocument:false,content:'IP: 192.0.2.53'};
 const snap=new TurnEvidenceIndex().snapshot([partial,full]);
 const raw={operation:'Inspeção',coverage:'sufficient',units:[{kind:'documented_value',text:'',refs:[snap.catalog[0].spans[0].id]}],progress:null};
 const resolved=resolveResponsePlan(raw,snap)!;
 const local=validatePlannedGrounding(resolved,snap,'Me passe o procedimento todo');
 assert.equal(local.result.verdict,'supported');
 const result=await verifyPlannedGrounding(provider({applicability:'applicable',scope:'matched',decision:'accepted'}),'Me passe o procedimento todo',resolved,snap,local,1000,1000,()=>{},'Inspeção',true);
 assert.deepEqual(result,{verdict:'unsupported',reason:'incomplete_procedure',issue:'missing_coverage'});
});

test('per-unit relevance is mandatory even for a literal plan and a positive global verdict',async()=>{
 const a=source('Inspeção','Abra o painel.'),b=source('Rotina distinta','Imprima o recibo.');
 const snap=new TurnEvidenceIndex().snapshot([a,b]);
 const resolved=resolveResponsePlan({...proposal(a.content,[snap.catalog[0].spans[0].id]),units:[
  {kind:'current',text:a.content,refs:[snap.catalog[0].spans[0].id]},
  {kind:'current',text:b.content,refs:[snap.catalog[1].spans[0].id]}
 ]},snap)!;
 const local=validatePlannedGrounding(resolved,snap,'Como inspeciono?');
 assert.equal(local.entailmentUnits.length,0);
 const global={applicability:'applicable',scope:'matched',decision:'accepted'};
 const review={...global,coverageReview:{status:'turn_sufficient',gaps:[]},unitReviews:{u1:'relevant',u2:'unrelated'}};
 const traces:import('./agent-verifier.js').VerificationTrace[]=[];
 const result=await verifyPlannedGrounding(provider(review,[],true),'Como inspeciono?',resolved,snap,local,1000,1000,()=>{},'Inspeção',false,t=>traces.push(t));
 assert.deepEqual(result,{verdict:'unsupported',reason:'model_rejected',issue:'wrong_scope'});
 assert.ok(traces.some(t=>t.unitReviewDiagnostics?.[0]?.unit===2));
 assert.equal(parsePlannedUnitReview(global,2),null);
 assert.equal(parsePlannedUnitReview({...global,unitReviews:{u1:'relevant',u3:'relevant'}},2),null);
 assert.deepEqual(plannedReviewFormat(2).json_schema.schema.properties.unitReviews.required,['u1','u2']);
});

test('configuration values preserve literal notation and remain subject to independent scope review',async()=>{
 const doc=source('Configuração do terminal','Formato: CSV\n- [ ] Sincronização externa\n| Categoria | Azul |',true);
 const snap=new TurnEvidenceIndex().snapshot([doc]);
 const spans=snap.catalog[0].spans;
 assert.equal(spans[1].notation,'checkbox');assert.equal(spans[1].checked,false);
 assert.equal(spans[2].notation,'table_row');
 const raw={operation:'Configuração do terminal',coverage:'sufficient',units:spans.map(s=>({kind:'configuration_value',text:'',refs:[s.id]})),progress:null};
 const r=resolveResponsePlan(raw,snap)!;
 assert.ok(r);assert.equal(r.answer,doc.content);
 assert.equal(validatePlannedGrounding(r,snap,'Informe os parâmetros').entailmentUnits.length,0);
 assert.equal(resolveResponsePlan({...raw,units:[{kind:'configuration_value',text:'Ative a opção',refs:[spans[1].id]}]},snap),null);
 const result=await verifyPlannedGrounding(provider({applicability:'applicable',scope:'matched',decision:'accepted'}),'Configuração do terminal',r,snap,validatePlannedGrounding(r,snap,'Configuração do terminal'),1000,1000,()=>{},'Configuração do terminal',true);
 assert.equal(result.verdict,'supported');
});
test('flattened checklists expose bounded exact entries without removing original context',()=>{
 const content='Na bancada fictícia - [ ] Abra o painel - [x] Confira a trava - [ ] Selecione a categoria';
 const snap=new TurnEvidenceIndex().snapshot([source('Rotina',content)]);
 const spans=snap.catalog[0].spans;
 assert.equal(spans[0].text,content);
 assert.ok(spans.some(s=>s.text==='- [x] Confira a trava'&&s.checked===true));
 assert.ok(spans.every(s=>content.includes(s.text)));
});

test('a truncated configuration line cannot be rendered as a complete literal',()=>{
 const doc=source('Configuração','Campo: '+('texto longo '.repeat(40)),true);
 const snap=new TurnEvidenceIndex().snapshot([doc]);
 assert.ok(snap.catalog[0].spans.length>1);
 assert.ok(snap.catalog[0].spans.every(s=>s.notation===undefined));
 const raw={operation:'Configuração',coverage:'partial',units:[{kind:'configuration_value',text:'',refs:[snap.catalog[0].spans[0].id]}],progress:null};
 assert.equal(resolveResponsePlan(raw,snap),null);
});


test('LUNA-07: mixed catalog constrains access-only references to server-rendered values',()=>{
 const access:Source={documentId:'00000000-0000-4000-8000-000000000001',versionId:'00000000-0000-4000-8000-000000000002',versionNumber:1,ordinal:0,title:'Painel fictício',content:'IP: 192.0.2.53 login: conta-fixture senha: valor-fixture',score:1};
 const procedure:Source={...access,documentId:'00000000-0000-4000-8000-000000000003',versionId:'00000000-0000-4000-8000-000000000004',title:'Inspeção',content:'Confira a luz indicadora.'};
 const snapshot=new TurnEvidenceIndex().snapshot([access,procedure]);
 const entry=snapshot.catalog.find(e=>e.accessOnly);
 assert.ok(entry);
 assert.ok(entry.spans.length);
 const addressId=entry.spans[0].id;
 const tool=composeGroundedAnswerToolFor(snapshot) as any;
 const branches=tool.function.parameters.properties.units.items.anyOf;
 const address=branches.find((b:any)=>b.properties.kind.enum.includes('documented_value'));
 const facts=branches.find((b:any)=>b.properties.kind.enum.includes('instruction'));
 assert.deepEqual(address.properties.kind.enum,['documented_value']);
 assert.deepEqual(address.properties.refs.items.enum,[addressId]);
 assert.ok(!facts.properties.refs.items.enum.includes(addressId));
 assert.deepEqual(address.properties.text.enum,['']);
});


test('LUNA-13: planned audit pairs each citation with the validated source identity',()=>{
 const a=source('Terminal de testes','Confira a indicação.');
 const b=source('Proteção de testes','Mantenha a proteção fechada.');
 const snap=new TurnEvidenceIndex().snapshot([a,b]);
 const resolved=resolveResponsePlan(proposal('Verifique a indicação e mantenha a proteção fechada.',snap.catalog.map(e=>e.spans[0].id)),snap)!;
 const local=validatePlannedGrounding(resolved,snap,'Como inspeciono?');
 assert.equal(local.result.verdict,'supported');
 assert.deepEqual(local.entailmentUnits[0].quotes,[a.content,b.content]);
 assert.deepEqual(local.entailmentUnits[0].sourceContext,[a,b].map(s=>({title:s.title,versionNumber:s.versionNumber,historical:false,documentId:s.documentId,versionId:s.versionId})));
});


test('LUNA-12/15: strict coverage contract distinguishes turn sufficiency and full procedure completion',()=>{
 const doc=source('Rotina de testes','Abra o painel e feche a proteção.',true),snap=new TurnEvidenceIndex().snapshot([doc]);
 const raw={applicability:'applicable',scope:'matched',decision:'accepted',unitReviews:{u1:'relevant'},coverageReview:{status:'procedure_complete',gaps:[]}};
 assert.equal(plannedReviewFormat(1).json_schema.name,'planned_grounding_review_v5');
 assert.ok(parsePlannedCoverageReview(raw,1,snap,true,true));
 assert.equal(parsePlannedCoverageReview(raw,1,snap,false,true),null);
 assert.ok(parsePlannedCoverageReview({...raw,coverageReview:{status:'turn_sufficient',gaps:[]}},1,snap,false,true));
 assert.equal(parsePlannedCoverageReview({...raw,coverageReview:{status:'knowledge_gap',gaps:[]}},1,snap,true,true),null);
 assert.equal(parsePlannedCoverageReview({...raw,decision:'accepted_partial'},1,snap,true,true),null);
 const {coverageReview,...old}=raw;
 assert.equal(parsePlannedCoverageReview(old,1,snap,true,true),null);
});
test('LUNA-12: omitted action or condition requires a current exact reference, including unindexed full text',()=>{
 const a=source('Rotina de testes','Abra o painel.\nOK\nFeche a proteção somente se a luz estiver acesa.',true);
 const old:Source={...a,versionId:randomUUID(),versionNumber:2,historical:true};
 const access=source('Ficha','IP: 192.0.2.53');
 const index=new TurnEvidenceIndex(),snap=index.snapshot([a,old,access]),id=snap.catalog[0].spans.at(-1)!.id;
 const gap=(ref:string|null,passage:number|null=null,quote:string|null=null)=>({status:'documented_omission',gaps:[{kind:'condition',ref,passage,quote}]});
 assert.deepEqual(parseCoverageReview(gap(id),'missing_coverage',snap,true,true),{status:'documented_omission',gaps:[{kind:'condition',ref:id,passage:1}]});
 assert.deepEqual(parseCoverageReview(gap(null,1,'OK'),'missing_coverage',snap,true,true),{status:'documented_omission',gaps:[{kind:'condition',ref:null,passage:1}]});
 for(const invalid of [gap('inventado'),gap(snap.catalog[1].spans[0].id),gap(snap.catalog[2].spans[0].id),gap(null,1,'não consta'),gap(null,2,'OK'),gap(id,1,'OK'),{status:'documented_omission',gaps:[]}]){
  assert.equal(parseCoverageReview(invalid,'missing_coverage',snap,true,true),null);
 }
 assert.equal(parseCoverageReview(gap(id),'accepted_partial',snap,true,true),null);
 assert.equal(parseCoverageReview(gap(id),'missing_coverage',index.snapshot([access]),true,false),null);
 assert.deepEqual(parseCoverageReview({status:'knowledge_gap',gaps:[]},'accepted_partial',snap,true,true),{status:'knowledge_gap',gaps:[]});
 assert.equal(parseCoverageReview({status:'full_document_unavailable',gaps:[]},'accepted_partial',snap,true,true),null);
 assert.ok(parseCoverageReview({status:'full_document_unavailable',gaps:[]},'accepted_partial',snap,true,false));
});
test('LUNA-12: two actions in one sentence still require positive independent complete coverage',async()=>{
 const doc=source('Rotina de testes','Abra o painel e feche a proteção.',true),snap=new TurnEvidenceIndex().snapshot([doc]);
 const id=snap.catalog[0].spans[0].id,full=resolveResponsePlan(proposal(doc.content,[id]),snap)!;
 const trace:import('./agent-verifier.js').VerificationTrace[]=[];
 const accepted=await verifyPlannedGrounding(provider({applicability:'applicable',scope:'matched',decision:'accepted'}),'Tudo',full,snap,validatePlannedGrounding(full,snap,'Tudo'),1000,1000,()=>{},'Tudo',true,t=>trace.push(t));
 assert.equal(accepted.verdict,'supported');if(accepted.verdict==='supported')assert.equal(accepted.completeProcedureVerified,true);
 assert.ok(trace.some(t=>t.coverageReview?.status==='procedure_complete'));
 const incomplete=resolveResponsePlan(proposal('Abra o painel.',[id]),snap)!;
 const rejected=await verifyPlannedGrounding(provider({applicability:'applicable',scope:'matched',decision:'missing_coverage'}),'Tudo',incomplete,snap,validatePlannedGrounding(incomplete,snap,'Tudo'),1000,1000,()=>{},'Tudo',true,t=>trace.push(t));
 assert.deepEqual(rejected,{verdict:'unsupported',reason:'incomplete_procedure',issue:'missing_coverage'});
 assert.ok(trace.some(t=>t.coverageReview?.gaps[0]?.ref===id));
 const bad={applicability:'applicable',scope:'matched',decision:'missing_coverage',unitReviews:{u1:'relevant'},coverageReview:{status:'documented_omission',gaps:[{kind:'action',ref:'inventado',passage:null,quote:null}]}};
 const invalid=await verifyPlannedGrounding(provider(bad,[],true),'Tudo',full,snap,validatePlannedGrounding(full,snap,'Tudo'),1000,1000,()=>{},'Tudo',true);
 assert.deepEqual(invalid,{verdict:'uncertain',reason:'schema_invalid'});
});
test('a guided result question receives the progress binding the generator omitted',()=>{
 const snap=new TurnEvidenceIndex().snapshot([source('A','Abra o painel.')]);
 const id=snap.catalog[0].spans[0].id;
 const raw={...proposal('Abra o painel.',[id]),units:[
  {kind:'instruction',text:'Abra o painel.',refs:[id]},
  {kind:'question',text:'Conseguiu abrir o painel?',refs:[]}],progress:null};
 const guided=resolveResponsePlanDetailed(raw,snap,{guided:true});
 assert.equal(guided.ok,true);
 assert.deepEqual(guided.ok?guided.value.plan.progress:null,{previousResult:null,next:{instructionUnits:[1],questionUnit:2}});
 const plain=resolveResponsePlanDetailed(raw,snap);
 assert.equal(plain.ok?plain.value.plan.progress:null,null);
 const invalidBinding=resolveResponsePlanDetailed({...raw,progress:{previousResult:null,next:{instructionUnits:[1],questionUnit:5}}},snap,{guided:true});
 assert.equal(invalidBinding.ok,true);
 assert.deepEqual(invalidBinding.ok?invalidBinding.value.plan.progress:null,{previousResult:null,next:{instructionUnits:[1],questionUnit:2}});
 const withoutQuestion=resolveResponsePlanDetailed({...proposal('Abra o painel.',[id]),units:[
  {kind:'instruction',text:'Abra o painel.',refs:[id]}],progress:null},snap,{guided:true,progressRequired:true});
 assert.equal(withoutQuestion.ok,true);
 assert.equal(withoutQuestion.ok?withoutQuestion.value.plan.units.length:0,2);
 assert.equal(withoutQuestion.ok?withoutQuestion.value.plan.units[1]?.kind:'','question');
 assert.equal(withoutQuestion.ok?withoutQuestion.value.plan.units[1]?.text:'','Conseguiu concluir esta etapa?');
 assert.equal(resolveResponsePlanDetailed({...proposal('Abra o painel.',[id]),units:[
  {kind:'instruction',text:'Abra o painel.',refs:[id]}],progress:null},snap,{guided:true}).ok,true);
});

test('LUNA-17: an additional short action is sent to entailment even with a literal first sentence',()=>{
 const doc=source('Rotina','Confira a luz de estado.');
 const snap=new TurnEvidenceIndex().snapshot([doc]);
 const resolved=resolveResponsePlan(proposal('Confira a luz de estado. Reinicie.',[snap.catalog[0].spans[0].id]),snap)!;
 const local=validatePlannedGrounding(resolved,snap,'Como inspeciono?');
 assert.equal(local.result.verdict,'supported');
 assert.equal(local.entailmentUnits.length,1);
 assert.equal(local.entailmentUnits[0].statement,'Confira a luz de estado. Reinicie.');
});
test('LUNA-17: composition cannot hide gaps, reverse source order or glue different documents',()=>{
 const doc=source('Rotina','Desligue o equipamento.\nConfirme a proteção.\nAbra a proteção.');
 const other=source('Outra rotina','Abra a proteção.');
 const snap=new TurnEvidenceIndex().snapshot([doc,other]);
 const [first,middle,last]=snap.catalog[0].spans;
 for(const [text,refs] of [
  ['Desligue o equipamento. Abra a proteção.',[first.id,last.id]],
  ['Abra a proteção. Desligue o equipamento.',[last.id,first.id]],
  ['Desligue o equipamento. Abra a proteção.',[first.id,snap.catalog[1].spans[0].id]]
 ] as [string,string[]][]){
  const resolved=resolveResponsePlan(proposal(text,refs),snap)!;
  assert.equal(validatePlannedGrounding(resolved,snap,'Como inspeciono?').entailmentUnits.length,1,text);
 }
 const exact=resolveResponsePlan(proposal('Desligue o equipamento. Confirme a proteção.',[first.id,middle.id]),snap)!;
 assert.equal(validatePlannedGrounding(exact,snap,'Como inspeciono?').entailmentUnits.length,0);
});
test('LUNA-20: omitted condition and invalid references cannot become a partial approval',async()=>{
 const doc=source('Rotina','Abra o painel.\nSomente se o indicador estiver apagado.',true),snap=new TurnEvidenceIndex().snapshot([doc]);
 const resolved=resolveResponsePlan(proposal('Abra o painel.',[snap.catalog[0].spans[0].id]),snap)!;
 const local=validatePlannedGrounding(resolved,snap,'Como abro?');
 for(const ref of [snap.catalog[0].spans[1].id,'inventado']){
  const raw={applicability:'applicable',scope:'matched',decision:'missing_coverage',unitReviews:{u1:'relevant'},
   coverageReview:{status:'documented_omission',gaps:[{kind:'condition',ref,passage:null,quote:null}]}};
  const result=await verifyPlannedGrounding(provider(raw,[],true),'Como abro?',resolved,snap,local,1000,1000,()=>{},'Como abro?',false,undefined,undefined,undefined,{mode:'guided'});
  assert.notEqual(result.verdict,'supported');
  if(result.verdict!=='supported')assert.equal(result.reason,ref==='inventado'?'schema_invalid':'incomplete_procedure');
 }
});
