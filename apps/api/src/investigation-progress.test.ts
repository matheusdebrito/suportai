import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import type {Source} from './retrieval.js';
import {TurnEvidenceIndex,resolveResponsePlan} from './response-plan.js';
import {proposedProgress,validInvestigationProgress,progressSourceVersions,pendingMatchesReply} from './investigation-progress.js';
const doc:Source={documentId:randomUUID(),versionId:randomUUID(),versionNumber:1,title:'Rotina',content:'Confira a proteção.\nAbra o painel.',ordinal:0,score:1};
const snapshot=new TurnEvidenceIndex().snapshot([doc]);
const units=[{kind:'current',text:'Confira a proteção.',refs:[snapshot.catalog[0].spans[0].id]},{kind:'question',text:'A proteção está fechada?',refs:[]}];
function resolve(progress:unknown,withQuestion=true){return resolveResponsePlan({operation:'Inspeção',coverage:'sufficient',units:withQuestion?units:units.slice(0,1),progress},snapshot)!;}
test('recommendations are pending, not user-confirmed results',()=>{
 const result=proposedProgress(resolve(null),snapshot,'Me ajude');
 assert.equal(result.valid,true);assert.ok(result.state?.pending);
 assert.deepEqual(result.state.reports,[]);assert.deepEqual(progressSourceVersions(result.state),[doc.versionId]);
});
test('report origin and pending relation cannot be invented',()=>{
 const previous=proposedProgress(resolve(null),snapshot,'Me ajude').state!;
 const valid=resolve({previousResult:{outcome:'reported_failure',quote:'Não fechou'}},false);
 assert.equal(proposedProgress(valid,snapshot,'Não fechou',undefined).valid,false);
 assert.equal(proposedProgress(valid,snapshot,'Sim',previous).valid,false);
 const result=proposedProgress(valid,snapshot,'Não fechou',previous);
 assert.equal(result.state?.pending,null);assert.equal(result.state?.reports[0].outcome,'reported_failure');assert.equal(result.state?.reports[0].quote,'Não fechou');
 assert.equal(previous.reports.length,0);
});
test('malformed or credential-containing step state is rejected',()=>{
 assert.equal(validInvestigationProgress({pending:{operation:'Inspeção',instruction:'Use a senha padrão admin.',question:'Funcionou?',versionIds:[doc.versionId]},reports:[]}),false);
 const malformed=resolve({previousResult:null,next:{instructionUnit:2,questionUnit:1}});
 assert.equal(malformed.plan.progress,null);assert.equal(proposedProgress(malformed,snapshot,'Me ajude').state?.reports.length,0);
 assert.equal(resolveResponsePlan({operation:'Inspeção',coverage:'sufficient',units,progress:{previousResult:{outcome:'confirmed',quote:'sim'},next:null}},snapshot)?.plan.progress,null);
});

test('a pending question is eligible only for the exact last delivered reply; stale questions cannot be confirmed',()=>{
 const p=proposedProgress(resolve(null),snapshot,'Me ajude').state!;
 assert.equal(pendingMatchesReply(p,'Confira a proteção. [1]\nA proteção está fechada?'),true);
 assert.equal(pendingMatchesReply(p,'Confira a proteção. [1]\nA proteção está fechada?\n\nA orientação se limita à parte documentada do pedido.'),true);
 assert.equal(pendingMatchesReply(p,'A proteção está fechada?\nOutro assunto.'),false);
 assert.equal(pendingMatchesReply(p,undefined),false);
 assert.equal(proposedProgress(resolve({previousResult:{outcome:'reported_success',quote:'Sim'}},false),snapshot,'Sim',{...p,pending:null}).valid,false);
});
