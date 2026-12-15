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

export type Draft={
 version_id:string;
 document_id:string;
 title:string;
 kind:'ARTICLE'|'PDF';
 version_number:number;
 status:'DRAFT'|'IN_REVIEW'|'CHANGES_REQUESTED'|'REJECTED';
 index_status:'READY'|'PENDING'|'FAILED';
 space_name:string;
 ingestion_error?:string;
 review_note?:string;
};
export type DraftDetail=Draft&{content:string;space_id:string;base_version_id?:string|null;has_published?:boolean};
export type KnowledgeListItem={
 id:string;
 title:string;
 kind:'ARTICLE'|'PDF';
 space_id:string;
 space_name:string;
 version_number:number;
 updated_at:string;
 current_version_id?:string;
};
export type PaginatedKnowledge={documents:KnowledgeListItem[];total:number;page:number;pageSize:number};