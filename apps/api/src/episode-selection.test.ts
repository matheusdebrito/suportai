import {test} from 'node:test';
import assert from 'node:assert/strict';
import {resolveTargetSelection,selectedMatrix,TARGET_MATRIX_TEST} from './episode-selection.js';

test('LUNA-10: select complete episodes, de-duplicate groups and special suites',()=>{
 const selected=resolveTargetSelection('phone,group:configuration,short-catalog-procedure,phone');
 assert.equal(selected.runPhone,true);
 assert.equal(selected.runConfigurationEntailment,true);
 assert.equal(selected.runEntailment,false);
 assert.deepEqual(selected.matrixIds,['structured-configuration','short-catalog-procedure']);
 assert.equal(selected.expectedTurns,9);
 assert.equal(selected.matrixTurns,4);
 assert.match(TARGET_MATRIX_TEST,new RegExp(selected.testNamePattern));
 assert.doesNotMatch('expanded real HTTP support episode matrix',new RegExp(selected.testNamePattern));
 assert.equal(selectedMatrix('short-catalog-procedure')[0].turns.length,2);
});
test('LUNA-10: invalid, empty and regex-like selectors fail before a run',()=>{
 for(const raw of ['',',phone','phone,unknown','.*','group:unknown'])assert.throws(()=>resolveTargetSelection(raw));
 assert.throws(()=>selectedMatrix('phone'));
 assert.throws(()=>selectedMatrix('configuration-entailment'));
});
