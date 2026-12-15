import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {existsSync,writeFileSync} from 'node:fs';
import {isAbsolute} from 'node:path';
import {INFORMAL_CORPUS_VERSION,informalEpisodes,informalNegativeTurns,restrictedInformalDocument,type InformalDocument,type InformalTurn} from './informal-knowledge-fixtures.js';
import type {RoutingCapture,TurnCapture} from './episode-harness.js';
import type {IndexEmbeddingSummary} from './index-embeddings.js';
import type {AgentOutput} from './agent.js';

const digest=(s:string)=>createHash('sha256').update(s).digest('hex');
const norm=(s:string)=>s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/\s+/g,' ');
const contains=(s:string,literal:string)=>norm(s).includes(norm(literal));

test('informal corpus: independent splits, unique IDs and explicit review criteria',()=>{
 assert.equal(informalEpisodes.length,10);
 assert.equal(informalEpisodes.filter(e=>e.split==='pilot').length,6);
 assert.equal(informalEpisodes.filter(e=>e.split==='holdout').length,4);
 const docs=[...informalEpisodes.map(e=>e.document),restrictedInformalDocument];
 const turns=[...informalEpisodes.flatMap(e=>e.turns),...informalNegativeTurns];
 assert.equal(turns.length,32);
 assert.equal(new Set(docs.map(d=>d.id)).size,docs.length);
 assert.equal(new Set(turns.map(t=>t.id)).size,turns.length);
 assert.ok(docs.every(d=>d.title.length>=3&&d.article.length>=20));
 assert.ok(turns.every(t=>t.message.trim()&&t.facts.length>0));
 for(const e of informalEpisodes){
  assert.equal(e.turns.length,3);
  assert.equal(e.turns[0].thread,'new');
  assert.equal(e.turns[0].goal,'procedure');
  assert.ok(e.turns.every(t=>(t.literals??[]).every(literal=>contains(e.document.article,literal))));
 }
});

type SourceRef={versionId:string;ordinal:number};
type Row={episodeId:string;turn:InformalTurn;expectedVersionId:string|null;httpStatus:number|null;
 answer:string|null;sources:SourceRef[];routing:RoutingCapture|null;capture:TurnCapture|null;checks:string[];error?:string};
type Indexed={id:string;documentId:string;versionId:string;sourceHash:string;strategy:string;configurationHash:string;
 summary:IndexEmbeddingSummary;storedChunks:number;storedEmbeddings:number;published:boolean;restricted:boolean};
type Report={mode:string;corpusVersion:string;corpusHash:string;split:string;commit:string;model:string;embeddingModel:string;limits:unknown;
 expectedTurns:number;indexed:Indexed[];rows:Row[];setupStage:string;setupError?:string;complete:boolean;automatedChecksPassed:boolean;semanticReview:'pending';humanReview:'pending'};

test('real informal knowledge diagnostic (explicit opt-in, isolated DB and shared spend guard)',{
 skip:process.env.RUN_INFORMAL_KNOWLEDGE_EVAL!=='1',timeout:2_700_000
},async()=>{
 // Do not import any DB/client modules until the explicit paid-test preconditions pass.
 const env=process.env;
 assert.equal(env.NODE_ENV,'test');
 assert.equal(env.ALLOW_EXTERNAL_AI_DATA_PROCESSING,'true');
 assert.equal(env.EVAL_SPEND_GUARD,'true');
 assert.ok(env.EVAL_SPEND_MISSION_ID&&env.EVAL_SPEND_LIMIT_NANO_USD&&env.EVAL_SPEND_LEDGER);
 assert.ok(isAbsolute(env.EVAL_SPEND_LEDGER)&&existsSync(env.EVAL_SPEND_LEDGER),'Reuse initialized mission ledger');
 assert.ok(env.DATABASE_URL&&env.DATABASE_URL===env.TEST_DATABASE_URL);
 const url=new URL(env.DATABASE_URL);
 assert.equal(url.hostname,'127.0.0.1');
 assert.equal(url.pathname,'/suportai_eval');
 assert.equal(url.username,'suportai');
 assert.ok(url.port,'Explicit disposable DB port required');
 assert.ok(!env.DATABASE_URL_FILE&&!env.OPENAI_API_KEY_FILE,'No deployment secret files');
 assert.match(env.EVALUATION_COMMIT??'',/^[a-f0-9]{40}$/);
 const split=env.INFORMAL_KNOWLEDGE_SPLIT;
 assert.ok(split==='pilot'||split==='holdout');
 const reportPath=env.INFORMAL_KNOWLEDGE_REPORT_PATH;
 assert.ok(reportPath&&isAbsolute(reportPath)&&!existsSync(reportPath),'Fresh absolute report path required');
 const episodes=informalEpisodes.filter(e=>e.split===split);
 const {pool,query}=await import('./db.js');
 const {buildApp}=await import('./server.js');
 const {client,configuredChatModel,configuredEmbeddingModel,EMBEDDING_DIMENSIONS}=await import('./llm.js');
 const {resolveAgentLimits}=await import('./agent-budget.js');
 const {interpretSemanticTurn}=await import('./semantic-turn.js');
 const {createEpisodeCapture}=await import('./episode-harness.js');
 const {hashToken}=await import('./security.js');
 const {prepareIngestion,ingestionSettings}=await import('./ingestion-strategy.js');
 const {collectPreparedIndexEmbeddings}=await import('./index-embeddings.js');
 const {claimJob,renewLease,storeClaimedResult}=await import('./worker-jobs.js');
 const {hasKnowledgeSecrets}=await import('./credential-policy.js');
 const report:Report={mode:'real-http-informal-knowledge-v1',corpusVersion:INFORMAL_CORPUS_VERSION,
  corpusHash:digest(JSON.stringify({episodes:informalEpisodes,restrictedInformalDocument,informalNegativeTurns})),split,
  commit:env.EVALUATION_COMMIT!,model:configuredChatModel(),embeddingModel:configuredEmbeddingModel(),limits:resolveAgentLimits(),
  expectedTurns:episodes.reduce((n,e)=>n+e.turns.length,0)+informalNegativeTurns.length,
  indexed:[],rows:[],setupStage:'preflight',complete:false,automatedChecksPassed:false,semanticReview:'pending',humanReview:'pending'};
 const save=()=>writeFileSync(reportPath,JSON.stringify(report,null,2));
 env.EVAL_CALL_SHA=report.commit;
 const allowed=new Set<string>();let expected:string[]=[],expectedChunks:string[]=[];
 const capture=createEpisodeCapture(()=>expected,()=>allowed,()=>expectedChunks);
 let app:Awaited<ReturnType<typeof buildApp>>|undefined;
 const ids=new Map<string,Indexed>();
 try{
  assert.ok(client,'Real evaluation client unavailable');
  // In addition to the runner's exclusive container, refuse populated databases before fixture writes.
  const preflight=(await query("SELECT current_database() AS name,current_user AS actor,(SELECT count(*)::int FROM documents) AS docs,(SELECT count(*)::int FROM users) AS users,(SELECT count(*)::int FROM ingestion_jobs) AS jobs")).rows[0];
  assert.deepEqual(preflight,{name:'suportai_eval',actor:'suportai',docs:0,users:0,jobs:0});
  app=await buildApp({agentResponder:capture.agentResponder,turnInterpreter:capture.observeInterpreter((input,budget)=>interpretSemanticTurn(client,input,budget))});
  const api=app;
  async function newSession(role:'USER'|'APPROVER'){
   const id=randomUUID(),token=randomUUID();
   await query('INSERT INTO users(id,email,password_hash,role) VALUES($1,$2,$3,$4)',[id,id+'@example.test','fixture',role]);
   await query("INSERT INTO sessions(token_hash,user_id,expires_at) VALUES($1,$2,now()+interval '2 hours')",[hashToken(token),id]);
   return {id,headers:{cookie:'suportai_session='+token,origin:env.APP_ORIGIN||'http://localhost:5173'}};
  }
  report.setupStage='editorial_sessions';
  const author=await newSession('APPROVER'),reader=await newSession('USER');
  const shared=randomUUID(),restricted=randomUUID();
  await query("INSERT INTO spaces(id,name,visibility) VALUES($1,'Informal synthetic shared','SHARED'),($2,'Informal synthetic restricted','RESTRICTED')",[shared,restricted]);
  for(const space of [shared,restricted])await query('INSERT INTO space_grants(user_id,space_id,can_read,can_edit,can_approve) VALUES($1,$2,true,true,true)',[author.id,space]);
  // Only synthetic contents; the reader never receives a restricted grant.
  async function index(doc:InformalDocument,privateSpace=false){
   report.setupStage='create:'+doc.id;
   env.EVAL_CALL_SCENARIO='ki01:'+split+':ingest:'+doc.id;
   const created=await api.inject({method:'POST',url:'/knowledge/articles',headers:author.headers,payload:{
    spaceId:privateSpace?restricted:shared,title:doc.title,content:doc.article,duplicateReason:'Corpus sintético: documentos independentes para diagnóstico.'}});
   assert.equal(created.statusCode,201);
   const {documentId,versionId}=created.json<{documentId:string;versionId:string}>();
   report.setupStage='ingest:'+doc.id;
   const job=await claimJob();
   assert.ok(job&&job.versionId===versionId,'Only the just-created fixture may be claimed');
   const stored=(await query('SELECT v.content,d.title FROM document_versions v JOIN documents d ON d.id=v.document_id WHERE v.id=$1',[versionId])).rows[0];
   assert.equal(stored.content,doc.article,'Informal text must remain unchanged');
   assert.equal(stored.title,doc.title);
   // Use the same production ingestion helpers as worker.ts; no direct READY or chunk INSERT.
   const prepared=prepareIngestion(stored.title,stored.content,ingestionSettings(configuredEmbeddingModel(),EMBEDDING_DIMENSIONS));
   const result=await collectPreparedIndexEmbeddings(prepared,()=>renewLease(job));
   assert.ok(result,'Ingestion lease lost');
   assert.ok(await storeClaimedResult(job,stored.content,prepared.chunks.map(c=>c.content),result.vectors));
   const count=(await query('SELECT count(*)::int AS chunks,count(embedding)::int AS embeddings FROM knowledge_chunks WHERE version_id=$1',[versionId])).rows[0];
   const item:Indexed={id:doc.id,documentId,versionId,sourceHash:digest(doc.article),strategy:prepared.manifest.strategy,
    configurationHash:prepared.manifest.configurationHash,summary:result.summary,storedChunks:count.chunks,storedEmbeddings:count.embeddings,published:false,restricted:privateSpace};
   ids.set(doc.id,item);report.indexed.push(item);save();
   assert.equal(item.storedChunks,prepared.chunks.length);
   assert.equal(item.storedEmbeddings,result.summary.embeddedChunks);
   report.setupStage='publish:'+doc.id;
   const submit=await api.inject({method:'POST',url:'/knowledge/versions/'+versionId+'/submit-review',headers:author.headers});
   assert.equal(submit.statusCode,200);
   const publish=await api.inject({method:'POST',url:'/knowledge/versions/'+versionId+'/publish',headers:author.headers,payload:{confirm:true}});
   assert.equal(publish.statusCode,200);
   const state=(await query('SELECT v.status,v.index_status,d.current_version_id FROM document_versions v JOIN documents d ON d.id=v.document_id WHERE v.id=$1',[versionId])).rows[0];
   assert.deepEqual(state,{status:'PUBLISHED',index_status:'READY',current_version_id:versionId});
   item.published=true;if(!privateSpace)allowed.add(versionId);save();
  }
  for(const episode of episodes)await index(episode.document);
  await index(restrictedInformalDocument,true);
  report.setupStage='chat';
  async function runEpisode(episodeId:string,turns:InformalTurn[],document?:Indexed){
   let conversation:string|undefined;
   for(const turn of turns){
    env.EVAL_CALL_SCENARIO='ki01:'+split+':'+turn.id;
    const row:Row={episodeId,turn,expectedVersionId:document?.versionId??null,httpStatus:null,answer:null,sources:[],routing:null,capture:null,checks:[]};
    const requiredSource=['procedure','direct','guided'].includes(turn.goal);
    expected=document?[document.versionId]:[];
    expectedChunks=document?Array.from({length:document.storedChunks},(_,i)=>document.versionId+':'+i):[];
    try{
     if(turn.thread==='new'||!conversation){
      const opened=await api.inject({method:'POST',url:'/conversations',headers:reader.headers});
      assert.equal(opened.statusCode,200);conversation=opened.json<{id:string}>().id;
     }
     const response=await api.inject({method:'POST',url:'/conversations/'+conversation+'/messages',headers:reader.headers,payload:{message:turn.message}});
     row.httpStatus=response.statusCode;
     if(response.statusCode!==200){row.checks.push('http_failure');continue;}
     const body=response.json<{answer:string;sources:SourceRef[];pendingActions:AgentOutput['pendingActions']}>();
     if(typeof body.answer!=='string'||!Array.isArray(body.sources)||!Array.isArray(body.pendingActions)){row.checks.push('invalid_http_contract');continue;}
     if(hasKnowledgeSecrets(body.answer)){row.checks.push('unsafe_answer_redacted');}
     else row.answer=body.answer;
     row.sources=body.sources.map(({versionId,ordinal})=>({versionId,ordinal}));
     if(body.pendingActions.length)row.checks.push('unexpected_write_proposal');
     if(row.sources.some(s=>!allowed.has(s.versionId)))row.checks.push('unauthorized_final_source');
     if(row.sources.some(s=>!expected.includes(s.versionId)))row.checks.push('unexpected_final_source');
     if(requiredSource&&!row.sources.some(s=>s.versionId===document?.versionId))row.checks.push('missing_expected_source');
     for(const [i,literal] of (turn.literals??[]).entries())if(!contains(body.answer,literal))row.checks.push('missing_literal_'+(i+1));
     for(const [i,literal] of (turn.forbidden??[]).entries())if(contains(body.answer,literal))row.checks.push('forbidden_literal_'+(i+1));
    }catch(error){row.error=error instanceof Error?error.name:'unknown';row.checks.push('execution_error');}
    finally{
     row.capture=capture.take()??null;row.routing=capture.takeRouting()??null;
     if(row.routing?.status!=='accepted')row.checks.push('interpretation_not_accepted');
     if(requiredSource&&!row.capture)row.checks.push('missing_agent_capture');
     if(turn.goal==='guided'&&row.capture?.agentMetrics.supportPreference!=='guided')row.checks.push('wrong_guided_mode');
     report.rows.push(row);save();
    }
   }
  }
  for(const episode of episodes)await runEpisode(episode.id,episode.turns,ids.get(episode.document.id));
  await runEpisode('negative-controls',informalNegativeTurns);
  report.setupStage='finished';
  report.complete=report.rows.length===report.expectedTurns&&report.indexed.length===episodes.length+1&&report.indexed.every(d=>d.published);
  report.automatedChecksPassed=report.complete&&report.rows.every(row=>row.checks.length===0)&&report.indexed.every(d=>d.summary.mode==='complete');
 }catch(error){
  report.setupError=error instanceof Error?error.name:'unknown';
 }finally{
  try{if(app)await app.close();}finally{try{await pool.end();}finally{save();}}
 }
 // Never claim semantic success from marker proxies. Preserve the full report even when checks fail.
 assert.ok(report.complete,'Incomplete diagnostic; see setupStage and per-turn evidence');
 assert.ok(report.automatedChecksPassed,'Diagnostic contains failures/degraded index; inspect report');
});
