import {test} from 'node:test';
import assert from 'node:assert/strict';
import {compareIngestion,ingestionCases,ingestionPolicies} from './rag-ingestion-comparison.js';
const config={model:'text-embedding-3-small',dimensions:1536};

test('SA01.3-C: development comparison freezes labels, ablates context and measures structure/cost without provider calls',async()=>{
 const result=await compareIngestion(config);
 assert.equal(result.mode,'synthetic-word-cosine');assert.equal(result.applied,false);
 assert.equal(result.holdout,false);assert.equal(result.sqlEquivalent,false);assert.equal(result.logicalCallsExecuted,0);
 assert.equal(result.reports.length,ingestionPolicies.length);
 assert.equal(new Set(result.reports.map(r=>r.experimentIdentity)).size,result.reports.length);assert.equal(result.caseCount,ingestionCases.length);
 const byId=(id:string)=>result.reports.find(r=>r.policy.id===id)!;
 const baseline=byId('A-baseline'),structure=byId('B-structure'),full=byId('B-context');
 assert.equal(structure.chunks,full.chunks);
 assert.ok(full.embeddingInputChars>structure.embeddingInputChars);
 assert.ok(full.embeddingInputChars>0&&result.logicalCallsRequired>0);
 assert.equal(baseline.metadataSectionCoverage,0);assert.equal(full.metadataSectionCoverage,1);
 assert.equal(full.metrics.structuralCoverage,1);
 for(const r of result.reports){
  assert.equal(r.cases.length,ingestionCases.length);
  assert.ok(r.maxChunkChars<=r.policy.size);
  assert.equal(r.metrics.restrictedResults,0);
  for(const c of r.cases)for(const metric of [c.documentRecall,c.documentPrecision,c.mrr,c.ndcg,c.chunkRecall,c.chunkPrecision,c.evidenceCoverage,c.structuralCoverage])
   assert.ok(metric>=0&&metric<=1);
 }
 // Log only synthetic aggregate metrics and case IDs with uncovered labels.
 // No assertion of semantic gain.
 console.log('SA01.3-C ingestion comparison',JSON.stringify(result.reports.map(r=>({policy:r.policy.id,chunks:r.chunks,embeddingInputChars:r.embeddingInputChars,metrics:r.metrics,incompleteCases:r.cases.filter(c=>c.evidenceCoverage<1).map(c=>({id:c.id,covered:c.coveredEvidenceUnits,expected:c.expectedEvidenceUnits}))}))));
});

test('SA01.3-C: real comparison checks the entire budget before any outbound call',async()=>{
 let calls=0;
 await assert.rejects(compareIngestion({...config,real:{maxCalls:1,maxInputChars:100,embed:async()=>{calls++;return {status:'disabled'};}}}),/budget/);
 assert.equal(calls,0);
 const dry=await compareIngestion(config);
 const result=await compareIngestion({...config,real:{maxCalls:dry.logicalCallsRequired,maxInputChars:dry.uniqueInputChars,
  embed:async()=>{calls++;return {status:'available',vector:[1,...Array<number>(1535).fill(0)]};}}});
 assert.equal(calls,dry.logicalCallsRequired);
 assert.equal(result.logicalCallsExecuted,dry.logicalCallsRequired);
 assert.equal(result.applied,false); // a simulated embedding path never activates a policy
});
