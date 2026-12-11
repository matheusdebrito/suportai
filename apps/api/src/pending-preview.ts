import {createHash} from 'node:crypto';
import type {PoolClient} from 'pg';
import {pool} from './db.js';
import {requireCurrentActor,type Actor} from './security.js';
import {hasKnowledgeSecrets} from './credential-policy.js';

export type PreparedPreview={id:string;spaceId:string;title:string;content:string;documentId:string|null;baseVersionId:string|null};
export type PendingPreview={id:string;title:string;content:string;spaceName:string;documentId?:string;beforeContent?:string};

/** New HTTP turns use a server-defined UUIDv8 derived from their persisted
 * user message ID. The action PK is an exact one-to-one link, not a heuristic
 * based on time/content. Legacy random v4 action IDs are never associated by
 * replay. One preview per turn is already the agent contract. */
export function turnPreviewId(messageId:string):string{
 const bytes=createHash('sha256').update('suportai:turn-preview:v1:'+messageId.toLowerCase()).digest().subarray(0,16);
 bytes[6]=(bytes[6]&0x0f)|0x80;
 bytes[8]=(bytes[8]&0x3f)|0x80;
 const hex=bytes.toString('hex');
 return [hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20)].join('-');
}

/** Called inside the reply transaction, or the existing standalone agent
 * transaction. All authorization and base-version checks remain server-side.
 * Never execute the model inside a database transaction. */
export async function persistPreparedPreview(c:PoolClient,actor:Actor,conversationId:string,draft:PreparedPreview):Promise<void>{
 await requireCurrentActor(c,actor);
 const owner=await c.query('SELECT id FROM conversations WHERE id=$1 AND user_id=$2 FOR SHARE',[conversationId,actor.id]);
 if(!owner.rowCount)throw Object.assign(new Error('Conversa removida'),{statusCode:404});
 const permission=await c.query(`SELECT s.visibility,g.can_read,g.can_edit FROM spaces s
  LEFT JOIN space_grants g ON g.space_id=s.id AND g.user_id=$2 WHERE s.id=$1`,[draft.spaceId,actor.id]);
 const grant=permission.rows[0];
 if(!grant?.can_edit||!(grant.visibility==='SHARED'||grant.can_read))
  throw Object.assign(new Error('Permissão de escrita revogada'),{statusCode:403});
 if(hasKnowledgeSecrets(draft.title)||hasKnowledgeSecrets(draft.content))
  throw Object.assign(new Error('Prévia indisponível'),{statusCode:409});
 if(draft.documentId){
  const base=await c.query(`SELECT d.id FROM documents d JOIN document_versions v ON v.id=d.current_version_id AND v.document_id=d.id
    WHERE d.id=$1 AND d.space_id=$2 AND d.current_version_id=$3 AND d.kind='ARTICLE' AND d.archived_at IS NULL AND v.status='PUBLISHED'
    FOR SHARE OF d`,[draft.documentId,draft.spaceId,draft.baseVersionId]);
  if(!base.rowCount)throw Object.assign(new Error('Artigo não autorizado ou não publicado'),{statusCode:409});
 }else if(draft.baseVersionId)throw Object.assign(new Error('Prévia indisponível'),{statusCode:409});
 await c.query(`INSERT INTO pending_actions(id,user_id,conversation_id,space_id,title,content,document_id,base_version_id)
  VALUES($1,$2,$3,$4,$5,$6,$7,$8)`,[draft.id,actor.id,conversationId,draft.spaceId,draft.title,draft.content,draft.documentId,draft.baseVersionId]);
}

/** Conversation history may show several valid proposals. A replay supplies
 * exactly one server-derived ID and never returns the entire history. */
export async function readAvailablePreviews(actor:Actor,conversationId:string,db:Pick<PoolClient,'query'>=pool,onlyId?:string):Promise<PendingPreview[]>{
 const pending=await db.query(`SELECT p.id,p.title,p.content,p.document_id AS "documentId",
    base.content AS "beforeContent",s.name AS "spaceName"
  FROM pending_actions p JOIN spaces s ON s.id=p.space_id
  JOIN conversations conv ON conv.id=p.conversation_id AND conv.user_id=$2
  JOIN users u ON u.id=$2 AND u.active AND NOT u.must_change_password AND u.auth_revision=$3 AND u.role=$4
  LEFT JOIN documents target ON target.id=p.document_id
  LEFT JOIN document_versions base ON base.id=p.base_version_id AND base.document_id=target.id
  LEFT JOIN space_grants g ON g.space_id=s.id AND g.user_id=$2
  WHERE p.conversation_id=$1 AND p.user_id=$2 AND ($5::uuid IS NULL OR p.id=$5)
    AND p.result_version_id IS NULL AND p.expires_at>now()
    AND ((p.document_id IS NULL AND p.base_version_id IS NULL) OR
         (target.archived_at IS NULL AND target.space_id=p.space_id AND target.kind='ARTICLE' AND target.current_version_id=base.id AND base.status='PUBLISHED'))
    AND (s.visibility='SHARED' OR COALESCE(g.can_read,false)) AND COALESCE(g.can_edit,false)
  ORDER BY p.expires_at DESC,p.id LIMIT 10`,[conversationId,actor.id,actor.auth_revision,actor.role,onlyId??null]);
 return pending.rows.filter(p=>!hasKnowledgeSecrets(p.title)&&!hasKnowledgeSecrets(p.content))
  .map(p=>({id:p.id,title:p.title,content:p.content,spaceName:p.spaceName,
   ...(p.documentId?{documentId:p.documentId,beforeContent:typeof p.beforeContent==='string'&&hasKnowledgeSecrets(p.beforeContent)?
    'Mensagem anterior indisponível por revisão de credenciais.':p.beforeContent}: {})}));
}
