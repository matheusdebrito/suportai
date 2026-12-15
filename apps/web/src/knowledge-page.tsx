import {useEffect,useState} from 'react';
import {Plus,Search} from 'lucide-react';
import {api} from './api';
import type {Draft,KnowledgeListItem,PaginatedKnowledge,Space} from './types';
import {ActionMenu,MenuItem,MenuSeparator} from './ui';

const PAGE_SIZES=[10,25,50,100];
const DRAFT_PAGE_SIZE=10;
type DraftStatus=Draft['status'];
const DRAFT_STATUS:Record<DraftStatus,string>={
 DRAFT:'Rascunho',IN_REVIEW:'Em revisão',CHANGES_REQUESTED:'Ajustes solicitados',REJECTED:'Rejeitado'
};
function draftStatusClass(status:DraftStatus,index:Draft['index_status']){
 if(status==='REJECTED'||index==='FAILED')return 'badge off';
 if(status==='CHANGES_REQUESTED')return 'badge warn';
 if(status==='IN_REVIEW')return 'badge role';
 return 'badge';
}
function indexClass(index:Draft['index_status']){
 return 'badge '+(index==='READY'?'ok':index==='FAILED'?'off':'warn');
}

export function PublishedKnowledge({spaces,refreshKey,onCreate,onView,onEdit,onPdfRevision,onArchive,onError}:{
 spaces:Space[];
 refreshKey:number;
 onCreate:()=>void;
 onView:(document:KnowledgeListItem)=>void;
 onEdit:(document:KnowledgeListItem)=>void;
 onPdfRevision:(document:KnowledgeListItem)=>void;
 onArchive:(document:KnowledgeListItem)=>void;
 onError:(error:unknown)=>void;
}){
 const [queryInput,setQueryInput]=useState('');
 const [query,setQuery]=useState('');
 const [spaceFilter,setSpaceFilter]=useState('');
 const [page,setPage]=useState(1);
 const [pageSize,setPageSize]=useState(10);
 const [documents,setDocuments]=useState<KnowledgeListItem[]>([]);
 const [total,setTotal]=useState(0);
 const [loading,setLoading]=useState(true);

 useEffect(()=>{
  const timer=setTimeout(()=>{setQuery(queryInput.trim());setPage(1);},300);
  return ()=>clearTimeout(timer);
 },[queryInput]);
 useEffect(()=>{
  let active=true;
  setLoading(true);
  const params=new URLSearchParams({page:String(page),pageSize:String(pageSize)});
  if(query)params.set('query',query);
  if(spaceFilter)params.set('spaceId',spaceFilter);
  api<PaginatedKnowledge>('/knowledge/documents?'+params.toString()).then(result=>{
   if(!active)return;
   if(!result.documents.length&&result.total>0&&page>1){
    setPage(Math.max(1,Math.ceil(result.total/pageSize)));
    return;
   }
   setDocuments(result.documents);setTotal(result.total);
  }).catch(onError).finally(()=>{if(active)setLoading(false);});
  return ()=>{active=false;};
 },[page,pageSize,query,spaceFilter,refreshKey]);

 const pages=Math.max(1,Math.ceil(total/pageSize));
 const start=total?((page-1)*pageSize)+1:0;
 const end=Math.min(page*pageSize,total);
 const filtered=Boolean(query||spaceFilter);

 return <section className="panel knowledge-published">
  <div className="panel-heading"><h2>Conhecimento publicado</h2></div>
  <div className="users-toolbar">
   <label className="users-search">
    <Search size={16}/>
    <input type="search" aria-label="Buscar conhecimento" placeholder="Buscar por título"
     value={queryInput} onChange={event=>setQueryInput(event.target.value)}/>
   </label>
   <label className="users-filter">Espaço
    <select aria-label="Filtrar por espaço" value={spaceFilter}
     onChange={event=>{setSpaceFilter(event.target.value);setPage(1);}}>
     <option value="">Todos</option>
     {spaces.map(space=><option key={space.id} value={space.id}>{space.name}</option>)}
    </select>
   </label>
   <label className="users-page-size">Por página
    <select aria-label="Por página" value={pageSize}
     onChange={event=>{setPageSize(Number(event.target.value));setPage(1);}}>
     {PAGE_SIZES.map(size=><option key={size} value={size}>{size}</option>)}
    </select>
   </label>
   <button type="button" onClick={onCreate}><Plus size={16}/> Novo conhecimento</button>
  </div>
  <div className="users-table-wrap">
   <table className="users-table knowledge-table">
    <thead>
     <tr>
      <th scope="col">Título</th>
      <th scope="col">Espaço</th>
      <th scope="col">Tipo</th>
      <th scope="col">Atualizado</th>
      <th scope="col" className="row-actions"><span className="sr-only">Ações</span></th>
     </tr>
    </thead>
    <tbody>
     {loading&&!documents.length&&<tr><td colSpan={5}><p className="hint">Carregando conhecimento…</p></td></tr>}
     {!loading&&!documents.length&&<tr><td colSpan={5}><p className="hint">
      {filtered?'Nenhum conhecimento encontrado.':'Nenhum conhecimento publicado ainda.'}
     </p></td></tr>}
     {documents.map(document=>{
      const space=spaces.find(item=>item.id===document.space_id);
      return <tr key={document.id}>
       <td><strong className="user-email">{document.title}</strong></td>
       <td>{document.space_name}</td>
       <td><span className="badge kind">{document.kind==='PDF'?'PDF':'Artigo'}</span></td>
       <td>{new Date(document.updated_at).toLocaleDateString('pt-BR')}</td>
       <td className="row-actions">
        <ActionMenu label={'Ações de '+document.title}>
         <MenuItem onSelect={()=>onView(document)}>Ver conteúdo</MenuItem>
         {document.kind==='ARTICLE'&&space?.can_edit&&
          <MenuItem onSelect={()=>onEdit(document)}>Criar revisão deste artigo</MenuItem>}
         {document.kind==='PDF'&&space?.can_edit&&
          <MenuItem onSelect={()=>onPdfRevision(document)}>Enviar nova versão deste PDF</MenuItem>}
         {space?.can_approve&&<>
          <MenuSeparator/>
          <MenuItem danger onSelect={()=>onArchive(document)}>Arquivar documento</MenuItem>
         </>}
        </ActionMenu>
       </td>
      </tr>;
     })}
    </tbody>
   </table>
  </div>
  <nav className="pagination" aria-label="Paginação de conhecimento">
   <span>{total?`Mostrando ${start}–${end} de ${total}`:'Nenhum conhecimento'}</span>
   <div className="pagination-controls">
    <button type="button" className="secondary" disabled={page<=1||loading} onClick={()=>setPage(value=>Math.max(1,value-1))}>Anterior</button>
    <span>Página {page} de {pages}</span>
    <button type="button" className="secondary" disabled={page>=pages||loading} onClick={()=>setPage(value=>Math.min(pages,value+1))}>Próxima</button>
   </div>
  </nav>
 </section>;
}

export function MyDrafts({drafts,lastDraft,onClearNotice,onRefresh,onView,onEdit,onDelete,onSubmit,onCorrect,onCorrectPdf,onRetry}:{
 drafts:Draft[];
 lastDraft:string|null;
 onClearNotice:()=>void;
 onRefresh:()=>void;
 onView:(draft:Draft)=>void;
 onEdit:(draft:Draft)=>void;
 onDelete:(draft:Draft)=>void;
 onSubmit:(versionId:string)=>void;
 onCorrect:(versionId:string)=>void;
 onCorrectPdf:(draft:Draft)=>void;
 onRetry:(versionId:string)=>void;
}){
 const [page,setPage]=useState(1);
 const pages=Math.max(1,Math.ceil(drafts.length/DRAFT_PAGE_SIZE));
 useEffect(()=>{if(page>pages)setPage(pages);},[page,pages]);
 const visible=drafts.slice((page-1)*DRAFT_PAGE_SIZE,page*DRAFT_PAGE_SIZE);
 const start=drafts.length?((page-1)*DRAFT_PAGE_SIZE)+1:0;
 const end=Math.min(page*DRAFT_PAGE_SIZE,drafts.length);

 return <section className="panel knowledge-drafts">
  <div className="panel-heading">
   <h2>Meus rascunhos</h2>
   <button type="button" className="secondary" onClick={onRefresh}>Atualizar</button>
  </div>
  {lastDraft&&<div className="pending">
   <p>Rascunho salvo. Aguarde o processamento; consulte a lista para enviar para revisão quando estiver pronto.</p>
   <button type="button" className="secondary" onClick={()=>{onClearNotice();onRefresh();}}>Atualizar rascunhos</button>
  </div>}
  {!drafts.length?<p className="hint">Nenhum rascunho ou revisão pendente.</p>:<>
   <div className="users-table-wrap">
    <table className="users-table drafts-table">
     <thead>
      <tr>
       <th scope="col">Título</th>
       <th scope="col">Espaço</th>
       <th scope="col">Versão</th>
       <th scope="col">Situação</th>
       <th scope="col" className="row-actions"><span className="sr-only">Ações</span></th>
      </tr>
     </thead>
     <tbody>
      {visible.map(draft=><tr key={draft.version_id} className="draft-row">
       <td>
        <strong className="user-email">{draft.title}</strong>
        {draft.ingestion_error&&<small className="error-text">{draft.ingestion_error}</small>}
        {draft.review_note&&<small className="review-text">Parecer: {draft.review_note}</small>}
       </td>
       <td>{draft.space_name}</td>
       <td>v{draft.version_number}</td>
       <td>
        <span className={draftStatusClass(draft.status,draft.index_status)}>
         {DRAFT_STATUS[draft.status]}
        </span>
        <small className="index-line">Índice: <span className={indexClass(draft.index_status)}>{draft.index_status}</span></small>
       </td>
       <td className="row-actions">
        <ActionMenu label={'Ações de '+draft.title}>
         <MenuItem onSelect={()=>onView(draft)}>Ver texto</MenuItem>
         {draft.status==='DRAFT'&&draft.kind==='ARTICLE'&&
          <MenuItem onSelect={()=>onEdit(draft)}>Editar rascunho</MenuItem>}
         {draft.status==='DRAFT'&&draft.index_status==='READY'&&
          <MenuItem onSelect={()=>onSubmit(draft.version_id)}>Enviar para revisão</MenuItem>}
         {draft.status==='CHANGES_REQUESTED'&&draft.kind==='ARTICLE'&&
          <MenuItem onSelect={()=>onCorrect(draft.version_id)}>Preparar correção</MenuItem>}
         {draft.status==='CHANGES_REQUESTED'&&draft.kind==='PDF'&&
          <MenuItem onSelect={()=>onCorrectPdf(draft)}>Enviar PDF corrigido</MenuItem>}
         {draft.index_status==='FAILED'&&draft.status!=='REJECTED'&&draft.status!=='CHANGES_REQUESTED'&&
          <MenuItem onSelect={()=>onRetry(draft.version_id)}>Reprocessar</MenuItem>}
         {draft.status!=='IN_REVIEW'&&<>
          <MenuSeparator/>
          <MenuItem danger onSelect={()=>onDelete(draft)}>Excluir rascunho</MenuItem>
         </>}
        </ActionMenu>
       </td>
      </tr>)}
     </tbody>
    </table>
   </div>
   <nav className="pagination" aria-label="Paginação de rascunhos">
    <span>Mostrando {start}–{end} de {drafts.length}</span>
    <div className="pagination-controls">
     <button type="button" className="secondary" disabled={page<=1} onClick={()=>setPage(value=>Math.max(1,value-1))}>Anterior</button>
     <span>Página {page} de {pages}</span>
     <button type="button" className="secondary" disabled={page>=pages} onClick={()=>setPage(value=>Math.min(pages,value+1))}>Próxima</button>
    </div>
   </nav>
  </>}
 </section>;
}
