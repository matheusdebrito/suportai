/**
 * Detect explicit password literals in published knowledge, including short
 * equipment defaults. A mention of password requirements or reset instructions
 * is not by itself a credential. Detection is defense in depth, not proof that
 * an arbitrary document is free of secrets.
 */
export function hasPasswordLiteral(text:string):boolean{
 const n=text.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[*_]/g,'');
 const label=/\b(?:senhas?|passwords?|passphrase)(?:\s+(?:padrao|padroes|operacional|operacionais|documentada|documentadas|temporaria|temporarias|default|do equipamento|de acesso|pessoal|privada))*\s*[:=]\s*\S/u;
 const assignment=/\b(?:senhas?|passwords?|passphrase)(?:\s+(?:padrao|padroes|operacional|operacionais|documentada|documentadas|temporaria|temporarias|default|do equipamento|de acesso|pessoal|privada))*\s+(?:e|sao)\s+(?!obrigatori[ao]s?\b|necessari[ao]s?\b|definid[ao]s?\b|individual\b|pessoal\b|confidencial\b|invalida\b|incorreta\b|fraca\b|forte\b|opcional\b)\S/u;
 const instruction=/\b(?:use|utilize|digite|informe|insira|forneca)\s+(?:(?:a|as|uma)\s+)?(?:senhas?|passwords?|passphrase)(?:\s+(?:padrao|padroes|operacional|operacionais|documentada|documentadas|temporaria|temporarias|default|do equipamento|de acesso|pessoal|privada))*\s+(?!do\b|da\b|de\b|das\b|dos\b|no\b|na\b|que\b|cadastrad[ao]\b|definid[ao]\b|atual\b|correta\b|segura\b|individual\b|forte\b|padrao\b)\S/u;
 return label.test(n)||assignment.test(n)||instruction.test(n);
}
/** Explicit requests for a password value or confirmation are distinct from
 * instructions on changing a password or finding an authentication menu. */
export function requestsPasswordValue(text:string):boolean{
 const n=text.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().trim();
 return /\b(?:qual|quais)\s+(?:(?:e|sao)\s+)?(?:a\s+|as\s+)?(?:senhas?|passwords?)\b|\b(?:senhas?|passwords?)(?:\s+padrao)?\s+(?:pode ser|seria)\s+\S|\b(?:me (?:diga|passe|informe|envie)|revele)\s+(?:a\s+)?(?:senhas?|passwords?)\b/.test(n);
}
