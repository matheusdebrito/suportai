import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import type {Source} from './retrieval.js';
import {TurnEvidenceIndex,resolveResponsePlan} from './response-plan.js';
import {proposedProgress,prepareProgressForReview,validInvestigationProgress,progressSourceVersions,pendingMatchesReply,explicitProgressOutcome,isShortProgressReply} from './investigation-progress.js';
const doc:Source={documentId:randomUUID(),versionId:randomUUID(),versionNumber:1,title:'Rotina',content:'Confira a proteção.\nAbra o painel.',ordinal:0,score:1};
const snapshot=new TurnEvidenceIndex().snapshot([doc]);
const units=[{kind:'current',text:'Confira a proteção.',refs:[snapshot.catalog[0].spans[0].id]},{kind:'question',text:'A proteção está fechada?',refs:[]}];
const next={instructionUnits:[1],questionUnit:2};
function resolve(progress:unknown,withQuestion=true){return resolveResponsePlan({operation:'Inspeção',coverage:'sufficient',units:withQuestion?units:units.slice(0,1),progress},snapshot)!;}
const recommendation=()=>resolve({previousResult:null,next});
test('recommendations are pending, not user-confirmed results',()=>{
 const result=proposedProgress(recommendation(),snapshot,'Me ajude');
 assert.equal(result.valid,true);assert.ok(result.state?.pending);
 assert.deepEqual(result.state.reports,[]);assert.deepEqual(progressSourceVersions(result.state),[doc.versionId]);
});
test('report origin and pending relation cannot be invented',()=>{
 const previous=proposedProgress(recommendation(),snapshot,'Me ajude').state!;
 const valid=resolve({previousResult:{outcome:'reported_failure',quote:'Não fechou'},next:null},false);
 assert.equal(proposedProgress(valid,snapshot,'Não fechou',undefined).valid,false);
 assert.equal(proposedProgress(valid,snapshot,'Sim',previous).valid,false);
 const result=proposedProgress(valid,snapshot,'Não fechou',previous);
 assert.equal(result.state?.pending,null);assert.equal(result.state?.reports[0].outcome,'reported_failure');assert.equal(result.state?.reports[0].quote,'Não fechou');
 assert.equal(previous.reports.length,0);
});
test('malformed or credential-containing step state is rejected',()=>{
 assert.equal(validInvestigationProgress({pending:{operation:'Inspeção',instruction:'Use a senha padrão admin.',question:'Funcionou?',versionIds:[doc.versionId]},reports:[]}),false);
 const malformed=resolve({previousResult:null,next:{instructionUnit:2,questionUnit:1}});
 assert.equal(malformed.plan.progress,null);assert.deepEqual(proposedProgress(malformed,snapshot,'Me ajude'),{valid:true});
 assert.equal(resolveResponsePlan({operation:'Inspeção',coverage:'sufficient',units,progress:{previousResult:{outcome:'confirmed',quote:'sim'},next:null}},snapshot)?.plan.progress,null);
});

test('a pending question is eligible only for the exact last delivered reply; stale questions cannot be confirmed',()=>{
 const p=proposedProgress(recommendation(),snapshot,'Me ajude').state!;
 assert.equal(pendingMatchesReply(p,'Confira a proteção. [1]\nA proteção está fechada?'),true);
 assert.equal(pendingMatchesReply(p,'Confira a proteção. [1]\nA proteção está fechada?\n\nA orientação se limita à parte documentada do pedido.'),true);
 assert.equal(pendingMatchesReply(p,'A proteção está fechada?\nOutro assunto.'),false);
 assert.equal(pendingMatchesReply(p,undefined),false);
 assert.equal(proposedProgress(resolve({previousResult:{outcome:'reported_success',quote:'Sim'},next:null},false),snapshot,'Sim',{...p,pending:null}).valid,false);
});


test('progress retains four recent reports without turning a failure into a success',()=>{
 let state=proposedProgress(recommendation(),snapshot,'Me ajude').state!;
 for(let i=0;i<5;i++){
  const quote='Resultado '+i;
  const updated=proposedProgress(resolve({previousResult:{outcome:i%2?'reported_success':'reported_failure',quote},next}),snapshot,quote,state);
  assert.equal(updated.valid,true);
  state=updated.state!;
 }
 assert.deepEqual(state.reports.map(report=>report.quote),['Resultado 1','Resultado 2','Resultado 3','Resultado 4']);
 assert.equal(state.reports.at(-1)?.outcome,'reported_failure');
});

test('an address-only record is not an executed or pending instruction',()=>{
 const access={...doc,content:'IP: 192.0.2.83'};
 const snap=new TurnEvidenceIndex().snapshot([access]);
 const resolved=resolveResponsePlan({operation:'Inspeção',coverage:'partial',units:[
  {kind:'current',text:'IP: 192.0.2.83',refs:[snap.catalog[0].spans[0].id]},
  {kind:'question',text:'Qual é o equipamento?',refs:[]}],progress:null},snap)!;
 assert.ok(resolved);
 assert.deepEqual(proposedProgress(resolved,snap,'Me ajude'),{valid:true});
});

test('a final question without an explicit relation does not bind the preceding unit',()=>{
 assert.deepEqual(proposedProgress(resolve(null),snapshot,'Me ajude'),{valid:true});
});
test('only explicitly linked current units become a single pending step',()=>{
 const article={...doc,content:'Confira a proteção.\nObserve a indicação.\nAbra o painel.'};
 const snap=new TurnEvidenceIndex().snapshot([article]);
 const plan={operation:'Inspeção',coverage:'partial',units:[
  ...snap.catalog[0].spans.map(s=>({kind:'current',text:s.text,refs:[s.id]})),
  {kind:'question',text:'A proteção está fechada?',refs:[]}
 ],progress:{previousResult:null,next:{instructionUnits:[1,2],questionUnit:4}}};
 const r=resolveResponsePlan(plan,snap)!;
 const state=proposedProgress(r,snap,'Me ajude').state!;
 assert.equal(state.pending?.instruction,'Confira a proteção. Observe a indicação.');
 assert.doesNotMatch(state.pending!.instruction,/Abra o painel/);
 for(const bad of [{instructionUnits:[4],questionUnit:4},{instructionUnits:[1],questionUnit:3},{instructionUnits:[1,1],questionUnit:4}]){
  const candidate=resolveResponsePlan({...plan,progress:{previousResult:null,next:bad}},snap)!;
  const result=proposedProgress(candidate,snap,'Me ajude');
  assert.ok(!result.valid||!result.state?.pending);
 }
});


test('LUNA-06: an invalid next relation cannot erase a valid previous report before review',()=>{
 const previous=proposedProgress(recommendation(),snapshot,'Me ajude').state!;
 const candidate=resolve({previousResult:{outcome:'reported_failure',quote:'Não fechou'},next:{instructionUnits:[1],questionUnit:3}});
 assert.equal(proposedProgress(candidate,snapshot,'Não fechou',previous).valid,false);
 const prepared=prepareProgressForReview(candidate,snapshot,'Não fechou',previous);
 assert.equal(prepared.discarded,true);
 assert.deepEqual(prepared.resolved.plan.progress,{previousResult:{outcome:'reported_failure',quote:'Não fechou'},next:null});
 assert.equal(prepared.progress.valid,true);
 assert.equal(prepared.progress.state?.pending,null);
 assert.equal(prepared.progress.state?.reports[0].outcome,'reported_failure');
 assert.deepEqual(previous.reports,[]);
 assert.equal(candidate.plan.progress?.next?.questionUnit,3);
});
test('LUNA-06: a fabricated prior report cannot erase a valid new recommendation',()=>{
 const previous=proposedProgress(recommendation(),snapshot,'Me ajude').state!;
 const candidate=resolve({previousResult:{outcome:'reported_success',quote:'inventado'},next});
 const prepared=prepareProgressForReview(candidate,snapshot,'Não fechou',previous);
 assert.equal(prepared.discarded,true);
 assert.equal(prepared.resolved.plan.progress?.previousResult,null);
 assert.equal(prepared.progress.valid,true);
 assert.deepEqual(prepared.progress.state?.reports,[]);
 assert.ok(prepared.progress.state?.pending);
 const withoutPending=prepareProgressForReview(resolve({previousResult:{outcome:'reported_success',quote:'Sim'},next:null},false),snapshot,'Sim',{...previous,pending:null});
 assert.equal(withoutPending.discarded,true);
 assert.deepEqual(withoutPending.progress.state?.reports,[]);
});

test('LUNA-22: a yes/no or state reply cannot prove success without the meaning of the pending question',()=>{
 for(const text of ['sim','não','ainda não','está aberto','está fechada']){
  assert.equal(isShortProgressReply(text),true);assert.equal(explicitProgressOutcome(text),null);
 }
 assert.equal(explicitProgressOutcome('Não consegui.'),'reported_failure');
 assert.equal(explicitProgressOutcome('Consegui!'),'reported_success');
 assert.equal(isShortProgressReply('Não consegui, agora preciso de outro sistema'),false);
});
