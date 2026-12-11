export type SimilarArticleMatch={id:string;title:string;kind:'ARTICLE'|'PDF'};
export type RequestError=Error&{
 status?:number;
 retryAfter?:string|null;
 code?:string;
 matches?:SimilarArticleMatch[];
};
export async function api<T=any>(path:string,init:RequestInit={}):Promise<T> {
 const headers=new Headers(init.headers);
 // Empty POSTs (logout, new conversation, submit for review) must have no
 // JSON content type, otherwise Fastify rejects an absent request body.
 if(typeof init.body==='string'&&!headers.has('Content-Type'))
  headers.set('Content-Type','application/json');
 const response=await fetch(path,{...init,credentials:'include',headers});
 const result=await response.json().catch(()=>({error:'Resposta inválida do servidor'}));
 if(!response.ok) throw Object.assign(new Error(result.error||'Falha na operação'),
  {status:response.status,retryAfter:response.headers.get('Retry-After'),code:typeof result.code==='string'?result.code:undefined,
   matches:Array.isArray(result.matches)?result.matches:undefined});
 return result;
}
