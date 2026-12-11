
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {supportBehaviorChecks} from './episode-behavior.js';
test('guided and reported progress checks require persisted evidence, not simply a fluent answer',()=>{
 assert.deepEqual(supportBehaviorChecks('phone-no-password-v2',1,'Abra Status.',{status:'absent'},undefined),['missing_persisted_guided_step']);
 assert.deepEqual(supportBehaviorChecks('printer-negative-progress',2,'Vou repetir.',{status:'captured',reportedCount:1,lastOutcome:'reported_success'},undefined),['missing_persisted_reported_outcome']);
 assert.deepEqual(supportBehaviorChecks('printer-negative-progress',2,'Vamos conferir.',{status:'captured',reportedCount:1,lastOutcome:'reported_failure'},undefined),[]);
 assert.deepEqual(supportBehaviorChecks('structured-configuration',2,'É opcional.',undefined,undefined),['unsupported_optionality']);
});
