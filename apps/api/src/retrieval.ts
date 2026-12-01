import { query } from './db.js';
import { embedTextOutcome,type EmbeddingOutcome } from './llm.js';
import {hasKnowledgeSecrets,projectKnowledgeContent,safeKnowledgeSource} from './credential-policy.js';
import type { Actor } from './security.js';
export type Source={documentId:string;versionId:string;versionNumber:number;title:string;ordinal:number;content:string;score:number;historical?:true;completeDocument?:boolean;excerpts?:string[]};
export type Candidate=Source&{semantic:number};
// Preserve the established policy until a change passes independent holdout
// and the existing weak-vector regression.
export const DEFAULT_CANDIDATE_SEMANTIC_MINIMUM=0.45;
export const DEFAULT_RERANK_POLICY={semanticMinimum:0.56,diversityPenalty:0.18,lexicalMinimum:0};
export type RerankPolicy=typeof DEFAULT_RERANK_POLICY;
// A long or repetitive document can fill the bounded candidate pool with
// neighboring chunks. Two chunks per document keep the document represented
// while leaving room for competing and complementary documents; when fewer
// distinct documents exist, the backfill in rerankKnowledgeCandidates still
// returns the requested number of excerpts.
export const DEFAULT_MAX_CHUNKS_PER_DOCUMENT=2;

// PostgreSQL's plainto_tsquery requires every query word to be present. This
// smaller, sanitized OR query is a lexical fallback for natural questions when
// embeddings are disabled or unavailable. All access filters stay in SQL.
const STOP_WORDS=new Set((
 'a as o os um uma uns umas ao aos da das de do dos em no na nos nas '+
 'para por pelo pela pelos pelas com sem e ou que qual quais como quando onde '+
 'porque porquê eu me meu minha meus minhas voce você voces vocês seu sua seus '+
 'suas isso isto esse essa esses essas este esta estes estas mais menos '+
 'pode podem posso poderia me explique diga quero gostaria saber sobre '+
 'por favor favor devo deve devemos do seu da sua preciso saber realmente não nao sei'
).split(/\s+/));
export function relaxedLexicalQuery(text:string):string{
 const words=text.toLowerCase().normalize('NFC').match(/[\p{L}\p{N}]{2,}/gu)??[];
 const unique=new Set<string>();
 for(const word of words){
   if(!STOP_WORDS.has(word)&&word.length<=40)unique.add(word);
   if(unique.size===8)break;
 }
 // No raw user-provided operators can reach to_tsquery.
 return [...unique].join(' | ');
}
// Defense in depth for articles published before secret scanning was tightened.
export function safeRetrievedSources<T extends Source>(sources:T[],limit:number):T[]{
 return sources.flatMap(source=>{const safe=safeKnowledgeSource(source);return safe?[safe]:[];}).slice(0,Math.max(0,limit));
}
const genericTerms=new Set('procedimento procedimentos diagnostico diagnosticar problema problemas erro erros falha falhas ajuda corrigir verificar preciso saber empresa sistema sintoma informacao informacoes orientacao sobre consultar'.split(' '));
function words(value:string):string[]{
 return value.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().match(/[\p{L}\p{N}]{2,}/gu)??[];
}

/** Rerank only the authorized, bounded candidate pool. Retain strong semantic-only hits. */
export function rerankKnowledgeCandidates(text:string,candidates:Candidate[],limit:number,
 policy:RerankPolicy=DEFAULT_RERANK_POLICY,maxChunksPerDocument=DEFAULT_MAX_CHUNKS_PER_DOCUMENT):Source[]{
 const terms=[...new Set(words(text).filter(word=>!STOP_WORDS.has(word)&&!genericTerms.has(word)))].slice(0,12);
 const selected:Source[]=[];
 const counts=new Map<string,number>();
 const ranked=safeRetrievedSources(candidates,candidates.length).flatMap(source=>{
   const {semantic}=source;
   const title=new Set(words(source.title));
   const body=new Set(words(source.content));
   const titleHits=terms.filter(term=>title.has(term)).length;
   const bodyHits=terms.filter(term=>body.has(term)).length;
   if(!titleHits&&!bodyHits&&semantic<policy.semanticMinimum)return [];
   const coverage=(titleHits*0.75+bodyHits)/Math.max(1,terms.length);
   if(coverage<policy.lexicalMinimum&&semantic<policy.semanticMinimum)return [];
   const score=coverage+Math.log1p(Math.max(0,source.score))*0.12+Math.max(0,semantic)*0.35;
   return [{source,score}];
 });
 const deferred:Candidate[]=[];
 while(ranked.length&&selected.length<limit){
   ranked.sort((a,b)=>(b.score-(counts.get(b.source.documentId)??0)*policy.diversityPenalty)-
     (a.score-(counts.get(a.source.documentId)??0)*policy.diversityPenalty));
   const {source}=ranked.shift()!;
   if(selected.some(picked=>picked.versionId===source.versionId&&picked.content===source.content))continue;
   // Reserve slots for other documents. Additional chunks of a document that
   // already holds its share fill the remainder only when no other document
   // competes for the slot, preserving long-procedure coverage.
   if((counts.get(source.documentId)??0)>=maxChunksPerDocument){deferred.push(source);continue;}
   const {semantic:_,...publicSource}=source;
   selected.push(publicSource);
   counts.set(source.documentId,(counts.get(source.documentId)??0)+1);
 }
 while(deferred.length&&selected.length<limit){
   const source=deferred.shift()!;
   if(selected.some(picked=>picked.versionId===source.versionId&&picked.content===source.content))continue;
   const {semantic:_,...publicSource}=source;
   selected.push(publicSource);
   counts.set(source.documentId,(counts.get(source.documentId)??0)+1);
 }
 return selected;
}

function knowledgeCandidateStatement(actor:Actor,text:string,limit:number,vector:string|null,
 semanticCandidateMinimum=DEFAULT_CANDIDATE_SEMANTIC_MINIMUM,diversifyDocuments=true){
  if(!Number.isFinite(semanticCandidateMinimum)||semanticCandidateMinimum<0||semanticCandidateMinimum>1)throw new Error('Invalid candidate semantic minimum');
  // Check the complete input before truncation. Model-generated search
  // queries are untrusted and must never forward credentials to embeddings.
  if(hasKnowledgeSecrets(text))return null;
  const safe=text.trim().slice(0,500);
  if(!safe) return null;
  const relaxed=relaxedLexicalQuery(safe);
  // The primary window keeps the previous bounded cost. The secondary window
  // only adds the best chunk of documents that would otherwise be crowded out
  // by a long or repetitive document; access filters are evaluated before it.
  const candidatePool=Math.min(Math.max(1,limit*3),16);
  const documentWindow=Math.min(Math.max(candidatePool*3,limit*6),64);
  return {sql:`WITH allowed AS (
   SELECT c.version_id,c.ordinal,c.content,c.embedding,c.search_vector,
     to_tsvector('simple',d.title) AS title_vector,d.id AS document_id,d.title,v.version_number
   FROM knowledge_chunks c JOIN document_versions v ON v.id=c.version_id
   JOIN documents d ON d.id=v.document_id AND d.current_version_id=v.id
   JOIN spaces s ON s.id=d.space_id
   JOIN users u ON u.id=$1 AND u.active AND NOT u.must_change_password AND u.auth_revision=$6 AND u.role=$7
   LEFT JOIN space_grants g ON g.space_id=s.id AND g.user_id=$1
   WHERE v.status='PUBLISHED' AND v.index_status='READY' AND d.archived_at IS NULL
   AND (s.visibility='SHARED' OR COALESCE(g.can_read,false))
   ),
   scored AS (SELECT document_id,version_id,version_number,ordinal,content,title,
   ts_rank_cd(search_vector,plainto_tsquery('simple',$2)) AS lexical,
   CASE WHEN $5::text='' THEN 0::real
     ELSE ts_rank_cd(search_vector,to_tsquery('simple',$5)) END AS relaxed,
   ts_rank_cd(title_vector,plainto_tsquery('simple',$2)) AS title_lexical,
   CASE WHEN $5::text='' THEN 0::real
     ELSE ts_rank_cd(title_vector,to_tsquery('simple',$5)) END AS title_relaxed,
   CASE WHEN $3::vector IS NULL OR embedding IS NULL THEN 0::float
     ELSE 1-(embedding <=> $3::vector) END AS semantic
   FROM allowed),
   prioritized AS (
   SELECT scored.*,
     (lexical*4+relaxed+title_lexical*6+title_relaxed*2+GREATEST(semantic,0)) AS score
   FROM scored
   WHERE lexical>0 OR relaxed>0 OR title_lexical>0 OR title_relaxed>0 OR semantic>$8),
   -- Rank only the bounded window with window functions; never sort every
   -- authorized chunk just to discover the best row of each document.
   extended AS (
   SELECT * FROM prioritized ORDER BY score DESC,document_id,ordinal LIMIT $10),
   positioned AS (
   SELECT extended.*,
     row_number() OVER (ORDER BY score DESC,document_id,ordinal) AS overall_position,
     row_number() OVER (PARTITION BY document_id ORDER BY score DESC,ordinal) AS document_position
   FROM extended)
   SELECT *, (SELECT full_v.content FROM document_versions full_v WHERE full_v.id=positioned.version_id) AS document_content
   FROM positioned
   WHERE overall_position<=$4 OR ($9 AND document_position=1)
   ORDER BY score DESC, document_id, ordinal`,values:[actor.id,safe,vector,candidatePool,relaxed,actor.auth_revision,actor.role,semanticCandidateMinimum,diversifyDocuments,documentWindow]};
}

/** Sanitized diagnostic for isolated synthetic benchmarks; not exposed as an
 * API or agent tool. Returns only plan-node/index names and numeric timings. */
export async function explainKnowledgeCandidates(actor:Actor,text:string,limit:number,vector:string|null){
 const statement=knowledgeCandidateStatement(actor,text,limit,vector);
 if(!statement)throw new Error('Invalid diagnostic query');
 const result=await query('EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) '+statement.sql,statement.values);
 const entry=result.rows[0]?.['QUERY PLAN']?.[0];
 if(!entry?.Plan)throw new Error('Missing PostgreSQL plan');
 const nodes:string[]=[],indexes:string[]=[];
 function visit(node:Record<string,unknown>){
  if(typeof node['Node Type']==='string')nodes.push(node['Node Type']);
  if(typeof node['Index Name']==='string')indexes.push(node['Index Name']);
  if(Array.isArray(node.Plans))for(const child of node.Plans)visit(child);
 }
 visit(entry.Plan);
 return {nodes:[...new Set(nodes)],indexes:[...new Set(indexes)].sort(),
  planningMs:Number(entry['Planning Time']),executionMs:Number(entry['Execution Time'])};
}
export async function retrieveKnowledgeCandidates(actor:Actor,text:string,limit:number,vector:string|null,
 semanticCandidateMinimum=DEFAULT_CANDIDATE_SEMANTIC_MINIMUM,diversifyDocuments=true):Promise<Candidate[]>{
 const statement=knowledgeCandidateStatement(actor,text,limit,vector,semanticCandidateMinimum,diversifyDocuments);
 if(!statement)return [];
 const r=await query(statement.sql,statement.values);
  return r.rows.flatMap(x=>{
   // Inspect the authorized full version, not only the matching chunk.
   const documentContent=projectKnowledgeContent(x.document_content);
   if(documentContent===null)return [];
   const safe=safeKnowledgeSource({documentId:x.document_id,versionId:x.version_id,versionNumber:Number(x.version_number),
    title:x.title,ordinal:x.ordinal,content:documentContent===x.document_content?x.content:documentContent,
    score:Number(x.score),semantic:Number(x.semantic),...(documentContent!==x.document_content?{completeDocument:false}:{})});
   return safe?[safe]:[];
  });
}

/** Preserve independent candidate versions before spending slots on
 * neighboring chunks of the top-ranked document. Never broaden access. */
export function expandCandidateContext(ranked:Source[],adjacent:Source[],cap:number):Source[]{
 if(cap<=0)return [];
 const primary=ranked.filter((source,index)=>ranked.findIndex(other=>other.versionId===source.versionId)===index);
 const result:Source[]=[];
 for(const source of [...primary,...adjacent,...ranked]){
  if(!result.some(x=>x.versionId===source.versionId&&x.ordinal===source.ordinal))result.push(source);
  if(result.length===cap)break;
 }
 return result;
}
/** Candidate: never replace ranked evidence, spend only unoccupied slots.
 * The input must already be authorized by SQL. Restrict additions to the
 * selected document/version anchors; this is not an authorization function. */
export function appendRelatedContext(ranked:Source[],related:Source[],cap:number):Source[]{
 const limit=Math.max(0,Math.min(8,Math.floor(cap)));
 const result=ranked.slice(0,limit);
 for(const source of related){
  if(result.length>=limit)break;
  if(!ranked.some(anchor=>anchor.documentId===source.documentId&&anchor.versionId===source.versionId))continue;
  if(result.some(item=>item.versionId===source.versionId&&(item.ordinal===source.ordinal||item.content===source.content)))continue;
  const safe=safeKnowledgeSource(source);
  if(safe)result.push(safe);
 }
 // Maintain the reading order within a source without removing/reordering
 // the slots assigned to independent document versions.
 for(const version of new Set(result.map(source=>source.versionId))){
  const positions=result.flatMap((source,index)=>source.versionId===version?[index]:[]);
  const ordered=positions.map(index=>result[index]).sort((a,b)=>a.ordinal-b.ordinal);
  positions.forEach((index,i)=>{result[index]=ordered[i];});
 }
 return result;
}
export type ContextExpansionPolicy='legacy'|'bounded-related-v2';
export const ACTIVE_CONTEXT_EXPANSION:ContextExpansionPolicy='legacy';

async function readRelatedNeighbors(actor:Actor,ranked:Source[]):Promise<Source[]>{
 // Max two distinct ranked versions, one anchor each, two adjacent chunks
 // per anchor. No unbounded section/document read. Metadata-based expansion
 // is gated on persisted section identity (see SA01.4-C).
 const anchors=ranked.filter((source,index)=>ranked.findIndex(other=>other.versionId===source.versionId)===index).slice(0,2);
 if(!anchors.length)return [];
 const neighbors=await query(`WITH anchors AS (
   SELECT version_id,ordinal,priority FROM unnest($4::uuid[],$5::integer[])
   WITH ORDINALITY AS a(version_id,ordinal,priority))
 SELECT d.id AS document_id,v.id AS version_id,v.version_number,d.title,c.ordinal,c.content,v.content AS document_content
 FROM anchors a JOIN knowledge_chunks c ON c.version_id=a.version_id AND c.ordinal IN (a.ordinal-1,a.ordinal+1)
 JOIN document_versions v ON v.id=c.version_id
 JOIN documents d ON d.current_version_id=v.id AND d.id=v.document_id
 JOIN spaces s ON s.id=d.space_id
 JOIN users u ON u.id=$1 AND u.active AND NOT u.must_change_password AND u.auth_revision=$2 AND u.role=$3
 LEFT JOIN space_grants g ON g.space_id=s.id AND g.user_id=$1
 WHERE v.status='PUBLISHED' AND v.index_status='READY'
 AND d.archived_at IS NULL AND (s.visibility='SHARED' OR COALESCE(g.can_read,false))
 ORDER BY a.priority,c.ordinal LIMIT 4`,
 [actor.id,actor.auth_revision,actor.role,anchors.map(source=>source.versionId),anchors.map(source=>source.ordinal)]);
 return safeRetrievedSources(neighbors.rows.flatMap(x=>{
  const documentContent=projectKnowledgeContent(x.document_content);
  return documentContent!==null&&documentContent===x.document_content?[{
   documentId:x.document_id,versionId:x.version_id,versionNumber:Number(x.version_number),title:x.title,ordinal:Number(x.ordinal),content:x.content,score:0
  }]:[];
 }),4);
}
export type SearchDiagnostic={
 mode:'hybrid'|'lexical_disabled'|'lexical_degraded';
 status:'ok'|'unavailable';
 resultCount:number;
 embeddingFailure?:'provider_error'|'invalid_response';
};
export type SearchDiagnosticObserver=(diagnostic:SearchDiagnostic)=>void;

/** Keep the public Source[] API compatible. The observer distinguishes a
 * successful empty search from degraded lexical retrieval and DB failure.
 * Existing ACL, ranking, candidate limits and neighbor expansion are unchanged. */
export async function searchKnowledge(actor:Actor,text:string,limit=5,
 observe?:SearchDiagnosticObserver,embed:(text:string)=>Promise<EmbeddingOutcome>=embedTextOutcome):Promise<Source[]>{
 if(hasKnowledgeSecrets(text)||!text.trim())return [];
 const embedding=await embed(text.trim().slice(0,500));
 const vector=embedding.status==='available'?JSON.stringify(embedding.vector):null;
 const mode=embedding.status==='available'?'hybrid':embedding.status==='disabled'?'lexical_disabled':'lexical_degraded';
 const diagnostic={mode,...(embedding.status==='failed'?{embeddingFailure:embedding.reason}:{})} as Omit<SearchDiagnostic,'status'|'resultCount'>;
 let result:Source[];
 try{result=await searchKnowledgeByVector(actor,text,limit,vector);}
 catch(error){observe?.({...diagnostic,status:'unavailable',resultCount:0});throw error;}
 observe?.({...diagnostic,status:'ok',resultCount:result.length});
 return result;
}
/** Internal evaluation entry point: no provider calls, same authorized candidate SQL. */
export async function searchKnowledgeByVector(actor:Actor,text:string,limit:number,vector:string|null,
 contextPolicy:ContextExpansionPolicy=ACTIVE_CONTEXT_EXPANSION):Promise<Source[]>{
 const candidates=await retrieveKnowledgeCandidates(actor,text,limit,vector);
 const cap=Math.min(Math.max(1,limit),8);
 const ranked=rerankKnowledgeCandidates(text.trim().slice(0,500),candidates,cap);
 if(!ranked.length||cap<2)return ranked;
 if(contextPolicy==='bounded-related-v2'){
  if(ranked.length>=cap)return ranked;
  return appendRelatedContext(ranked,await readRelatedNeighbors(actor,ranked),cap);
 }
 // Preserve distinct candidates; only unused slots expand the top version.
 const anchor=ranked[0];
 if(new Set(ranked.map(s=>s.versionId)).size>=cap)return ranked;
 if(!/\n|procedimento|configur|etapa|passo/i.test(anchor.content+' '+text))return ranked;
 const neighbors=await query(`SELECT d.id AS document_id,v.id AS version_id,v.version_number,d.title,c.ordinal,c.content,v.content AS document_content
 FROM knowledge_chunks c JOIN document_versions v ON v.id=c.version_id
 JOIN documents d ON d.current_version_id=v.id AND d.id=v.document_id
 JOIN spaces s ON s.id=d.space_id
 JOIN users u ON u.id=$1 AND u.active AND NOT u.must_change_password AND u.auth_revision=$2 AND u.role=$3
 LEFT JOIN space_grants g ON g.space_id=s.id AND g.user_id=$1
 WHERE v.id=$4 AND c.ordinal IN ($5::integer-1,$5::integer+1) AND v.status='PUBLISHED' AND v.index_status='READY'
 AND d.archived_at IS NULL AND (s.visibility='SHARED' OR COALESCE(g.can_read,false))
 ORDER BY c.ordinal`,[actor.id,actor.auth_revision,actor.role,anchor.versionId,anchor.ordinal]);
 const adjacent=safeRetrievedSources(neighbors.rows.flatMap(x=>{
  const documentContent=projectKnowledgeContent(x.document_content);
  return documentContent!==null&&documentContent===x.document_content?[{documentId:x.document_id,versionId:x.version_id,versionNumber:Number(x.version_number),title:x.title,ordinal:Number(x.ordinal),content:x.content,score:0}]:[];
 }),2);
 const result=expandCandidateContext(ranked,adjacent,cap);
 const positions=result.map((source,index)=>({source,index})).filter(x=>x.source.versionId===anchor.versionId);
 const ordered=positions.map(x=>x.source).sort((a,b)=>a.ordinal-b.ordinal);
 positions.forEach((position,index)=>{result[position.index]=ordered[index];});
 return result;
}
