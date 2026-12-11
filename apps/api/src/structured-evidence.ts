/** Syntactic evidence only. A document checkbox may be an editorial task,
 * not a configuration mandate; neither this parser nor its metadata grants
 * applicability or establishes that a setting is optional. */
export type StructuredNotation=
 {kind:'field';label:string;value:string;checked?:boolean}|
 {kind:'checkbox';label:string;checked:boolean}|
 {kind:'table_row';cells:string[]};

const unframe=(value:string)=>value.trim().replace(/^\*\*(.+)\*\*$/u,'$1').replace(/^\x60([^\x60]+)\x60$/u,'$1');
export function structuredNotation(text:string):StructuredNotation|null{
 if(!text.trim()||text.length>240||/[\r\n]/.test(text))return null;
 const line=text.trim().replace(/^(?:[-*+]|\d+[.)])\s+/u,'');
 if(line.startsWith('|')&&line.endsWith('|')){
  const cells=line.slice(1,-1).split('|').map(unframe);
  if(cells.length>=2&&cells.length<=8&&cells.every(c=>c.length>0&&c.length<=160)&&
     !cells.every(c=>/^:?-+:?$/.test(c)))return {kind:'table_row',cells};
  return null;
 }
 const mark=/^\[([ xX])\]\s+/u.exec(line);
 const body=mark?line.slice(mark[0].length):line;
 // Do not interpret a flattened list as one field.
 if(/(?:^|\s)[-*+]\s+\[[ xX]\]\s/u.test(body))return null;
 const field=/^(\*\*[^*\r\n]{1,80}\*\*|[\p{L}][\p{L}\p{N} ._\/()-]{0,79})\s*:\s*(\S.{0,159})$/u.exec(body);
 if(field)return {kind:'field',label:unframe(field[1]),value:unframe(field[2]),...(mark?{checked:mark[1]!==' '}: {})};
 if(mark&&body.length<=160)return {kind:'checkbox',label:unframe(body),checked:mark[1]!==' '};
 return null;
}
const labelKey=(label:string)=>label.normalize('NFC').toLowerCase().replace(/\s+/g,' ').trim();
const sameValue=(actual:string,expected:string)=>actual===expected||
 (actual===expected+'.'&&/^[\p{L}\p{N} _-]+$/u.test(expected));

/** Only compare explicit, same-label assignments/markers. Unrecognized
 * paraphrases and semantic conditions still go through independent review. */
export function contradictsStructuredNotation(statement:string,quotes:readonly string[]):boolean{
 const actual=structuredNotation(statement);
 if(!actual||actual.kind==='table_row')return false;
 const relevant=quotes.flatMap(quote=>quote.split(/\r?\n/)).flatMap(text=>{
  const item=structuredNotation(text);
  return item&&item.kind!=='table_row'&&labelKey(item.label)===labelKey(actual.label)?[item]:[];
 });
 if(!relevant.length)return false;
 return !relevant.some(item=>{
  if(actual.checked!==undefined&&(item.checked===undefined||actual.checked!==item.checked))return false;
  if(actual.kind==='field'){
   if(item.kind!=='field')return false;
   // Longer descriptive values are prose, not reliable atomic assignments.
   // Preserve the independent entailment check for their paraphrases.
   if(item.value.split(/\s+/u).length>4)return true;
   return sameValue(actual.value,item.value);
  }
  return true;
 });
}

/** Supplement the ordinary overlapping spans with exact inline checklist
 * entries when their markers share a line. Never rewrite source text. */
export function inlineChecklistSpans(line:string):string[]{
 const marks=[...line.matchAll(/(?:^|[ \t])[-*+]\s+\[[ xX]\]\s+/gu)];
 if(marks.length<2)return [];
 return marks.slice(0,16).flatMap((mark,i)=>{
  const end=marks[i+1]?.index??line.length;
  const quote=line.slice(mark.index!,end).trim();
  return quote.length>=4&&quote.length<=220?[quote]:[];
 });
}

/** A bounded excerpt must be a complete original line or complete inline item.
 * Do not render an overlapping/truncated substring as an exact field value. */
export function completeStructuredNotation(content:string,quote:string):StructuredNotation|null{
 const notation=structuredNotation(quote);
 if(!notation)return null;
 return content.split(/\r?\n/).some(line=>line.trim()===quote||inlineChecklistSpans(line).includes(quote))?notation:null;
}
