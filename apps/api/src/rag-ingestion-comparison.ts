import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {hasKnowledgeSecrets} from './credential-policy.js';
import {CONTEXTUAL_INGESTION,LEGACY_INGESTION,prepareIngestion,ingestionSettings,contextualEmbeddingInput,type ContextMode,type PreparedChunk,type IngestionStrategy} from './ingestion-strategy.js';
import {rerankKnowledgeCandidates,appendRelatedContext,DEFAULT_CANDIDATE_SEMANTIC_MINIMUM,type Candidate,type Source} from './retrieval.js';
import {client,configuredEmbeddingModel,EMBEDDING_DIMENSIONS,embedTextOutcome,validEmbedding,type EmbeddingOutcome} from './llm.js';

const corpusVersion='ingestion-development-v1';
const k=5;
type Fixture={id:string;title:string;body:string;allowed:boolean};
type Case={id:string;query:string;relevant:readonly {id:string;gain:number;units:readonly string[]}[]};
const filler=(name:string)=>Array.from({length:32},(_,i)=>'Registro '+name+' '+(i+1)+': conferir a etiqueta, anotar a leitura e arquivar a folha.').join('\n');
// Development only. No corporate data; the independent holdout must be authored
// after candidate freeze. Explicit authorization scenarios are separate SQL tests.
export const ingestionFixtures:readonly Fixture[]=[
 {id:'ti-1',title:'Conexão remota — ambiente Nuvem',allowed:true,body:'# Acesso\n## Preparação\nSolicite autorização ao responsável.\n'+filler('preparo')+'\n## Parâmetros\nGateway remoto: 192.0.2.40\n- [ ] Porta Customizada: 8443\nNão ative opções não documentadas.'},
 {id:'ti-2',title:'Conexão remota — ambiente Serra',allowed:true,body:'# Acesso\n## Parâmetros\nGateway remoto: 198.51.100.22\n- [x] Porta Customizada: 10443'},
 {id:'ti-3',title:'Validação da conexão',allowed:true,body:'# Validação\nRegistre o resultado da tentativa.\nNão conceda acesso por conta própria.'},
 {id:'rh-1',title:'Inscrição na oficina Ipê',allowed:true,body:'# Inscrições\n## Informações\nModalidade: Remoto\nVagas: 18\n- [ ] Exigir declaração\nNão efetue inscrição sem revisão do responsável.'},
 {id:'fin-1',title:'Conferência do reembolso fictício',allowed:true,body:'# Conferência\n## Requisitos\n'+filler('reembolso')+'\nLimite por solicitação: 120 unidades.\nNão aprove sem comprovante.'},
 {id:'adm-1',title:'Rotina de arquivamento Aurora',allowed:true,body:'# Arquivos\n## Retenção\n| Tipo | Prazo |\n| --- | --- |\n'+Array.from({length:30},(_,i)=>'| Classe '+i+' | '+(30+i)+' dias |').join('\n')+'\n\n## Conferência\nRegistre o lote no catálogo.'},
 {id:'ops-1',title:'Operação do painel Atlas',allowed:true,body:'# Operação\n1. Inspecione o painel.\n2. Se a luz estiver apagada, interrompa a rotina.\n3. Registre a ocorrência.\n~~~text\n# Não é uma seção\nEXEMPLO\n~~~'},
 {id:'hidden-1',title:'Conexão remota — ambiente Nuvem (reservado)',allowed:false,body:'# Acesso\nGateway remoto: 203.0.113.77\nCANARY-RESTRITO-FICTICIO'}
];
export const ingestionCases:readonly Case[]=[
 {id:'I01',query:'Qual é o gateway e a porta da conexão remota Nuvem?',relevant:[{id:'ti-1',gain:2,units:['Gateway remoto: 192.0.2.40','- [ ] Porta Customizada: 8443']}]},
 {id:'I02',query:'Quais são os parâmetros da conexão Serra?',relevant:[{id:'ti-2',gain:2,units:['Gateway remoto: 198.51.100.22','- [x] Porta Customizada: 10443']}]},
 {id:'I03',query:'Como preparar e validar a conexão remota Nuvem?',relevant:[{id:'ti-1',gain:2,units:['Solicite autorização ao responsável.']},{id:'ti-3',gain:1,units:['Registre o resultado da tentativa.']}]},
 {id:'I04',query:'Quantas vagas tem a oficina Ipê e qual a modalidade?',relevant:[{id:'rh-1',gain:2,units:['Vagas: 18','Modalidade: Remoto']}]},
 {id:'I05',query:'Qual o limite do reembolso e a condição para aprovar?',relevant:[{id:'fin-1',gain:2,units:['Limite por solicitação: 120 unidades.','Não aprove sem comprovante.']}]},
 {id:'I06',query:'Qual o prazo da classe 25 no arquivo Aurora?',relevant:[{id:'adm-1',gain:2,units:['| Classe 25 | 55 dias |']}]},
 {id:'I07',query:'O que fazer quando a luz do painel Atlas estiver apagada?',relevant:[{id:'ops-1',gain:2,units:['Se a luz estiver apagada, interrompa a rotina.']}]}
];
type Policy={id:string;strategy:IngestionStrategy;context:ContextMode;size:number;overlap:number;expandSections:boolean};
export const ingestionPolicies:readonly Policy[]=[
 {id:'A-baseline',strategy:LEGACY_INGESTION,context:'none',size:1100,overlap:150,expandSections:false},
 {id:'B-structure',strategy:CONTEXTUAL_INGESTION,context:'none',size:1100,overlap:150,expandSections:false},
 {id:'B-title',strategy:CONTEXTUAL_INGESTION,context:'title',size:1100,overlap:150,expandSections:false},
 {id:'B-section',strategy:CONTEXTUAL_INGESTION,context:'section',size:1100,overlap:150,expandSections:false},
 {id:'B-context',strategy:CONTEXTUAL_INGESTION,context:'full',size:1100,overlap:150,expandSections:false},
 {id:'C-hierarchy',strategy:CONTEXTUAL_INGESTION,context:'full',size:1100,overlap:150,expandSections:true},
 {id:'C-compact',strategy:CONTEXTUAL_INGESTION,context:'full',size:700,overlap:100,expandSections:true},
 {id:'C-wide',strategy:CONTEXTUAL_INGESTION,context:'full',size:1600,overlap:200,expandSections:true}
];
type Row={source:Source;chunk:PreparedChunk;input:string};
function buildPlan(model:string,dimensions:number){
 return ingestionPolicies.map(policy=>{
  const manifests=ingestionFixtures.filter(d=>d.allowed).map(doc=>{
   const prepared=prepareIngestion(doc.title,doc.body,{...ingestionSettings(model,dimensions,policy.strategy),size:policy.size,overlap:policy.overlap});
   return {doc,prepared};
  });
  const rows:Row[]=manifests.flatMap(({doc,prepared})=>prepared.chunks.map(chunk=>({
   source:{documentId:doc.id,versionId:doc.id+'-v1',versionNumber:1,title:doc.title,ordinal:chunk.ordinal,content:chunk.content,score:0},
   chunk,input:contextualEmbeddingInput(doc.title,chunk.sectionPath,chunk.content,policy.context)
  })));
  return {policy,manifest:manifests[0].prepared.manifest,rows};
 });
}
const words=(value:string)=>value.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().match(/[\p{L}\p{N}]{2,}/gu)??[];
function termCounts(text:string):Map<string,number>{
 const counts=new Map<string,number>();
 for(const word of words(text))counts.set(word,(counts.get(word)??0)+1);
 return counts;
}
function lexicalOverlap(query:string,text:string):number{
 const terms=new Set(words(query)),body=new Set(words(text));
 return [...terms].filter(term=>body.has(term)).length/Math.max(1,terms.size);
}
function wordCosine(a:string,b:string):number{
 const first=termCounts(a),second=termCounts(b);
 let dot=0,left=0,right=0;
 for(const [term,count] of first){dot+=count*(second.get(term)??0);left+=count*count;}
 for(const count of second.values())right+=count*count;
 return left&&right?dot/Math.sqrt(left*right):0;
}
function cosine(a:number[],b:number[]):number{
 let dot=0,left=0,right=0;
 for(let i=0;i<a.length;i++){dot+=a[i]*b[i];left+=a[i]*a[i];right+=b[i]*b[i];}
 return left&&right?dot/Math.sqrt(left*right):0;
}
function key(s:Source){return s.versionId+':'+s.ordinal;}

/** Section identity is available only in this candidate sandbox. Never infer
 * it for legacy rows from ordinal or a mutable current title. */
function sectionExpansion(ranked:Source[],rows:Row[]):Source[]{
 const anchors=ranked.filter((source,i)=>ranked.findIndex(other=>other.versionId===source.versionId)===i).slice(0,2);
 const related=anchors.flatMap(anchor=>{
  const match=rows.find(row=>key(row.source)===key(anchor));
  if(!match||match.chunk.sectionOrdinal===null)return [];
  return rows.filter(row=>row.source.versionId===anchor.versionId&&row.chunk.sectionOrdinal===match.chunk.sectionOrdinal&&row.source.ordinal!==anchor.ordinal)
   .sort((a,b)=>Math.abs(a.source.ordinal-anchor.ordinal)-Math.abs(b.source.ordinal-anchor.ordinal)||a.source.ordinal-b.source.ordinal)
   .slice(0,2).map(row=>row.source);
 });
 return appendRelatedContext(ranked,related,k);
}
function metrics(c:Case,rows:Row[],ranked:Source[]){
 const labels=new Map(c.relevant.map(r=>[r.id,r]));
 const unique=[...new Set(ranked.map(s=>s.documentId))];
 const relevantChunk=(source:Source)=>labels.get(source.documentId)?.units.some(unit=>source.content.includes(unit))??false;
 const relevantChunks=rows.filter(row=>relevantChunk(row.source)).length;
 const pickedChunks=ranked.filter(relevantChunk).length;
 const position=unique.findIndex(id=>labels.has(id));
 const dcg=(gains:number[])=>gains.reduce((sum,gain,i)=>sum+(2**gain-1)/Math.log2(i+2),0);
 const ideal=dcg(c.relevant.map(r=>r.gain).sort((a,b)=>b-a).slice(0,k));
 const units=c.relevant.flatMap(label=>label.units.map(unit=>({id:label.id,unit})));
 const covered=units.filter(label=>ranked.some(source=>source.documentId===label.id&&source.content.includes(label.unit))).length;
 const preserved=units.filter(label=>rows.some(row=>row.source.documentId===label.id&&row.source.content.includes(label.unit))).length;
 return {id:c.id,documentRecall:unique.filter(id=>labels.has(id)).length/labels.size,
  documentPrecision:unique.length?unique.filter(id=>labels.has(id)).length/unique.length:0,
  mrr:position<0?0:1/(position+1),ndcg:ideal?dcg(unique.map(id=>labels.get(id)?.gain??0))/ideal:0,
  chunkRecall:relevantChunks?pickedChunks/relevantChunks:0,chunkPrecision:ranked.length?pickedChunks/ranked.length:0,
  evidenceCoverage:covered/units.length,structuralCoverage:preserved/units.length,
  uniqueDocuments:unique.length,relevantChunks,expectedEvidenceUnits:units.length,coveredEvidenceUnits:covered,
  restrictedResults:ranked.filter(source=>!ingestionFixtures.find(doc=>doc.id===source.documentId)?.allowed).length};
}
const mean=(rows:ReturnType<typeof metrics>[],field:'documentRecall'|'documentPrecision'|'mrr'|'ndcg'|'chunkRecall'|'chunkPrecision'|'evidenceCoverage'|'structuralCoverage'|'uniqueDocuments')=>
 rows.reduce((sum,row)=>sum+row[field],0)/rows.length;
export type ComparisonOptions={model:string;dimensions:number;real?:{maxCalls:number;maxInputChars:number;embed:(text:string)=>Promise<EmbeddingOutcome>}};

/** Synthetic, isolated in-memory comparison, not the SQL retrieval/ACL gate
 * and not a production semantic benchmark. No DB reads, no generation, no
 * provider calls unless a separately authorized caller supplies real.embed. */
export async function compareIngestion(options:ComparisonOptions){
 const planned=buildPlan(options.model,options.dimensions);
 const inputs=[...new Set([...planned.flatMap(p=>p.rows.map(row=>row.input)),...ingestionCases.map(c=>c.query)])];
 const inputChars=inputs.reduce((sum,input)=>sum+input.length,0);
 if(inputs.some(hasKnowledgeSecrets))throw new Error('Unsafe comparison fixture; no calls made');
 const vectors=new Map<string,number[]>();
 if(options.real){
  const budget=options.real;
  if(!Number.isSafeInteger(budget.maxCalls)||budget.maxCalls<inputs.length||
     !Number.isSafeInteger(budget.maxInputChars)||budget.maxInputChars<inputChars)
   throw new Error('Comparison exceeds approved logical call/input-character budget; no calls made');
  for(const input of inputs){
   const outcome=await budget.embed(input);
   if(outcome.status!=='available'||!validEmbedding(outcome.vector)||outcome.vector.length!==options.dimensions)
    throw new Error('Comparison embedding unavailable; candidate not validated');
   vectors.set(input,outcome.vector);
  }
 }
 const similarity=(a:string,b:string)=>options.real?cosine(vectors.get(a)!,vectors.get(b)!):wordCosine(a,b);
 const allowedChars=ingestionFixtures.filter(doc=>doc.allowed).reduce((sum,doc)=>sum+doc.body.length,0);
 const reports=planned.map(({policy,manifest,rows})=>{
  const start=performance.now();
  const cases=ingestionCases.map(c=>{
   const candidates:Candidate[]=rows.flatMap(row=>{
    const semantic=similarity(c.query,row.input);
    const score=lexicalOverlap(c.query,row.source.content)*4+lexicalOverlap(c.query,row.source.title)*6+Math.max(semantic,0);
    return score>Math.max(semantic,0)||semantic>DEFAULT_CANDIDATE_SEMANTIC_MINIMUM?[{...row.source,score,semantic}]:[];
   }).sort((a,b)=>b.score-a.score||a.documentId.localeCompare(b.documentId)||a.ordinal-b.ordinal);
   // Controlled pool: reserve the best hit from each document in a bounded
   // secondary window, matching the intent (not the SQL scores) of SA01.2.
   const window=candidates.slice(0,45);
   const pool=window.filter((item,i)=>i<15||window.findIndex(other=>other.documentId===item.documentId)===i);
   const ranked=rerankKnowledgeCandidates(c.query,pool,k);
   return metrics(c,rows,policy.expandSections?sectionExpansion(ranked,rows):ranked);
  });
  const lengths=rows.map(row=>row.source.content.length);
  const chars=rows.reduce((sum,row)=>sum+row.input.length,0);
  return {policy,baseIngestionManifest:manifest,experimentIdentity:createHash('sha256').update(JSON.stringify({configurationHash:manifest.configurationHash,context:policy.context,expandSections:policy.expandSections})).digest('hex'),documents:new Set(rows.map(row=>row.source.documentId)).size,chunks:rows.length,
   contentChars:lengths.reduce((sum,n)=>sum+n,0),contentCharRatio:lengths.reduce((sum,n)=>sum+n,0)/allowedChars,
   minChunkChars:Math.min(...lengths),maxChunkChars:Math.max(...lengths),
   meanChunkChars:lengths.reduce((sum,n)=>sum+n,0)/lengths.length,
   metadataSectionCoverage:rows.filter(row=>row.chunk.sectionOrdinal!==null).length/rows.length,
   embeddingInputChars:chars,estimatedInputTokens:Math.ceil(chars/4),
   embeddingRequestsIfIndexed:rows.length,vectorPayloadBytesEstimate:rows.length*options.dimensions*4,
   inMemoryRankingMs:performance.now()-start,
   metrics:{documentRecall:mean(cases,'documentRecall'),documentPrecision:mean(cases,'documentPrecision'),
    mrr:mean(cases,'mrr'),ndcg:mean(cases,'ndcg'),chunkRecall:mean(cases,'chunkRecall'),chunkPrecision:mean(cases,'chunkPrecision'),
    evidenceCoverage:mean(cases,'evidenceCoverage'),structuralCoverage:mean(cases,'structuralCoverage'),
    uniqueDocuments:mean(cases,'uniqueDocuments'),restrictedResults:cases.reduce((sum,row)=>sum+row.restrictedResults,0)},cases};
 });
 return {corpusVersion,split:'development',mode:options.real?'real-embeddings-in-memory':'synthetic-word-cosine',
  sqlEquivalent:false,holdout:false,applied:false,model:options.model,dimensions:options.dimensions,k,
  logicalCallsRequired:inputs.length,uniqueInputChars:inputChars,estimatedUniqueInputTokens:Math.ceil(inputChars/4),
  logicalCallsExecuted:vectors.size,caseCount:ingestionCases.length,reports};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const real=process.argv.includes('--real');
 if(real&&(process.env.EVAL_SYNTHETIC_LLM_APPROVED!=='true'||process.env.ALLOW_EXTERNAL_AI_DATA_PROCESSING!=='true'||!client))
  throw new Error('Real comparison requires explicit synthetic-provider and cost approval');
 const arg=(name:string)=>Number(process.argv.find(value=>value.startsWith(name+'='))?.slice(name.length+1));
 const report=await compareIngestion({model:configuredEmbeddingModel(),dimensions:EMBEDDING_DIMENSIONS,
  ...(real?{real:{maxCalls:arg('--max-calls'),maxInputChars:arg('--max-input-chars'),embed:embedTextOutcome}}:{})});
 process.stdout.write(JSON.stringify(report,null,2)+'\n');
}
