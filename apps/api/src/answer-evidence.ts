import type {Source} from './retrieval.js';
import {contradictsStructuredNotation} from './structured-evidence.js';

/**
 * Only an exact, syntactically recognized network literal counts as support.
 * Searching for substrings can mistake 192.0.2.5 for 192.0.2.53, or
 * https://site.test/path for https://site.test/path/unsafe.
 * This is intentionally NOT a semantic entailment checker.
 */
const NETWORK_LITERAL=/\bhttps?:\/\/[^\s<>"']+|(?<![\w.])(?:\d{1,3}\.){3}\d{1,3}(?!\w|\.\d)/gi;
function networkLiterals(text:string):string[]{
 const found:string[]=[];
 for(const match of text.matchAll(NETWORK_LITERAL)){
   const normalized=match[0].replace(/[),;!?]+$/,'').replace(/\.$/,'').toLowerCase();
   if(normalized) found.push(normalized);
 }
 return found;
}
export function unsupportedNetworkLiterals(answer:string,sources:Pick<Source,'content'>[]):string[]{
 const supported=new Set(sources.flatMap(s=>networkLiterals(s.content)));
 return [...new Set(networkLiterals(answer))].filter(value=>!supported.has(value));
}

/** Internal list markers are presentation only when the list is explicitly
 * introduced and the numbered action is directly matched to a cited span.
 * Unmatched numbers remain subject to the original literal gate. In
 * particular, a configuration assignment followed by a sentence is not a list.
 * This does not establish entailment of the introduction or sequence. */
function withoutCitedListOrdinals(statement:string,quotes:string[]):string{
 const listed=quotes.flatMap(quote=>quote.split(/\r?\n/)).flatMap(line=>{
  const match=/^\s*(\d+[.)])\s+(.+?)\s*$/.exec(line);
  return match?[{ordinal:match[1],action:match[2].replace(/[.!?]$/,'')}]:[];
 });
 const intro=/\b(?:passos|etapas|procedimento|instruções|orientações|roteiro)\b[^:;.!?\r\n]{0,80}:\s*/iu.exec(statement);
 // Require an actual list at the introducer; never scan arbitrary field values.
 if(!intro)return statement;
 const offset=intro.index+intro[0].length;
 const tail=statement.slice(offset);
 if(!/^\d+[.)]\s+/.test(tail))return statement;
 return statement.slice(0,offset)+tail.replace(/(^|[.!?]\s+)(\d+[.)])(\s+)(?=\S)/g,(full,boundary:string,ordinal:string,space:string,index:number)=>{
  const remaining=tail.slice(index+full.length);
  const matched=listed.some(step=>step.ordinal===ordinal&&step.action.length>=4&&remaining.startsWith(step.action)&&
   !/^[\p{L}\p{N}]/u.test(remaining.slice(step.action.length)));
  return matched?boundary+space:full;
 });
}
export function unsupportedNumbers(statement:string,quotes:string[]):boolean{
 const numeric=(text:string)=>[...text.replace(/^\s*\d+[.)]\s+/,'').matchAll(/(?<![\p{L}\d])[-+]?\d+(?:[.,]\d+)*(?:\s*%)?(?![\p{L}\d]|[.,]\d)/gu)]
   .map(match=>match[0].replace(/\s+/g,''));
 const supported=new Set(quotes.flatMap(numeric));
 return numeric(withoutCitedListOrdinals(statement,quotes)).some(value=>!supported.has(value));
}


/** Recognized single-line configuration assignments must retain the exact value
 * from a cited passage, including case-sensitive passwords and hostnames. */
const configurationField=/^\s*(?:(?:[-*+]|\d+[.)])\s+)?(?:\*\*)?(senha(?: operacional)?|password|sip server|account active|sip user id|authenticate password|authenticate id|proxy server|servidor sip)(?:\*\*)?\s*[:=]\s*(?:\*\*)?(.+)$/i;
export function unsupportedConfigurationField(statement:string,quotes:string[]):boolean{
 const field=configurationField.exec(statement);
 if(!field)return contradictsStructuredNotation(statement,quotes);
 const label=field[1].toLowerCase();
 const value=field[2].trim().replace(/\*\*$/,'').replace(/^\x60|\x60$/g,'').replace(/\.$/,'');
 return !quotes.some(quote=>quote.split(/\r?\n/).some(line=>{
   const candidate=configurationField.exec(line);
   return candidate&&candidate[1].toLowerCase()===label&&candidate[2].trim().replace(/\*\*$/,'').replace(/^\x60|\x60$/g,'').replace(/\.$/,'')===value;
 }));
}
