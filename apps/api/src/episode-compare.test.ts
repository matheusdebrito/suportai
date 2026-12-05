import {test} from 'node:test';
import assert from 'node:assert/strict';
import {compareEpisodeReports} from './episode-compare.js';
const quality={literalOverlap:0,repeatedLines:0,boilerplate:false,escapedMarkdown:false,partialWarning:false,sentenceCount:1};
const report={mode:'real-http',model:'fixture',embeddingModel:'fixture',temperature:0.2,limits:{},corpusHash:'fixture',commit:'baseline',turns:[{message:'consulta',quality}]};
test('comparison never interprets missing historical telemetry as zero',()=>{
 const result=compareEpisodeReports(report,{...report,commit:'current',turns:[{message:'consulta',quality:{...quality,repeatedLines:1}}]});
 assert.equal(result.comparable,true);
 assert.equal(result.baseline.claimShape,null);assert.equal(result.delta.claimShape,null);assert.equal(result.delta.durationMs,null);
 assert.equal(result.delta.repeatedLines,1);assert.equal(result.reviewed,null);
});
test('comparison refuses deltas across different model, corpus or messages',()=>{
 const result=compareEpisodeReports(report,{...report,model:'other',corpusHash:'other',turns:[{message:'different',quality}]});
 assert.equal(result.comparable,false);assert.deepEqual(result.mismatches,['model','corpusHash','messages']);assert.equal(result.delta.repeatedLines,null);
});

test('comparison refuses equally truncated episodes and incomplete declared coverage',()=>{
 const result=compareEpisodeReports({...report,complete:false,expectedTurnCount:5},{...report,commit:'current',complete:false,expectedTurnCount:5});
 assert.equal(result.comparable,false);
 assert.ok(result.mismatches.includes('incomplete_episode'));
 assert.equal(result.delta.repeatedLines,null);
});

test('comparison preserves unknown question counts in historical reports',()=>{
 const current={...report,commit:'current',turns:[{message:'consulta',quality:{...quality,repeatedQuestions:2}}]};
 const result=compareEpisodeReports(report,current);
 assert.equal(result.comparable,true);
 assert.equal(result.baseline.repeatedQuestions,null);
 assert.equal(result.current.repeatedQuestions,2);
 assert.equal(result.delta.repeatedQuestions,null);
 assert.equal(compareEpisodeReports({...current,commit:'baseline'},current).delta.repeatedQuestions,0);
});

test('new limitation metric stays unknown in reports using the old quality contract',()=>{
 const current={...report,commit:'current',turns:[{message:'consulta',quality:{...quality,explicitLimitation:true}}]};
 const result=compareEpisodeReports(report,current);
 assert.equal(result.baseline.explicitLimitations,null);
 assert.equal(result.current.explicitLimitations,1);
 assert.equal(result.delta.explicitLimitations,null);
});


test('comparison refuses a changed credential policy fixture even when other inputs match',()=>{
 const current={...report,commit:'current',fixtureVersion:'phone-no-password-v2'};
 const changed=compareEpisodeReports(report,current);
 assert.equal(changed.comparable,false);assert.deepEqual(changed.mismatches,['fixtureVersion']);assert.equal(changed.delta.repeatedLines,null);
 assert.equal(compareEpisodeReports({...current,commit:'baseline'},current).comparable,true);
});

test('LUNA-21: effective generation temperature is required for comparable new reports',()=>{
 const current={...report,temperature:0,temperatureIdentity:'effective-generation-v1',commit:'current'};
 const old=compareEpisodeReports(report,current);
 assert.equal(old.comparable,false);assert.ok(old.mismatches.includes('temperature'));assert.ok(old.mismatches.includes('temperatureIdentity'));
 assert.equal(compareEpisodeReports({...report,temperature:0},current).comparable,false);
 assert.equal(compareEpisodeReports({...current,commit:'baseline'},current).comparable,true);
});
