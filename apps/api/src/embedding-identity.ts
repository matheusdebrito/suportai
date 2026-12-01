import {pathToFileURL} from 'node:url';
import {query} from './db.js';
import {EMBEDDING_DIMENSIONS,configuredEmbeddingModel} from './llm.js';
import {ingestionManifest,ingestionSettings,type IngestionManifest} from './ingestion-strategy.js';

export type EmbeddingDimensionCoverage={dimensions:number|null;chunks:number};
export type EmbeddingIdentityReport={
 schemaVersion:1;
 model:string;
 requestedDimensions:number;
 schemaDimensions:number|null;
 modelRecorded:false;
 strategyRecorded:false;
 configuredIngestion:IngestionManifest;
 chunks:{total:number;embedded:number;missing:number};
 dimensions:EmbeddingDimensionCoverage[];
 status:'consistent'|'missing_vectors'|'dimension_mismatch'|'empty';
};

/** Read-only diagnosis of the deployed vector index. pgvector enforces one
 * dimension per column, but it does not record which embedding model produced
 * each vector; a same-dimension model swap therefore requires an explicit
 * reindex decision rather than inference from the data. */
export function evaluateEmbeddingIdentity(input:{
 model:string;requestedDimensions:number;schemaDimensions:number|null;dimensions:EmbeddingDimensionCoverage[];
}):EmbeddingIdentityReport{
 const total=input.dimensions.reduce((sum,row)=>sum+row.chunks,0);
 const embedded=input.dimensions.filter(row=>row.dimensions!==null).reduce((sum,row)=>sum+row.chunks,0);
 const mismatch=input.schemaDimensions!==input.requestedDimensions||
  input.dimensions.some(row=>row.dimensions!==null&&row.dimensions!==input.requestedDimensions);
 const status=mismatch?'dimension_mismatch':total===0?'empty':embedded<total?'missing_vectors':'consistent';
 return {schemaVersion:1,model:input.model,requestedDimensions:input.requestedDimensions,
  schemaDimensions:input.schemaDimensions,modelRecorded:false,strategyRecorded:false,
  configuredIngestion:ingestionManifest(ingestionSettings(input.model,input.requestedDimensions)),
  chunks:{total,embedded,missing:total-embedded},dimensions:input.dimensions,status};
}

export async function inspectEmbeddingIdentity():Promise<EmbeddingIdentityReport>{
 const schema=await query("SELECT format_type(atttypid,atttypmod) AS type FROM pg_attribute WHERE attrelid='knowledge_chunks'::regclass AND attname='embedding'");
 const declared=String(schema.rows[0]?.type??'');
 const match=/\((\d+)\)/.exec(declared);
 const schemaDimensions=match?Number(match[1]):null;
 const coverage=await query(`SELECT vector_dims(embedding) AS dimensions,count(*)::int AS chunks
  FROM knowledge_chunks GROUP BY vector_dims(embedding) ORDER BY vector_dims(embedding) NULLS LAST`);
 return evaluateEmbeddingIdentity({model:configuredEmbeddingModel(),requestedDimensions:EMBEDDING_DIMENSIONS,
  schemaDimensions,dimensions:coverage.rows.map(row=>({dimensions:row.dimensions===null?null:Number(row.dimensions),chunks:Number(row.chunks)}))});
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const report=await inspectEmbeddingIdentity();
 process.stdout.write(JSON.stringify(report,null,2)+'\n');
 if(report.status==='dimension_mismatch')process.exitCode=1;
}
