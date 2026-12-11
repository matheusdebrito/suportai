import {test} from 'node:test';
import assert from 'node:assert/strict';
import {pool} from './db.js';
import {searchKnowledge,type SearchDiagnostic} from './retrieval.js';
import {respond} from './agent.js';
import type {Actor} from './security.js';

// Node's test runner isolates test files in separate processes. Closing this
// real pg pool exercises a driver failure without shutting down the shared
// PostgreSQL service or reaching any external provider.
test('SA01.1 F04: unavailable PostgreSQL driver is not a successful empty retrieval',async()=>{
 const actor:Actor={id:'00000000-0000-4000-8000-000000000001',role:'USER',auth_revision:0,must_change_password:false};
 await pool.end();
 const diagnostics:SearchDiagnostic[]=[];
 const observe=(event:SearchDiagnostic)=>diagnostics.push(event);
 const disabled=async()=>({status:'disabled' as const});
 await assert.rejects(searchKnowledge(actor,'Procedimento de bancada sintética',5,observe,disabled));
 assert.deepEqual(diagnostics,[{mode:'lexical_disabled',status:'unavailable',resultCount:0}]);
 const result=await respond(actor,'fixture','Qual o procedimento de bancada sintética?',[],null,
   (a,text,limit,onDiagnostic)=>searchKnowledge(a,text,limit,onDiagnostic,disabled));
 assert.equal(result.metrics?.stopReason,'search_unavailable');
 assert.deepEqual(result.sources,[]);
 assert.deepEqual(result.metrics?.retrievalDiagnostics,[{mode:'lexical_disabled',status:'unavailable',resultCount:0}]);
 assert.doesNotMatch(result.answer,/pool|PostgreSQL/i);
});
