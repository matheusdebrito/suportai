import {useEffect,useState} from 'react';
import type {FormEvent} from 'react';
import {Plus} from 'lucide-react';
import {api} from './api';
import type {Department} from './types';
import {ActionMenu,MenuItem,Modal} from './ui';

const PAGE_SIZE=10;

export function DepartmentsSettings({departments,onChanged,onError}:{
 departments:Department[];
 onChanged:(items:Department[])=>void;
 onError:(error:unknown)=>void;
}){
 const [page,setPage]=useState(1);
 const [createOpen,setCreateOpen]=useState(false);
 const [name,setName]=useState('');
 const [creating,setCreating]=useState(false);
 const [renameTarget,setRenameTarget]=useState<Department|null>(null);
 const [renameValue,setRenameValue]=useState('');
 const [renaming,setRenaming]=useState(false);
 const [toggling,setToggling]=useState<string|null>(null);

 const pages=Math.max(1,Math.ceil(departments.length/PAGE_SIZE));
 useEffect(()=>{if(page>pages)setPage(pages);},[page,pages]);
 const visible=departments.slice((page-1)*PAGE_SIZE,page*PAGE_SIZE);

 async function load(){
  const result=await api<{departments:Department[]}>('/admin/departments');
  onChanged(result.departments);
 }
 function openCreate(){setName('');setCreateOpen(true);}
 async function createDepartment(event:FormEvent){
  event.preventDefault();setCreating(true);
  try{
   await api('/admin/departments',{method:'POST',body:JSON.stringify({name})});
   setCreateOpen(false);setName('');setPage(1);await load();
  }catch(error){onError(error);}finally{setCreating(false);}
 }
 function openRename(department:Department){setRenameTarget(department);setRenameValue(department.name);}
 async function renameDepartment(event:FormEvent){
  event.preventDefault();if(!renameTarget)return;
  setRenaming(true);
  try{
   await api('/admin/departments/'+renameTarget.id,{method:'PATCH',body:JSON.stringify({name:renameValue})});
   setRenameTarget(null);setPage(1);await load();
  }catch(error){onError(error);}finally{setRenaming(false);}
 }
 async function toggleDepartment(department:Department){
  if(department.active&&!window.confirm('Desativar o departamento '+department.name+'? Os vínculos existentes permanecem, mas não será possível atribuí-lo a outros usuários.'))return;
  setToggling(department.id);
  try{
   await api('/admin/departments/'+department.id,{method:'PATCH',body:JSON.stringify({active:!department.active})});
   await load();
  }catch(error){onError(error);}finally{setToggling(null);}
 }

 return <section className="panel departments-page">
  <div className="panel-heading">
   <h2>Departamentos</h2>
   <button type="button" onClick={openCreate}><Plus size={16}/> Novo departamento</button>
  </div>
  <p className="hint">O vínculo com um departamento não concede acesso a conteúdo restrito.</p>
  {!departments.length&&<p className="hint">Nenhum departamento cadastrado.</p>}
  <div className="dept-list">
   {visible.map(department=><div className="dept-row" key={department.id}>
    <div>
     <strong>{department.name}</strong>
     <small>{department.members} colaborador(es)</small>
    </div>
    <span className={'badge '+(department.active?'ok':'off')}>{department.active?'Ativo':'Inativo'}</span>
    <ActionMenu label={'Ações de '+department.name}>
     <MenuItem onSelect={()=>openRename(department)}>Renomear…</MenuItem>
     <MenuItem danger disabled={toggling===department.id} onSelect={()=>{void toggleDepartment(department);}}>
      {department.active?'Desativar':'Ativar'}
     </MenuItem>
    </ActionMenu>
   </div>)}
  </div>
  <nav className="pagination" aria-label="Paginação de departamentos">
   <span>{departments.length} departamento(s)</span>
   {pages>1&&<div className="pagination-controls">
    <button type="button" className="secondary" disabled={page<=1} onClick={()=>setPage(value=>Math.max(1,value-1))}>Anterior</button>
    <span>Página {page} de {pages}</span>
    <button type="button" className="secondary" disabled={page>=pages} onClick={()=>setPage(value=>Math.min(pages,value+1))}>Próxima</button>
   </div>}
  </nav>

  <Modal open={createOpen} onOpenChange={open=>{if(!creating)setCreateOpen(open);}} title="Novo departamento"
   description="Departamentos organizam colaboradores e não concedem leitura de conteúdo restrito.">
   <form onSubmit={createDepartment}>
    <label>Nome do departamento
     <input required minLength={3} maxLength={80} autoFocus value={name} onChange={event=>setName(event.target.value)}/>
    </label>
    <div className="ui-modal-footer">
     <button type="button" className="secondary" disabled={creating} onClick={()=>setCreateOpen(false)}>Cancelar</button>
     <button type="submit" disabled={creating}>{creating?'Criando…':'Criar departamento'}</button>
    </div>
   </form>
  </Modal>

  <Modal open={renameTarget!==null} onOpenChange={open=>{if(!open)setRenameTarget(null);}} title="Renomear departamento"
   description={renameTarget?.name}>
   <form onSubmit={renameDepartment}>
    <label>Nome do departamento
     <input required minLength={3} maxLength={80} autoFocus value={renameValue}
      onChange={event=>setRenameValue(event.target.value)}/>
    </label>
    <div className="ui-modal-footer">
     <button type="button" className="secondary" onClick={()=>setRenameTarget(null)}>Cancelar</button>
     <button type="submit" disabled={renaming}>{renaming?'Salvando…':'Salvar'}</button>
    </div>
   </form>
  </Modal>
 </section>;
}
