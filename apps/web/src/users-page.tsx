import {useEffect,useState} from 'react';
import type {FormEvent} from 'react';
import {Plus,Search} from 'lucide-react';
import {api} from './api';
import type {AdminUser,Department,PaginatedUsers,Role,SpacePermission,UserGrant} from './types';
import {ActionMenu,MenuItem,MenuSeparator,Modal} from './ui';

const ROLE_LABELS:Record<Role,string>={
 USER:'Colaborador',APPROVER:'Aprovador de conhecimento',ADMIN:'Administrador'
};
const PAGE_SIZES=[10,25,50,100];
type PermissionMode='NONE'|'READ'|'EDIT'|'APPROVE';
const MODE_LABELS:Record<PermissionMode,string>={
 NONE:'Sem acesso',READ:'Somente leitura',EDIT:'Leitura e edição',APPROVE:'Leitura, edição e aprovação'
};
function modeFor(space:SpacePermission,role:Role):PermissionMode{
 const grant=space.grant;
 if(grant?.approve&&role!=='USER')return 'APPROVE';
 if(grant?.edit)return 'EDIT';
 return space.visibility==='RESTRICTED'&&!grant?.read?'NONE':'READ';
}
function modeLabel(space:SpacePermission,mode:PermissionMode){
 return space.visibility==='SHARED'&&mode==='READ'?'Leitura automática':MODE_LABELS[mode];
}
function grantFor(mode:PermissionMode):UserGrant{
 return {read:mode!=='NONE',edit:mode==='EDIT'||mode==='APPROVE',approve:mode==='APPROVE'};
}
function optionsFor(space:SpacePermission,role:Role):{value:PermissionMode;label:string}[]{
 const approval=role!=='USER'?[{value:'APPROVE' as const,label:'Leitura, edição e aprovação'}]:[];
 if(space.visibility==='SHARED')
  return [{value:'READ',label:'Leitura automática (compartilhado)'},{value:'EDIT',label:'Leitura e edição'},...approval];
 return [
  {value:'NONE',label:'Sem acesso'},{value:'READ',label:'Somente leitura'},
  {value:'EDIT',label:'Leitura e edição'},...approval
 ];
}
function DepartmentChips({ids,departments}:{ids:string[];departments:Department[]}){
 if(!ids.length)return <span className="muted">—</span>;
 const names=ids.map(id=>departments.find(department=>department.id===id)?.name).filter((name):name is string=>Boolean(name));
 if(!names.length)return <span className="muted">—</span>;
 const shown=names.slice(0,2);
 return <span className="chips" title={names.join(', ')}>
  {shown.map(name=><span className="chip" key={name}>{name}</span>)}
  {names.length>shown.length&&<span className="chip more">+{names.length-shown.length}</span>}
 </span>;
}

export function UsersPage({departments,currentUserId,onError,onSessionEnded}:{
 departments:Department[];
 currentUserId:string;
 onError:(error:unknown)=>void;
 onSessionEnded:(message:string)=>void;
}){
 const [queryInput,setQueryInput]=useState('');
 const [query,setQuery]=useState('');
 const [roleFilter,setRoleFilter]=useState<''|Role>('');
 const [page,setPage]=useState(1);
 const [pageSize,setPageSize]=useState(10);
 const [users,setUsers]=useState<AdminUser[]>([]);
 const [total,setTotal]=useState(0);
 const [loading,setLoading]=useState(true);
 const [version,setVersion]=useState(0);
 const [createOpen,setCreateOpen]=useState(false);
 const [newEmail,setNewEmail]=useState('');
 const [newRole,setNewRole]=useState<Role>('USER');
 const [creating,setCreating]=useState(false);
 const [code,setCode]=useState<{email:string;value:string}|null>(null);
 const [copied,setCopied]=useState(false);
 const [profileTarget,setProfileTarget]=useState<AdminUser|null>(null);
 const [profileRole,setProfileRole]=useState<Role>('USER');
 const [profileSaving,setProfileSaving]=useState(false);
 const [departmentsTarget,setDepartmentsTarget]=useState<AdminUser|null>(null);
 const [selectedDepartments,setSelectedDepartments]=useState<string[]>([]);
 const [departmentsSaving,setDepartmentsSaving]=useState(false);
 const [permissionsTarget,setPermissionsTarget]=useState<AdminUser|null>(null);
 const [permissions,setPermissions]=useState<SpacePermission[]|null>(null);
 const [permissionDraft,setPermissionDraft]=useState<Record<string,PermissionMode>>({});
 const [permissionsLoading,setPermissionsLoading]=useState(false);
 const [permissionsSaving,setPermissionsSaving]=useState(false);

 useEffect(()=>{
  const timer=setTimeout(()=>{setQuery(queryInput.trim());setPage(1);},300);
  return ()=>clearTimeout(timer);
 },[queryInput]);
 useEffect(()=>{
  let active=true;
  setLoading(true);
  const params=new URLSearchParams({page:String(page),pageSize:String(pageSize)});
  if(query)params.set('query',query);
  if(roleFilter)params.set('role',roleFilter);
  api<PaginatedUsers>('/admin/users?'+params.toString()).then(result=>{
   if(!active)return;
   if(!result.users.length&&result.total>0&&page>1){
    setPage(Math.max(1,Math.ceil(result.total/pageSize)));
    return;
   }
   setUsers(result.users);setTotal(result.total);
  }).catch(onError).finally(()=>{if(active)setLoading(false);});
  return ()=>{active=false;};
 },[page,pageSize,query,roleFilter,version]);
 function reload(){setVersion(value=>value+1);}

 function openCreate(){
  setNewEmail('');setNewRole('USER');setCreateOpen(true);
 }
 async function createUser(event:FormEvent){
  event.preventDefault();setCreating(true);
  const email=newEmail.trim().toLowerCase();
  try{
   const result=await api<{resetToken:string}>('/admin/users',{method:'POST',body:JSON.stringify({email,role:newRole})});
   setCreateOpen(false);setNewEmail('');setNewRole('USER');
   setCode({email,value:result.resetToken});setCopied(false);
   setQueryInput(email);setQuery(email);setRoleFilter('');setPage(1);reload();
  }catch(error){onError(error);}finally{setCreating(false);}
 }
 async function resetPassword(user:AdminUser){
  try{
   const result=await api<{resetToken:string}>(`/admin/users/${user.id}/reset-password`,{method:'POST'});
   setCode({email:user.email,value:result.resetToken});setCopied(false);
  }catch(error){onError(error);}
 }
 async function copyCode(){
  if(!code)return;
  try{await navigator.clipboard.writeText(code.value);setCopied(true);}catch(error){onError(error);}
 }
 function openProfile(user:AdminUser){setProfileTarget(user);setProfileRole(user.role);}
 async function saveProfile(event:FormEvent){
  event.preventDefault();if(!profileTarget)return;
  setProfileSaving(true);
  try{
   await api(`/admin/users/${profileTarget.id}`,{method:'PATCH',body:JSON.stringify({role:profileRole})});
   setProfileTarget(null);reload();
  }catch(error){onError(error);}finally{setProfileSaving(false);}
 }
 function openDepartments(user:AdminUser){
  setDepartmentsTarget(user);setSelectedDepartments([...user.department_ids]);
 }
 function toggleDepartment(id:string){
  setSelectedDepartments(current=>current.includes(id)?current.filter(value=>value!==id):[...current,id]);
 }
 async function saveDepartments(){
  if(!departmentsTarget)return;
  setDepartmentsSaving(true);
  try{
   await api(`/admin/users/${departmentsTarget.id}/departments`,
    {method:'PUT',body:JSON.stringify({departmentIds:selectedDepartments})});
   const self=departmentsTarget.id===currentUserId;
   setDepartmentsTarget(null);reload();
   if(self)onSessionEnded('Sua sessão foi encerrada após a alteração de departamentos. Entre novamente.');
  }catch(error){onError(error);}finally{setDepartmentsSaving(false);}
 }
 async function openPermissions(user:AdminUser){
  setPermissionsTarget(user);setPermissions(null);setPermissionsLoading(true);
  try{
   const result=await api<{spaces:SpacePermission[]}>(`/admin/users/${user.id}/permissions`);
   setPermissions(result.spaces);
   setPermissionDraft(Object.fromEntries(result.spaces.map(space=>[space.id,modeFor(space,user.role)])));
  }catch(error){onError(error);setPermissionsTarget(null);}finally{setPermissionsLoading(false);}
 }
 async function savePermissions(){
  if(!permissionsTarget||!permissions)return;
  setPermissionsSaving(true);
  try{
   for(const space of permissions){
    const current=modeFor(space,permissionsTarget.role);
    const next=permissionDraft[space.id]??current;
    if(next===current)continue;
    await api(`/admin/spaces/${space.id}/grants`,{
     method:'POST',
     body:JSON.stringify({userId:permissionsTarget.id,...grantFor(next)})
    });
   }
   const self=permissionsTarget.id===currentUserId;
   if(self){
    onSessionEnded('Suas sessões foram encerradas após a alteração de permissões. Entre novamente.');
    return;
   }
   await openPermissions(permissionsTarget);
   reload();
  }catch(error){onError(error);}finally{setPermissionsSaving(false);}
 }
 async function toggleActive(user:AdminUser){
  if(user.active&&!window.confirm('Desativar '+user.email+' e invalidar as sessões existentes?'))return;
  try{
   await api(`/admin/users/${user.id}`,{method:'PATCH',body:JSON.stringify({active:!user.active})});
   reload();
  }catch(error){onError(error);}
 }
 const pages=Math.max(1,Math.ceil(total/pageSize));
 const start=total?((page-1)*pageSize)+1:0;
 const end=Math.min(page*pageSize,total);
 const targetMode=(space:SpacePermission)=>modeFor(space,permissionsTarget?.role??'USER');
 const dirty=permissionsTarget!==null&&Boolean(permissions?.some(space=>(permissionDraft[space.id]??targetMode(space))!==targetMode(space)));

 return <section className="panel users-page">
  <div className="panel-heading"><h2>Usuários</h2></div>
  <div className="users-toolbar">
   <label className="users-search">
    <Search size={16}/>
    <input type="search" placeholder="Buscar por e-mail" value={queryInput}
     onChange={event=>setQueryInput(event.target.value)}/>
   </label>
   <label className="users-filter">Filtrar por perfil
    <select aria-label="Filtrar por perfil" value={roleFilter} onChange={event=>{setRoleFilter(event.target.value as ''|Role);setPage(1);}}>
     <option value="">Todos</option>
     <option value="USER">Colaborador</option>
     <option value="APPROVER">Aprovador de conhecimento</option>
     <option value="ADMIN">Administrador</option>
    </select>
   </label>
   <label className="users-page-size">Por página
    <select aria-label="Por página" value={pageSize} onChange={event=>{setPageSize(Number(event.target.value));setPage(1);}}>
     {PAGE_SIZES.map(size=><option key={size} value={size}>{size}</option>)}
    </select>
   </label>
   <button type="button" onClick={openCreate}><Plus size={16}/> Novo usuário</button>
  </div>
  <div className="users-table-wrap">
   <table className="users-table">
    <thead>
     <tr>
      <th scope="col">Usuário</th>
      <th scope="col">Perfil</th>
      <th scope="col">Status</th>
      <th scope="col">Departamentos</th>
      <th scope="col" className="row-actions"><span className="sr-only">Ações</span></th>
     </tr>
    </thead>
    <tbody>
     {loading&&!users.length&&<tr><td colSpan={5}><p className="hint">Carregando usuários…</p></td></tr>}
     {!loading&&!users.length&&<tr><td colSpan={5}><p className="hint">Nenhum usuário encontrado.</p></td></tr>}
     {users.map(user=><tr key={user.id}>
      <td>
       <div className="user-identity">
        <strong>{user.email}</strong>
        <span className="tags">
         {user.id===currentUserId&&<span className="tag">Você</span>}
         {user.must_change_password&&<span className="tag warn">Senha temporária pendente</span>}
        </span>
       </div>
      </td>
      <td><span className="badge role">{ROLE_LABELS[user.role]}</span></td>
      <td><span className={'badge '+(user.active?'ok':'off')}>{user.active?'Ativo':'Inativo'}</span></td>
      <td><DepartmentChips ids={user.department_ids} departments={departments}/></td>
      <td className="row-actions">
       <ActionMenu label={'Ações de '+user.email}>
        <MenuItem disabled={user.id===currentUserId} onSelect={()=>openProfile(user)}>Alterar perfil</MenuItem>
        <MenuItem disabled={user.id===currentUserId} onSelect={()=>{void resetPassword(user);}}>Redefinir senha</MenuItem>
        <MenuSeparator/>
        <MenuItem onSelect={()=>openDepartments(user)}>Departamentos…</MenuItem>
        <MenuItem onSelect={()=>{void openPermissions(user);}}>Permissões de conhecimento…</MenuItem>
        <MenuSeparator/>
        <MenuItem danger disabled={user.id===currentUserId} onSelect={()=>{void toggleActive(user);}}>
         {user.active?'Desativar conta':'Ativar conta'}
        </MenuItem>
       </ActionMenu>
      </td>
     </tr>)}
    </tbody>
   </table>
  </div>
  <nav className="pagination" aria-label="Paginação de usuários">
   <span>{total?`Mostrando ${start}–${end} de ${total}`:'Nenhum usuário'}</span>
   <div className="pagination-controls">
    <button type="button" className="secondary" disabled={page<=1||loading} onClick={()=>setPage(value=>Math.max(1,value-1))}>Anterior</button>
    <span>Página {page} de {pages}</span>
    <button type="button" className="secondary" disabled={page>=pages||loading} onClick={()=>setPage(value=>Math.min(pages,value+1))}>Próxima</button>
   </div>
  </nav>

  <Modal open={createOpen} onOpenChange={open=>{if(!creating)setCreateOpen(open);}} title="Novo usuário"
   description="Crie a conta e entregue o código temporário por um canal seguro.">
   <form onSubmit={createUser}>
    <label>E-mail
     <input type="email" required autoFocus value={newEmail} onChange={event=>setNewEmail(event.target.value)}/>
    </label>
    <label>Perfil
     <select aria-label="Perfil" value={newRole} onChange={event=>setNewRole(event.target.value as Role)}>
      <option value="USER">Colaborador</option>
      <option value="APPROVER">Aprovador de conhecimento</option>
      <option value="ADMIN">Administrador</option>
     </select>
    </label>
    <div className="ui-modal-footer">
     <button type="button" className="secondary" disabled={creating} onClick={()=>setCreateOpen(false)}>Cancelar</button>
     <button type="submit" disabled={creating}>{creating?'Criando…':'Criar usuário'}</button>
    </div>
   </form>
  </Modal>

  <Modal open={code!==null} onOpenChange={open=>{if(!open)setCode(null);}} title="Código temporário"
   description="Válido por 15 minutos. Entregue ao usuário por um canal seguro.">
   {code&&<>
    <p className="hint">Conta: {code.email}</p>
    <code className="temp-code">{code.value}</code>
   </>}
   <div className="ui-modal-footer">
    <button type="button" className="secondary" onClick={()=>{void copyCode();}}>{copied?'Copiado':'Copiar'}</button>
    <button type="button" onClick={()=>setCode(null)}>Fechar</button>
   </div>
  </Modal>

  <Modal open={profileTarget!==null} onOpenChange={open=>{if(!open)setProfileTarget(null);}} title="Alterar perfil"
   description={profileTarget?.email}>
   <form onSubmit={saveProfile}>
    <label>Perfil
     <select aria-label="Perfil" value={profileRole} onChange={event=>setProfileRole(event.target.value as Role)}>
      <option value="USER">Colaborador</option>
      <option value="APPROVER">Aprovador de conhecimento</option>
      <option value="ADMIN">Administrador</option>
     </select>
    </label>
    <div className="ui-modal-footer">
     <button type="button" className="secondary" onClick={()=>setProfileTarget(null)}>Cancelar</button>
     <button type="submit" disabled={profileSaving}>{profileSaving?'Salvando…':'Salvar'}</button>
    </div>
   </form>
  </Modal>

  <Modal open={departmentsTarget!==null} onOpenChange={open=>{if(!open)setDepartmentsTarget(null);}}
   title="Departamentos" description={departmentsTarget?.email} wide>
   <div className="checkbox-list">
    {!departments.length&&<p className="hint">Nenhum departamento cadastrado.</p>}
    {departments.map(department=>{
     const checked=selectedDepartments.includes(department.id);
     const disabled=!department.active&&!checked;
     return <label key={department.id} className={disabled?'disabled':''}>
      <input type="checkbox" checked={checked} disabled={disabled} onChange={()=>toggleDepartment(department.id)}/>
      <span>{department.name}{department.active?'':' (inativo)'}</span>
      <small>{department.members} colaborador(es)</small>
     </label>;
    })}
   </div>
   <p className="note">Salvar alterações encerra as sessões abertas deste usuário.</p>
   <div className="ui-modal-footer">
    <button type="button" className="secondary" disabled={departmentsSaving} onClick={()=>setDepartmentsTarget(null)}>Cancelar</button>
    <button type="button" disabled={departmentsSaving} onClick={()=>{void saveDepartments();}}>{departmentsSaving?'Salvando…':'Salvar'}</button>
   </div>
  </Modal>

  <Modal open={permissionsTarget!==null} onOpenChange={open=>{if(!open)setPermissionsTarget(null);}}
   title="Permissões de conhecimento" description={permissionsTarget?.email} wide>
   {permissionsLoading&&<p className="hint">Carregando permissões…</p>}
   {!permissionsLoading&&permissions&&<>
    <p className="hint">{permissions.filter(space=>space.effective.read).length} de {permissions.length} espaços com acesso.</p>
    <div className="permissions-list">
     {permissions.map(space=>{
      const mode=permissionDraft[space.id]??modeFor(space,permissionsTarget?.role??'USER');
      return <div className="permission-row" key={space.id}>
       <div>
        <strong>{space.name}</strong>
        <small>{space.visibility==='SHARED'?'Compartilhado':'Restrito'} · atual: {modeLabel(space,mode)}</small>
       </div>
       <select aria-label={'Permissão em '+space.name} value={mode}
        onChange={event=>setPermissionDraft(draft=>({...draft,[space.id]:event.target.value as PermissionMode}))}>
        {optionsFor(space,permissionsTarget?.role??'USER').map(option=>
         <option key={option.value} value={option.value}>{option.label}</option>)}
       </select>
      </div>;
     })}
    </div>
    <p className="note">Salvar encerra as sessões abertas deste usuário. Cada espaço alterado é atualizado individualmente.</p>
   </>}
   <div className="ui-modal-footer">
    <button type="button" className="secondary" disabled={permissionsSaving} onClick={()=>setPermissionsTarget(null)}>Fechar</button>
    <button type="button" disabled={!dirty||permissionsSaving||permissionsLoading} onClick={()=>{void savePermissions();}}>
     {permissionsSaving?'Salvando…':'Salvar alterações'}
    </button>
   </div>
  </Modal>
 </section>;
}
