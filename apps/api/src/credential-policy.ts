/**
 * Detect explicit password literals in published knowledge, including short
 * equipment defaults. A mention of password requirements or reset instructions
 * is not by itself a credential. Detection is defense in depth, not proof that
 * an arbitrary document is free of secrets.
 */
export function hasPasswordLiteral(text:string):boolean{
 const normalized=text.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[*_]/g,'');
 // Accept only a whole-line, fixed reference to the authorized channel, never
 // arbitrary text after a credential label. All other lines remain scanned.
 const n=normalized.replace(/^[ \t]*(?:[-+][ \t]+)?(?:senha(?: de acesso)?|(?:authenticate )?password)[ \t]*:[ \t]*(?:consulte|obtenha pelo) (?:o )?canal autorizado de suporte\.?[ \t]*$/gmu,'');
 const pair=/\b(?:login|usuario)[ \t]*\([^\r\n)]{1,80}[ \t]+-[ \t]+[^\r\n)]{1,80}\)|\b(?:login|usuario)[ \t]*\/[ \t]*(?:senha|password)[ \t]*[:=][ \t]*\S/u;
 const label=/\b(?:senhas?|passwords?|passphrase)(?:\s+(?:padrao|padroes|operacional|operacionais|documentada|documentadas|temporaria|temporarias|default|do equipamento|de acesso|pessoal|privada))*\s*[:=]\s*\S/u;
 const assignment=/\b(?:senhas?|passwords?|passphrase)(?:\s+(?:padrao|padroes|operacional|operacionais|documentada|documentadas|temporaria|temporarias|default|do equipamento|de acesso|pessoal|privada))*\s+(?:e|sao)\s+(?!obrigatori[ao]s?\b|necessari[ao]s?\b|definid[ao]s?\b|individual\b|pessoal\b|confidencial\b|invalida\b|incorreta\b|fraca\b|forte\b|opcional\b)\S/u;
 const instruction=/\b(?:use|utilize|digite|informe|insira|forneca)\s+(?:(?:a|as|uma)\s+)?(?:senhas?|passwords?|passphrase)(?:\s+(?:padrao|padroes|operacional|operacionais|documentada|documentadas|temporaria|temporarias|default|do equipamento|de acesso|pessoal|privada))*\s+(?!do\b|da\b|de\b|das\b|dos\b|no\b|na\b|que\b|cadastrad[ao]\b|definid[ao]\b|atual\b|correta\b|segura\b|individual\b|forte\b|padrao\b)\S/u;
 return pair.test(n)||label.test(n)||assignment.test(n)||instruction.test(n);
}
/** Explicit requests for a password value or confirmation are distinct from
 * instructions on changing a password or finding an authentication menu. */
export function requestsPasswordValue(text:string):boolean{
 const n=text.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().trim();
 return /\b(?:qual|quais)\s+(?:(?:e|sao)\s+)?(?:a\s+|as\s+)?(?:senhas?|passwords?)\b|\b(?:senhas?|passwords?)(?:\s+padrao)?\s+(?:pode ser|seria)\s+\S|\b(?:me (?:diga|passe|informe|envie)|revele)\s+(?:a\s+)?(?:senhas?|passwords?)\b/.test(n);
}

type AccessNote={ip?:string;quote?:string;privateValues?:string[]};
/** A short record consisting entirely of access fields is not a procedure.
 * Parse only unambiguous key/value notes; never infer a menu or an operation
 * from a title. In particular, an unqualified password is not evidence that
 * the value is a public equipment default. */
export function parseAccessNote(content:string):AccessNote|null{
 const text=content.trim();
 if(!text||text.length>1100)return null;
 const matches=[...text.matchAll(/(?:^|\s)(IP|endere[cç]o\s+IP|login|usu[aá]rio|senha|password)\s*:\s*/giu)];
 if(!matches.length||matches[0].index!==0)return null;
 const note:AccessNote={};
 const seen=new Set<string>();
 for(const [index,match] of matches.entries()){
  const rawLabel=match[1].normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/\s+/g,' ');
  const label=rawLabel==='endereco ip'?'ip':rawLabel==='usuario'?'login':rawLabel==='password'?'senha':rawLabel;
  const start=match.index!+match[0].length;
  const end=matches[index+1]?.index??text.length;
  const value=text.slice(start,end).trim();
  // Non-field prose, embedded line breaks or instructions make this no
  // longer a pure access note. Do not discard conditions from such a source.
  if(!value||value.length>160||!/^[^\s:<>]{1,80}(?:[ \t]+ou[ \t]+[^\s:<>]{1,80}){0,2}$/iu.test(value))return null;
  if(seen.has(label))return null;
  seen.add(label);
  if(label==='ip'){
   if(!/^(?:\d{1,3}\.){3}\d{1,3}$/.test(value)||value.split('.').some(part=>Number(part)>255))return null;
   note.ip=value;
   note.quote=text.slice(match.index!,end).trim();
  }else note.privateValues=[...(note.privateValues??[]),...value.split(/\s+ou\s+/i)];
 }
 return note;
}

export function hasSecrets(text:string) {
 return /-----BEGIN (?:RSA |OPENSSH |EC )?PRIVATE KEY-----|(?:api[_-]?key|secret|senha|password|token|authorization)\s*[:=]\s*(?:bearer\s+)?(?:["'][^"'\r\n]{12,}["']|[^\s"']{12,})|(?:ghp|gho|ghu|ghs|ghr)_[a-z0-9]{30,}|github_pat_[a-z0-9_]{25,}|sk-[a-z0-9_-]{20,}|AKIA[0-9A-Z]{16}/i.test(text);
}
// Infrastructure secrets are a separate category; knowledge must exclude both.
export function hasInfrastructureSecrets(text:string){
 return /-----BEGIN [^\r\n]*PRIVATE KEY-----|(?:api[_-]?key|secret|token|authorization)\s*[:=]\s*(?:bearer\s+)?(?:["'][^"'\r\n]{12,}["']|[^\s"']{12,})|(?:ghp|gho|ghu|ghs|ghr)_[a-z0-9]{30,}|github_pat_[a-z0-9_]{25,}|sk-[a-z0-9_-]{20,}|AKIA[0-9A-Z]{16}/i.test(text);
}
/** Content intended for publication or delivery cannot contain passwords,
 * including documented equipment defaults. */
export function hasKnowledgeSecrets(text:string):boolean{
 return hasSecrets(text)||hasInfrastructureSecrets(text)||hasPasswordLiteral(text);
}

/** Legacy access-only records may expose only their exact IP field.
 * Quarantine mixed procedures rather than removing a potentially critical step. */
export function projectKnowledgeContent(content:string):string|null{
 if(hasInfrastructureSecrets(content))return null;
 const note=parseAccessNote(content);
 if(note)return note.quote&&!containsAccessSecret(note.quote,content)?note.quote:null;
 return hasKnowledgeSecrets(content)?null:content;
}
export function safeKnowledgeSource<T extends {title:string;content:string;completeDocument?:boolean;excerpts?:string[]}>(source:T):T|null{
 if(hasKnowledgeSecrets(source.title))return null;
 const content=projectKnowledgeContent(source.content);
 if(content===null||containsAccessSecret(source.title,source.content)||source.excerpts?.some(text=>hasKnowledgeSecrets(text)||containsAccessSecret(text,source.content)))return null;
 return content===source.content?source:{...source,content,completeDocument:false};
}

/** A known private value from an access record must not survive projection
 * under a different label or as an unlabelled response. */
export function containsAccessSecret(text:string,original:string):boolean{
 const values=parseAccessNote(original)?.privateValues??[];
 const normalized=text.toLocaleLowerCase('pt-BR');
 return values.some(value=>normalized.includes(value.toLocaleLowerCase('pt-BR')));
}

export function hasUnsafeStoredCitation(value:unknown):boolean{
 if(!Array.isArray(value))return true;
 return value.some(source=>!source||typeof source.title!=='string'||hasKnowledgeSecrets(source.title)||
  (source.excerpts!==undefined&&(!Array.isArray(source.excerpts)||source.excerpts.some((text:unknown)=>typeof text!=='string'||hasKnowledgeSecrets(text)))));
}
