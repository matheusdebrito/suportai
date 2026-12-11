// Frozen baseline: extracted unchanged from knowledge.ts (SA01.3).
export function chunks(text:string,size=1100,overlap=150):string[]{
 if(!Number.isInteger(size)||size<1||!Number.isInteger(overlap)||overlap<0||overlap>=size)throw new Error('Invalid chunk limits');
 const out:string[]=[];
 let heading='',buffer='';
 const flush=()=>{if(buffer.trim())out.push(buffer);buffer='';};
 const splitLongText=(value:string,capacity:number):string[]=>{
  const parts:string[]=[];let start=0;
  while(start<value.length){
   let end=Math.min(start+capacity,value.length);
   if(end<value.length){
    const window=value.slice(start,end);
    const boundary=Math.max(window.lastIndexOf('\n'),window.lastIndexOf(' '))+1;
    if(boundary>=capacity*0.55)end=start+boundary;
   }
   parts.push(value.slice(start,end));
   if(end===value.length)break;
   start=Math.max(start+1,end-Math.min(overlap,Math.floor(capacity/4)));
  }
  return parts;
 };
 const append=(block:string)=>{
  if(buffer.length+block.length<=size){buffer+=block;return;}
  flush();
  const startsWithHeading=Boolean(heading)&&block.startsWith(heading+'\n');
  const body=startsWithHeading?block.slice(heading.length+1):block;
  const prefix=heading&&heading.length<=Math.min(160,size/4)&&(startsWithHeading||!block.startsWith(heading))?heading+'\n':'';
  if(body.length+prefix.length<=size){buffer=prefix+body;return;}
  const capacity=Math.max(1,size-prefix.length);
  // Work line by line: a chunk must not start in the middle of a field,
  // checkbox, list item or table row. Only an individually oversized line is
  // split, and Markdown tables repeat their header on continuation chunks.
  const lines=body.replace(/\n$/,'').split('\n');
  const isTable=lines.length>=2&&lines[0].includes('|')&&
   /^[\s:|-]*-[\s:|-]*$/.test(lines[1])&&lines[1].includes('|');
  const tableHeader=isTable?lines[0]+'\n'+lines[1]+'\n':'';
  const pushPart=(part:string)=>{if(part.trim()&&part!==prefix)out.push(part);};
  if(isTable&&prefix.length+tableHeader.length<size){
   const rowCapacity=Math.max(1,size-prefix.length-tableHeader.length);
   let part=prefix+tableHeader;
   for(const row of lines.slice(2)){
    const rowText=row+'\n';
    if(part.length+rowText.length<=size){part+=rowText;continue;}
    if(part.length>prefix.length+tableHeader.length)pushPart(part);
    part=prefix+tableHeader;
    if(rowText.length<=rowCapacity){part+=rowText;continue;}
    for(const piece of splitLongText(row,rowCapacity)){part+=piece;pushPart(part);part=prefix+tableHeader;}
   }
   pushPart(part);
   return;
  }
  let part=prefix;
  for(const line of lines){
   const lineText=line+'\n';
   if(part.length+lineText.length<=size){part+=lineText;continue;}
   pushPart(part);
   part=prefix;
   if(prefix.length+lineText.length<=size){part+=lineText;continue;}
   for(const piece of splitLongText(line,capacity)){part+=piece;pushPart(part);part=prefix;}
  }
  pushPart(part);
 };
 // Blank-line blocks keep conditions, fields and contiguous numbered lists together when they fit.
 // CRLF is normalized before heading detection so headings remain available as context.
 for(const block of text.replace(/\r\n?/g,'\n').match(/[^\n]+(?:\n(?!\n)[^\n]+)*\n*|\n+/g)??[]){
  const title=/^(#{1,6}[^\n]*)\n/.exec(block);
  if(title){flush();heading=title[1];}
  append(block);
 }
 flush();
 return out;
}
