import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import type OpenAI from 'openai';
import type {Actor} from './security.js';
import type {Source} from './retrieval.js';
import type {SemanticTurn} from './semantic-turn.js';
import {respond} from './agent.js';
import {AgentBudget,DEFAULT_AGENT_LIMITS} from './agent-budget.js';
const actor:Actor={id:randomUUID(),role:'USER',auth_revision:1,must_change_password:false};
const decision=(changes:Partial<SemanticTurn>={}):SemanticTurn=>({route:'standalone',investigationId:null,topic:null,intent:'knowledge',mode:'adaptive',focused:false,query:'inspeção bancada Jade',equipment:null,environment:null,observations:[],...changes});
const source=(title:string,content:string,completeDocument=false):Source=>({documentId:randomUUID(),versionId:randomUUID(),versionNumber:1,ordinal:completeDocument?-1:0,title,content,score:1,completeDocument});
const tool=(name:string,args:unknown)=>({role:'assistant',content:null,tool_calls:[{id:'proposal',type:'function',function:{name,arguments:JSON.stringify(args)}}]});
const assistant=(data:unknown)=>({role:'assistant',content:JSON.stringify(data)});
const review=(req:any,decision='accepted',overrides:Record<string,string>={})=>assistant({applicability:decision==='unresolved_conflict'?'ambiguous':'applicable',scope:decision==='wrong_scope'?'mismatch':'matched',decision,unitReviews:{...Object.fromEntries(JSON.parse(req.messages[1].content).units.map((_:unknown,i:number)=>['u'+(i+1),'relevant'])),...overrides}});
const plan=(text:string,refs:string[],coverage='sufficient')=>tool('compose_grounded_answer',{operation:'Inspeção da bancada',coverage,units:[{kind:'current',text,refs}],progress:null});
function scripted(queue:((request:any)=>unknown|Promise<unknown>)[],requests:any[]=[]):OpenAI{
 return {chat:{completions:{create:async(request:any)=>{
  requests.push(request);const next=queue.shift();if(!next)throw Error('Unexpected model call');
  return {choices:[{message:await next(request),finish_reason:'stop'}],usage:{prompt_tokens:100,completion_tokens:30}};
 }}}} as unknown as OpenAI;
}
const catalog=(request:any)=>JSON.parse(request.messages.at(-1).content).evidence as import('./response-plan.js').EvidenceSnapshot['catalog'];
function interpretedBudget(maxSteps=8){const b=new AgentBudget({...DEFAULT_AGENT_LIMITS,maxSteps});b.startModelTurn();return b;}
test('interpreted lookup and composed response combine selection with natural synthesis while retaining independent review',async()=>{
 const a=source('Bancada Coral','Abra o painel Coral.'),b=source('Bancada Jade','Confira a luz de estado.');
 const calls:any[]=[],queries:string[]=[];
 const model=scripted([req=>{
  assert.equal(req.tool_choice,'auto');assert.ok(req.tools.some((t:any)=>t.function.name==='compose_grounded_answer'));
  return plan('Verifique a luz indicadora.',[catalog(req)[1].spans[0].id]);
 },req=>{
  assert.equal(req.response_format.json_schema.name,'planned_grounding_review_v4');
  assert.equal(JSON.parse(req.messages[1].content).evidence.length,2);return review(req);
 },req=>{assert.equal(req.response_format.json_schema.name,'grounding_entailment_v2');return assistant({u1:'entailed'});}],calls);
 const output=await respond(actor,randomUUID(),'Como inspeciono a bancada Jade?',[],model,async(_a,q)=>{queries.push(q);return [a,b];},
 {semantic:decision(),executeInterpretedLookup:true,budget:interpretedBudget(),verifyEvidence:true});
 assert.deepEqual(queries,['inspeção bancada Jade']);assert.equal(calls.length,3);assert.equal(output.metrics?.steps,4);
 assert.equal(output.metrics?.interpretedLookups,1);assert.equal(output.metrics?.plannedResponseAccepted,1);
 assert.equal(output.answer,'Verifique a luz indicadora. [1]');assert.deepEqual(output.sources.map(s=>s.versionId),[b.versionId]);
 assert.deepEqual(output.sources[0].excerpts,['Confira a luz de estado.']);
});
test('a wrong-scope plan is rejected and a new proposal can select another authorized source',async()=>{
 const a=source('Bancada Coral','Abra o painel Coral.'),b=source('Bancada Jade','Abra o painel Jade.');
 const calls:any[]=[];
 const model=scripted([req=>plan(a.content,[catalog(req)[0].spans[0].id]),req=>review(req,'wrong_scope'),
  req=>plan(b.content,[catalog(req)[1].spans[0].id]),req=>review(req)],calls);
 const out=await respond(actor,randomUUID(),'Bancada Jade',[],model,async()=>[a,b],
 {semantic:decision(),executeInterpretedLookup:true,budget:interpretedBudget(),verifyEvidence:true});
 assert.match(out.answer,/painel Jade/);assert.doesNotMatch(out.answer,/Coral/);assert.equal(out.metrics?.plannedResponseRejections,1);
 assert.equal(out.metrics?.literalFallbacks,0);assert.equal(out.metrics?.plannedResponseAccepted,1);
 assert.equal(out.metrics?.unresolvedScope,undefined);
});
test('an accepted primary plan still fails closed on an invented cause',async()=>{
 const doc=source('Inspeção','Confira a luz de estado.');
 const model=scripted([req=>plan('A luz apagada indica falha do motor.',[catalog(req)[0].spans[0].id]),
  req=>review(req),()=>assistant({u1:'unsupported'})]);
 const out=await respond(actor,randomUUID(),'O que significa a luz apagada?',[],model,async()=>[doc],
 {semantic:decision(),executeInterpretedLookup:true,budget:interpretedBudget(4),verifyEvidence:true});
 assert.equal(out.metrics?.verifierFailures?.entailment_rejected,1);assert.deepEqual(out.sources,[]);assert.doesNotMatch(out.answer,/falha do motor/);
});
test('last three calls are reserved for proposal, review and independent audit, not another tool loop',async()=>{
 const doc=source('Inspeção','Confira a luz de estado.');
 const model=scripted([req=>{assert.equal(req.tool_choice,'required');assert.deepEqual(req.tools.map((t:any)=>t.function.name),['ask_clarification','compose_grounded_answer','report_no_evidence']);return plan('Verifique a luz indicadora.',[catalog(req)[0].spans[0].id]);},
  req=>review(req),()=>assistant({u1:'entailed'})]);
 const out=await respond(actor,randomUUID(),'Como inspeciono?',[],model,async()=>[doc],
 {semantic:decision(),executeInterpretedLookup:true,budget:interpretedBudget(4),verifyEvidence:true});
 assert.equal(out.metrics?.steps,4);assert.equal(out.metrics?.plannedResponseAccepted,1);
});
test('complete response is synthesized and verified against the full source',async()=>{
 const doc=source('Inspeção','Confira a luz de estado.\nAbra o painel.',true);
 const model=scripted([req=>tool('compose_grounded_answer',{operation:'Inspeção',coverage:'sufficient',progress:null,units:[
  {kind:'current',text:'1. Verifique a luz indicadora.',refs:[catalog(req)[0].spans[0].id]},
  {kind:'current',text:'2. Abra o painel.',refs:[catalog(req)[0].spans[1].id]}]}),
  req=>review(req),()=>assistant({u1:'entailed'})]);
 const out=await respond(actor,randomUUID(),'Me passe tudo',[],model,async()=>[doc],
 {semantic:decision({mode:'complete'}),executeInterpretedLookup:true,budget:interpretedBudget(),verifyEvidence:true});
 assert.equal(out.metrics?.completeProcedureVerified,true);assert.equal(out.metrics?.sourceAlignedReviews,0);assert.equal(out.metrics?.literalFallbacks,0);
 assert.equal(out.sources[0].ordinal,-1);assert.match(out.answer,/Verifique a luz indicadora/);assert.match(out.answer,/Abra o painel/);
});

test('a guided proposal records only the recommended step and then the specific user-reported result',async()=>{
 const doc=source('Inspeção','Confira a luz de estado.\nAbra o painel.');
 const mk=(req:any,text:string,index:number,question:string,previousResult:unknown)=>tool('compose_grounded_answer',{
  operation:'Inspeção',coverage:'sufficient',units:[{kind:'current',text,refs:[catalog(req)[0].spans[index].id]},
  {kind:'question',text:question,refs:[]}],progress:{previousResult,next:{instructionUnits:[1],questionUnit:2}}});
 const first=await respond(actor,randomUUID(),'Me guie na inspeção',[],scripted([req=>mk(req,'Confira a luz de estado.',0,'A luz está acesa?',null),req=>review(req)]),async()=>[doc],
 {semantic:decision({route:'new',topic:'Inspeção',mode:'guided'}),executeInterpretedLookup:true,budget:interpretedBudget(),verifyEvidence:true});
 assert.ok(first.progress?.pending);assert.deepEqual(first.progress.reports,[]);
 const investigation={topic:'Inspeção',reportedFacts:[],hypotheses:[],openQuestions:[],tests:[],sourceVersionIds:[doc.versionId],progress:first.progress,supportPreference:'guided' as const};
 const second=await respond(actor,randomUUID(),'Sim',[{role:'assistant',content:first.answer}],scripted([req=>mk(req,'Abra o painel.',1,'Apareceu a tela?',{outcome:'reported_success',quote:'Sim'}),req=>review(req)]),async()=>[doc],
 {semantic:decision({route:'existing',investigationId:randomUUID(),mode:'inherit'}),investigation,executeInterpretedLookup:true,budget:interpretedBudget(),verifyEvidence:true});
 assert.equal(second.progress?.reports[0].quote,'Sim');assert.equal(second.progress?.reports[0].step.instruction,'Confira a luz de estado.');
 assert.equal(second.progress?.pending?.instruction,'Abra o painel.');
 assert.equal(second.progress?.reports.length,1);
});

test('complementary sources can be selected in a single proposal without guessing from rank',async()=>{
 const a=source('Preparação','Desligue o painel.'),b=source('Inspeção','Confira o indicador.');
 const model=scripted([req=>tool('compose_grounded_answer',{operation:'Inspeção',coverage:'sufficient',progress:null,units:[
  {kind:'current',text:a.content,refs:[catalog(req)[0].spans[0].id]},
  {kind:'current',text:b.content,refs:[catalog(req)[1].spans[0].id]}]}),req=>review(req)]);
 const out=await respond(actor,randomUUID(),'Como preparo e inspeciono?',[],model,async()=>[a,b],
  {semantic:decision(),executeInterpretedLookup:true,budget:interpretedBudget(),verifyEvidence:true});
 assert.deepEqual(out.sources.map(s=>s.versionId),[a.versionId,b.versionId]);assert.equal(out.metrics?.steps,3);
 assert.equal(out.metrics?.plannedResponseAccepted,1);
});
test('a contradictory plan cannot become a literal fallback at the end of the budget',async()=>{
 const a=source('Jade','Abra o painel.'),b=source('Jade','Mantenha o painel fechado.');
 const out=await respond(actor,randomUUID(),'Abro o painel?',[],scripted([
  req=>plan(a.content,[catalog(req)[0].spans[0].id]),req=>review(req,'unresolved_conflict')
 ]),async()=>[a,b],{semantic:decision(),executeInterpretedLookup:true,budget:interpretedBudget(3),verifyEvidence:true});
 assert.equal(out.metrics?.stopReason,'source_conflict');assert.deepEqual(out.sources,[]);assert.equal(out.metrics?.literalFallbacks,0);
});
test('access-only catalog and reviewed partial reply never reveal the private values',async()=>{
 const doc=source('Acesso','IP: 192.0.2.53\nUsuário: operador\nSenha: valor-privado');
 const calls:any[]=[];
 const out=await respond(actor,randomUUID(),'Qual o procedimento?',[],scripted([
  req=>{assert.doesNotMatch(JSON.stringify(req.messages),/valor-privado|operador/);
   return plan('IP: 192.0.2.53',[catalog(req)[0].spans[0].id],'partial');},
  req=>{assert.doesNotMatch(JSON.stringify(req.messages),/valor-privado|operador/);return review(req,'accepted_partial');}
 ],calls),async()=>[doc],{semantic:decision(),executeInterpretedLookup:true,budget:interpretedBudget(),verifyEvidence:true});
 assert.match(out.answer,/192\.0\.2\.53/);assert.match(out.answer,/parte documentada/);assert.doesNotMatch(out.answer,/valor-privado|operador/);
 assert.equal(out.metrics?.plannedResponseAccepted,1);
});

test('point response with sufficient evidence is not rejected as an incomplete procedure',async()=>{
 const doc=source('Configuração de rede','DNS de teste: 192.0.2.53');
 const out=await respond(actor,randomUUID(),'Qual é o endereço desse campo?',[],scripted([
  req=>plan('DNS de teste: 192.0.2.53',[catalog(req)[0].spans[0].id]),
  req=>review(req)
 ]),async()=>[doc],{semantic:decision({mode:'guided',focused:true}),executeInterpretedLookup:true,budget:interpretedBudget(),verifyEvidence:true});
 assert.equal(out.metrics?.stopReason,'answered');assert.match(out.answer,/192\.0\.2\.53/);
 assert.equal(out.metrics?.completeProcedureVerified,false);assert.equal(out.metrics?.knowledgeSufficiency,'sufficient');
 assert.equal(out.metrics?.plannedResponseAccepted,1);
});
test('independent partial verdict overrides generator sufficiency without certifying a procedure',async()=>{
 const doc=source('Rotina','Abra o painel.');
 const out=await respond(actor,randomUUID(),'Como faço a inspeção?',[],scripted([
  req=>plan('Abra o painel.',[catalog(req)[0].spans[0].id]),req=>review(req,'accepted_partial')
 ]),async()=>[doc],{semantic:decision(),executeInterpretedLookup:true,budget:interpretedBudget(),verifyEvidence:true});
 assert.equal(out.metrics?.knowledgeSufficiency,'partial');assert.equal(out.metrics?.completeProcedureVerified,false);
 assert.match(out.answer,/parte documentada/);assert.equal(out.metrics?.plannedResponseAccepted,1);
});

test('invalid auxiliary progress never blocks a grounded reply or reaches the reviewer as a state update',async()=>{
 const doc=source('Rotina','Abra o painel.');
 const out=await respond(actor,randomUUID(),'Como faço a inspeção?',[],scripted([
  req=>tool('compose_grounded_answer',{operation:'Inspeção',coverage:'sufficient',units:[{kind:'current',text:'Abra o painel.',refs:[catalog(req)[0].spans[0].id]}],progress:{previousResult:{outcome:'reported_success',quote:'inexistente'}}}),
  req=>{assert.equal(JSON.parse(req.messages[1].content).progress,null);return review(req);}
 ]),async()=>[doc],{semantic:decision(),executeInterpretedLookup:true,budget:interpretedBudget(),verifyEvidence:true});
 assert.equal(out.metrics?.plannedResponseAccepted,1);assert.equal(out.progress,undefined);assert.match(out.answer,/Abra o painel/);
});
test('terminal composition cannot be batched with other actions and records a specific rejection',async()=>{
 const doc=source('Rotina','Abra o painel.');
 const traces:unknown[]=[];
 const out=await respond(actor,randomUUID(),'Como faço?',[],scripted([
  req=>{assert.equal(req.parallel_tool_calls,false);const a=plan('Abra o painel.',[catalog(req)[0].spans[0].id]);return {...a,tool_calls:[...a.tool_calls,{id:'other',type:'function',function:{name:'prepare_article',arguments:'{}'}}]};}
 ]),async()=>[doc],{semantic:decision(),executeInterpretedLookup:true,budget:interpretedBudget(4),verifyEvidence:true,evaluationPlanObserver:event=>traces.push(event)});
 assert.equal(out.metrics?.verifierFailures?.mixed_terminal_calls,1);assert.deepEqual(out.sources,[]);assert.deepEqual(out.pendingActions,[]);
 if(process.env.NODE_ENV==='test')assert.deepEqual(traces,[{phase:'local_rejected',reason:'mixed_terminal_calls'}]);
});

test('a stale pending step cannot be confirmed after switching subjects; a new valid question becomes pending',async()=>{
 const doc=source('Inspeção','Confira a luz de estado.\nAbra o painel.');
 const investigation={topic:'Inspeção',reportedFacts:[],hypotheses:[],openQuestions:[],tests:[],sourceVersionIds:[doc.versionId],supportPreference:'guided' as const,
  progress:{pending:{operation:'Inspeção',instruction:'Confira a luz de estado.',question:'A luz está acesa?',versionIds:[doc.versionId]},reports:[]}};
 const out=await respond(actor,randomUUID(),'Sim',[{role:'assistant',content:'Confira a luz de estado. [1]\nA luz está acesa?'}],scripted([
  req=>tool('compose_grounded_answer',{operation:'Inspeção',coverage:'sufficient',units:[{kind:'current',text:'Confira a luz de estado.',refs:[catalog(req)[0].spans[0].id]},{kind:'question',text:'A luz está acesa?',refs:[]}],progress:{previousResult:{outcome:'reported_success',quote:'Sim'},next:{instructionUnits:[1],questionUnit:2}}}),
  req=>{const data=JSON.parse(req.messages[1].content);assert.equal(data.previousProgress.pending,null);assert.deepEqual(data.progress,{previousResult:null,next:{instructionUnits:[1],questionUnit:2}});return review(req);}
 ]),async()=>[doc],{semantic:decision({mode:'guided'}),investigation,continuesActiveSubject:false,executeInterpretedLookup:true,budget:interpretedBudget(),verifyEvidence:true});
 assert.equal(out.metrics?.memoryProposalsDiscarded,1);assert.equal(out.progress?.reports.length,0);assert.equal(out.progress?.pending?.question,'A luz está acesa?');
});

test('independent applicability rejection permits a reviewed question, not conditional procedures for unresolved alternatives',async()=>{
 const blue=source('Bancada Azul','No modelo Azul, abra a proteção.'),green=source('Bancada Verde','No modelo Verde, mantenha a proteção fechada.');
 const calls:any[]=[];
 const model=scripted([
  req=>tool('compose_grounded_answer',{operation:'Inspeção',coverage:'partial',progress:null,units:[
   {kind:'current',text:blue.content,refs:[catalog(req)[0].spans[0].id]},
   {kind:'current',text:green.content,refs:[catalog(req)[1].spans[0].id]}]}),
  req=>review(req,'wrong_scope'),
  req=>{assert.match(JSON.stringify(req.messages),/detalhe discriminante/);return tool('ask_clarification',{question:'Qual é o modelo da bancada, Azul ou Verde?'});},
  ()=>assistant({accepted:true})
 ],calls);
 const out=await respond(actor,randomUUID(),'Me ajude na bancada',[],model,async()=>[blue,green],
  {semantic:decision({mode:'guided'}),executeInterpretedLookup:true,budget:interpretedBudget(),verifyEvidence:true});
 assert.equal(out.metrics?.stopReason,'clarified');assert.deepEqual(out.sources,[]);assert.match(out.answer,/Qual é o modelo/);
 assert.equal(out.metrics?.literalFallbacks,0);
});
test('a valid complete decision uses full evidence even after a previous guided preference',async()=>{
 const doc=source('Rotina','Abra o painel.\nConfira a luz.',true);
 const investigation={topic:'Inspeção',reportedFacts:[],hypotheses:[],openQuestions:[],tests:[],sourceVersionIds:[doc.versionId],supportPreference:'guided' as const};
 const out=await respond(actor,randomUUID(),'Quero a sequência inteira de uma vez',[],scripted([
  req=>tool('compose_grounded_answer',{operation:'Inspeção',coverage:'sufficient',progress:null,units:[
   {kind:'current',text:'Abra o painel.',refs:[catalog(req)[0].spans[0].id]},
   {kind:'current',text:'Confira a luz.',refs:[catalog(req)[0].spans[1].id]}]}),
  req=>{const data=JSON.parse(req.messages[1].content);assert.equal(data.requireComplete,true);assert.equal(data.evidence[0].fullText,doc.content);return review(req);}
 ]),async()=>[doc],{semantic:decision({mode:'complete'}),investigation,executeInterpretedLookup:true,budget:interpretedBudget(),verifyEvidence:true});
 assert.equal(out.metrics?.completeProcedureVerified,true);assert.equal(out.metrics?.semanticResponseGoal,'complete');assert.equal(out.sources[0].ordinal,-1);
});

test('a semantically rejected proposal is not sent back to the reviewer unchanged',async()=>{
 const doc=source('Inspeção','Abra o painel.');
 const calls:any[]=[];
 const model=scripted([
  req=>plan('Abra o painel.',[catalog(req)[0].spans[0].id]),req=>review(req,'wrong_scope'),
  req=>plan('Abra o painel.',[catalog(req)[0].spans[0].id])
 ],calls);
 const out=await respond(actor,randomUUID(),'Outro equipamento',[],model,async()=>[doc],
  {semantic:decision(),executeInterpretedLookup:true,budget:interpretedBudget(),verifyEvidence:true});
 assert.equal(calls.length,3);assert.equal(out.metrics?.verifierFailures?.repeated_rejected_plan,1);
 assert.deepEqual(out.sources,[]);assert.equal(out.metrics?.plannedResponseAccepted,0);
});

test('a matching access note cannot preempt review of a competing procedure',async()=>{
 const note=source('Acesso bancada Jade','IP: 192.0.2.53 login: conta-fixture senha: valor-fixture',true);
 const procedure=source('Acesso bancada Jade','Abra o painel de inspeção.',true);
 const calls:any[]=[];
 const out=await respond(actor,randomUUID(),'Como faço o acesso à bancada Jade?',[],scripted([
  req=>{assert.equal(catalog(req).length,2);assert.doesNotMatch(JSON.stringify(req.messages),/valor-fixture|conta-fixture/);
   return plan(procedure.content,[catalog(req)[1].spans[0].id]);},
  req=>{assert.equal(JSON.parse(req.messages[1].content).evidence.length,2);return review(req);}
 ],calls),async()=>[note,procedure],{semantic:decision({query:'acesso bancada Jade'}),executeInterpretedLookup:true,budget:interpretedBudget(),verifyEvidence:true});
 assert.match(out.answer,/Abra o painel de inspeção/);
 assert.equal(out.sources[0].versionId,procedure.versionId);
 assert.equal(out.metrics?.literalFallbacks,0);
 assert.equal(out.metrics?.plannedResponseAccepted,1);
});

test('a legacy mixed credential-bearing procedure cannot reach the generation or review context',async()=>{
 const bad=source('Configuração','Abra o painel.\nSenha padrão: fixture-short',true);
 const good=source('Inspeção','Confira a luz de estado.',true);
 const calls:any[]=[];
 const result=await respond(actor,randomUUID(),'Como inspeciono a bancada?',[],scripted([
  req=>{assert.deepEqual(catalog(req).map(s=>s.versionId),[good.versionId]);
   return plan(good.content,[catalog(req)[0].spans[0].id]);},
  req=>{assert.deepEqual(JSON.parse(req.messages[1].content).evidence.map((s:any)=>s.versionId),[good.versionId]);return review(req);}
 ],calls),async()=>[bad,good],{semantic:decision(),executeInterpretedLookup:true,budget:interpretedBudget(),verifyEvidence:true});
 assert.match(result.answer,/Confira a luz de estado/);
 assert.doesNotMatch(JSON.stringify(calls),/fixture-short/);
 assert.deepEqual(result.sources.map(s=>s.versionId),[good.versionId]);
});

test('a contradictory applicability verdict cannot deliver mutually exclusive instructions',async()=>{
 const a=source('Painel Safira','Somente na edição Safira. Abra o menu A.'),b=source('Painel Topázio','Somente na edição Topázio. Abra o menu B.');
 // Submit both alternatives verbatim so the three-step test budget reaches
 // the independent scope review, not the nonliteral entailment reserve.
 const calls:any[]=[];
 const out=await respond(actor,randomUUID(),'Como configuro o painel?',[],scripted([
  req=>tool('compose_grounded_answer',{operation:'Configuração do painel',coverage:'sufficient',progress:null,units:[
   {kind:'current',text:a.content,refs:[catalog(req)[0].spans[0].id]},
   {kind:'current',text:b.content,refs:[catalog(req)[1].spans[0].id]}]}),
  req=>{assert.equal(req.response_format.json_schema.name,'planned_grounding_review_v4');return assistant({applicability:'ambiguous',scope:'matched',decision:'accepted',unitReviews:{u1:'relevant',u2:'relevant'}});}
 ],calls),async()=>[a,b],{semantic:decision({query:'configuração do painel'}),executeInterpretedLookup:true,budget:interpretedBudget(3),verifyEvidence:true});
 assert.equal(calls.length,2);assert.equal(out.metrics?.verifierChecks,1);
 assert.equal(out.metrics?.verifierFailures?.conflicting_evidence,1);
 assert.equal(out.metrics?.stopReason,'source_conflict');assert.deepEqual(out.sources,[]);
 assert.doesNotMatch(out.answer,/Abra o menu/);
});

test('four-step plan can recover from too many references within the existing budget',async()=>{
 const doc=source('Inspeção','Abra o painel.\nFeche a proteção.\nConfira o indicador.\nRegistre o resultado.');
 const calls:any[]=[];
 const output=await respond(actor,randomUUID(),'Me explique o procedimento de inspeção',[],scripted([
  req=>{const spans=catalog(req)[0].spans;return plan(spans.map(s=>s.text).join(' '),spans.map(s=>s.id));},
  req=>{assert.match(JSON.stringify(req.messages),/too_many_refs/);const spans=catalog(req)[0].spans;return tool('compose_grounded_answer',{operation:'Inspeção',coverage:'sufficient',progress:null,units:spans.map(s=>({kind:'current',text:s.text,refs:[s.id]}))});},
  req=>{assert.equal(req.response_format.json_schema.name,'planned_grounding_review_v4');return review(req);}
 ],calls),async()=>[doc],{semantic:decision(),executeInterpretedLookup:true,budget:interpretedBudget(),verifyEvidence:true});
 assert.equal(output.metrics?.referenceFailures?.too_many_refs,1);
 assert.equal(output.metrics?.plannedResponseAccepted,1);
 assert.equal(output.metrics?.verifierChecks,1);
 assert.equal(calls.length,3);
 assert.equal(output.sources[0].excerpts?.length,4);
});
test('documented value is selected without rewriting the address and still reviewed',async()=>{
 const doc=source('Ficha de acesso','IP: 192.0.2.53\nUsuário: conta-fixture\nSenha: valor-fixture');
 const calls:any[]=[];
 const output=await respond(actor,randomUUID(),'Qual o procedimento?',[],scripted([
  req=>tool('compose_grounded_answer',{operation:'Inspeção',coverage:'partial',units:[{kind:'documented_value',text:'',refs:[catalog(req)[0].spans[0].id]}],progress:null}),
  req=>{assert.equal(req.response_format.json_schema.name,'planned_grounding_review_v4');assert.match(JSON.stringify(req.messages),/192\.0\.2\.53/);return review(req,'accepted_partial');}
 ],calls),async()=>[doc],{semantic:decision(),executeInterpretedLookup:true,budget:interpretedBudget(),verifyEvidence:true});
 assert.match(output.answer,/192\.0\.2\.53/);
 assert.match(output.answer,/não descreve as etapas/);
 assert.doesNotMatch(JSON.stringify({output,calls}),/conta-fixture|valor-fixture/);
 assert.equal(output.progress,undefined);
 assert.equal(output.metrics?.plannedResponseAccepted,1);
});
test('a reformulated search is not treated as user scope by the independent reviewer',async()=>{
 const doc=source('Inspeção','Abra o painel.');
 const expanded='benefícios comerciais e operação global do terminal';
 const searches:string[]=[];
 const output=await respond(actor,randomUUID(),'Qual é o primeiro passo da inspeção?',[],scripted([
  req=>plan(doc.content,[catalog(req)[0].spans[0].id]),
  req=>{const data=JSON.parse(req.messages[1].content);assert.equal(data.question,'Qual é o primeiro passo da inspeção?');assert.doesNotMatch(data.context,/benefícios comerciais e operação global/);return review(req);}
 ]),async(_actor,q)=>{searches.push(q);return [doc];},{semantic:decision({query:expanded,focused:true}),executeInterpretedLookup:true,budget:interpretedBudget(),verifyEvidence:true});
 assert.deepEqual(searches,[expanded]);assert.match(output.answer,/Abra o painel/);
});

test('unrepaired independent scope mismatch is reported for safe persistence',async()=>{
 const doc=source('Painel','Abra o painel.');
 const calls:any[]=[];
 const output=await respond(actor,randomUUID(),'O terminal não emite etiquetas.',[],scripted([
  req=>plan(doc.content,[catalog(req)[0].spans[0].id]),
  req=>review(req,'wrong_scope')
 ],calls),async()=>[doc],{semantic:decision({route:'existing',investigationId:randomUUID(),mode:'guided'}),executeInterpretedLookup:true,budget:interpretedBudget(3),verifyEvidence:true});
 assert.equal(output.metrics?.unresolvedScope,true);
 assert.equal(output.metrics?.plannedResponseAccepted,0);
 assert.deepEqual(output.sources,[]);
 assert.equal(calls.length,2);
});

test('entailment recovery identifies the rejected unit and its current references; repaired response is independently reviewed',async()=>{
 const doc=source('Rotina de inspeção','Confira a luz de estado.\nAbra o painel somente após conferir a proteção.');
 const calls:any[]=[];
 const model=scripted([req=>tool('compose_grounded_answer',{operation:'Inspeção',coverage:'sufficient',progress:null,units:[
  {kind:'current',text:'Confira a luz de estado.',refs:[catalog(req)[0].spans[0].id]},
  {kind:'current',text:'Abra o painel sem conferir a proteção.',refs:[catalog(req)[0].spans[1].id]}
 ]}),req=>review(req),()=>assistant({u2:'invented_condition'}),
 req=>{
  const repair=JSON.parse(req.messages.findLast((m:any)=>m.role==='tool').content);
  assert.deepEqual(repair.entailmentRepair,[{unit:2,issue:'invented_condition',refs:[catalog(req)[0].spans[1].id]}]);
  return tool('compose_grounded_answer',{operation:'Inspeção',coverage:'sufficient',progress:null,units:[
   {kind:'current',text:'Confira a luz de estado.',refs:[catalog(req)[0].spans[0].id]},
   {kind:'current',text:'Abra o painel somente após conferir a proteção.',refs:[catalog(req)[0].spans[1].id]}
  ]});
 },req=>review(req)],calls);
 const out=await respond(actor,randomUUID(),'Como inspeciono?',[],model,async()=>[doc],
 {semantic:decision(),executeInterpretedLookup:true,budget:interpretedBudget(),verifyEvidence:true});
 assert.equal(out.metrics?.plannedResponseAccepted,1);
 assert.equal(out.metrics?.verifierFailures?.entailment_rejected,1);
 assert.deepEqual(out.metrics?.entailmentDiagnostics,[{attempt:1,units:[{unit:2,issue:'invented_condition'}]}]);
 assert.match(out.answer,/somente após conferir a proteção/);
 assert.doesNotMatch(out.answer,/sem conferir/);
 assert.equal(out.metrics?.literalFallbacks,0);
});

test('a rejected redundant clarification never becomes a generic unreviewed question',async()=>{
 const doc=source('Painel','Abra o painel.');
 const out=await respond(actor,randomUUID(),'Como abro o painel no terminal Azul?',[],scripted([
  ()=>tool('ask_clarification',{question:'Qual terminal você usa?'}),
  ()=>assistant({accepted:false})
 ]),async()=>[doc],{semantic:decision({query:'abrir painel terminal Azul'}),executeInterpretedLookup:true,budget:interpretedBudget(3),verifyEvidence:true});
 assert.equal(out.metrics?.stopReason,'unsafe_answer');
 assert.equal(out.metrics?.verifierFailures?.invalid_question,1);
 assert.deepEqual(out.sources,[]);
 assert.doesNotMatch(out.answer,/Qual detalhe|\?/);
});

test('changing only proposed coverage cannot rehabilitate a rejected unsupported unit',async()=>{
 const doc=source('Inspeção','Confira a luz de estado.');
 const calls:any[]=[];
 const out=await respond(actor,randomUUID(),'Como inspeciono?',[],scripted([
  req=>plan('Confira a luz de estado depois de reiniciar o painel.',[catalog(req)[0].spans[0].id]),
  req=>review(req),()=>assistant({u1:'invented_condition'}),
  req=>plan('Confira a luz de estado depois de reiniciar o painel.',[catalog(req)[0].spans[0].id],'partial')
 ],calls),async()=>[doc],{semantic:decision(),executeInterpretedLookup:true,budget:interpretedBudget(),verifyEvidence:true});
 assert.equal(calls.length,4);assert.equal(out.metrics?.verifierFailures?.repeated_rejected_plan,1);
 assert.deepEqual(out.sources,[]);assert.doesNotMatch(out.answer,/reiniciar o painel/);
});
test('repair can preserve a useful supported unit and disclose the missing coverage',async()=>{
 const doc=source('Inspeção','Confira a luz de estado.');
 const calls:any[]=[];
 const out=await respond(actor,randomUUID(),'Como inspeciono e concluo a etapa?',[],scripted([
  req=>plan('Confira a luz de estado e reinicie o painel.',[catalog(req)[0].spans[0].id]),
  req=>review(req),()=>assistant({u1:'undocumented_action'}),
  req=>plan('Confira a luz de estado.',[catalog(req)[0].spans[0].id],'partial'),
  req=>review(req,'accepted_partial')
 ],calls),async()=>[doc],{semantic:decision(),executeInterpretedLookup:true,budget:interpretedBudget(),verifyEvidence:true});
 assert.equal(out.metrics?.plannedResponseAccepted,1);assert.equal(out.metrics?.knowledgeSufficiency,'partial');
 assert.equal(out.metrics?.completeProcedureVerified,false);assert.match(out.answer,/Confira a luz de estado/);
 assert.match(out.answer,/limita à parte documentada/);assert.doesNotMatch(out.answer,/reinicie/);
});
test('rejected planned proposals on an access-only catalog return the documented address instead of a dead end',async()=>{
 const doc=source('Gerar voucher wifi','IP: 192.0.2.53\nlogin: conta-fixture\nsenha: valor-fixture');
 const calls:any[]=[];
 const out=await respond(actor,randomUUID(),'preciso gerar um voucher wifi',[],scripted([
  req=>tool('compose_grounded_answer',{operation:'Gerar voucher Wi-Fi',coverage:'sufficient',progress:null,units:[
   {kind:'question',text:'Qual equipamento você usa?',refs:[]},
   {kind:'current',text:'IP: 192.0.2.53',refs:[catalog(req)[0].spans[0].id]}]}),
  req=>plan('Acesse o painel do roteador em 192.0.2.53.',[catalog(req)[0].spans[0].id])
 ],calls),async()=>[doc],{semantic:decision({query:'gerar voucher wifi',mode:'adaptive'}),executeInterpretedLookup:true,budget:interpretedBudget(),verifyEvidence:true});
 assert.equal(out.metrics?.plannedResponseAccepted,0);
 assert.equal(out.metrics?.stopReason,'answered');
 assert.equal(out.metrics?.literalFallbacks,1);
 assert.match(out.answer,/192\.0\.2\.53/);
 assert.match(out.answer,/não descreve as etapas/);
 assert.deepEqual(out.sources[0]?.excerpts,['IP: 192.0.2.53']);
 assert.doesNotMatch(out.answer,/conta-fixture|valor-fixture/);
});

test('a guided plan without a closing question receives a neutral question and persists progress',async()=>{
 const doc=source('Inspecao','Confira a luz de estado.');
 const out=await respond(actor,randomUUID(),'Como inspeciono?',[],scripted([
  req=>plan('Confira a luz de estado.',[catalog(req)[0].spans[0].id]),
  req=>review(req)
 ]),async()=>[doc],{semantic:decision({mode:'guided'}),executeInterpretedLookup:true,budget:interpretedBudget(),verifyEvidence:true});
 assert.match(out.answer,/Conseguiu concluir esta etapa\?/);
 assert.equal(out.progress?.pending?.question,'Conseguiu concluir esta etapa?');
 assert.equal(out.metrics?.plannedResponseAccepted,1);
});


test('an interpreted knowledge gap after a successful lookup ends without invented procedures, citations or extra reviewer calls',async()=>{
 const doc=source('Ajustar painel fictício','Abra Configurações e escolha o tema escuro.');
 const calls:any[]=[];
 const out=await respond(actor,randomUUID(),'Como exporto os dados desse painel?',[],scripted([
  req=>{assert.ok(req.tools.some((t:any)=>t.function.name==='report_no_evidence'));return tool('report_no_evidence',{});}
 ],calls),async()=>[doc],{semantic:decision({query:'exportar dados do painel'}),executeInterpretedLookup:true,budget:interpretedBudget(),verifyEvidence:true});
 assert.equal(out.metrics?.stopReason,'no_evidence');assert.equal(calls.length,1);
 assert.match(out.answer,/informações suficientes/);assert.doesNotMatch(out.answer,/Configurações|tema escuro/);
 assert.deepEqual(out.sources,[]);assert.deepEqual(out.pendingActions,[]);
});

test('the gap tool cannot mask a failed lookup or be combined with another action',async()=>{
 const doc=source('Painel','Abra Configurações.');
 for(const failure of ['search','mixed','bad_arguments']){
  const out=await respond(actor,randomUUID(),'Como exporto os dados?',[],scripted([
   req=>{
    assert.equal(req.tools.some((t:any)=>t.function.name==='report_no_evidence'),failure!=='search');
    const gap=tool('report_no_evidence',failure==='bad_arguments'?{text:'Ação inventada'}:{});
    return failure==='mixed'?{...gap,tool_calls:[...gap.tool_calls,...tool('prepare_article',{spaceId:'x',title:'Mudança',content:'x'}).tool_calls]}:gap;
   }
  ]),async()=>{if(failure==='search')throw Error('unavailable');return [doc];},
  {semantic:decision({query:'exportar dados'}),executeInterpretedLookup:true,budget:interpretedBudget(),verifyEvidence:true});
  assert.notEqual(out.metrics?.stopReason,'no_evidence');
  assert.deepEqual(out.sources,[]);assert.deepEqual(out.pendingActions,[]);
 }
});


test('a non-guided optional closing question with missing progress is omitted before independent review',async()=>{
 const doc=source('Configuração fictícia','Selecione o modo silencioso e salve.');
 for(const mode of ['adaptive','inherit'] as const){
  const calls:any[]=[];
  const out=await respond(actor,randomUUID(),'Qual modo eu seleciono?',[],scripted([
   req=>tool('compose_grounded_answer',{operation:'Configuração',coverage:'sufficient',units:[
    {kind:'current',text:'Selecione o modo silencioso.',refs:[catalog(req)[0].spans[0].id]},
    {kind:'question',text:'Você conseguiu selecionar o modo?',refs:[]}
   ],progress:null}),
   req=>{const data=JSON.parse(req.messages[1].content);assert.equal(data.units.length,1);
     assert.equal(data.progress,null);return review(req);},
   ()=>assistant({u1:'entailed'})
  ],calls),async()=>[doc],{semantic:decision({mode,focused:mode==='inherit'}),executeInterpretedLookup:true,budget:interpretedBudget(),verifyEvidence:true});
  assert.equal(out.answer,'Selecione o modo silencioso. [1]');
  assert.equal(out.metrics?.plannedResponseAccepted,1);
  assert.equal(out.metrics?.plannedResponseRejections,0);assert.equal(out.progress,undefined);
 }
});

test('a focused follow-up in a previously guided investigation does not create new progress',async()=>{
 const doc=source('Configuração fictícia','O intervalo é 15 minutos.');
 const investigation={topic:'Configuração',reportedFacts:[],hypotheses:[],openQuestions:[],tests:[],sourceVersionIds:[doc.versionId],supportPreference:'guided' as const};
 const out=await respond(actor,randomUUID(),'Qual intervalo mesmo?',[],scripted([
  req=>tool('compose_grounded_answer',{operation:'Configuração',coverage:'sufficient',units:[
   {kind:'current',text:'O intervalo é 15 minutos.',refs:[catalog(req)[0].spans[0].id]},
   {kind:'question',text:'O intervalo apareceu?',refs:[]}
  ],progress:{previousResult:null,next:{instructionUnits:[1],questionUnit:2}}}),
  req=>{const data=JSON.parse(req.messages[1].content);assert.equal(data.units.length,1);assert.equal(data.progress,null);return review(req);}
 ]),async()=>[doc],{semantic:decision({route:'existing',investigationId:randomUUID(),mode:'inherit',focused:true}),investigation,executeInterpretedLookup:true,budget:interpretedBudget(),verifyEvidence:true});
 assert.equal(out.answer,'O intervalo é 15 minutos. [1]');assert.equal(out.progress,undefined);
});

test('discarding an optional question never bypasses policy checks on unsafe questions or invalid sources',async()=>{
 const doc=source('Configuração fictícia','Selecione o modo silencioso.');
 for(const defect of ['secret_question','unknown_ref'] as const){
  const out=await respond(actor,randomUUID(),'Qual modo?',[],scripted([
   req=>tool('compose_grounded_answer',{operation:'Configuração',coverage:'sufficient',units:[
    {kind:'current',text:'Selecione o modo silencioso.',refs:[defect==='unknown_ref'?'fabricated':catalog(req)[0].spans[0].id]},
    {kind:'question',text:defect==='secret_question'?'Qual é sua senha?':'Conseguiu selecionar?',refs:[]}
   ],progress:null})
  ]),async()=>[doc],{semantic:decision({focused:true,mode:'inherit'}),executeInterpretedLookup:true,budget:interpretedBudget(4),verifyEvidence:true});
  assert.equal(out.metrics?.plannedResponseAccepted,0);assert.deepEqual(out.sources,[]);
 }
});


test('focused follow-up keeps prior preference but repairs a mixed relevant and excessive unit using existing review',async()=>{
 const doc=source('Configuração','O intervalo é 15 minutos.\nAbra o painel.');
 const investigation={topic:'Configuração',reportedFacts:[],hypotheses:[],openQuestions:[],tests:[],sourceVersionIds:[doc.versionId],supportPreference:'complete' as const};
 const calls:any[]=[];
 const out=await respond(actor,randomUUID(),'Qual intervalo mesmo?',[],scripted([
  req=>{assert.match(req.messages[0].content,/MODO ATUAL: direct/);
   const spans=catalog(req)[0].spans;
   return plan('O intervalo é 15 minutos. Abra o painel.',spans.map(s=>s.id));},
  req=>{const data=JSON.parse(req.messages[1].content);assert.equal(data.responseMode,'direct');assert.equal(data.requireComplete,false);
   assert.match(req.messages[0].content,/wrong_depth/);
   return review(req,'accepted',{u1:'wrong_depth'});},
  req=>{assert.ok(req.messages.some((m:any)=>typeof m.content==='string'&&m.content.includes('wrong_depth')&&m.content.includes('unitReviewRepair')));
   return plan('O intervalo é 15 minutos.',[catalog(req)[0].spans[0].id]);},
  req=>review(req)
 ],calls),async()=>[doc],{semantic:decision({route:'existing',investigationId:randomUUID(),mode:'inherit',focused:true}),investigation,executeInterpretedLookup:true,budget:interpretedBudget(),verifyEvidence:true});
 assert.equal(out.answer,'O intervalo é 15 minutos. [1]');
 assert.equal(out.metrics?.supportPreference,'complete');assert.equal(out.metrics?.effectiveResponseMode,'direct');
 assert.equal(out.metrics?.plannedResponseRejections,1);assert.equal(out.metrics?.plannedResponseAccepted,1);
 assert.equal(out.metrics?.unresolvedScope,undefined);assert.equal(out.progress,undefined);
 assert.equal(calls.length,4);
});

test('a supported normal procedure that does not answer the cause can be rejected and conclude a knowledge gap',async()=>{
 const doc=source('Ajuste de painel','Abra Configurações.');
 const calls:any[]=[];
 const out=await respond(actor,randomUUID(),'Por que o painel emite um aviso?',[],scripted([
  req=>plan(doc.content,[catalog(req)[0].spans[0].id]),
  req=>{assert.match(req.messages[0].content,/causa, diagnóstico ou erro/);return review(req,'wrong_scope');},
  req=>{assert.ok(req.tools.some((t:any)=>t.function.name==='report_no_evidence'));return tool('report_no_evidence',{});}
 ],calls),async()=>[doc],{semantic:decision({query:'causa do aviso do painel',currentObjective:'identificar causa do aviso',mode:'inherit',focused:true}),executeInterpretedLookup:true,budget:interpretedBudget(),verifyEvidence:true});
 assert.equal(out.metrics?.plannedResponseRejections,1);assert.equal(out.metrics?.stopReason,'no_evidence');
 assert.match(out.answer,/informações suficientes/);assert.doesNotMatch(out.answer,/Configurações/);
 assert.deepEqual(out.sources,[]);assert.deepEqual(out.pendingActions,[]);assert.equal(calls.length,3);
});

test('unresolved ambiguity does not authorize the knowledge gap terminal tool',async()=>{
 const doc=source('Painel','Abra Configurações.');
 const out=await respond(actor,randomUUID(),'Qual deles?',[],scripted([
  req=>{assert.ok(!req.tools.some((t:any)=>t.function.name==='report_no_evidence'));return tool('report_no_evidence',{});}
 ]),async()=>[doc],{semantic:decision({route:'uncertain',intent:'clarify',query:'',currentObjective:null}),executeInterpretedLookup:true,budget:interpretedBudget(),verifyEvidence:true});
 assert.notEqual(out.metrics?.stopReason,'no_evidence');assert.deepEqual(out.sources,[]);
});

test('confirmation question after complete procedure rejects verbose recap and switches depth cleanly',async()=>{
 const doc=source('Exportação de tabela','Acesse Exportar, selecione Ativos, escolha ODS e clique em Gerar.');
 const investigation={topic:'Exportação de tabela',reportedFacts:[],hypotheses:[],openQuestions:[],tests:[],sourceVersionIds:[doc.versionId],supportPreference:'complete' as const};
 const calls:any[]=[];
 const out=await respond(actor,randomUUID(),'É CSV?',[{role:'user',content:'Como exporto?'},{role:'assistant',content:doc.content}],scripted([
  req=>{assert.match(req.messages[0].content,/MODO ATUAL: direct/);
   return plan('Acesse Exportar, selecione Ativos, escolha ODS e clique em Gerar.',[catalog(req)[0].spans[0].id]);},
  req=>review(req,'accepted',{u1:'wrong_depth'}),
  req=>plan('Não. O formato é ODS.',[catalog(req)[0].spans[0].id]),
  req=>review(req),
  ()=>assistant({u1:'entailed'})
 ],calls),async()=>[doc],{semantic:decision({route:'existing',investigationId:randomUUID(),mode:'inherit',focused:true}),investigation,executeInterpretedLookup:true,budget:interpretedBudget(),verifyEvidence:true});
 assert.equal(out.answer,'Não. O formato é ODS. [1]');
 assert.equal(out.metrics?.effectiveResponseMode,'direct');
 assert.equal(out.metrics?.plannedResponseRejections,1);
 assert.equal(out.metrics?.plannedResponseAccepted,1);
});

test('unsupported causal claim from normal operation is rejected by entailment and never delivered',async()=>{
 const doc=source('Envio de relatório','Esse módulo não envia o relatório direto para o arquivo Lume.');
 const calls:any[]=[];
 const out=await respond(actor,randomUUID(),'Por que aparece um erro ao anexar?',[],scripted([
  req=>plan('O erro ao anexar ocorre porque o módulo não envia o relatório direto para o arquivo Lume.',[catalog(req)[0].spans[0].id]),
  req=>review(req),
  req=>{assert.match(req.messages[0].content,/Afirmações causais/);return assistant({u1:'unsupported'});},
  req=>tool('report_no_evidence',{})
 ],calls),async()=>[doc],{semantic:decision({query:'erro ao anexar relatório',currentObjective:'identificar causa do erro'}),executeInterpretedLookup:true,budget:interpretedBudget(),verifyEvidence:true});
 assert.equal(out.metrics?.entailmentRejections,1);
 assert.equal(out.metrics?.stopReason,'no_evidence');
 assert.deepEqual(out.sources,[]);
});

test('concept mismatch between scanning and printing is rejected by planned review',async()=>{
 const doc=source('Digitalização no equipamento','No scanner, abra Captura, marque Duplex e escolha PDF-A.');
 const calls:any[]=[];
 const out=await respond(actor,randomUUID(),'Como configuro frente e verso?',[],scripted([
  req=>plan('No equipamento, ative a impressão frente e verso no menu Captura.',[catalog(req)[0].spans[0].id]),
  req=>{assert.match(req.messages[0].content,/digitalização|impressão/);return review(req,'wrong_scope');},
  req=>plan('No scanner, abra Captura, marque Duplex e escolha PDF-A.',[catalog(req)[0].spans[0].id]),
  req=>review(req),
  ()=>assistant({u1:'entailed'})
 ],calls),async()=>[doc],{semantic:decision({query:'frente e verso equipamento',currentObjective:'configurar frente e verso'}),executeInterpretedLookup:true,budget:interpretedBudget(),verifyEvidence:true});
 assert.equal(out.metrics?.plannedResponseRejections,1);
 assert.match(out.answer,/No scanner, abra Captura/);
 assert.doesNotMatch(out.answer,/impressão/);
});

test('direct follow-up after complete investigation does not leak complete mode into generator contexts',async()=>{
 const doc=source('Configurar VPN','Use o servidor 192.0.2.44 e ative a autenticação mútua.');
 const calls:any[]=[];
 const investigation={id:'inv-vpn',topic:'configurar VPN',supportPreference:'complete' as const,status:'open' as const,reportedFacts:[],hypotheses:[],openQuestions:[],tests:[],sourceVersionIds:[]};
 const out=await respond(actor,randomUUID(),'Qual endereço mesmo?',[{role:'user',content:'Me passe o procedimento completo da VPN'},{role:'assistant',content:'Conecte-se ao servidor 192.0.2.44 e ative a autenticação mútua.'}],scripted([
  req=>{
   const supportMsg=req.messages.find((m:any)=>typeof m.content==='string'&&m.content.startsWith('CONTEXTO DE ATENDIMENTO:'))?.content??'';
   const invMsg=req.messages.find((m:any)=>typeof m.content==='string'&&m.content.startsWith('ESTADO DA INVESTIGAÇÃO ATUAL.'))?.content??'';
   assert.match(supportMsg,/"preference":"direct"/);
   assert.match(supportMsg,/Modo efetivo direct/);
   assert.doesNotMatch(supportMsg,/Decida entre/);
   assert.match(invMsg,/"modo":"direct"/);
   return plan('O endereço do servidor é 192.0.2.44.',[catalog(req)[0].spans[0].id]);
  },
  req=>review(req),
  ()=>assistant({u1:'entailed'})
 ],calls),async()=>[doc],{investigation,semantic:decision({route:'existing',investigationId:'inv-vpn',mode:'inherit',focused:true,query:'endereço servidor VPN',currentObjective:'informar endereço do servidor VPN'}),executeInterpretedLookup:true,budget:interpretedBudget(),verifyEvidence:true});
 assert.equal(out.metrics?.effectiveResponseMode,'direct');
 assert.equal(out.answer,'O endereço do servidor é 192.0.2.44. [1]');
});
