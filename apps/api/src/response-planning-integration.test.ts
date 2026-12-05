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
const review=(req:any,decision='accepted',overrides:Record<string,string>={})=>assistant({coverageReview:{status:decision==='accepted'?(JSON.parse(req.messages[1].content).requireComplete?'procedure_complete':'turn_sufficient'):decision==='accepted_partial'?'knowledge_gap':'not_assessed',gaps:[]},applicability:decision==='unresolved_conflict'?'ambiguous':'applicable',scope:decision==='wrong_scope'?'mismatch':'matched',decision,unitReviews:{...Object.fromEntries(JSON.parse(req.messages[1].content).units.map((_:unknown,i:number)=>['u'+(i+1),'relevant'])),...overrides}});
const plan=(text:string,refs:string[],coverage='sufficient')=>tool('compose_grounded_answer',{operation:'Inspeção da bancada',coverage,units:[{kind:'current',text,refs}],progress:null});
function scripted(queue:((request:any)=>unknown|Promise<unknown>)[],requests:any[]=[]):OpenAI{
 return {chat:{completions:{create:async(request:any)=>{
  requests.push(request);const next=queue.shift();if(!next)throw Error('Unexpected model call');
  return {choices:[{message:await next(request),finish_reason:'stop'}],usage:{prompt_tokens:100,completion_tokens:30}};
 }}}} as unknown as OpenAI;
}
const catalog=(request:any)=>JSON.parse(request.messages.at(-1).content).evidence as import('./response-plan.js').EvidenceSnapshot['catalog'];
function interpretedBudget(maxSteps=8){const b=new AgentBudget({...DEFAULT_AGENT_LIMITS,maxSteps});b.startModelTurn();return b;}
async function withReviewConsensus<T>(run:()=>Promise<T>):Promise<T>{
 const previous=process.env.EVAL_REVIEW_CONSENSUS;
 process.env.EVAL_REVIEW_CONSENSUS='1';
 try{return await run();}finally{
  if(previous===undefined)delete process.env.EVAL_REVIEW_CONSENSUS;
  else process.env.EVAL_REVIEW_CONSENSUS=previous;
 }
}
test('review consensus accepts only when two independent reviews support the plan',async()=>{
 const doc=source('Inspeção','Confira a luz de estado.');
 const out=await withReviewConsensus(()=>respond(actor,randomUUID(),'Como inspeciono a bancada?',[],scripted([
  req=>plan('Confira a luz de estado.',[catalog(req)[0].spans[0].id]),
  req=>review(req),
  req=>review(req),
  ()=>assistant({u1:'entailed'})
 ]),async()=>[doc],{semantic:decision(),executeInterpretedLookup:true,budget:interpretedBudget(10),verifyEvidence:true}));
 assert.equal(out.metrics?.stopReason,'answered');
 assert.equal(out.metrics?.plannedResponseAccepted,1);
});
test('review consensus resolves a split with a third sample and a 2-of-3 majority',async()=>{
 const doc=source('Inspeção','Confira a luz de estado.');
 const out=await withReviewConsensus(()=>respond(actor,randomUUID(),'Como inspeciono a bancada?',[],scripted([
  req=>plan('Confira a luz de estado.',[catalog(req)[0].spans[0].id]),
  req=>review(req,'unsafe_content'),
  req=>review(req),
  req=>review(req),
  ()=>assistant({u1:'entailed'})
 ]),async()=>[doc],{semantic:decision(),executeInterpretedLookup:true,budget:interpretedBudget(10),verifyEvidence:true}));
 assert.equal(out.metrics?.stopReason,'answered');
 assert.equal(out.metrics?.plannedResponseAccepted,1);
});
test('review consensus keeps a negative when two of three reviews reject',async()=>{
 const doc=source('Inspeção','Confira a luz de estado.');
 const out=await withReviewConsensus(()=>respond(actor,randomUUID(),'Como inspeciono a bancada?',[],scripted([
  req=>plan('Confira a luz de estado.',[catalog(req)[0].spans[0].id]),
  req=>review(req),
  req=>review(req,'unsafe_content'),
  req=>review(req,'unsafe_content'),
  ()=>({role:'assistant',content:'Não consegui confirmar uma orientação validada.'})
 ]),async()=>[doc],{semantic:decision(),executeInterpretedLookup:true,budget:interpretedBudget(10),verifyEvidence:true}));
 assert.equal(out.metrics?.plannedResponseAccepted,0);
 assert.ok((out.metrics?.verifierFailures?.model_rejected??0)>=1);
});
test('interpreted lookup and composed response combine selection with natural synthesis while retaining independent review',async()=>{
 const a=source('Bancada Coral','Abra o painel Coral.'),b=source('Bancada Jade','Confira a luz de estado.');
 const calls:any[]=[],queries:string[]=[];
 const model=scripted([req=>{
  assert.equal(req.tool_choice,'auto');assert.ok(req.tools.some((t:any)=>t.function.name==='compose_grounded_answer'));
  return plan('Verifique a luz indicadora.',[catalog(req)[1].spans[0].id]);
 },req=>{
  assert.equal(req.response_format.json_schema.name,'planned_grounding_review_v5');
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
 const model=scripted([req=>{assert.equal(req.tool_choice,'required');assert.deepEqual(req.tools.map((t:any)=>t.function.name),['ask_clarification','compose_grounded_answer']);return plan('Verifique a luz indicadora.',[catalog(req)[0].spans[0].id]);},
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

test('a complete request may restate a step already reported without a false repetition block',async()=>{
 const doc=source('Inspeção','Abra o painel.\nConfira a luz de estado.',true);
 const previous={pending:null,reports:[{step:{operation:'Configuração do telefone',instruction:'Consulte o IP no menu Status.',question:'Conseguiu consultar o IP?',versionIds:[doc.versionId]},outcome:'reported_success' as const,quote:'Sim'}]};
 const investigation={topic:'Inspeção',reportedFacts:[],hypotheses:[],openQuestions:[],tests:[],sourceVersionIds:[doc.versionId],supportPreference:'complete' as const,progress:previous};
 const calls:any[]=[];
 const out=await respond(actor,randomUUID(),'me dê o passo a passo completo',[{role:'assistant',content:'Abra o painel. [1]'}],scripted([
  req=>tool('compose_grounded_answer',{operation:'Inspeção completa da bancada',coverage:'sufficient',progress:null,units:[
   {kind:'instruction',text:'Abra o painel.',refs:[catalog(req)[0].spans[0].id]},
   {kind:'instruction',text:'Confira a luz de estado.',refs:[catalog(req)[0].spans[1].id]}]}),
  req=>review(req,'accepted',{u1:'repeated_completed_step'}),
  ()=>assistant({u1:'entailed',u2:'entailed'})
 ],calls),async()=>[doc],{semantic:decision({mode:'complete'}),investigation,continuesActiveSubject:true,executeInterpretedLookup:true,budget:interpretedBudget(),verifyEvidence:true});
 assert.equal(out.metrics?.stopReason,'answered');
 assert.equal(out.metrics?.completeProcedureVerified,true);
 assert.equal(out.metrics?.plannedResponseRejections,0);
 assert.equal(out.metrics?.unitReviewDiagnostics?.[0]?.units[0]?.issue,'repeated_completed_step');
 assert.match(out.answer,/Abra o painel/);
 assert.match(out.answer,/Confira a luz de estado/);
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

test('a guided multi-span rejection keeps the stage and preserves the reported result',async()=>{
 const doc=source('Telefone de laboratório','1. Consulte o IP no menu Status.\n2. Abra o IP no navegador.\n3. Autentique-se com suas credenciais autorizadas.\n4. Ative Account Active: YES.');
 const question='Conseguiu abrir a página do telefone no navegador?';
 const pending={operation:'Configurar o telefone',instruction:'Consulte o IP no menu Status. Abra o IP no navegador.',question,versionIds:[doc.versionId]};
 const investigation={topic:'Configuração de telefone de laboratório',reportedFacts:[],hypotheses:[],openQuestions:[],tests:[],
  sourceVersionIds:[doc.versionId],supportPreference:'guided' as const,progress:{pending,reports:[]}};
 const calls:any[]=[];
 const out=await respond(actor,randomUUID(),'sim',[{role:'assistant',content:question}],scripted([
  req=>tool('compose_grounded_answer',{operation:'Configurar o telefone',coverage:'sufficient',progress:{previousResult:{outcome:'reported_success',quote:'sim'},next:{instructionUnits:[1],questionUnit:2}},units:[
   {kind:'instruction',text:'Na página do telefone, autentique-se com suas credenciais autorizadas e ative "Account Active: YES".',refs:[catalog(req)[0].spans[2].id,catalog(req)[0].spans[3].id]},
   {kind:'question',text:'Conseguiu ativar "Account Active: YES"?',refs:[]}]}),
  req=>review(req),
  ()=>assistant({u1:'unsupported'}),
  req=>{
   const units=JSON.parse(req.messages[1].content).units as {kind:string;text:string;condition?:boolean}[];
   assert.ok(units.some(unit=>unit.text.includes('Autentique-se com suas credenciais autorizadas.')));
   assert.ok(units.some(unit=>unit.text.includes('Ative Account Active: YES.')));
   assert.equal(units.at(-1)?.kind,'question');
   assert.equal(units.at(-1)?.text,'Conseguiu concluir esta etapa?');
   return review(req);
  },
  ()=>assistant({u1:'entailed'})
 ],calls),async()=>[doc],{semantic:decision({route:'existing',investigationId:randomUUID(),mode:'inherit',query:'configurar telefone de laboratório; autenticar e ativar a conta'}),
  investigation,continuesActiveSubject:true,executeInterpretedLookup:true,budget:interpretedBudget(10),verifyEvidence:true});
 assert.equal(out.metrics?.stopReason,'answered');
 assert.equal(out.progress?.reports[0]?.outcome,'reported_success');
 assert.equal(out.progress?.reports[0]?.quote,'sim');
 assert.equal(out.progress?.reports[0]?.step.question,question);
 assert.match(out.answer,/Autentique-se com suas credenciais autorizadas/);
 assert.match(out.answer,/Ative Account Active: YES/);
 assert.match(out.answer,/Conseguiu concluir esta etapa\?/);
});

test('a complete review that omits already-present content is retried with the contradiction',async()=>{
 const line='No portal Magnólia, abra o menu Registro e escolha a categoria Jade.';
 const doc=source('Cadastro de categoria - portal Magnólia',line,true);
 const calls:any[]=[];
 const out=await respond(actor,randomUUID(),'Como cadastro a categoria no portal Magnólia? Me dê o procedimento inteiro.',[],scripted([
  req=>tool('compose_grounded_answer',{operation:'Cadastrar uma categoria no portal Magnólia',coverage:'sufficient',units:[
   {kind:'instruction',text:line,refs:[catalog(req)[0].spans[0].id]}],progress:null}),
  req=>assistant({coverageReview:{status:'documented_omission',gaps:[{kind:'action',ref:catalog(req)[0].spans[0].id,passage:null,quote:null}]},
   applicability:'applicable',scope:'matched',decision:'missing_coverage',unitReviews:{u1:'relevant'}}),
  req=>{
   const data=JSON.parse(req.messages[1].content);
   assert.match(String(data.reviewNote),/já presente|documento integral/i);
   assert.equal(data.literalFullDocumentCoverage,true);
   return review(req);
  },
  ()=>assistant({u1:'entailed'})
 ],calls),async()=>[doc],{semantic:decision({mode:'complete'}),executeInterpretedLookup:true,budget:interpretedBudget(10),verifyEvidence:true});
 assert.equal(out.metrics?.stopReason,'answered');
 assert.equal(out.metrics?.completeProcedureVerified,true);
 assert.match(out.answer,/Registro/);
 assert.match(out.answer,/Jade/);
});

test('a guided review that treats a future step as an omission is retried with the guided contract',async()=>{
 const doc=source('Telefone de laboratório','1. Consulte o IP no menu Status.\n2. Abra o IP no navegador.\n3. Autentique-se com suas credenciais autorizadas.\n4. Ative Account Active: YES.');
 const question='Conseguiu localizar o IP no menu Status?';
 const pending={operation:'Configurar o telefone',instruction:'Consulte o IP no menu Status.',question,versionIds:[doc.versionId]};
 const investigation={topic:'Configuração de telefone de laboratório',reportedFacts:[],hypotheses:[],openQuestions:[],tests:[],
  sourceVersionIds:[doc.versionId],supportPreference:'guided' as const,progress:{pending,reports:[]}};
 const out=await respond(actor,randomUUID(),'sim',[{role:'assistant',content:question}],scripted([
  req=>tool('compose_grounded_answer',{operation:'Configurar o telefone',coverage:'sufficient',progress:{previousResult:{outcome:'reported_success',quote:'sim'},next:{instructionUnits:[1],questionUnit:2}},units:[
   {kind:'instruction',text:'Abra o IP no navegador.',refs:[catalog(req)[0].spans[1].id]},
   {kind:'question',text:'Conseguiu abrir a página do telefone no navegador?',refs:[]}]}),
  req=>assistant({coverageReview:{status:'documented_omission',gaps:[{kind:'action',ref:catalog(req)[0].spans[2].id,passage:null,quote:null}]},
   applicability:'applicable',scope:'matched',decision:'missing_coverage',unitReviews:{u1:'relevant',u2:'relevant'}}),
  req=>{
   const data=JSON.parse(req.messages[1].content);
   assert.match(String(data.reviewNote),/guiado|etapas futuras/i);
   return review(req);
  },
  ()=>assistant({u1:'entailed'})
 ],[]),async()=>[doc],{semantic:decision({route:'existing',investigationId:randomUUID(),mode:'inherit',query:'configurar telefone de laboratório; abrir a página'}),
  investigation,continuesActiveSubject:true,executeInterpretedLookup:true,budget:interpretedBudget(10),verifyEvidence:true});
 assert.equal(out.metrics?.stopReason,'answered');
 assert.equal(out.progress?.reports[0]?.outcome,'reported_success');
 assert.equal(out.progress?.reports[0]?.quote,'sim');
 assert.equal(out.progress?.reports[0]?.step.question,question);
});

test('an invalid coverage contract is retried once with the exact schema instead of failing the plan',async()=>{
 const doc=source('Telefone de laboratório','1. Consulte o IP no menu Status.\n2. Abra o IP no navegador.\n3. Autentique-se com suas credenciais autorizadas.\n4. Ative Account Active: YES.');
 const out=await respond(actor,randomUUID(),'Preciso configurar um telefone de laboratório',[],scripted([
  req=>tool('compose_grounded_answer',{operation:'Configurar o telefone',coverage:'sufficient',units:[
   {kind:'instruction',text:'Consulte o IP do telefone no menu Status e abra esse IP no navegador.',refs:[catalog(req)[0].spans[1].id,catalog(req)[0].spans[2].id]},
   {kind:'question',text:'Conseguiu abrir a interface do telefone no navegador?',refs:[]}],
   progress:{previousResult:null,next:{instructionUnits:[1],questionUnit:2}}}),
  req=>assistant({coverageReview:{status:'turn_sufficient',gaps:[]},applicability:'applicable',scope:'matched',
   decision:'accepted_partial',unitReviews:{u1:'relevant',u2:'relevant'}}),
  req=>{
   const data=JSON.parse(req.messages[1].content);
   assert.match(String(data.reviewNote),/contrato de cobertura|accepted_partial/i);
   return review(req);
  },
  ()=>assistant({u1:'entailed'})
 ],[]),async()=>[doc],{semantic:decision({mode:'guided'}),executeInterpretedLookup:true,budget:interpretedBudget(10),verifyEvidence:true});
 assert.equal(out.metrics?.stopReason,'answered');
 assert.ok(out.progress?.pending);
 assert.match(out.answer,/Consulte o IP do telefone no menu Status/);
});

test('a question-only guided first turn is grounded in the documented condition',async()=>{
 const article='Antes da calibração, confirme que a impressora pertence ao laboratório de testes.\n# Etapa inicial\n1. Confira o alinhamento da etiqueta.\n2. Feche a tampa.';
 const doc=source('Impressora de etiquetas de laboratório',article);
 const out=await respond(actor,randomUUID(),'Preciso configurar uma impressora de etiquetas de laboratório',[],scripted([
  req=>tool('compose_grounded_answer',{operation:'Configurar a impressora',coverage:'sufficient',units:[
   {kind:'question',text:'A impressora pertence ao laboratório de testes?',refs:[]}],progress:null}),
  req=>{
   const units=JSON.parse(req.messages[1].content).units as {kind:string;text:string;condition?:boolean}[];
   assert.equal(units.length,2);
   assert.match(units[0].text,/Antes da calibração/);
   assert.equal(units[0].condition,true);
   assert.equal(units[1].text,'A impressora pertence ao laboratório de testes?');
   return review(req);
  },
  ()=>assistant({u1:'entailed'})
 ],[]),async()=>[doc],{semantic:decision({mode:'guided'}),executeInterpretedLookup:true,budget:interpretedBudget(10),verifyEvidence:true});
 assert.equal(out.metrics?.stopReason,'answered');
 assert.equal(out.progress?.pending?.question,'A impressora pertence ao laboratório de testes?');
 assert.match(out.answer,/Antes da calibração/);
});

test('a guided rebuild prepends a documented precondition instead of skipping it',async()=>{
 const article='Antes da calibração, confirme que a impressora pertence ao laboratório de testes.\n# Etapa inicial\n1. Confira o alinhamento da etiqueta.\n2. Feche a tampa.\n# Calibração\n3. Pressione Feed.\n4. Confirme se a etiqueta avançou.';
 const doc=source('Impressora de etiquetas de laboratório',article);
 const out=await respond(actor,randomUUID(),'Preciso configurar uma impressora de etiquetas de laboratório',[],scripted([
  req=>tool('compose_grounded_answer',{operation:'Configurar a impressora',coverage:'partial',units:[
   {kind:'instruction',text:'Confira o alinhamento da etiqueta e feche a tampa.',refs:[catalog(req)[0].spans[2].id,catalog(req)[0].spans[3].id]},
   {kind:'question',text:'A etiqueta está alinhada e a tampa está fechada?',refs:[]}],
   progress:{previousResult:null,next:{instructionUnits:[1],questionUnit:2}}}),
  req=>assistant({coverageReview:{status:'not_assessed',gaps:[]},applicability:'uncertain',scope:'matched',
   decision:'uncertain',unitReviews:{u1:'uncertain',u2:'uncertain'}}),
  req=>{
   const units=JSON.parse(req.messages[1].content).units as {kind:string;text:string;condition?:boolean}[];
   assert.equal(units.length,2);
   assert.match(units[0].text,/Antes da calibração/);
   assert.equal(units[0].condition,true);
   assert.equal(units.at(-1)?.text,'A impressora pertence ao laboratório de testes?');
   return review(req);
  },
  ()=>assistant({u1:'entailed'})
 ],[]),async()=>[doc],{semantic:decision({mode:'guided'}),executeInterpretedLookup:true,budget:interpretedBudget(10),verifyEvidence:true});
 assert.equal(out.metrics?.stopReason,'answered');
 assert.ok(out.progress?.pending);
 assert.match(out.answer,/Antes da calibração/);
 assert.doesNotMatch(out.answer,/Confira o alinhamento/);
 assert.match(out.answer,/A impressora pertence ao laboratório de testes\?/);
});

test('a guided condition gap is repaired by asking only the condition',async()=>{
 const article='Antes da calibração, confirme que a impressora pertence ao laboratório de testes.\n# Etapa inicial\n1. Confira o alinhamento da etiqueta.\n2. Feche a tampa.\n# Calibração\n3. Pressione Feed.\n4. Confirme se a etiqueta avançou.';
 const doc=source('Impressora de etiquetas de laboratório',article);
 const out=await respond(actor,randomUUID(),'Preciso configurar uma impressora de etiquetas de laboratório',[],scripted([
  req=>tool('compose_grounded_answer',{operation:'Configurar a impressora',coverage:'sufficient',units:[
   {kind:'instruction',text:'Confira o alinhamento da etiqueta e feche a tampa.',refs:[catalog(req)[0].spans[2].id,catalog(req)[0].spans[3].id]},
   {kind:'question',text:'Conseguiu conferir o alinhamento e fechar a tampa?',refs:[]}],
   progress:{previousResult:null,next:{instructionUnits:[1],questionUnit:2}}}),
  req=>assistant({coverageReview:{status:'documented_omission',gaps:[{kind:'condition',ref:catalog(req)[0].spans[0].id,passage:null,quote:null}]},
   applicability:'uncertain',scope:'matched',decision:'missing_coverage',unitReviews:{u1:'relevant',u2:'relevant'}}),
  req=>{
   const units=JSON.parse(req.messages[1].content).units as {kind:string;text:string;condition?:boolean}[];
   assert.equal(units.length,2);
   assert.match(units[0].text,/Antes da calibração/);
   assert.equal(units[0].condition,true);
   assert.equal(units.at(-1)?.text,'A impressora pertence ao laboratório de testes?');
   return review(req);
  },
  ()=>assistant({u1:'entailed'})
 ],[]),async()=>[doc],{semantic:decision({mode:'guided'}),executeInterpretedLookup:true,budget:interpretedBudget(10),verifyEvidence:true});
 assert.equal(out.metrics?.stopReason,'answered');
 assert.ok(out.progress?.pending);
 assert.match(out.answer,/Antes da calibração/);
 assert.doesNotMatch(out.answer,/Confira o alinhamento/);
 assert.match(out.answer,/A impressora pertence ao laboratório de testes\?/);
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
  req=>{assert.equal(req.response_format.json_schema.name,'planned_grounding_review_v5');return assistant({applicability:'ambiguous',scope:'matched',decision:'accepted',coverageReview:{status:'turn_sufficient',gaps:[]},unitReviews:{u1:'relevant',u2:'relevant'}});}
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
  req=>{assert.equal(req.response_format.json_schema.name,'planned_grounding_review_v5');return review(req);}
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
  req=>{assert.equal(req.response_format.json_schema.name,'planned_grounding_review_v5');assert.match(JSON.stringify(req.messages),/192\.0\.2\.53/);return review(req,'accepted_partial');}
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
  req=>tool('compose_grounded_answer',{operation:'Inspeção',coverage:'sufficient',units:[
   {kind:'instruction',text:'Abra o painel.',refs:[catalog(req)[0].spans[0].id]},
   {kind:'question',text:'Conseguiu abrir o painel?',refs:[]}],progress:null}),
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


test('LUNA-08: unchanged uncertain plan is not submitted twice without new evidence',async()=>{
 const doc=source('Inspeção','Confira a luz indicadora.');
 const calls:any[]=[];
 const output=await respond(actor,randomUUID(),'Como inspeciono a bancada?',[],scripted([
  req=>plan(doc.content,[catalog(req)[0].spans[0].id]),
  req=>assistant({applicability:'uncertain',scope:'matched',decision:'uncertain',coverageReview:{status:'not_assessed',gaps:[]},unitReviews:{u1:'uncertain'}}),
  req=>{assert.match(JSON.stringify(req.messages),/reviewDimensions/);return plan(doc.content,[catalog(req)[0].spans[0].id]);}
 ],calls),async()=>[doc],{semantic:decision(),executeInterpretedLookup:true,budget:interpretedBudget(),verifyEvidence:true});
 assert.equal(calls.length,3);
 assert.equal(output.metrics?.verifierFailures?.repeated_rejected_plan,1);
 assert.deepEqual(output.sources,[]);
});


test('LUNA-14/15: guided repair carries a provisional report and revalidates the next action',async()=>{
 const doc=source('Inspeção de bancada','Abra o painel.\nConfira a proteção.');
 const previous={pending:{operation:'Inspeção',instruction:'Abra o painel.',question:'O painel está aberto?',versionIds:[doc.versionId]},reports:[]};
 const investigation={topic:'Inspeção',reportedFacts:[],hypotheses:[],openQuestions:[],tests:[],sourceVersionIds:[doc.versionId],supportPreference:'guided' as const,progress:previous};
 const report={outcome:'reported_success',quote:'Sim'};
 const calls:any[]=[];
 const answer=await respond(actor,randomUUID(),'Sim',[{role:'assistant',content:'Abra o painel. [1]\nO painel está aberto?'}],scripted([
  req=>tool('compose_grounded_answer',{operation:'Inspeção',coverage:'sufficient',units:[{kind:'instruction',text:'Confira a proteção antes de desligar a bancada.',refs:[catalog(req)[0].spans[1].id]}],progress:{previousResult:report,next:null}}),
  req=>{const data=JSON.parse(req.messages[1].content);assert.equal(data.responseDepth,'guided');assert.deepEqual(data.progress.previousResult,report);assert.equal(data.repairReportedResult,null);return review(req);},
  ()=>assistant({u1:'invented_condition'}),
  req=>{const repair=JSON.parse(req.messages.findLast((m:any)=>m.role==='tool').content);assert.deepEqual(repair.repairReportedResult,report);assert.match(repair.noteProgress,/provisório/);
   return tool('compose_grounded_answer',{operation:'Inspeção',coverage:'sufficient',units:[{kind:'instruction',text:'Confira a proteção.',refs:[catalog(req)[0].spans[1].id]}],progress:{previousResult:report,next:null}});},
  req=>{const data=JSON.parse(req.messages[1].content);assert.deepEqual(data.repairReportedResult,report);assert.equal(data.responseDepth,'guided');return review(req);}
 ],calls),async()=>[doc],{semantic:decision({mode:'inherit'}),investigation,continuesActiveSubject:true,executeInterpretedLookup:true,budget:interpretedBudget(),verifyEvidence:true});
 assert.equal(answer.metrics?.stopReason,'answered');
 assert.equal(answer.metrics?.knowledgeSufficiency,'sufficient');assert.equal(answer.metrics?.completeProcedureVerified,false);
 assert.match(answer.answer,/Confira a proteção/);assert.doesNotMatch(answer.answer,/Abra o painel|parte documentada|desligar/);
 assert.equal(answer.progress?.reports[0]?.outcome,'reported_success');assert.equal(answer.progress?.pending,null);assert.deepEqual(previous.reports,[]);
 assert.equal(calls.length,5);
});
test('LUNA-14: independent review rejects unjustified repetition despite a positive global verdict',async()=>{
 const doc=source('Inspeção de bancada','Abra o painel.\nConfira a proteção.');
 const previous={pending:{operation:'Inspeção',instruction:'Abra o painel.',question:'O painel está aberto?',versionIds:[doc.versionId]},reports:[]};
 const investigation={topic:'Inspeção',reportedFacts:[],hypotheses:[],openQuestions:[],tests:[],sourceVersionIds:[doc.versionId],supportPreference:'guided' as const,progress:previous};
 const answer=await respond(actor,randomUUID(),'Sim',[{role:'assistant',content:'Abra o painel. [1]\nO painel está aberto?'}],scripted([
  req=>tool('compose_grounded_answer',{operation:'Inspeção',coverage:'sufficient',units:[{kind:'instruction',text:'Abra o painel.',refs:[catalog(req)[0].spans[0].id]}],progress:{previousResult:{outcome:'reported_success',quote:'Sim'},next:null}}),
  req=>review(req,'accepted',{u1:'repeated_completed_step'})
 ]),async()=>[doc],{semantic:decision({mode:'inherit'}),investigation,continuesActiveSubject:true,executeInterpretedLookup:true,budget:interpretedBudget(3),verifyEvidence:true});
 assert.equal(answer.metrics?.stopReason,'unsafe_answer');assert.deepEqual(answer.sources,[]);assert.equal(answer.progress,undefined);
 assert.equal(answer.metrics?.unitReviewDiagnostics?.[0]?.units[0]?.issue,'repeated_completed_step');
 assert.deepEqual(previous.reports,[]);
});
test('a guided plan without the closing question receives the neutral one and is reviewed',async()=>{
 const doc=source('Telefone de laboratório','Configuração do telefone de laboratório.\n1. Consulte o IP no menu Status.\n2. Abra o IP no navegador.',true);
 const calls:any[]=[];
 const out=await respond(actor,randomUUID(),'Preciso configurar um telefone de laboratório',[],scripted([
  req=>tool('compose_grounded_answer',{operation:'Configurar o telefone de laboratório',coverage:'sufficient',units:[
   {kind:'instruction',text:'Consulte o IP no menu Status e abra esse IP no navegador.',refs:[catalog(req)[0].spans[1].id,catalog(req)[0].spans[2].id]}],progress:null}),
  req=>{
   const data=JSON.parse(req.messages[1].content);
   assert.equal(data.units.length,2);
   assert.equal(data.units[1].kind,'question');
   assert.equal(data.units[1].text,'Conseguiu concluir esta etapa?');
   return review(req);
  },
  ()=>assistant({u1:'entailed'})
 ],calls),async()=>[doc],{semantic:decision({mode:'guided'}),executeInterpretedLookup:true,budget:interpretedBudget(),verifyEvidence:true});
 assert.equal(out.metrics?.stopReason,'answered');
 assert.equal(out.progress?.pending?.question,'Conseguiu concluir esta etapa?');
 assert.match(out.answer,/Conseguiu concluir esta etapa\?/);
});
test('LUNA-20: a guided future-step omission is retried with the guided contract and explicitly accepted',async()=>{
 const doc=source('RIS','Pesquise o paciente fictício.\nAbra a engrenagem.\nSelecione Cadastro.',true);
 const calls:any[]=[];
 const out=await respond(actor,randomUUID(),'Preciso configurar o RIS',[],scripted([
  req=>tool('compose_grounded_answer',{operation:'Habilitar alteração de guia',coverage:'partial',units:[
   {kind:'instruction',text:'Pesquise o paciente fictício.',refs:[catalog(req)[0].spans[0].id]},
   {kind:'question',text:'Conseguiu localizar o paciente fictício?',refs:[]}],progress:null}),
  req=>assistant({coverageReview:{status:'documented_omission',gaps:[{kind:'action',ref:catalog(req)[0].spans[1].id,passage:null,quote:null}]},
   applicability:'applicable',scope:'matched',decision:'missing_coverage',unitReviews:{u1:'relevant',u2:'relevant'}}),
  req=>{
   const data=JSON.parse(req.messages[1].content);
   assert.match(String(data.reviewNote),/guiado|etapas futuras/i);
   return review(req);
  },
  ()=>assistant({u1:'entailed'})
 ],calls),async()=>[doc],{semantic:decision({mode:'guided'}),executeInterpretedLookup:true,budget:interpretedBudget(),verifyEvidence:true});
 assert.equal(out.metrics?.stopReason,'answered');
 assert.match(out.answer,/Pesquise o paciente fictício/);
 assert.doesNotMatch(out.answer,/parte documentada|Abra a engrenagem/);
 assert.equal(out.metrics?.plannedResponseRejections,0);
 assert.equal(out.progress?.pending?.question,'Conseguiu localizar o paciente fictício?');
});
test('an order rejection is rebuilt from the literal documented sentences and reviewed again',async()=>{
 const lines=['Antes da calibração, confirme que a impressora pertence ao laboratório de testes.','1. Confira o alinhamento da etiqueta.','2. Feche a tampa.'];
 const doc=source('Impressora de etiquetas de laboratório',lines.join('\n'),true);
 const calls:any[]=[];
 const out=await respond(actor,randomUUID(),'Preciso configurar uma impressora de etiquetas de laboratório',[],scripted([
  req=>tool('compose_grounded_answer',{operation:'Configurar a impressora',coverage:'sufficient',units:[
   {kind:'instruction',text:'Confirme que a impressora pertence ao laboratório de testes e confira o alinhamento da etiqueta; em seguida, feche a tampa.',refs:['e1s1','e1s2','e1s3']},
   {kind:'question',text:'Conseguiu conferir o alinhamento e fechar a tampa?',refs:[]}],progress:null}),
  req=>review(req),
  ()=>assistant({u1:'invented_order'}),
  req=>{
   const data=JSON.parse(req.messages[1].content);
   const rebuilt=data.units[0].text as string;
   assert.match(rebuilt,/Antes da calibração, confirme que a impressora pertence ao laboratório de testes\. Confira o alinhamento da etiqueta\. Feche a tampa\./);
   assert.doesNotMatch(rebuilt,/em seguida/);
   return review(req);
  }
 ],calls),async()=>[doc],{semantic:decision({mode:'guided'}),executeInterpretedLookup:true,budget:interpretedBudget(10),verifyEvidence:true});
 assert.equal(out.metrics?.stopReason,'answered');
 assert.match(out.answer,/Confira o alinhamento da etiqueta\. Feche a tampa\./);
 assert.equal(out.progress?.pending?.question,'Conseguiu conferir o alinhamento e fechar a tampa?');
});
test('a complete request rebuilds the whole documented unit set from its spans',async()=>{
 const lines=['Antes da calibração, confirme que a impressora pertence ao laboratório de testes.','1. Confira o alinhamento da etiqueta.','2. Feche a tampa.'];
 const doc=source('Impressora de etiquetas de laboratório',lines.join('\n'),true);
 const out=await respond(actor,randomUUID(),'me dê o passo a passo completo',[],scripted([
  req=>tool('compose_grounded_answer',{operation:'Calibrar a impressora',coverage:'sufficient',progress:null,units:[
   {kind:'instruction',text:'Confira a etiqueta antes de calibrar.',refs:[catalog(req)[0].spans[1].id]}]}),
  req=>assistant({coverageReview:{status:'documented_omission',gaps:[{kind:'action',ref:catalog(req)[0].spans[0].id,passage:null,quote:null}]},
   applicability:'applicable',scope:'matched',decision:'missing_coverage',unitReviews:{u1:'relevant'}}),
  req=>{
   const data=JSON.parse(req.messages[1].content);
   assert.equal(data.units.length,3);
   assert.equal(data.units[0].text,lines[0]);
   assert.equal(data.units[1].text,'Confira o alinhamento da etiqueta.');
   assert.equal(data.units[2].text,'Feche a tampa.');
   return review(req);
  }
 ],callsOf()),async()=>[doc],{semantic:decision({mode:'complete'}),executeInterpretedLookup:true,budget:interpretedBudget(10),verifyEvidence:true});
 assert.equal(out.metrics?.stopReason,'answered');
 assert.equal(out.metrics?.completeProcedureVerified,true);
 assert.match(out.answer,/Confira o alinhamento da etiqueta\./);
 assert.match(out.answer,/Feche a tampa\./);
});
test('an omitted documented action is appended literally and reviewed again',async()=>{
 const doc=source('Identificação de visitantes','No laboratório, abra Identificação de visitantes.\nSelecione Novo crachá.',true);
 const calls:any[]=[];
 const out=await respond(actor,randomUUID(),'manda todas as instruções juntas',[],scripted([
  req=>tool('compose_grounded_answer',{operation:'Emitir crachá temporário',coverage:'sufficient',progress:null,units:[
   {kind:'instruction',text:'No laboratório, abra Identificação de visitantes.',refs:[catalog(req)[0].spans[0].id]}]}),
  req=>assistant({coverageReview:{status:'documented_omission',gaps:[{kind:'action',ref:catalog(req)[0].spans[1].id,passage:null,quote:null}]},
   applicability:'applicable',scope:'matched',decision:'missing_coverage',unitReviews:{u1:'relevant'}}),
  req=>{
   const data=JSON.parse(req.messages[1].content);
   assert.equal(data.units.length,2);
   assert.equal(data.units[1].text,'Selecione Novo crachá.');
   return review(req);
  }
 ],calls),async()=>[doc],{semantic:decision({mode:'complete'}),executeInterpretedLookup:true,budget:interpretedBudget(10),verifyEvidence:true});
 assert.equal(out.metrics?.stopReason,'answered');
 assert.match(out.answer,/abra Identificação de visitantes/);
 assert.match(out.answer,/Selecione Novo crachá/);
});
test('LUNA-19: complete literal coverage cannot override reviewer uncertainty',async()=>{
 const doc=source('Inspeção','Confira a luz de estado.\nAbra o painel.',true);
 const out=await respond(actor,randomUUID(),'Me dê o passo a passo completo',[],scripted([
  req=>tool('compose_grounded_answer',{operation:'Inspeção completa da bancada',coverage:'sufficient',progress:null,units:[
   {kind:'current',text:'Confira a luz de estado.',refs:[catalog(req)[0].spans[0].id]},
   {kind:'current',text:'Abra o painel.',refs:[catalog(req)[0].spans[1].id]}]}),
  req=>assistant({coverageReview:{status:'not_assessed',gaps:[]},applicability:'applicable',scope:'matched',decision:'uncertain',
   unitReviews:{u1:'uncertain',u2:'uncertain'}})
 ],callsOf()),async()=>[doc],{semantic:decision({mode:'complete'}),executeInterpretedLookup:true,budget:interpretedBudget(3),verifyEvidence:true});
 assert.equal(out.metrics?.stopReason,'unsafe_answer');
 assert.equal(out.metrics?.completeProcedureVerified,false);
 assert.deepEqual(out.sources,[]);
 assert.doesNotMatch(out.answer,/Abra o painel/);
});
test('a complete paraphrase still loses to reviewer uncertainty',async()=>{
 const doc=source('Inspeção','Confira a luz de estado.\nAbra o painel.',true);
 const paraphrase=(req:any)=>tool('compose_grounded_answer',{operation:'Inspeção completa da bancada',coverage:'sufficient',progress:null,units:[
  {kind:'current',text:'Verifique o indicador luminoso.',refs:[catalog(req)[0].spans[0].id]},
  {kind:'current',text:'Abra o painel.',refs:[catalog(req)[0].spans[1].id]}]});
 const uncertain=(req:any)=>assistant({coverageReview:{status:'not_assessed',gaps:[]},applicability:'applicable',scope:'matched',decision:'uncertain',
  unitReviews:{u1:'uncertain',u2:'uncertain'}});
 const out=await respond(actor,randomUUID(),'Me dê o passo a passo completo',[],scripted([
  paraphrase,uncertain,paraphrase,uncertain
 ],callsOf()),async()=>[doc],{semantic:decision({mode:'complete'}),executeInterpretedLookup:true,budget:interpretedBudget(),verifyEvidence:true});
 assert.equal(out.metrics?.stopReason,'unsafe_answer');
 assert.deepEqual(out.sources,[]);
});
test('a short negative reply is bound to the pending step even without a model report',async()=>{
 const line='Antes da calibração, confirme que a impressora pertence ao laboratório de testes.';
 const doc=source('Impressora de etiquetas de laboratório',line,true);
 const pending={operation:'Configurar a impressora',instruction:line,question:'A impressora pertence ao laboratório de testes?',versionIds:[doc.versionId]};
 const investigation={topic:'Configuração de impressora de etiquetas de laboratório',reportedFacts:[],hypotheses:[],openQuestions:[],tests:[],
  sourceVersionIds:[doc.versionId],supportPreference:'guided' as const,progress:{pending,reports:[]}};
 const out=await respond(actor,randomUUID(),'não consegui',[{role:'assistant',content:line+'\nA impressora pertence ao laboratório de testes?'}],
  scripted([
   req=>tool('compose_grounded_answer',{operation:'Configurar a impressora',coverage:'sufficient',units:[
    {kind:'instruction',text:line,refs:[catalog(req)[0].spans[0].id]},
    {kind:'question',text:'Conseguiu confirmar a impressora do laboratório?',refs:[]}],progress:null}),
   req=>review(req)
  ],callsOf()),async()=>[doc],{semantic:decision({mode:'inherit'}),investigation,continuesActiveSubject:true,executeInterpretedLookup:true,budget:interpretedBudget(),verifyEvidence:true});
 assert.equal(out.metrics?.stopReason,'answered');
 assert.equal(out.progress?.reports[0]?.outcome,'reported_failure');
 assert.equal(out.progress?.reports[0]?.quote,'não consegui');
});
test('a short negative reply may be a question-only guided turn and still persist the report',async()=>{
 const line='Antes da calibração, confirme que a impressora pertence ao laboratório de testes.';
 const doc=source('Impressora de etiquetas de laboratório',line,true);
 const pending={operation:'Configurar a impressora',instruction:line,question:'A impressora pertence ao laboratório de testes?',versionIds:[doc.versionId]};
 const investigation={topic:'Configuração de impressora de etiquetas de laboratório',reportedFacts:[],hypotheses:[],openQuestions:[],tests:[],
  sourceVersionIds:[doc.versionId],supportPreference:'guided' as const,progress:{pending,reports:[]}};
 const out=await respond(actor,randomUUID(),'não consegui',[{role:'assistant',content:line+'\nA impressora pertence ao laboratório de testes?'}],
  scripted([
   req=>tool('compose_grounded_answer',{operation:'Configurar a impressora',coverage:'sufficient',units:[
    {kind:'question',text:'O que aconteceu ao conferir a impressora?',refs:[]}],
    progress:{previousResult:{outcome:'reported_failure',quote:'não consegui'},next:null}}),
   req=>review(req),
   ()=>assistant({u1:'entailed'})
  ],[]),async()=>[doc],{semantic:decision({mode:'inherit'}),investigation,continuesActiveSubject:true,executeInterpretedLookup:true,budget:interpretedBudget(10),verifyEvidence:true});
 assert.equal(out.metrics?.stopReason,'answered');
 assert.equal(out.progress?.reports[0]?.outcome,'reported_failure');
 assert.equal(out.progress?.reports[0]?.quote,'não consegui');
 assert.ok(out.progress?.pending);
});
test('a complete request with no factual unit is rebuilt from the full authorized document',async()=>{
 const article='Antes da calibração, confirme que a impressora pertence ao laboratório de testes.\n# Etapa inicial\n1. Confira o alinhamento da etiqueta.\n2. Feche a tampa.\n# Calibração\n3. Pressione Feed.\n4. Confirme se a etiqueta avançou.';
 const doc=source('Impressora de etiquetas de laboratório',article,true);
 const out=await respond(actor,randomUUID(),'Me dê o passo a passo completo',[],scripted([
  req=>tool('compose_grounded_answer',{operation:'Configurar a impressora',coverage:'sufficient',units:[
   {kind:'question',text:'Pode repetir o pedido?',refs:[]}],progress:null}),
  req=>review(req),
  ()=>assistant({u1:'entailed',u2:'entailed',u3:'entailed',u4:'entailed',u5:'entailed'})
 ],[]),async()=>[doc],{semantic:decision({mode:'complete'}),executeInterpretedLookup:true,budget:interpretedBudget(10),verifyEvidence:true});
 assert.equal(out.metrics?.stopReason,'answered');
 assert.equal(out.metrics?.completeProcedureVerified,true);
 assert.match(out.answer,/Antes da calibração/);
 assert.match(out.answer,/Confira o alinhamento/);
 assert.match(out.answer,/Feche a tampa/);
 assert.match(out.answer,/Pressione Feed/);
 assert.match(out.answer,/Confirme se a etiqueta avançou/);
});

test('a rejected paraphrase is rebuilt from its cited span in guided service',async()=>{
 const line='Antes da calibração, confirme que a impressora pertence ao laboratório de testes.';
 const doc=source('Impressora de etiquetas de laboratório',line,true);
 const out=await respond(actor,randomUUID(),'Preciso configurar uma impressora de etiquetas de laboratório',[],scripted([
  req=>tool('compose_grounded_answer',{operation:'Configurar a impressora',coverage:'sufficient',units:[
   {kind:'instruction',text:'A calibração documentada é para impressoras do laboratório de testes.',refs:[catalog(req)[0].spans[0].id]},
   {kind:'question',text:'A impressora pertence ao laboratório de testes?',refs:[]}],progress:null}),
  req=>assistant({coverageReview:{status:'not_assessed',gaps:[]},applicability:'applicable',scope:'matched',decision:'wrong_scope',
   unitReviews:{u1:'relevant',u2:'relevant'}}),
  req=>{
   const data=JSON.parse(req.messages[1].content);
   assert.equal(data.units[0].text,line);
   return review(req);
  }
 ],callsOf()),async()=>[doc],{semantic:decision({mode:'guided'}),executeInterpretedLookup:true,budget:interpretedBudget(10),verifyEvidence:true});
 assert.equal(out.metrics?.stopReason,'answered');
 assert.match(out.answer,/Antes da calibração, confirme que a impressora pertence ao laboratório de testes\./);
 assert.equal(out.progress?.pending?.question,'A impressora pertence ao laboratório de testes?');
});
test('a plan that ignores progress does not erase the pending guided step',async()=>{
 const line='Antes da calibração, confirme que a impressora pertence ao laboratório de testes.';
 const doc=source('Impressora de etiquetas de laboratório',line,true);
 const pending={operation:'Configurar a impressora',instruction:line,question:'A impressora pertence ao laboratório de testes?',versionIds:[doc.versionId]};
 const investigation={topic:'Configuração de impressora de etiquetas de laboratório',reportedFacts:[],hypotheses:[],openQuestions:[],tests:[],
  sourceVersionIds:[doc.versionId],supportPreference:'guided' as const,progress:{pending,reports:[]}};
 const out=await respond(actor,randomUUID(),'qual o menu para consultar a etiqueta?',[{role:'assistant',content:line+'\nA impressora pertence ao laboratório de testes?'}],
  scripted([
   req=>tool('compose_grounded_answer',{operation:'Consultar a etiqueta',coverage:'sufficient',units:[
    {kind:'instruction',text:line,refs:[catalog(req)[0].spans[0].id]}],progress:null}),
   req=>review(req)
  ],callsOf()),async()=>[doc],{semantic:decision({mode:'inherit',focused:true}),investigation,continuesActiveSubject:true,executeInterpretedLookup:true,budget:interpretedBudget(),verifyEvidence:true});
 assert.equal(out.metrics?.stopReason,'answered');
 assert.equal(out.progress?.pending?.question,'A impressora pertence ao laboratório de testes?');
});
test('the generation temperature is fixed outside evaluation and bounded inside it',async()=>{
 const {generationTemperature,AGENT_GENERATION_TEMPERATURE}=await import('./agent.js');
 assert.equal(generationTemperature({}),AGENT_GENERATION_TEMPERATURE);
 assert.equal(generationTemperature({NODE_ENV:'production',EVAL_GENERATION_TEMPERATURE:'0'}),AGENT_GENERATION_TEMPERATURE);
 assert.equal(generationTemperature({EVAL_GENERATION_TEMPERATURE:'0'}),AGENT_GENERATION_TEMPERATURE);
 const evaluate=(value:string)=>generationTemperature({NODE_ENV:'test',EVAL_GENERATION_TEMPERATURE:value});
 assert.equal(evaluate(''),AGENT_GENERATION_TEMPERATURE);
 assert.equal(evaluate('0'),0);
 assert.equal(evaluate('0.0'),0);
 assert.equal(evaluate('2'),AGENT_GENERATION_TEMPERATURE);
 assert.equal(evaluate('-1'),AGENT_GENERATION_TEMPERATURE);
 assert.equal(evaluate('abc'),AGENT_GENERATION_TEMPERATURE);
 assert.equal(evaluate('1'),1);
});
test('LUNA-18: literal precondition does not resolve independent applicability uncertainty',async()=>{
 const line='Antes da calibração, confirme que a impressora pertence ao laboratório de testes.';
 const doc=source('Impressora de etiquetas de laboratório',line,true);
 const out=await respond(actor,randomUUID(),'Preciso configurar uma impressora de etiquetas de laboratório',[],scripted([
  req=>tool('compose_grounded_answer',{operation:'Configurar a impressora',coverage:'sufficient',units:[
   {kind:'instruction',text:line,refs:[catalog(req)[0].spans[0].id]},
   {kind:'question',text:'A impressora pertence ao laboratório de testes?',refs:[]}],progress:null}),
  req=>assistant({coverageReview:{status:'not_assessed',gaps:[]},applicability:'uncertain',scope:'matched',decision:'uncertain',
   unitReviews:Object.fromEntries(JSON.parse(req.messages[1].content).units.map((_:unknown,i:number)=>['u'+(i+1),'relevant']))})
 ],callsOf()),async()=>[doc],{semantic:decision({mode:'guided'}),executeInterpretedLookup:true,budget:interpretedBudget(3),verifyEvidence:true});
 assert.equal(out.metrics?.stopReason,'unsafe_answer');
 assert.equal(out.progress,undefined);
 assert.deepEqual(out.sources,[]);
});
test('LUNA-18: literal guided units and progress questions still require independent relevance',async()=>{
 const line='Antes da calibração, confirme que a impressora pertence ao laboratório de testes.';
 const doc=source('Impressora de etiquetas de laboratório',line,true);
 const uncertain=(req:any)=>assistant({coverageReview:{status:'not_assessed',gaps:[]},applicability:'applicable',scope:'matched',decision:'uncertain',
  unitReviews:Object.fromEntries(JSON.parse(req.messages[1].content).units.map((_:unknown,i:number)=>['u'+(i+1),'uncertain']))});
 const out=await respond(actor,randomUUID(),'Preciso configurar uma impressora de etiquetas de laboratório',[],scripted([
  req=>tool('compose_grounded_answer',{operation:'Configurar a impressora',coverage:'sufficient',units:[
   {kind:'instruction',text:line,refs:[catalog(req)[0].spans[0].id]},
   {kind:'question',text:'Ela pertence ao laboratório de testes?',refs:[]}],progress:null}),
  uncertain
 ],callsOf()),async()=>[doc],{semantic:decision({mode:'guided'}),executeInterpretedLookup:true,budget:interpretedBudget(3),verifyEvidence:true});
 assert.equal(out.metrics?.stopReason,'unsafe_answer');
 assert.equal(out.progress,undefined);
 assert.deepEqual(out.sources,[]);
});
test('a guided paraphrase still loses to per-unit reviewer uncertainty',async()=>{
 const doc=source('Impressora de etiquetas de laboratório','Antes da calibração, confirme que a impressora pertence ao laboratório de testes.',true);
 const paraphrase=(req:any)=>tool('compose_grounded_answer',{operation:'Configurar a impressora',coverage:'sufficient',units:[
  {kind:'instruction',text:'Verifique se o equipamento está no ambiente correto.',refs:[catalog(req)[0].spans[0].id]},
  {kind:'question',text:'O equipamento está no ambiente correto?',refs:[]}],progress:null});
 const uncertain=(req:any)=>assistant({coverageReview:{status:'not_assessed',gaps:[]},applicability:'applicable',scope:'matched',decision:'uncertain',
  unitReviews:Object.fromEntries(JSON.parse(req.messages[1].content).units.map((_:unknown,i:number)=>['u'+(i+1),'uncertain']))});
 const out=await respond(actor,randomUUID(),'Preciso configurar uma impressora de etiquetas de laboratório',[],scripted([
  paraphrase,uncertain,paraphrase,uncertain
 ],callsOf()),async()=>[doc],{semantic:decision({mode:'guided'}),executeInterpretedLookup:true,budget:interpretedBudget(),verifyEvidence:true});
 assert.equal(out.metrics?.stopReason,'unsafe_answer');
 assert.deepEqual(out.sources,[]);
});
test('the printer guided turns persist the step and the reported failure',async()=>{
 const line='Antes da calibração, confirme que a impressora pertence ao laboratório de testes.';
 const doc=source('Impressora de etiquetas de laboratório',line,true);
 const pending={operation:'Configurar a impressora',instruction:line,question:'A impressora pertence ao laboratório de testes?',versionIds:[doc.versionId]};
 const investigation={topic:'Configuração de impressora de etiquetas de laboratório',reportedFacts:[],hypotheses:[],openQuestions:[],tests:[],
  sourceVersionIds:[doc.versionId],supportPreference:'guided' as const,progress:{pending,reports:[]}};
 const out=await respond(actor,randomUUID(),'não consegui',[{role:'assistant',content:line+'\nA impressora pertence ao laboratório de testes?'}],
  scripted([
   req=>tool('compose_grounded_answer',{operation:'Configurar a impressora',coverage:'sufficient',units:[
    {kind:'instruction',text:line,refs:[catalog(req)[0].spans[0].id]},
    {kind:'question',text:'Confira o alinhamento da etiqueta, conseguiu?',refs:[]}],
    progress:{previousResult:{outcome:'reported_failure',quote:'não consegui'},next:{instructionUnits:[1],questionUnit:2}}}),
   req=>review(req)
  ],callsOf()),async()=>[doc],{semantic:decision({mode:'inherit'}),investigation,continuesActiveSubject:true,executeInterpretedLookup:true,budget:interpretedBudget(),verifyEvidence:true});
 assert.equal(out.metrics?.stopReason,'answered');
 assert.equal(out.progress?.reports[0]?.outcome,'reported_failure');
 assert.equal(out.progress?.pending?.question,'Confira o alinhamento da etiqueta, conseguiu?');
});
test('a guided paraphrase is still blocked by applicability uncertainty',async()=>{
 const doc=source('Impressora de etiquetas de laboratório','Antes da calibração, confirme que a impressora pertence ao laboratório de testes.',true);
 const uncertain=(req:any)=>assistant({coverageReview:{status:'not_assessed',gaps:[]},applicability:'uncertain',scope:'matched',decision:'uncertain',
  unitReviews:Object.fromEntries(JSON.parse(req.messages[1].content).units.map((_:unknown,i:number)=>['u'+(i+1),'relevant']))});
 const paraphrase=(req:any)=>tool('compose_grounded_answer',{operation:'Configurar a impressora',coverage:'sufficient',units:[
  {kind:'instruction',text:'Verifique se o equipamento está no ambiente correto.',refs:[catalog(req)[0].spans[0].id]},
  {kind:'question',text:'O equipamento está no ambiente correto?',refs:[]}],progress:null});
 const out=await respond(actor,randomUUID(),'Preciso configurar uma impressora de etiquetas de laboratório',[],scripted([
  paraphrase,uncertain,paraphrase,uncertain
 ],callsOf()),async()=>[doc],{semantic:decision({mode:'guided'}),executeInterpretedLookup:true,budget:interpretedBudget(),verifyEvidence:true});
 assert.equal(out.metrics?.stopReason,'unsafe_answer');
 assert.deepEqual(out.sources,[]);
});
function callsOf(){return [] as any[];}
test('a guided result question persists the pending step even when the plan omits progress',async()=>{
 const doc=source('Telefone de laboratório','Configuração do telefone de laboratório.\n1. Consulte o IP no menu Status.\n2. Abra o IP no navegador.\n3. Autentique-se com suas credenciais autorizadas.\n4. Ative Account Active: YES.',true);
 const calls:any[]=[];
 const out=await respond(actor,randomUUID(),'Preciso configurar um telefone de laboratório',[],scripted([
  req=>tool('compose_grounded_answer',{operation:'Acessar a interface web do telefone de laboratório',coverage:'sufficient',units:[
   {kind:'instruction',text:'No telefone de laboratório, consulte o IP no menu Status e abra esse IP no navegador.',refs:[catalog(req)[0].spans[1].id,catalog(req)[0].spans[2].id]},
   {kind:'question',text:'Conseguiu abrir a interface do telefone no navegador?',refs:[]}],progress:null}),
  req=>review(req),
  ()=>assistant({u1:'entailed'})
 ],calls),async()=>[doc],{semantic:decision({mode:'guided'}),executeInterpretedLookup:true,budget:interpretedBudget(),verifyEvidence:true});
 assert.equal(out.metrics?.stopReason,'answered');
 assert.equal(out.progress?.pending?.question,'Conseguiu abrir a interface do telefone no navegador?');
 assert.match(out.answer,/Conseguiu abrir a interface do telefone no navegador\?/);
});
test('LUNA-20: contradictory partial verdict is rejected in guided and complete modes',async()=>{
 const doc=source('Inspeção','Confira a luz de estado.',true);
 for(const [mode,status] of [['guided','turn_sufficient'],['complete','procedure_complete']] as const){
  const calls:any[]=[];
  const out=await respond(actor,randomUUID(),'Como inspeciono?',[],scripted([
   req=>mode==='guided'
    ?tool('compose_grounded_answer',{operation:'Inspeção',coverage:'sufficient',units:[
      {kind:'instruction',text:'Confira a luz de estado.',refs:[catalog(req)[0].spans[0].id]},
      {kind:'question',text:'O que aparece na luz de estado agora?',refs:[]}],progress:null})
    :plan('Confira a luz de estado.',[catalog(req)[0].spans[0].id]),
   req=>assistant({coverageReview:{status,gaps:[]},applicability:'applicable',scope:'matched',decision:'accepted_partial',
    unitReviews:Object.fromEntries(JSON.parse(req.messages[1].content).units.map((_:unknown,i:number)=>['u'+(i+1),'relevant']))}),
   ()=>assistant({u1:'entailed'})
  ],calls),async()=>[doc],{semantic:decision({mode}),executeInterpretedLookup:true,budget:interpretedBudget(3),verifyEvidence:true});
  assert.equal(out.metrics?.plannedResponseAccepted,0);
  assert.equal(out.metrics?.completeProcedureVerified,false);
  assert.deepEqual(out.sources,[]);
  assert.ok(out.metrics?.verifierFailures?.schema_invalid);
 }
});

test('LUNA-18: an exact documented action with an unestablished precondition must not be delivered',async()=>{
 const doc=source('Rotina restrita','Somente se o equipamento estiver desligado.\nAbra a proteção.',true);
 const out=await respond(actor,randomUUID(),'Como abro a proteção?',[],scripted([
  req=>tool('compose_grounded_answer',{operation:'Abrir proteção',coverage:'sufficient',units:[
   {kind:'instruction',text:'Abra a proteção.',refs:[catalog(req)[0].spans[1].id]},
   {kind:'question',text:'Conseguiu abrir a proteção?',refs:[]}],progress:null}),
  req=>assistant({applicability:'uncertain',scope:'matched',decision:'uncertain',coverageReview:{status:'not_assessed',gaps:[]},
   unitReviews:Object.fromEntries(JSON.parse(req.messages[1].content).units.map((_:unknown,i:number)=>['u'+(i+1),'relevant']))})
 ]),async()=>[doc],{semantic:decision({mode:'guided'}),executeInterpretedLookup:true,budget:interpretedBudget(3),verifyEvidence:true});
 assert.equal(out.metrics?.stopReason,'unsafe_answer');assert.deepEqual(out.sources,[]);assert.equal(out.progress,undefined);
});
