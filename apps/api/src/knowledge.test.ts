import {test} from 'node:test';
import assert from 'node:assert/strict';
import {hasSecrets,hasKnowledgeSecrets,chunks} from './knowledge.js';
import {requestsPasswordValue,projectKnowledgeContent,safeKnowledgeSource} from './credential-policy.js';
test('detects private keys and credential-like assignments',()=>{
 assert.equal(hasSecrets('-----BEGIN PRIVATE KEY-----'),true);
 assert.equal(hasSecrets('api_key = abcdefghijklmnop'),true);
 assert.equal(hasSecrets('senha: Senha#Forte@2026!'),true);
 assert.equal(hasSecrets('password="Senha forte! #2026"'),true);
 assert.equal(hasSecrets('token: abcdef!@#0123456789'),true);
 assert.equal(hasSecrets('Senha deve ter pelo menos 12 caracteres.'),false);
 assert.equal(hasSecrets('Authorization: Bearer abcdefghijklmnopqrstuvwxyz'),true);
 assert.equal(hasSecrets('github_pat_abcdefghijklmnopqrstuvwxyz123456'),true);
 assert.equal(hasSecrets('Configure o driver da impressora'),false);
});
test('chunks do not drop final bytes',()=>{
 const text='a'.repeat(2600);
 const parts=chunks(text);
 assert.ok(parts.length>2);
 assert.equal(parts.at(-1)?.endsWith('a'),true);
});

test('SA01.3: chunks preserve checkbox state, fields, literals and conditions',()=>{
 const lines=[
  '# Checklist de ativação',
  '- [ ] Ativar sincronização externa',
  '- [x] Manter modo local',
  'Gateway: 192.0.2.40',
  'Porta: 8443',
  'URL: https://example.test/painel?modo=local',
  'Pré-requisito: não ativar o modo remoto antes de validar o gateway.',
  'Exceção: a opção acima permanece desmarcada em ambiente isolado.'
 ];
 const filler=Array.from({length:12},(_,index)=>`Observação ${index}: registre a leitura antes de continuar.`);
 const parts=chunks([...lines,...filler,...lines].join('\n'),260,40);
 assert.ok(parts.length>2);
 for(const line of lines.slice(1))assert.ok(parts.some(part=>part.includes(line)),line);
 assert.ok(parts.some(part=>part.includes('- [ ] Ativar sincronização externa')));
 assert.ok(parts.some(part=>part.includes('- [x] Manter modo local')));
 assert.equal(parts.some(part=>part.includes('- [x] Ativar sincronização externa')),false);
 for(const part of parts){
  for(const line of part.split('\n')){
   if(line.trim().startsWith('- ['))assert.match(line,/^- \[[ x]\] /);
  }
 }
});

test('SA01.3: Markdown table chunks repeat the header and never start mid-row',()=>{
 const header='| Campo | Valor | Observação |';
 const separator='| --- | --- | --- |';
 const rows=Array.from({length:40},(_,index)=>`| campo_${index} | 192.0.2.${index+1} | condição ${index} |`);
 const parts=chunks([header,separator,...rows].join('\n'),320,60);
 assert.ok(parts.length>2);
 for(const part of parts){
  assert.ok(part.startsWith(header+'\n'+separator+'\n'),'every table chunk keeps the columns');
  for(const line of part.split('\n').filter(Boolean).slice(2))assert.match(line,/^\| campo_\d+ \| 192\.0\.2\.\d+ \| condição \d+ \|$/);
 }
 const body=parts.map(part=>part.split('\n').slice(2).join('\n')).join('\n');
 assert.deepEqual(body.split('\n').filter(Boolean),rows);
});

test('SA01.3: CRLF input is normalized without losing heading context on continuation chunks',()=>{
 const lines=['# Procedimento extenso','- [ ] Não ativar o modo remoto','Siga as etapas abaixo.','x'.repeat(900)];
 const parts=chunks(lines.join('\r\n'),180,30);
 assert.ok(parts.length>2);
 for(const part of parts){
  assert.equal(part.includes('\r'),false);
  assert.ok(part.startsWith('# Procedimento extenso\n'),'continuation chunks keep the section heading');
 }
 assert.ok(parts.some(part=>part.includes('- [ ] Não ativar o modo remoto')));
});

test('publication policy detects short/default passwords without forbidding password-reset instructions',()=>{
 for(const text of ['Senha: x','**Senha padrão:** fixture-short','Use a senha padrão fixture-short.',
  'As senhas documentadas são fixture-short ou fixture-other.','Password = "short"','A senha padrão é fixture-short.'])
  assert.equal(hasKnowledgeSecrets(text),true,text);
 for(const text of ['Senha deve ter pelo menos 12 caracteres.','Qual é a senha?','Redefina a senha pelo menu Segurança.',
  'Use a senha do usuário.','A senha é obrigatória.','IP: 192.0.2.53','Account Active: YES'])
  assert.equal(hasKnowledgeSecrets(text),false,text);
 assert.equal(requestsPasswordValue('Qual a senha do equipamento?'),true);
 assert.equal(requestsPasswordValue('A senha pode ser fixture-short?'),true);
 assert.equal(requestsPasswordValue('Como redefinir a senha do equipamento?'),false);
});

test('legacy access notes expose only an exact address; mixed procedures are quarantined',()=>{
 assert.equal(projectKnowledgeContent('IP: 192.0.2.53 login: fixture-account senha: fixture-short'),'IP: 192.0.2.53');
 assert.equal(projectKnowledgeContent('Abra o painel.\nSenha: fixture-short'),null);
 assert.deepEqual(safeKnowledgeSource({title:'Acesso',content:'IP: 192.0.2.53 senha: fixture-short',completeDocument:true}),
  {title:'Acesso',content:'IP: 192.0.2.53',completeDocument:false});
 assert.equal(projectKnowledgeContent('Redefina a senha pelo menu Segurança.'),'Redefina a senha pelo menu Segurança.');
});


test('a credential-policy fixture preserves the old article but publishes only its safe successor',async()=>{
 const {historicalPhoneEpisode,phonePolicyV2}=await import('./phone-episode-policy.js');
 assert.equal(hasKnowledgeSecrets(historicalPhoneEpisode.article),true);
 assert.equal(hasKnowledgeSecrets(phonePolicyV2.article),false);
 assert.equal(phonePolicyV2.messages.length,5);
});

test('only canonical authorized support references are allowed in password fields; mixed literals remain blocked',()=>{
 for(const text of ['Senha de acesso: Consulte o canal autorizado de suporte.','Authenticate Password: Obtenha pelo canal autorizado de suporte.']){
   const article='Abra o painel.\n'+text;
   assert.equal(hasKnowledgeSecrets(article),false);
   assert.equal(projectKnowledgeContent(article),article);
   assert.equal(projectKnowledgeContent(article+'\nSenha: fixture-only'),null);
   assert.equal(projectKnowledgeContent(article+' fixture-only'),null);
 }
 for(const text of ['Login (fixture-user - fixture-short)','Usuário/senha: fixture-user/fixture-short','Authenticate Password: Ver no sistema fictício','Senha: Consulte o canal autorizado de suporte. fixture-only']){
   assert.equal(hasKnowledgeSecrets(text),true,text);
   assert.equal(projectKnowledgeContent('Abra o painel.\n'+text),null);
 }
});
