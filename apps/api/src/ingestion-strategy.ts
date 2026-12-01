import {createHash} from 'node:crypto';
import {chunks} from './chunking.js';
import {hasKnowledgeSecrets} from './credential-policy.js';

export const LEGACY_INGESTION='structural-v1' as const;
export const CONTEXTUAL_INGESTION='contextual-v2' as const;
export type IngestionStrategy=typeof LEGACY_INGESTION|typeof CONTEXTUAL_INGESTION;
export const ACTIVE_INGESTION_STRATEGY=LEGACY_INGESTION; // Activation requires a reviewed persistent identity + real A/B.
export type Heading={level:number;title:string};
export type Section={ordinal:number;path:readonly Heading[];text:string};
export type PreparedChunk={
 ordinal:number;content:string;sectionOrdinal:number|null;sectionPath:readonly Heading[];embeddingInput:string;
};
export type IngestionSettings={strategy:IngestionStrategy;size:number;overlap:number;embeddingModel:string;embeddingDimensions:number};
export type ContextMode='none'|'title'|'section'|'full';

export function ingestionSettings(model:string,dimensions:number,strategy:IngestionStrategy=ACTIVE_INGESTION_STRATEGY):IngestionSettings{
 return {strategy,size:1100,overlap:150,embeddingModel:model,embeddingDimensions:dimensions};
}
export function ingestionManifest(settings:IngestionSettings){
 // Explicit field order, not a hash of object insertion order or document data.
 const configuration={schemaVersion:1,strategy:settings.strategy,normalizer:'line-endings-v1',
  segmentation:settings.strategy===LEGACY_INGESTION?'structural-v1':'section-lines-v3',
  contextualization:settings.strategy===LEGACY_INGESTION?'none':'title-section-v1',
  size:settings.size,overlap:settings.overlap,embeddingModel:settings.embeddingModel,
  embeddingDimensions:settings.embeddingDimensions};
 return {...configuration,configurationHash:createHash('sha256').update(JSON.stringify(configuration)).digest('hex')};
}
export type IngestionManifest=ReturnType<typeof ingestionManifest>;
export type PreparedIngestion={manifest:IngestionManifest;chunks:PreparedChunk[]};

function linesOf(text:string):string[]{return text.match(/[^\n]*\n|[^\n]+$/g)??[];}
function headingOf(line:string):Heading|null{
 const match=/^ {0,3}(#{1,6})[ \t]+([^\n]*?)\s*$/.exec(line);
 if(!match)return null;
 const title=match[2].replace(/[ \t]+#+[ \t]*$/,'').trim();
 return title?{level:match[1].length,title}:null;
}
function fenceOf(line:string){return /^ {0,3}(`{3,}|~{3,})([^\n]*)/.exec(line);}
function closesFence(line:string,marker:string):boolean{
 const match=fenceOf(line);
 return Boolean(match&&match[1][0]===marker[0]&&match[1].length>=marker.length&&!match[2].trim());
}

/** ATX headings only: never guess hierarchy from plain text or inside fenced
 * code. A section has a stable ordinal even if two paths have the same name.
 * Text is normalized only for line endings; no fabricated source offsets. */
export function documentSections(text:string):Section[]{
 const sections:Section[]=[];let path:Heading[]=[],buffer:string[]=[],fence:string|null=null;
 const flush=()=>{if(buffer.length){sections.push({ordinal:sections.length,path:[...path],text:buffer.join('')});buffer=[];}};
 for(const line of linesOf(text.replace(/\r\n?/g,'\n'))){
  if(fence){buffer.push(line);if(closesFence(line,fence))fence=null;continue;}
  const opening=fenceOf(line);
  if(opening){fence=opening[1];buffer.push(line);continue;}
  const heading=headingOf(line);
  if(heading){flush();path=path.filter(item=>item.level<heading.level);path.push(heading);}
  buffer.push(line);
 }
 flush();return sections;
}
function headingOnly(text:string):boolean{
 return linesOf(text).every(line=>!line.trim()||Boolean(headingOf(line)));
}
function descendant(parent:readonly Heading[],child:readonly Heading[]):boolean{
 return parent.length>0&&child.length>parent.length&&parent.every((h,i)=>h.level===child[i].level&&h.title===child[i].title);
}
/** A parent heading with no body is structural context, not independent
 * evidence. Coalesce it only with its immediate descendant, never a sibling.
 * Preserve every original line, the descendant ordinal and its full path. */
function sectionsForChunks(text:string):Section[]{
 const result:Section[]=[];
 for(const section of documentSections(text)){
  const previous=result.at(-1);
  if(previous&&headingOnly(previous.text)&&descendant(previous.path,section.path)){
   result[result.length-1]={...section,text:previous.text+section.text};
  }else result.push(section);
 }
 return result;
}
function tableDivider(line:string){return /^\s*\|?[\s:|-]*-[\s:|-]*\|[\s:|-]*$/.test(line);}

/** Pack complete blocks when possible. Split long lines only as a last
 * resort; table continuation repeats real headers, never invented content. */
function splitSection(text:string,size:number,overlap:number):string[]{
 const lines=linesOf(text),result:string[]=[];let buffer='';
 const push=(part:string)=>{if(part.trim()){if(result.length>=500)throw new Error('Quantidade de trechos excede o limite');result.push(part);}};
 const flush=()=>{push(buffer);buffer='';};
 function splitLong(value:string,capacity:number):string[]{
  const pieces:string[]=[];let start=0;
  while(start<value.length){
   let end=Math.min(start+capacity,value.length);
   if(end<value.length){
    const boundary=value.slice(start,end).lastIndexOf(' ')+1;
    if(boundary>=capacity*0.55)end=start+boundary;
   }
   // Do not split a UTF-16 surrogate pair at the cut or overlap boundary.
   if(end<value.length&&/[\uD800-\uDBFF]/.test(value[end-1])&&/[\uDC00-\uDFFF]/.test(value[end]))end--;
   if(end<=start)throw new Error('Limite insuficiente para caractere Unicode');
   if(pieces.length>=500)throw new Error('Quantidade de trechos excede o limite');
   pieces.push(value.slice(start,end));
   if(end===value.length)break;
   start=Math.max(start+1,end-Math.min(overlap,Math.floor(capacity/4)));
   if(/[\uDC00-\uDFFF]/.test(value[start])&&/[\uD800-\uDBFF]/.test(value[start-1]))start++;
  }
  return pieces;
 }
 function pack(value:string){
  if(!value)return;
  if(buffer.length+value.length<=size){buffer+=value;return;}
  // Avoid an isolated heading when a body starts with a line that fits.
  // Other complete blocks still move together to the next chunk.
  const retainHeading=Boolean(buffer.trim())&&headingOnly(buffer);
  if(!retainHeading){
   flush();
   if(value.length<=size){buffer=value;return;}
  }
  for(const line of linesOf(value)){
   if(line.length>size){flush();for(const piece of splitLong(line,size))push(piece);}
   else{if(buffer.length+line.length>size)flush();buffer+=line;}
  }
 }
 for(let i=0;i<lines.length;){
  const line=lines[i];
  if(line.includes('|')&&i+1<lines.length&&tableDivider(lines[i+1])){
   const header=line+lines[i+1];let end=i+2;
   while(end<lines.length&&lines[end].trim()&&lines[end].includes('|')&&!headingOf(lines[end])&&!fenceOf(lines[end]))end++;
   const table=lines.slice(i,end).join('');
   if(table.length<=size&&(buffer.length+table.length<=size||!headingOnly(buffer))){pack(table);}
   else if(header.length+2<=size){
    // Retain the section heading with the first real table row when possible.
    // Subsequent chunks repeat only the real table header.
    const firstRow=lines[i+2]??'';
    const prefix=headingOnly(buffer)&&buffer.length+header.length+firstRow.length<=size?buffer:'';
    if(prefix)buffer='';else flush();
    let part=prefix+header;
    const capacity=size-header.length;
    for(const row of lines.slice(i+2,end)){
     if(part.length+row.length<=size){part+=row;continue;}
     if(part!==header)push(part);
     part=header;
     if(row.length<=capacity)part+=row;
     else for(const piece of splitLong(row,capacity))push(header+piece);
    }
    if(part!==header||end===i+2)push(part);
   }else pack(table);
   i=end;continue;
  }
  const opening=fenceOf(line);
  if(opening){
   let end=i+1;
   while(end<lines.length){const closes=closesFence(lines[end++],opening[1]);if(closes)break;}
   pack(lines.slice(i,end).join(''));i=end;continue;
  }
  if(headingOf(line)||!line.trim()){pack(line);i++;continue;}
  let end=i+1;
  while(end<lines.length&&lines[end].trim()&&!headingOf(lines[end])&&!fenceOf(lines[end])&&
   !(lines[end].includes('|')&&end+1<lines.length&&tableDivider(lines[end+1])))end++;
  pack(lines.slice(i,end).join(''));i=end;
 }
 flush();return result;
}
const normalizeLabel=(text:string)=>text.trim().replace(/\s+/g,' ').toLocaleLowerCase('pt-BR');
function boundedLabel(text:string,max:number){return text.trim().replace(/\s+/g,' ').slice(0,max).replace(/[\uD800-\uDBFF]$/,'');}

/** Only the embedding input is enriched. The evidence content is unchanged.
 * Prefix labels are bounded independently of the content budget. */
export function contextualEmbeddingInput(title:string,path:readonly Heading[],content:string,mode:ContextMode='full'):string{
 if(mode==='none')return content;
 const seen=new Set(linesOf(content).flatMap(line=>{const heading=headingOf(line);return heading?[normalizeLabel(heading.title)]:[];}));
 const prefix:string[]=[];
 if(mode==='title'||mode==='full'){
  const label=boundedLabel(title,200);
  if(label&&!seen.has(normalizeLabel(title))){prefix.push('Documento: '+label);seen.add(normalizeLabel(title));}
 }
 if(mode==='section'||mode==='full'){
  const missing:string[]=[];
  for(const heading of path){
   const key=normalizeLabel(heading.title);
   if(key&&!seen.has(key)){missing.push(boundedLabel(heading.title,160));seen.add(key);}
  }
  if(missing.length)prefix.push('Seção: '+missing.join(' > '));
 }
 return prefix.length?prefix.join('\n')+'\n\n'+content:content;
}

export function prepareIngestion(title:string,text:string,settings:IngestionSettings):PreparedIngestion{
 const {size,overlap,strategy}=settings;
 if(!Number.isInteger(size)||size<1||!Number.isInteger(overlap)||overlap<0||overlap>=size||
    (strategy!==LEGACY_INGESTION&&strategy!==CONTEXTUAL_INGESTION))throw new Error('Invalid ingestion settings');
 if(hasKnowledgeSecrets(title)||hasKnowledgeSecrets(text))throw new Error('Possível credencial detectada; revisão necessária');
 if(!text.trim()||text.length>450000)throw new Error('Conteúdo fora dos limites de ingestão');
 const prepared:PreparedChunk[]=[];
 if(strategy===LEGACY_INGESTION){
  for(const content of chunks(text,size,overlap))prepared.push({ordinal:prepared.length,content,sectionOrdinal:null,sectionPath:[],embeddingInput:content});
 }else{
  if(size<2)throw new Error('Invalid contextual chunk size');
  for(const section of sectionsForChunks(text)){
   for(const content of splitSection(section.text,size,overlap)){
    if(prepared.length>=500)throw new Error('Quantidade de trechos excede o limite');
    prepared.push({ordinal:prepared.length,content,sectionOrdinal:section.ordinal,sectionPath:section.path,
     embeddingInput:contextualEmbeddingInput(title,section.path,content)});
   }
  }
 }
 if(!prepared.length||prepared.length>500||prepared.some(chunk=>chunk.content.length>size))
  throw new Error('Quantidade ou tamanho de trechos excede o limite');
 // Check the complete source above and each enriched provider input below,
 // before any outbound request. Metadata never weakens the secret filter.
 if(prepared.some(chunk=>hasKnowledgeSecrets(chunk.embeddingInput)))throw new Error('Possível credencial detectada; revisão necessária');
 return {manifest:ingestionManifest(settings),chunks:prepared};
}
