import {respond,type EvaluationReview,type EvaluationPlan,type AgentOutput} from './agent.js';
import {searchKnowledge,type Source} from './retrieval.js';
import {retrievalMetrics} from './episode-quality.js';
import {hasKnowledgeSecrets} from './credential-policy.js';
import type {SemanticTurn,SemanticTurnResult,SemanticAuxiliaryDiagnostics,TurnInterpreter} from './semantic-turn.js';
export type RetrievalTrace={query?:string;ranked:{versionId:string;ordinal:number;score:number}[];metrics:ReturnType<typeof retrievalMetrics>;chunkMetrics:ReturnType<typeof retrievalMetrics>};
export type RoutingCapture={status:SemanticTurnResult['status'];reason?:string;decision?:SemanticTurn;auxiliaryDiagnostics?:SemanticAuxiliaryDiagnostics;steps:number;promptTokens:number;completionTokens:number};
export type TurnCapture={agentMetrics:NonNullable<AgentOutput['metrics']>;retrieval:RetrievalTrace[];review:EvaluationReview[];plans?:EvaluationPlan[];interpretation?:SemanticTurn;progressBefore?:{pending:boolean;reportedCount:number};selection?:{expectedVersionIds:string[];finalVersionIds:string[];exactMatch:boolean;proposals:{versionIds:string[];exactMatch:boolean;verdict:EvaluationReview['verdict']}[]};progress?:{pending:boolean;reportedCount:number}};
export function createEpisodeCapture(expected:()=>string[],allowed:()=>ReadonlySet<string>,expectedChunks:()=>string[]=()=>[]){
 if(process.env.NODE_ENV!=='test'||!process.env.TEST_DATABASE_URL||process.env.DATABASE_URL!==process.env.TEST_DATABASE_URL)throw new Error('Evaluation capture requires an isolated test database');
 let captured:TurnCapture|undefined;
 let routing:RoutingCapture|undefined;
 const observeInterpreter=(interpreter:TurnInterpreter):TurnInterpreter=>async(input,budget)=>{
  if(routing)throw new Error('Previous routing capture not consumed');
  const result=await interpreter(input,budget);
  const decision=result.status==='accepted'?result.decision:undefined;
  const serialized=JSON.stringify(decision??null);
  routing={status:result.status,...(result.status!=='accepted'&&result.reason?{reason:result.reason}:{}),
   ...(decision&&!hasKnowledgeSecrets(serialized)?{decision}:{}),...(result.status==='accepted'&&result.auxiliaryDiagnostics?{auxiliaryDiagnostics:result.auxiliaryDiagnostics}:{}),steps:budget.steps,promptTokens:budget.promptTokens,completionTokens:budget.completionTokens};
  return result;
 };
 const agentResponder:typeof respond=async(actor,conversation,message,history,provider,search=searchKnowledge,options)=>{
  if(captured)throw new Error('Previous turn capture not consumed');
  const retrieval:RetrievalTrace[]=[];
  let violation=false;
  const review:TurnCapture['review']=[];
  const plans:EvaluationPlan[]=[];
  const output=await respond(actor,conversation,message,history,provider,async(a,q,limit,observe,embed)=>{
   const sources:Source[]=await search(a,q,limit,observe,embed);
   if(sources.some(s=>!allowed().has(s.versionId))){violation=true;throw new Error('Non-fixture retrieval encountered');}
   retrieval.push({...(hasKnowledgeSecrets(q)?{}:{query:q}),ranked:sources.map(s=>({versionId:s.versionId,ordinal:s.ordinal,score:s.score})),metrics:retrievalMetrics(expected(),sources.map(s=>s.versionId)),chunkMetrics:retrievalMetrics(expectedChunks(),sources.map(s=>s.versionId+':'+s.ordinal))});
   return sources;
  },{...options,evaluationObserver:event=>review.push(event),evaluationPlanObserver:event=>{
   if(event.versionIds?.some(id=>!allowed().has(id))||event.evidence?.some(e=>!allowed().has(e.versionId))){violation=true;return;}
   const {plan,evidence,...trace}=event;
   const safe=(value:unknown)=>{const text=JSON.stringify(value??null);return !hasKnowledgeSecrets(text);};
   plans.push({...trace,...(plan&&safe(plan)?{plan}:{}),...(evidence&&safe(evidence)?{evidence}:{})});
  }});
  if(violation)throw new Error('Evaluation observed retrieval outside its authorized fixture allowlist');
  if(!output.metrics)throw new Error('Real agent metrics unavailable');
  if(output.sources.some(s=>!allowed().has(s.versionId)))throw new Error('Non-fixture final source encountered');
  const expectedIds=[...new Set(expected())].sort();
   const finalVersionIds=[...new Set(output.sources.map(s=>s.versionId))].sort();
   const matches=(ids:string[])=>JSON.stringify([...new Set(ids)].sort())===JSON.stringify(expectedIds);
   const proposals=review.flatMap(event=>event.proposedVersionIds?[{versionIds:event.proposedVersionIds,exactMatch:matches(event.proposedVersionIds),verdict:event.verdict}]:[]);
   if(proposals.some(p=>p.versionIds.some(id=>!allowed().has(id))))throw new Error('Non-fixture proposed source encountered');
   captured={agentMetrics:output.metrics,retrieval,review,plans,...(options?.semantic?{interpretation:options.semantic}:{}),...(options?.investigation?.progress?{progressBefore:{pending:!!options.investigation.progress.pending,reportedCount:options.investigation.progress.reports.length}}:{}),selection:{expectedVersionIds:expectedIds,finalVersionIds,exactMatch:matches(finalVersionIds),proposals},...(output.progress?{progress:{pending:!!output.progress.pending,reportedCount:output.progress.reports.length}}:{})};
  return output;
 };
 return {agentResponder,observeInterpreter,take(){const result=captured;captured=undefined;return result;},takeRouting(){const result=routing;routing=undefined;return result;}};
}
