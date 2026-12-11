export type Role='ADMIN'|'APPROVER'|'USER';
export type Space={id:string;name:string;visibility:string;can_read:boolean;can_edit:boolean;can_approve:boolean};
export type Department={id:string;name:string;active:boolean;members:number};
export type AdminUser={
 id:string;
 email:string;
 role:Role;
 active:boolean;
 must_change_password?:boolean;
 department_ids:string[];
};
export type UserGrant={read:boolean;edit:boolean;approve:boolean};
export type EffectivePermission={read:boolean;edit:boolean;approve:boolean};
export type SpacePermission={
 id:string;
 name:string;
 visibility:'SHARED'|'RESTRICTED'|string;
 grant:UserGrant|null;
 effective:EffectivePermission;
};
export type PaginatedUsers={users:AdminUser[];total:number;page:number;pageSize:number};
