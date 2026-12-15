import React,{useEffect,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {BrainCircuit,MessageCircle,BookOpen,ShieldCheck,Users,Send,Plus,LogOut,FileUp,Check,RotateCcw,LoaderCircle,ThumbsUp,ThumbsDown,Trash2,Menu,X,Settings} from 'lucide-react';
import './styles.css';
import {api} from './api';
import type {RequestError} from './api';
import type {Department,Draft,DraftDetail,KnowledgeListItem,Space} from './types';
import {UsersPage} from './users-page';
import {DepartmentsSettings} from './departments-settings';
import {PublishedKnowledge,MyDrafts} from './knowledge-page';
import {Modal} from './ui';
type User={id:string;email:string;role:'ADMIN'|'APPROVER'|'USER';mustChangePassword:boolean};
type Operations={
 observedAt:string;externalAiEnabled:boolean;
 ingestion:{pending:number;running:number;completed:number;failed:number;stalled:number;last_completed_at:string|null};
 knowledge:{published:number;archived:number};
 conversation:{answers_7d:number;questions_7d:number};
 feedback:{good_7d:number;bad_7d:number};
};
type Message={id?:string;role:'user'|'assistant';content:string;sources?:{documentId:string;versionId:string;versionNumber?:number;title:string;historical?:boolean;excerpts?:string[]}[];feedback_rating?:'GOOD'|'BAD'|null;feedback_comment?:string|null};
type Pending={id:string;title:string;content:string;spaceName?:string;documentId?:string;beforeContent?:string};
type TurnRequest={conversationId:string;key:string;message:string};
type TurnReply={id:string;answer:string;sources:Message['sources'];pendingActions:Pending[];idempotent?:boolean;previewRecovery?:'recovered'|'unavailable_or_unlinked'};
// getRandomValues also works on internal HTTP origins without randomUUID.
function turnKey():string{
 const bytes=crypto.getRandomValues(new Uint8Array(16));
 bytes[6]=(bytes[6]&15)|64;bytes[8]=(bytes[8]&63)|128;
 const hex=Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
 return [hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20)].join('-');
}
type SimilarArticle={id:string;title:string;kind:'ARTICLE'|'PDF'};
type DuplicatePrompt={source:'panel'|'pending';matches:SimilarArticle[];title:string;spaceId?:string;content?:string;pendingId?:string};
type DuplicateResponseError=Error&{code?:string;matches?:SimilarArticle[]};
type Conversation={id:string;title:string;updated_at:string};
type DocDetail={id:string;title:string;kind:'ARTICLE'|'PDF';space_id:string;isCurrent?:boolean;version:{id:string;content:string;version_number:number;status:string}};
type Editing={documentId:string;baseVersionId:string};
type PdfTarget={kind:'revision'|'correction';id:string;baseVersionId?:string;title:string};
type Review={version_id:string;document_id:string;title:string;space_name:string;status:string;index_status:string;content:string;base_content?:string|null;ingestion_error?:string};
type ArchivedDoc={id:string;title:string;kind:'ARTICLE'|'PDF';space_name:string;archived_at:string;current_version_id:string};
type DiffSpan={text:string;changed:boolean};
type SplitDiffRow={
 type:'equal'|'change';
 oldNo:number|null;
 newNo:number|null;
 oldSpans:DiffSpan[]|null;
 newSpans:DiffSpan[]|null;
};
function lcsPairs<T>(a:T[],b:T[],limit:number):[number,number][]{
 const m=a.length,n=b.length;
 if(!m||!n||m*n>limit)return [];
 const dp=Array.from({length:m+1},()=>new Uint32Array(n+1));
 for(let i=m-1;i>=0;i--){
  for(let j=n-1;j>=0;j--){
   dp[i][j]=a[i]===b[j]?dp[i+1][j+1]+1:Math.max(dp[i+1][j],dp[i][j+1]);
  }
 }
 const pairs:[number,number][]=[];
 let i=0,j=0;
 while(i<m&&j<n){
  if(a[i]===b[j]){pairs.push([i,j]);i++;j++;}
  else if(dp[i+1][j]>=dp[i][j+1])i++;
  else j++;
 }
 return pairs;
}
function inlineWordDiff(before:string,after:string):{oldSpans:DiffSpan[];newSpans:DiffSpan[]}{
 const a=before.match(/\S+|\s+/g)??[],b=after.match(/\S+|\s+/g)??[];
 const pairs=lcsPairs(a,b,160000);
 const oldSpans:DiffSpan[]=[],newSpans:DiffSpan[]=[];
 const push=(target:DiffSpan[],text:string,changed:boolean)=>{
  if(!text)return;
  const last=target[target.length-1];
  if(last&&last.changed===changed)last.text+=text;
  else target.push({text,changed});
 };
 if(!pairs.length&&a.length&&b.length){
  push(oldSpans,before,true);push(newSpans,after,true);
  return {oldSpans,newSpans};
 }
 let ai=0,bi=0;
 for(const [mi,mj] of pairs){
  if(ai<mi)push(oldSpans,a.slice(ai,mi).join(''),true);
  if(bi<mj)push(newSpans,b.slice(bi,mj).join(''),true);
  push(oldSpans,a[mi],false);push(newSpans,b[mj],false);
  ai=mi+1;bi=mj+1;
 }
 if(ai<a.length)push(oldSpans,a.slice(ai).join(''),true);
 if(bi<b.length)push(newSpans,b.slice(bi).join(''),true);
 return {oldSpans,newSpans};
}
function buildSplitDiff(before:string,after:string){
 const a=before.replace(/\r\n/g,'\n').split('\n'),b=after.replace(/\r\n/g,'\n').split('\n');
 const rows:SplitDiffRow[]=[];
 let prefix=0;
 while(prefix<a.length&&prefix<b.length&&a[prefix]===b[prefix]){
  rows.push({type:'equal',oldNo:prefix+1,newNo:prefix+1,oldSpans:[{text:a[prefix],changed:false}],newSpans:[{text:b[prefix],changed:false}]});
  prefix++;
 }
 let suffix=0;
 while(suffix<a.length-prefix&&suffix<b.length-prefix&&a[a.length-1-suffix]===b[b.length-1-suffix])suffix++;
 const aMid=a.slice(prefix,a.length-suffix),bMid=b.slice(prefix,b.length-suffix);
 const pairs=lcsPairs(aMid,bMid,250000);
 const pushChangeBlock=(remStart:number,remEnd:number,addStart:number,addEnd:number)=>{
  const remCount=remEnd-remStart,addCount=addEnd-addStart,count=Math.max(remCount,addCount);
  for(let k=0;k<count;k++){
   const hasOld=k<remCount,hasNew=k<addCount;
   const oldText=hasOld?aMid[remStart+k]:null,newText=hasNew?bMid[addStart+k]:null;
   if(oldText!==null&&newText!==null){
    const inline=inlineWordDiff(oldText,newText);
    rows.push({type:'change',oldNo:prefix+remStart+k+1,newNo:prefix+addStart+k+1,oldSpans:inline.oldSpans,newSpans:inline.newSpans});
   }else if(oldText!==null){
    rows.push({type:'change',oldNo:prefix+remStart+k+1,newNo:null,oldSpans:[{text:oldText,changed:false}],newSpans:null});
   }else if(newText!==null){
    rows.push({type:'change',oldNo:null,newNo:prefix+addStart+k+1,oldSpans:null,newSpans:[{text:newText,changed:false}]});
   }
  }
 };
 let ai=0,bi=0;
 for(const [mi,mj] of pairs){
  if(ai<mi||bi<mj)pushChangeBlock(ai,mi,bi,mj);
  rows.push({type:'equal',oldNo:prefix+mi+1,newNo:prefix+mj+1,oldSpans:[{text:aMid[mi],changed:false}],newSpans:[{text:bMid[mj],changed:false}]});
  ai=mi+1;bi=mj+1;
 }
 if(ai<aMid.length||bi<bMid.length)pushChangeBlock(ai,aMid.length,bi,bMid.length);
 for(let s=0;s<suffix;s++){
  const oldIdx=a.length-suffix+s,newIdx=b.length-suffix+s;
  rows.push({type:'equal',oldNo:oldIdx+1,newNo:newIdx+1,oldSpans:[{text:a[oldIdx],changed:false}],newSpans:[{text:b[newIdx],changed:false}]});
 }
 return {rows,unchanged:rows.every(r=>r.type==='equal')};
}
function renderDiffSpans(spans:DiffSpan[],kind:'old'|'new'){
 return spans.map((span,idx)=>span.changed
  ?<mark key={idx} className={kind==='old'?'diff-word-del':'diff-word-ins'}>{span.text}</mark>
  :<span key={idx}>{span.text}</span>);
}
function DiffPreview({before,after,summary,emptyText,removedLabel='Versão publicada (anterior)',addedLabel='Nova versão (proposta)'}:{before:string;after:string;summary:string;emptyText:string;removedLabel?:string;addedLabel?:string;showBase?:boolean}){
 const diff=buildSplitDiff(before,after);
 return <details className="diff-preview">
  <summary>{summary}</summary>
  {diff.unchanged?<p className="hint">{emptyText}</p>:<div className="split-diff">
   <div className="split-diff-head">
    <div>{removedLabel}</div>
    <div>{addedLabel}</div>
   </div>
   <div className="split-diff-body">
    {diff.rows.map((row,idx)=><div className="split-diff-row" key={idx}>
     <div className={'split-diff-cell '+(row.oldSpans===null?'empty':row.type==='change'?'removed diff-removed':'')}>
      <span className="diff-ln">{row.oldNo??''}</span>
      <span className="diff-sign">{row.type==='change'&&row.oldSpans!==null?'-':''}</span>
      <span className="diff-text">{row.oldSpans?renderDiffSpans(row.oldSpans,'old'):''}</span>
     </div>
     <div className={'split-diff-cell '+(row.newSpans===null?'empty':row.type==='change'?'added diff-added':'')}>
      <span className="diff-ln">{row.newNo??''}</span>
      <span className="diff-sign">{row.type==='change'&&row.newSpans!==null?'+':''}</span>
      <span className="diff-text">{row.newSpans?renderDiffSpans(row.newSpans,'new'):''}</span>
     </div>
    </div>)}
   </div>
  </div>}
 </details>;
}
function App(){
 const [user,setUser]=useState<User|null>(null);
 const [loading,setLoading]=useState(true);
 const [email,setEmail]=useState('');
 const [password,setPassword]=useState('');
 const [resetToken,setResetToken]=useState('');
 const [showReset,setShowReset]=useState(false);
 const [newPassword,setNewPassword]=useState('');
 const [tab,setTab]=useState<'chat'|'knowledge'|'reviews'|'admin'|'settings'>('chat');
 const [sidebarOpen,setSidebarOpen]=useState(false);
 const [spaces,setSpaces]=useState<Space[]>([]);

 const [messages,setMessages]=useState<Message[]>([]);
 const [feedbackEditor,setFeedbackEditor]=useState<{messageId:string;rating:'GOOD'|'BAD';comment:string}|null>(null);
 const [feedbackSaving,setFeedbackSaving]=useState<string|null>(null);
 const [conversations,setConversations]=useState<Conversation[]>([]);
 const [conversationLoading,setConversationLoading]=useState(false);
 const [conversationId,setConversationId]=useState<string|null>(null);
 const [input,setInput]=useState('');
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const [pending,setPending]=useState<Pending[]>([]);
 const [unconfirmedTurn,setUnconfirmedTurn]=useState<TurnRequest|null>(null);
 const [review,setReview]=useState<Review[]>([]);
 const [archived,setArchived]=useState<ArchivedDoc[]>([]);
 const [title,setTitle]=useState('');
 const [content,setContent]=useState('');
 const [spaceId,setSpaceId]=useState('');
 const [lastDraft,setLastDraft]=useState<string|null>(null);
 const [duplicatePrompt,setDuplicatePrompt]=useState<DuplicatePrompt|null>(null);
 const [duplicateReason,setDuplicateReason]=useState('');
 const [drafts,setDrafts]=useState<Draft[]>([]);
 const [draftView,setDraftView]=useState<DraftDetail|null>(null);
 const [draftOpen,setDraftOpen]=useState(false);
 const [selectedDoc,setSelectedDoc]=useState<DocDetail|null>(null);
 const [contentOpen,setContentOpen]=useState(false);
 const [editorOpen,setEditorOpen]=useState(false);
 const [knowledgeRefresh,setKnowledgeRefresh]=useState(0);
 const [editing,setEditing]=useState<Editing|null>(null);
 const [pdfTarget,setPdfTarget]=useState<PdfTarget|null>(null);
 const [correctionOf,setCorrectionOf]=useState<string|null>(null);
 const [editingDraft,setEditingDraft]=useState<string|null>(null);
 const [draftCanChangeSpace,setDraftCanChangeSpace]=useState(false);
 const [reviewDecision,setReviewDecision]=useState<{id:string;action:'reject'|'request-changes'}|null>(null);
 const [reviewNote,setReviewNote]=useState('');
 const [departments,setDepartments]=useState<Department[]>([]);
 const [operations,setOperations]=useState<Operations|null>(null);
 useEffect(()=>{if(!sidebarOpen)return;const close=(event:KeyboardEvent)=>{if(event.key==='Escape')setSidebarOpen(false);};window.addEventListener('keydown',close);return()=>window.removeEventListener('keydown',close);},[sidebarOpen]);
 useEffect(()=>{api<User>('/auth/me').then(setUser).catch(()=>{}).finally(()=>setLoading(false));},[]);
 useEffect(()=>{setUnconfirmedTurn(null);if(!user||user.mustChangePassword)return;void refresh().catch(failed);void refreshConversations().catch(failed);},[user]);
 async function refresh(){
  const [s,mine]=await Promise.all([api<{spaces:Space[]}>('/spaces'),api<{drafts:Draft[]}>('/knowledge/mine')]);
  setSpaces(s.spaces);setDrafts(mine.drafts);setSpaceId(prev=>prev||s.spaces.find(x=>x.can_edit)?.id||'');
  if((user?.role==='APPROVER'||user?.role==='ADMIN')){
   const [reviews,hidden]=await Promise.all([api<{reviews:Review[]}>('/knowledge/reviews'),api<{documents:ArchivedDoc[]}>('/knowledge/archived')]);
   setReview(reviews.reviews);setArchived(hidden.documents);
  }
  if(user?.role==='ADMIN'){
   const [health,departmentsResponse]=await Promise.all([
     api<Operations>('/admin/operations'),
     api<{departments:Department[]}>('/admin/departments')
   ]);
   setOperations(health);setDepartments(departmentsResponse.departments);
  }
 }
 function failed(e:unknown){setError(e instanceof Error?e.message:'Falha desconhecida');}
 function duplicateDetected(e:unknown,prompt:Omit<DuplicatePrompt,'matches'>):boolean{
   const error=e as DuplicateResponseError;
   if(error?.code!=='SIMILAR_ARTICLES'||!Array.isArray(error.matches))return false;
   setDuplicatePrompt({...prompt,matches:error.matches});setDuplicateReason('');return true;
 }
 async function continueDuplicate(e:React.FormEvent){
   e.preventDefault();if(!duplicatePrompt)return;
   setError('');
   try{
     if(duplicatePrompt.source==='panel'){
       const created=await api<{versionId:string}>('/knowledge/articles',{
         method:'POST',body:JSON.stringify({
          spaceId:duplicatePrompt.spaceId,title:duplicatePrompt.title,content:duplicatePrompt.content,
          duplicateReason:duplicateReason.trim()
         })
       });
       setTitle('');setContent('');setLastDraft(created.versionId);
       setEditing(null);setCorrectionOf(null);setEditorOpen(false);
     }else{
       const created=await api<{versionId:string}>('/knowledge/pending/'+duplicatePrompt.pendingId+'/confirm',{
         method:'POST',body:JSON.stringify({duplicateReason:duplicateReason.trim()})
       });
       setPending(items=>items.filter(x=>x.id!==duplicatePrompt.pendingId));
       setLastDraft(created.versionId);setTab('knowledge');
     }
     setDuplicatePrompt(null);setDuplicateReason('');
     await refresh();
   }catch(error){failed(error);}
 }

 async function refreshConversations(){
  const result=await api<{conversations:Conversation[]}>('/conversations');
  setConversations(result.conversations);
 }
 async function openConversation(id:string){
  if(busy||conversationLoading)return;
  setConversationLoading(true);setError('');
  try{
   const result=await api<{messages:Message[];pendingActions:Pending[]}>(`/conversations/${id}`);
   setConversationId(id);setMessages(result.messages);setPending(result.pendingActions);setFeedbackEditor(null);
   if(id!==conversationId)setUnconfirmedTurn(null);
   setInput('');setTab('chat');
  }catch(e){failed(e);}finally{setConversationLoading(false);}
 }
 async function deleteConversation(id:string){
   if(busy||conversationLoading)return;
   if(!window.confirm('Excluir definitivamente esta conversa, as avaliações e as propostas ainda não confirmadas? Artigos criados serão preservados.'))return;
   setError('');
   try{
     await api('/conversations/'+id,{method:'DELETE',body:JSON.stringify({confirm:true})});
     if(conversationId===id){
       setConversationId(null);setMessages([]);setPending([]);setFeedbackEditor(null);setUnconfirmedTurn(null);
     }
     await refreshConversations();
   }catch(e){failed(e);}
 }
 function newConversation(){
  if(busy||conversationLoading)return;
  setConversationId(null);setMessages([]);setPending([]);setFeedbackEditor(null);setUnconfirmedTurn(null);setInput('');setError('');setTab('chat');
 }
 async function viewDraft(versionId:string){
  setError('');
  try{setDraftView(await api<DraftDetail>(`/knowledge/drafts/${versionId}`));setDraftOpen(true);}
  catch(e){failed(e);}
 }
 function startEditing(source?:DocDetail){
  const doc=source??selectedDoc;
  if(!doc||doc.kind!=='ARTICLE'||doc.isCurrent===false)return;
  if(!spaces.some(s=>s.id===doc.space_id&&s.can_edit))return;
  setPdfTarget(null);setCorrectionOf(null);setEditingDraft(null);setDraftCanChangeSpace(false);
  setEditing({documentId:doc.id,baseVersionId:doc.version.id});
  setTitle(doc.title);setContent(doc.version.content);setSpaceId(doc.space_id);
  setLastDraft(null);setContentOpen(false);setEditorOpen(true);
 }
 function startPdfRevision(source?:DocDetail){
   const doc=source??selectedDoc;
   if(!doc||doc.kind!=='PDF'||doc.isCurrent===false
     ||!spaces.some(s=>s.id===doc.space_id&&s.can_edit))return;
   setEditing(null);setCorrectionOf(null);setEditingDraft(null);setDraftCanChangeSpace(false);setLastDraft(null);
   setSpaceId(doc.space_id);
   setPdfTarget({kind:'revision',id:doc.id,baseVersionId:doc.version.id,title:doc.title});
   setContentOpen(false);setEditorOpen(true);
 }
 function startPdfCorrection(draft:Draft){
   if(draft.kind!=='PDF'||draft.status!=='CHANGES_REQUESTED')return;
   setEditing(null);setCorrectionOf(null);setEditingDraft(null);setDraftCanChangeSpace(false);setLastDraft(null);
   setPdfTarget({kind:'correction',id:draft.version_id,title:draft.title});
   setDraftOpen(false);setEditorOpen(true);
 }
 async function startCorrection(versionId:string){
   setError('');
   try{
     const original=await api<DraftDetail>('/knowledge/drafts/'+versionId);
     if(original.status!=='CHANGES_REQUESTED'||original.kind!=='ARTICLE')throw new Error('Este artigo não está disponível para correção');
     setPdfTarget(null);setEditing(null);setEditingDraft(null);setDraftCanChangeSpace(false);setCorrectionOf(original.version_id);
     setTitle(original.title);setContent(original.content);setSpaceId(original.space_id);
     setTab('knowledge');setLastDraft(null);setDraftOpen(false);setEditorOpen(true);
   }catch(e){failed(e);}
 }
 async function startDraftEdit(versionId:string){
   setError('');
   try{
     const draft=await api<DraftDetail>(`/knowledge/drafts/${versionId}`);
     if(draft.status!=='DRAFT'||draft.kind!=='ARTICLE')throw new Error('Este rascunho não está disponível para edição');
     setPdfTarget(null);setEditing(null);setCorrectionOf(null);setEditingDraft(draft.version_id);
     setDraftCanChangeSpace(!draft.base_version_id&&!draft.has_published);
     setTitle(draft.title);setContent(draft.content);setSpaceId(draft.space_id);
     setDuplicatePrompt(null);setDuplicateReason('');setLastDraft(null);setDraftOpen(false);setEditorOpen(true);
   }catch(e){failed(e);}
 }
 async function deleteDraft(draft:Draft){
   if(!window.confirm(`Excluir o rascunho "${draft.title}"? Esta ação não pode ser desfeita.`))return;
   setError('');
   try{
     await api(`/knowledge/drafts/${draft.version_id}`,{method:'DELETE'});
     if(lastDraft===draft.version_id)setLastDraft(null);
     if(draftView?.version_id===draft.version_id){setDraftOpen(false);setDraftView(null);}
     await refresh();
   }catch(e){failed(e);}
 }
 function openEditor(){
  setEditing(null);setCorrectionOf(null);setEditingDraft(null);setDraftCanChangeSpace(false);setPdfTarget(null);setTitle('');setContent('');
  setSpaceId(prev=>editable.some(space=>space.id===prev)?prev:editable[0]?.id||'');
  setLastDraft(null);setDuplicatePrompt(null);setDuplicateReason('');setError('');setEditorOpen(true);
 }
 async function editPublished(document:KnowledgeListItem){
  try{
   const doc=await api<DocDetail>(`/knowledge/documents/${document.id}`);
   setSelectedDoc(doc);startEditing(doc);
  }catch(e){failed(e);}
 }
 async function pdfPublished(document:KnowledgeListItem){
  try{
   const doc=await api<DocDetail>(`/knowledge/documents/${document.id}`);
   setSelectedDoc(doc);startPdfRevision(doc);
  }catch(e){failed(e);}
 }
 function cancelEditing(){setEditing(null);setCorrectionOf(null);setEditingDraft(null);setDraftCanChangeSpace(false);setPdfTarget(null);setTitle('');setContent('');setLastDraft(null);setEditorOpen(false);setDuplicatePrompt(null);setDuplicateReason('');setError('');}

 async function login(e:React.FormEvent){e.preventDefault();setError('');try{const r=await api<{user:User}>('/auth/login',{method:'POST',body:JSON.stringify({email,password})});setPassword('');setUser(r.user);}catch(e){failed(e);}}
 async function changePassword(e:React.FormEvent){e.preventDefault();setError('');try{await api('/auth/change-password',{method:'POST',body:JSON.stringify({resetToken,newPassword})});const u=await api<User>('/auth/me');setUser(u);setResetToken('');setNewPassword('');setShowReset(false);}catch(e){failed(e);}}
 async function logout(){try{await api('/auth/logout',{method:'POST'});window.location.reload();}catch(error){failed(error);}}
 async function reconcileConversation(id:string){
   const result=await api<{messages:Message[];pendingActions:Pending[]}>(`/conversations/${id}`);
   if(!Array.isArray(result.messages)||!Array.isArray(result.pendingActions))throw Error('Histórico indisponível');
   setMessages(result.messages);setPending(result.pendingActions);
 }
 async function deliverTurn(turn:TurnRequest,recovering=false){
   try{
     const answer=await api<TurnReply>(`/conversations/${turn.conversationId}/messages`,{method:'POST',
       headers:{'Idempotency-Key':turn.key},body:JSON.stringify({message:turn.message})});
     if(typeof answer.id!=='string'||typeof answer.answer!=='string'||!Array.isArray(answer.pendingActions))throw Error('Resposta inválida do servidor');
     if(recovering||answer.idempotent){
       // Never append a replay or merge unrelated previews. Re-read the
       // authoritative history after a possibly committed earlier request.
       await reconcileConversation(turn.conversationId);
     }else{
       setMessages(m=>[...m,{id:answer.id,role:'assistant',content:answer.answer,sources:answer.sources}]);
       setPending(m=>[...new Map([...m,...answer.pendingActions].map(p=>[p.id,p])).values()]);
     }
     setUnconfirmedTurn(null);
   }catch(error){
     const e=error as RequestError;
     const retryable=e.status===undefined||e.status>=500||(e.status===409&&!!e.retryAfter);
     setUnconfirmedTurn(retryable?turn:null);
     // The POST may have committed even though delivery failed. Consult the
     // same conversation and do not silently send a new operation/key.
     try{await reconcileConversation(turn.conversationId);}
     catch{setPending([]);}
     if(retryable)setError('Não foi possível confirmar o envio. Recupere o envio com a mesma chave ou consulte o histórico antes de iniciar outra mensagem.');
     else failed(error);
   }
   // Sidebar refresh is independent of the outcome of a submitted turn.
   // Never replace its recovery/permission message with a secondary error.
   try{await refreshConversations();}catch{/* The user can refresh the list explicitly. */}
 }
 async function send(e:React.FormEvent){
  e.preventDefault();if(!input.trim()||busy||conversationLoading||unconfirmedTurn)return;setBusy(true);setError('');
  const text=input;setInput('');
  try{
   let id=conversationId;
   if(!id){const created=await api<{id:string}>('/conversations',{method:'POST'});id=created.id;setConversationId(id);}
   const turn={conversationId:id,key:turnKey(),message:text};
   setMessages(m=>[...m,{role:'user',content:text}]);
   await deliverTurn(turn);
  }catch(e){setInput(text);failed(e);}finally{setBusy(false);}
 }
 async function recoverTurn(){
   if(!unconfirmedTurn||busy||conversationLoading||unconfirmedTurn.conversationId!==conversationId)return;
   setBusy(true);setError('');
   try{await deliverTurn(unconfirmedTurn,true);}finally{setBusy(false);}
 }
 async function rateMessage(messageId:string,rating:'GOOD'|'BAD',comment?:string){
   if(feedbackSaving)return;
   setFeedbackSaving(messageId);setError('');
   try{
     const saved=await api<{ok:true;rating:'GOOD'|'BAD';comment:string|null}>('/feedback',{
       method:'POST',body:JSON.stringify({messageId,rating,comment:comment??null})
     });
     setMessages(current=>current.map(m=>m.id===messageId?{
       ...m,feedback_rating:saved.rating,feedback_comment:saved.comment
     }:m));
     setFeedbackEditor(null);
   }catch(e){failed(e);}finally{setFeedbackSaving(null);}
 }
 async function confirmPending(id:string){setError('');try{
   const r=await api<{versionId:string}>('/knowledge/pending/'+id+'/confirm',{method:'POST'});
   setPending(p=>p.filter(x=>x.id!==id));setLastDraft(r.versionId);
   setTab('knowledge');await refresh();
 }catch(error){
   const pendingAction=pending.find(p=>p.id===id);
   if(!duplicateDetected(error,{source:'pending',pendingId:id,title:pendingAction?.title||'Proposta de artigo'}))failed(error);
 }}
 async function saveArticle(e:React.FormEvent){e.preventDefault();setError('');try{
   const r=editingDraft
     ? await api<{versionId:string}>('/knowledge/drafts/'+editingDraft,{method:'PATCH',body:JSON.stringify(draftCanChangeSpace?{content,spaceId}:{content})})
     : correctionOf
       ? await api<{versionId:string}>('/knowledge/versions/'+correctionOf+'/correct',{method:'POST',body:JSON.stringify({content})})
       : editing
         ? await api<{versionId:string}>('/knowledge/documents/'+editing.documentId+'/versions',{method:'POST',body:JSON.stringify({content,baseVersionId:editing.baseVersionId})})
         : await api<{versionId:string}>('/knowledge/articles',{method:'POST',body:JSON.stringify({spaceId,title,content})});
   setLastDraft(r.versionId);setEditing(null);setCorrectionOf(null);setEditingDraft(null);setDraftCanChangeSpace(false);setTitle('');setContent('');
   setEditorOpen(false);setDuplicatePrompt(null);setDuplicateReason('');await refresh();
 }catch(error){
   if(!editing&&!correctionOf&&!editingDraft&&duplicateDetected(error,{source:'panel',spaceId,title,content}))return;
   failed(error);
 }}
 async function uploadPdf(e:React.ChangeEvent<HTMLInputElement>){
   const file=e.target.files?.[0];if(!file)return;setError('');
   try{
     const form=new FormData();
     if(pdfTarget?.kind==='revision')form.append('baseVersionId',pdfTarget.baseVersionId||'');
     else if(!pdfTarget)form.append('spaceId',spaceId);
     form.append('file',file);
     const url=!pdfTarget?'/knowledge/pdfs':pdfTarget.kind==='revision'
       ? '/knowledge/documents/'+pdfTarget.id+'/pdf-versions'
       : '/knowledge/versions/'+pdfTarget.id+'/correct-pdf';
     const result=await api<{versionId:string}>(url,{method:'POST',body:form});
     setPdfTarget(null);setLastDraft(result.versionId);setEditorOpen(false);
     await refresh();
   }catch(err){failed(err);}finally{e.target.value='';}
 }
 async function retryVersion(id:string){setError('');try{await api(`/knowledge/versions/${id}/retry`,{method:'POST'});await refresh();}catch(e){failed(e);}}
 async function submitVersion(id:string){setError('');try{await api(`/knowledge/versions/${id}/submit-review`,{method:'POST'});setLastDraft(null);await refresh();}catch(e){failed(e);}}
 async function publishVersion(id:string){setError('');try{
   await api('/knowledge/versions/'+id+'/publish',{method:'POST',body:JSON.stringify({confirm:true})});
   await refresh();
 }catch(e){failed(e);}}
 async function sendReviewDecision(e:React.FormEvent){e.preventDefault();if(!reviewDecision)return;
   setError('');
   try{
     await api('/knowledge/versions/'+reviewDecision.id+'/'+reviewDecision.action,{
       method:'POST',body:JSON.stringify({note:reviewNote.trim()})
     });
     setReviewDecision(null);setReviewNote('');
     await refresh();
   }catch(e){failed(e);}
 }
 async function archiveDoc(id:string){
   if(!window.confirm('Arquivar este documento? Ele deixará de aparecer no cérebro e nas buscas oficiais.'))return;
   setError('');
   try{await api('/knowledge/documents/'+id+'/archive',{method:'POST',body:JSON.stringify({confirm:true})});setSelectedDoc(null);setContentOpen(false);setKnowledgeRefresh(value=>value+1);await refresh();}
   catch(e){failed(e);}
 }
 async function restoreDoc(id:string){
   if(!window.confirm('Restaurar a versão aprovada deste documento ao cérebro?'))return;
   setError('');
   try{await api('/knowledge/documents/'+id+'/restore',{method:'POST',body:JSON.stringify({confirm:true})});await refresh();}
   catch(e){failed(e);}
 }
 async function openDoc(id:string){try{setSelectedDoc(await api(`/knowledge/documents/${id}`));setContentOpen(true);setTab('knowledge');}catch(e){failed(e);}}
 async function openSource(documentId:string,versionId:string){try{
  setSelectedDoc(await api(`/knowledge/documents/${documentId}/versions/${versionId}`));
  setContentOpen(true);setTab('knowledge');
 }catch(e){failed(e);}}
 if(loading)return <div className="center"><LoaderCircle className="spin"/> Carregando...</div>;
 if(!user)return <main className="login-page"><div className="login-card"><div className="logo"><BrainCircuit/> SuportAI</div><h1>Seu conhecimento, mais acessível.</h1><p>Assistente inteligente para o dia a dia da TI.</p>{showReset?<form onSubmit={changePassword}><label>Código temporário<input value={resetToken} onChange={e=>setResetToken(e.target.value)} required/></label><label>Nova senha (12+ caracteres)<input type="password" minLength={12} value={newPassword} onChange={e=>setNewPassword(e.target.value)} required/></label><button>Ativar minha conta / trocar senha</button></form>:<form onSubmit={login}><label>E-mail<input type="email" required value={email} onChange={e=>setEmail(e.target.value)}/></label><label>Senha<input type="password" required value={password} onChange={e=>setPassword(e.target.value)}/></label><button>Entrar</button></form>}<button className="secondary" style={{width:'100%',marginTop:12}} onClick={()=>{setShowReset(!showReset);setError('');}}>{showReset?'Voltar ao login':'Tenho um código temporário'}</button><p className="hint">Contas são criadas pelo administrador.</p>{error&&<p className="error" role="alert">{error}</p>}</div></main>;
 if(user.mustChangePassword)return <main className="login-page"><div className="login-card"><h2>Troca de senha obrigatória</h2><p>Utilize o código temporário fornecido pelo administrador.</p><form onSubmit={changePassword}><label>Código temporário<input value={resetToken} onChange={e=>setResetToken(e.target.value)} required/></label><label>Nova senha (12+ caracteres)<input type="password" minLength={12} value={newPassword} onChange={e=>setNewPassword(e.target.value)} required/></label><button>Alterar senha</button></form>{error&&<p className="error">{error}</p>}</div></main>;
 const editable=spaces.filter(x=>x.can_edit);
 const editorTitle=pdfTarget?'Enviar versão de PDF':editingDraft?'Editar rascunho':correctionOf?'Corrigir proposta':editing?'Propor atualização':'Novo conhecimento';
 const editorHint=pdfTarget?'O novo arquivo será processado como rascunho. O PDF publicado continuará disponível até a aprovação.':
  editingDraft?'Edite o texto do rascunho. Após salvar, o conteúdo será reprocessado antes do envio para revisão.':
  correctionOf?'A correção será uma nova versão em rascunho.':
  editing?'A revisão só substituirá o artigo publicado após aprovação.':
  'Crie um artigo ou importe um PDF. O conteúdo só ficará público após revisão.';
 const spaceName=(id:string)=>spaces.find(space=>space.id===id)?.name??'';
 return <div className={"app "+(tab==='chat'?'chat-page':'')}><button type="button" aria-label="Fechar menu" className={"sidebar-backdrop "+(sidebarOpen?'open':'')} onClick={()=>setSidebarOpen(false)}/><aside id="app-sidebar" className={"sidebar "+(sidebarOpen?'open':'')}><div className="sidebar-brand"><div className="logo"><BrainCircuit/> SuportAI</div><button type="button" className="sidebar-close" aria-label="Fechar navegação" onClick={()=>setSidebarOpen(false)}><X size={20}/></button></div><button className="new-chat" disabled={busy||conversationLoading} onClick={()=>{newConversation();setSidebarOpen(false);}}><Plus size={18}/> Nova conversa</button><nav aria-label="Navegação principal">
  <button className={tab==='chat'?'active':''} onClick={()=>{setTab('chat');setSidebarOpen(false);}}><MessageCircle size={18}/> Assistente</button>
  <button className={tab==='knowledge'?'active':''} onClick={()=>{setTab('knowledge');setSidebarOpen(false);}}><BookOpen size={18}/> Conhecimento</button>
  {(user.role==='APPROVER'||user.role==='ADMIN')&&<button className={tab==='reviews'?'active':''} onClick={()=>{setTab('reviews');setSidebarOpen(false);void refresh().catch(failed);}}><ShieldCheck size={18}/> Revisão</button>}
  {user.role==='ADMIN'&&<button className={tab==='admin'?'active':''} onClick={()=>{setTab('admin');setSidebarOpen(false);}}><Users size={18}/> Usuários</button>}
  {user.role==='ADMIN'&&<button className={tab==='settings'?'active':''} onClick={()=>{setTab('settings');setSidebarOpen(false);}}><Settings size={18}/> Configurações</button>}</nav><aside className="conversations-panel"><div className="conversations-heading"><strong>Conversas</strong><button className="secondary" disabled={busy||conversationLoading} onClick={()=>void refreshConversations().catch(failed)} aria-label="Atualizar conversas"><RotateCcw size={15}/></button></div>{conversations.length===0?<p className="hint">Suas conversas aparecem aqui depois da primeira mensagem.</p>:conversations.map(c=><div className="conversation-row" key={c.id}><button disabled={busy||conversationLoading} className={'conversation-item '+(conversationId===c.id?'selected':'')} onClick={()=>{setSidebarOpen(false);void openConversation(c.id);}}><span>{c.title}</span><small>{new Date(c.updated_at).toLocaleDateString('pt-BR',{day:'2-digit',month:'short'})}</small></button><button type="button" className="conversation-remove" disabled={busy||conversationLoading} aria-label={'Excluir conversa '+c.title} title="Excluir conversa" onClick={()=>void deleteConversation(c.id)}><Trash2 size={15}/></button></div>)}</aside><div className="sidebar-footer"><div className="identity">{user.email}<small>{user.role==='ADMIN'?'Administrador':user.role==='APPROVER'?'Aprovador de conhecimento':'Colaborador'}</small></div><button onClick={logout}><LogOut size={17}/> Sair</button></div></aside>
 <main className="main"><header><button type="button" className="mobile-menu-btn" aria-label="Abrir menu" aria-expanded={sidebarOpen} aria-controls="app-sidebar" onClick={()=>setSidebarOpen(true)}><Menu size={22}/></button><div><strong>{tab==='chat'?'Assistente':tab==='knowledge'?'Base de conhecimento':tab==='reviews'?'Central de revisão':tab==='admin'?'Gerenciar usuários':'Configurações'}</strong><p>{tab==='chat'?'Pergunte, investigue e registre soluções com segurança.':'Conhecimento revisado, rastreável e acessível.'}</p></div></header>
 {error&&!editorOpen&&!contentOpen&&!draftOpen&&<div className="error" role="alert">{error}<button className="ghost" onClick={()=>setError('')}>Fechar</button></div>}
 {tab==='chat'&&<div className="chat-layout"><section className="chat"><div className="chat-history">{conversationLoading&&<p className="hint"><LoaderCircle className="spin" size={16}/> Abrindo conversa...</p>}{messages.length===0&&<div className="empty"><BrainCircuit size={40}/><h2>Como posso ajudar?</h2><p>Consulte procedimentos, investigue problemas ou peça para preparar um artigo no cérebro.</p><div className="suggestions">{['Como consultar procedimentos de rede?','Como registrar um procedimento novo?','O que fazer quando um servidor não responde?'].map(x=><button key={x} onClick={()=>setInput(x)}>{x}</button>)}</div></div>}
  {messages.map((m,i)=><div className={'bubble '+m.role} key={m.id||i}><div className="bubble-role">{m.role==='user'?'Você':'SuportAI'}</div><div className="formatted">{m.content}</div>{Boolean(m.sources?.length)&&<div className="sources"><strong>Fontes consultadas</strong>{m.sources!.map((s,j)=><button key={j} onClick={()=>openSource(s.documentId,s.versionId)} title={s.excerpts?.join('\n')}>{s.excerpts?.length?`[${j+1}] `:''}{s.title} · versão {s.versionNumber??s.versionId.slice(0,8)}{s.historical?' · histórica':''}</button>)}</div>}
 {m.role==='assistant'&&m.id&&<div className="feedback-area">
  <div className="feedback-controls"><span className="hint">Esta resposta ajudou?</span>
   <button type="button" aria-label="Resposta útil" title="Resposta útil" aria-pressed={m.feedback_rating==='GOOD'} disabled={feedbackSaving===m.id} className={m.feedback_rating==='GOOD'?'feedback-selected':''} onClick={()=>void rateMessage(m.id!,'GOOD')}><ThumbsUp size={16}/></button>
   <button type="button" aria-label="Resposta não útil" title="Resposta não útil" aria-pressed={m.feedback_rating==='BAD'} disabled={feedbackSaving===m.id} className={m.feedback_rating==='BAD'?'feedback-selected':''} onClick={()=>void rateMessage(m.id!,'BAD')}><ThumbsDown size={16}/></button>
   {m.feedback_rating&&<button type="button" className="feedback-comment-action" onClick={()=>setFeedbackEditor({messageId:m.id!,rating:m.feedback_rating!,comment:m.feedback_comment||''})}>{m.feedback_comment?'Editar comentário':'Adicionar comentário'}</button>}
  </div>
  {feedbackEditor?.messageId===m.id&&<form className="feedback-editor" onSubmit={e=>{e.preventDefault();void rateMessage(m.id!,feedbackEditor.rating,feedbackEditor.comment);}}>
   <label>Conte por que esta resposta foi útil ou não
    <textarea rows={3} maxLength={1000} value={feedbackEditor.comment} onChange={e=>setFeedbackEditor(old=>old?{...old,comment:e.target.value}:old)} placeholder="Comentário opcional, sem senhas ou tokens"/>
   </label>
   <div className="actions"><button type="submit" disabled={feedbackSaving===m.id}>Salvar avaliação</button><button className="secondary" type="button" onClick={()=>setFeedbackEditor(null)}>Cancelar</button></div>
  </form>}
 </div>}
 </div>)}
  {busy&&<p className="hint"><LoaderCircle className="spin" size={16}/> Consultando conhecimento...</p>}
  {unconfirmedTurn?.conversationId===conversationId&&<div className="pending"><p>O envio anterior ainda precisa ser confirmado. Recuperar não cria uma nova solicitação.</p><button type="button" disabled={busy||conversationLoading} onClick={()=>void recoverTurn()}><RotateCcw size={16}/> Recuperar envio</button></div>}
  {pending.map(p=><div className="pending" key={p.id}><strong>Prévia: {p.title}</strong><small>Destino: {p.spaceName||'Espaço autorizado'}</small>{p.documentId?<><p>Atualização de artigo existente — a versão publicada permanecerá intacta até a aprovação.</p><DiffPreview before={p.beforeContent||''} after={p.content} summary="Ver diferenças entre o artigo publicado e a proposta" emptyText="O conteúdo proposto não apresenta diferenças." removedLabel="Anterior" addedLabel="Proposto" showBase/><button className="secondary" type="button" onClick={()=>void openDoc(p.documentId!)}>Abrir artigo publicado</button></>:<p>{p.content.slice(0,900)}</p>}<button onClick={()=>confirmPending(p.id)}><Check size={16}/> {p.documentId?'Confirmar proposta de atualização':'Confirmar criação de rascunho'}</button></div>)}
  </div><form className="composer" onSubmit={send}><textarea placeholder="Digite sua pergunta..." value={input} onChange={e=>setInput(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();void send(e as unknown as React.FormEvent);}}}/><button disabled={busy||conversationLoading||!!unconfirmedTurn||!input.trim()} aria-label="Enviar mensagem"><Send size={19}/></button></form></section></div>}
 {tab==='knowledge'&&<div className="knowledge-page">
  <PublishedKnowledge
   spaces={spaces}
   refreshKey={knowledgeRefresh}
   onCreate={openEditor}
   onView={document=>{void openDoc(document.id);}}
   onEdit={document=>{void editPublished(document);}}
   onPdfRevision={document=>{void pdfPublished(document);}}
   onArchive={document=>{void archiveDoc(document.id);}}
   onError={failed}/>
  <MyDrafts
   drafts={drafts}
   lastDraft={lastDraft}
   onClearNotice={()=>setLastDraft(null)}
   onRefresh={()=>{void refresh().catch(failed);}}
   onView={draft=>{void viewDraft(draft.version_id);}}
   onEdit={draft=>{void startDraftEdit(draft.version_id);}}
   onDelete={draft=>{void deleteDraft(draft);}}
   onSubmit={versionId=>{void submitVersion(versionId);}}
   onCorrect={versionId=>{void startCorrection(versionId);}}
   onCorrectPdf={draft=>startPdfCorrection(draft)}
   onRetry={versionId=>{void retryVersion(versionId);}}/>
  <Modal open={contentOpen&&selectedDoc!==null} onOpenChange={open=>{if(!open)setContentOpen(false);}}
   title="Conteúdo do conhecimento"
   description={selectedDoc?spaceName(selectedDoc.space_id)+' · '+(selectedDoc.kind==='PDF'?'PDF':'Artigo'):undefined} wide>
   {error&&<div className="error" role="alert">{error}</div>}
   {selectedDoc&&<article className="document">
    <h3>{selectedDoc.title}</h3>
    <small>Versão {selectedDoc.version.version_number}</small>
    <div className="formatted">{selectedDoc.version.content}</div>
    <div className="actions">
     {selectedDoc.kind==='ARTICLE'&&selectedDoc.isCurrent!==false&&spaces.some(s=>s.id===selectedDoc.space_id&&s.can_edit)&&
      <button className="secondary" onClick={()=>startEditing(selectedDoc)}>Criar revisão deste artigo</button>}
     {selectedDoc.kind==='PDF'&&selectedDoc.isCurrent!==false&&spaces.some(s=>s.id===selectedDoc.space_id&&s.can_edit)&&
      <button className="secondary" onClick={()=>startPdfRevision(selectedDoc)}>Enviar nova versão deste PDF</button>}
     {selectedDoc.isCurrent!==false&&spaces.some(s=>s.id===selectedDoc.space_id&&s.can_approve)&&
      <button className="danger" onClick={()=>void archiveDoc(selectedDoc.id)}>Arquivar documento</button>}
    </div>
   </article>}
  </Modal>
  <Modal open={draftOpen&&draftView!==null} onOpenChange={open=>{if(!open)setDraftOpen(false);}}
   title={draftView?.title??'Rascunho'}
   description={draftView?`v${draftView.version_number} · ${draftView.status}`:undefined} wide>
   {draftView&&<article className="document">
    <div className="formatted">{draftView.content||'Aguardando extração do PDF.'}</div>
    {draftView.status!=='IN_REVIEW'&&<div className="actions">
     {draftView.status==='DRAFT'&&draftView.kind==='ARTICLE'&&
      <button type="button" className="secondary" onClick={()=>void startDraftEdit(draftView.version_id)}>Editar rascunho</button>}
     <button type="button" className="danger" onClick={()=>void deleteDraft(draftView)}>Excluir rascunho</button>
    </div>}
   </article>}
  </Modal>
  <Modal open={editorOpen} onOpenChange={open=>{if(!open)cancelEditing();}} title={editorTitle} description={editorHint} wide>
   {editable.length===0?<p>Você não possui permissão de edição.</p>:<>
    {error&&!contentOpen&&<div className="error" role="alert">{error}</div>}
    <label>Espaço<select value={spaceId} disabled={Boolean(editing||correctionOf||pdfTarget||(editingDraft&&!draftCanChangeSpace))} onChange={e=>setSpaceId(e.target.value)}>{editable.map(s=><option value={s.id} key={s.id}>{s.name}</option>)}</select></label>
    {!pdfTarget&&<form onSubmit={saveArticle}><label>Título<input required minLength={3} value={title} readOnly={Boolean(editing||correctionOf||editingDraft)} onChange={e=>setTitle(e.target.value)}/></label><label>Procedimento<textarea required minLength={20} value={content} onChange={e=>setContent(e.target.value)} rows={editingDraft?12:7}/></label><div className="ui-modal-footer"><button type="button" className="secondary" onClick={cancelEditing}>Cancelar</button><button type="submit"><Plus size={17}/> {editingDraft?'Salvar rascunho':correctionOf?'Salvar correção em novo rascunho':editing?'Salvar proposta de revisão':'Criar rascunho'}</button></div></form>}
    {editing&&<DiffPreview before={selectedDoc?.version.content||''} after={content} summary="Comparar alterações com a versão publicada" emptyText="Nenhuma mudança detectada." showBase/>}
    {!editing&&!correctionOf&&!editingDraft&&<><label className="upload"><FileUp size={19}/> {pdfTarget?`Selecionar arquivo corrigido: ${pdfTarget.title}`:'Enviar PDF'}<input type="file" accept="application/pdf,.pdf" onChange={uploadPdf}/></label>{pdfTarget&&<button type="button" className="secondary" onClick={()=>setPdfTarget(null)}>Cancelar envio</button>}</>}
    {duplicatePrompt&&<section className="panel duplicate-panel" aria-label="Possíveis artigos duplicados">
     <h3>Encontramos artigos semelhantes a “{duplicatePrompt.title}”</h3>
     <p className="hint">Evite criar um procedimento duplicado. Você pode abrir o conteúdo existente e propor uma atualização, ou justificar a criação de um artigo diferente.</p>
     <div className="duplicates-list">{duplicatePrompt.matches.map(match=><div key={match.id} className="duplicate-item"><span><BookOpen size={16}/>{match.title}</span><button type="button" className="secondary" onClick={()=>{void openDoc(match.id);setDuplicatePrompt(null);}}>Abrir artigo</button></div>)}</div>
     <form onSubmit={continueDuplicate}>
      <label>Por que é necessário criar outro artigo?
       <textarea required minLength={15} maxLength={500} rows={2} value={duplicateReason}
        onChange={e=>setDuplicateReason(e.target.value)} placeholder="Explique a diferença do novo procedimento..."/>
      </label>
      <div className="actions"><button>Criar novo artigo com justificativa</button>
       <button type="button" className="secondary" onClick={()=>{setDuplicatePrompt(null);setDuplicateReason('');}}>Cancelar</button>
      </div>
     </form>
    </section>}
   </>}
  </Modal>
 </div>}
 {tab==='reviews'&&<section className="panel"><h2>Conteúdos em revisão</h2>{review.length===0?<p className="hint">Nenhum conteúdo pendente.</p>:review.map(r=><div className="review" key={r.version_id}>
  <h3>{r.title}</h3><small>{r.space_name} · {r.status} · Indexação: {r.index_status}</small>
  {r.ingestion_error&&<p className="error">{r.ingestion_error}</p>}
  <div className="formatted">{r.content.slice(0,4000)}</div>
  {r.base_content!=null&&<DiffPreview before={r.base_content||''} after={r.content} summary="O que mudou em relação à versão publicada?" emptyText="Nenhuma mudança de texto detectada." showBase/>}
  <div className="actions">
   <button disabled={r.status!=='IN_REVIEW'||r.index_status!=='READY'} onClick={()=>void publishVersion(r.version_id)}><Check size={16}/> Publicar</button>
   <button className="secondary" onClick={()=>{setReviewDecision({id:r.version_id,action:'request-changes'});setReviewNote('');}}>Solicitar ajustes</button>
   <button className="danger" onClick={()=>{setReviewDecision({id:r.version_id,action:'reject'});setReviewNote('');}}>Rejeitar</button>
  </div>
  {reviewDecision?.id===r.version_id&&<form className="review-decision-form" onSubmit={sendReviewDecision}>
   <label>{reviewDecision.action==='request-changes'?'O que precisa ser corrigido?':'Motivo da rejeição'}
    <textarea required minLength={10} maxLength={2000} rows={3} value={reviewNote} onChange={e=>setReviewNote(e.target.value)} placeholder="Escreva um parecer claro para o autor..."/>
   </label>
   <div className="actions"><button>{reviewDecision.action==='reject'?'Confirmar rejeição':'Enviar pedido de ajustes'}</button><button className="secondary" type="button" onClick={()=>{setReviewDecision(null);setReviewNote('');}}>Cancelar</button></div>
  </form>}
 </div>)}<div className="drafts-header"><h2>Documentos arquivados</h2><button className="secondary" onClick={()=>void refresh().catch(failed)}><RotateCcw size={14}/> Atualizar</button></div>
 {archived.length===0?<p className="hint">Nenhum documento arquivado em seus espaços de aprovação.</p>:archived.map(item=><div className="draft-item" key={item.id}>
  <strong>{item.title}</strong><small>{item.space_name} · {item.kind} · Arquivado em {new Date(item.archived_at).toLocaleDateString('pt-BR')}</small>
  <button className="secondary" onClick={()=>void restoreDoc(item.id)}>Restaurar versão publicada</button>
 </div>)}
 </section>}
 {tab==='admin'&&user.role==='ADMIN'&&<UsersPage departments={departments} currentUserId={user.id} onError={failed} onSessionEnded={message=>{setUser(null);setError(message);}}/>}
 {tab==='settings'&&user.role==='ADMIN'&&<div className="columns"><DepartmentsSettings departments={departments} onChanged={setDepartments} onError={failed}/><section className="panel"><div className="drafts-header"><h2>Operação do SuportAI</h2><button className="secondary" onClick={()=>void refresh().catch(failed)}><RotateCcw size={14}/> Atualizar</button></div>
 {operations?<><div className="ops-grid">
  <div><strong>{operations.knowledge.published}</strong><small>Documentos publicados</small></div>
  <div><strong>{operations.knowledge.archived}</strong><small>Arquivados</small></div>
  <div><strong>{operations.ingestion.pending}</strong><small>Na fila</small></div>
  <div><strong>{operations.ingestion.running}</strong><small>Processando</small></div>
  <div><strong>{operations.ingestion.failed}</strong><small>Falhas registradas</small></div>
  <div><strong>{operations.ingestion.stalled}</strong><small>Processamentos atrasados</small></div>
  <div><strong>{operations.conversation.questions_7d}</strong><small>Perguntas (7 dias)</small></div>
  <div><strong>{operations.conversation.answers_7d}</strong><small>Respostas (7 dias)</small></div>
  <div><strong>{operations.feedback.good_7d}</strong><small>Úteis (7 dias)</small></div>
  <div><strong>{operations.feedback.bad_7d}</strong><small>Não úteis (7 dias)</small></div>
 </div>
 <p className="hint">IA externa: {operations.externalAiEnabled?'Habilitada por configuração':'Desabilitada'} · Último processamento: {operations.ingestion.last_completed_at?new Date(operations.ingestion.last_completed_at).toLocaleString('pt-BR'):'Nenhum'} · Atualizado: {new Date(operations.observedAt).toLocaleString('pt-BR')}</p>
 <p className="hint">Indicadores agregados, sem conteúdo de conversas ou documentos. Não substitui logs, alertas nem avaliação de qualidade com modelo real.</p></>:<p className="hint">Carregando indicadores operacionais...</p>}
 </section></div>}
 </main></div>;
}
createRoot(document.getElementById('root')!).render(<React.StrictMode><App/></React.StrictMode>);
