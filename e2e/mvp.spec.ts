import {test,expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {spawn,type ChildProcess} from 'node:child_process';
import {PDFDocument,StandardFonts} from 'pdf-lib';

test('cadastro, primeiro acesso, conhecimento, conversa e feedback sobrevivem ao reload',async({page})=>{
 const adminEmail=process.env.E2E_ADMIN_EMAIL||'e2e-admin@example.test';
 const adminPassword=process.env.E2E_ADMIN_PASSWORD||'E2e-Secure-Password-Example-123!';
 const memberEmail='e2e-'+Date.now()+'@example.test';
 const memberPassword='Mvp-Secure-Password-Example-123!';
 const documentTitle='Procedimento de homologação '+Date.now();
 const question='Como diagnosticar uma falha de NTP?';

 await page.goto('/');
 await expect(page.getByRole('heading',{name:'Seu conhecimento, mais acessível.'})).toBeVisible();
 await page.getByLabel('E-mail').fill(adminEmail);
 await page.getByLabel('Senha').fill(adminPassword);
 await page.getByRole('button',{name:'Entrar'}).click();
 await expect(page.getByRole('button',{name:'Usuários',exact:true})).toBeVisible();
 await page.reload();
 await expect(page.getByRole('button',{name:'Usuários',exact:true})).toBeVisible();

 await page.getByRole('button',{name:'Usuários',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Usuários',exact:true})).toBeVisible();
 await expect(page.getByRole('button',{name:'Novo usuário'})).toBeVisible();
 await page.getByRole('button',{name:'Configurações',exact:true}).click();
 const deptName='Suporte E2E '+Date.now();
 await page.getByRole('button',{name:'Novo departamento'}).click();
 await page.getByLabel('Nome do departamento').fill(deptName);
 await page.getByRole('button',{name:'Criar departamento'}).click();
 await expect(page.locator('.dept-row').filter({hasText:deptName})).toBeVisible();
 await expect(page.getByRole('heading',{name:'Operação do SuportAI'})).toBeVisible();
 await page.getByRole('button',{name:'Usuários',exact:true}).click();
 await page.getByRole('button',{name:'Novo usuário'}).click();
 await page.getByLabel('E-mail').fill(memberEmail);
 // O formulário inicia com perfil Colaborador; não depender do nome acessível das opções.
 await page.getByRole('button',{name:'Criar usuário'}).click();
 const code=page.locator('.temp-code');
 await expect(code).toBeVisible();
 const temporaryCode=(await code.innerText()).trim();
 await page.keyboard.press('Escape');
 await page.getByRole('button',{name:'Ações de '+memberEmail}).click();
 await page.getByRole('menuitem',{name:'Departamentos…'}).click();
 const departmentCheckbox=page.getByRole('checkbox',{name:new RegExp(deptName)});
 await expect(departmentCheckbox).toBeVisible();
 await departmentCheckbox.check();
 const departmentSave=page.waitForResponse(r=>r.url().includes('/departments')&&r.request().method()==='PUT'&&r.ok());
 await page.getByRole('button',{name:'Salvar',exact:true}).click();
 expect((await departmentSave).ok()).toBeTruthy();
 await expect(page.locator('.users-table tr').filter({hasText:memberEmail})).toContainText(deptName);
 await page.getByRole('button',{name:'Ações de '+memberEmail}).click();
 await page.getByRole('menuitem',{name:'Permissões de conhecimento…'}).click();
 const permission=page.getByLabel('Permissão em Conhecimento geral');
 await expect(permission).toHaveValue('READ');
 await permission.selectOption('EDIT');
 const grantSave=page.waitForResponse(r=>r.url().includes('/grants')&&r.request().method()==='POST'&&r.ok());
 await page.getByRole('button',{name:'Salvar alterações'}).click();
 expect((await grantSave).ok()).toBeTruthy();
 await page.keyboard.press('Escape');
 expect(temporaryCode.length).toBeGreaterThan(20);

 // Logout triggers a full navigation to clear sensitive client state.
 const loggedOut=page.waitForResponse(r=>r.url().endsWith('/auth/logout')&&r.request().method()==='POST');
 await page.getByRole('button',{name:'Sair'}).click();
 expect((await loggedOut).ok()).toBeTruthy();
 await expect(page.getByRole('button',{name:'Entrar'})).toBeVisible();
 // Verify the server session is invalidated before explicitly reloading again.
 expect((await page.request.get('/auth/me')).status()).toBe(401);
 await page.reload();
 await expect(page.getByRole('button',{name:'Entrar'})).toBeVisible();
 await page.getByRole('button',{name:'Tenho um código temporário'}).click();
 await page.getByLabel('Código temporário').fill(temporaryCode);
 await page.getByLabel('Nova senha (12+ caracteres)').fill(memberPassword);
 await page.getByRole('button',{name:'Ativar minha conta / trocar senha'}).click();
 await expect(page.getByRole('button',{name:'Conhecimento',exact:true})).toBeVisible();
 await expect(page.getByRole('button',{name:'Usuários',exact:true})).toHaveCount(0);
 await expect(page.getByRole('button',{name:'Revisão',exact:true})).toHaveCount(0);

 await page.getByRole('button',{name:'Conhecimento',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Conhecimento publicado'})).toBeVisible();
 await page.getByRole('button',{name:'Novo conhecimento'}).click();
 await expect(page.getByRole('dialog')).toBeVisible();
 await page.getByRole('textbox',{name:'Título'}).fill(documentTitle);
 await page.getByRole('textbox',{name:'Procedimento'}).fill(
   'Em homologação, valide os servidores DNS e registre a data, a origem, o resultado e o responsável pelo teste.'
 );
 await page.getByRole('button',{name:'Criar rascunho'}).click();
 await expect(page.locator('.draft-row',{hasText:documentTitle})).toBeVisible();

 await page.reload();
 await page.getByRole('button',{name:'Conhecimento',exact:true}).click();
 await expect(page.locator('.draft-row',{hasText:documentTitle})).toBeVisible();

 await page.getByRole('button',{name:'Assistente',exact:true}).click();
 await page.getByPlaceholder('Digite sua pergunta...').fill(question);
 await page.getByRole('button',{name:'Enviar mensagem'}).click();
 await expect(page.locator('.bubble.assistant').last()).toContainText('Não encontrei um procedimento confirmado no cérebro');
 const rating=page.getByRole('button',{name:'Resposta útil'});
 await rating.click();
 await expect(rating).toHaveAttribute('aria-pressed','true');

 await page.reload();
 await expect(page.locator('.conversations-panel .conversation-item').first()).toBeVisible();
 await page.locator('.conversations-panel .conversation-item').first().click();
 await expect(page.locator('.bubble.assistant').last()).toContainText('Não encontrei um procedimento confirmado no cérebro');
 await expect(page.getByRole('button',{name:'Resposta útil'})).toHaveAttribute('aria-pressed','true');
 // Exercise actual persistence, then lose the HTTP response at the browser
 // boundary. Recovering the same key must not append a duplicate turn.
 const recoveryQuestion='Qual o procedimento de inspeção da bancada fictícia?';
 let lostKey:string|undefined;
 let retryKey:string|undefined;
 let dropped=false;
 await page.route('**/conversations/*/messages',async route=>{
   if(route.request().method()!=='POST')return route.continue();
   const key=route.request().headers()['idempotency-key'];
   if(!dropped){
     lostKey=key;dropped=true;
     const response=await route.fetch();
     expect(response.status()).toBe(200);
     await route.abort('failed');
   }else{
     retryKey=key;await route.continue();
   }
 });
 await page.getByPlaceholder('Digite sua pergunta...').fill(recoveryQuestion);
 await page.getByRole('button',{name:'Enviar mensagem'}).click();
 await expect(page.getByRole('button',{name:'Recuperar envio'})).toBeVisible();
 await page.getByRole('button',{name:'Recuperar envio'}).click();
 await expect(page.getByRole('button',{name:'Recuperar envio'})).toHaveCount(0);
 expect(lostKey).toMatch(/^[0-9a-f-]{36}$/);
 expect(retryKey).toBe(lostKey);
 await expect(page.locator('.bubble.user',{hasText:recoveryQuestion})).toHaveCount(1);
 await expect(page.locator('.bubble.assistant')).toHaveCount(2);
 await page.unroute('**/conversations/*/messages');
 page.once('dialog',dialog=>{void dialog.accept();});
 await page.getByRole('button',{name:/Excluir conversa/}).first().click();
 await expect(page.locator('.conversations-panel .conversation-item')).toHaveCount(0);
 await page.reload();
 await expect(page.locator('.conversations-panel .conversation-item')).toHaveCount(0);
});


test.describe('fluxo editorial com worker real',()=>{
 let worker:ChildProcess|undefined;
 test.beforeAll(()=>{
   worker=spawn(process.execPath,['--import','tsx','src/worker.ts'],{
     cwd:'apps/api',
     env:{...process.env,NODE_ENV:'development'},
     stdio:'ignore'
   });
 });
 test.afterAll(()=>{worker?.kill('SIGTERM');});
 test('aprovador publica artigo, identifica duplicidade e publica PDF',async({page})=>{
   test.setTimeout(230_000);
   const title='Procedimento de rede homologado '+Date.now();
   const approverEmail='e2e-approver-'+Date.now()+'@example.test';
   const approverPassword='Mvp-Secure-Approver-Password-123!';
   const pdfName='checklist-de-infraestrutura.pdf';

   await page.goto('/');
   await page.getByLabel('E-mail').fill(process.env.E2E_ADMIN_EMAIL||'e2e-admin@example.test');
   await page.getByLabel('Senha').fill(process.env.E2E_ADMIN_PASSWORD||'E2e-Secure-Password-Example-123!');
   await page.getByRole('button',{name:'Entrar'}).click();
   await page.getByRole('button',{name:'Usuários',exact:true}).click();
   await page.getByRole('button',{name:'Novo usuário'}).click();
   await page.getByLabel('E-mail').fill(approverEmail);
   await page.getByLabel('Perfil',{exact:true}).selectOption('APPROVER');
   await page.getByRole('button',{name:'Criar usuário'}).click();
   const temporary=(await page.locator('.temp-code').innerText()).trim();
   expect(temporary.length).toBeGreaterThan(20);
   await page.keyboard.press('Escape');
   await page.getByRole('button',{name:'Ações de '+approverEmail}).click();
   await page.getByRole('menuitem',{name:'Permissões de conhecimento…'}).click();
   const permission=page.getByLabel('Permissão em Conhecimento geral');
   await expect(permission).toHaveValue('READ');
   await permission.selectOption('APPROVE');
   const grantSave=page.waitForResponse(r=>r.url().includes('/grants')&&r.request().method()==='POST'&&r.ok());
   await page.getByRole('button',{name:'Salvar alterações'}).click();
   expect((await grantSave).ok()).toBeTruthy();
   await page.keyboard.press('Escape');
   await page.getByRole('button',{name:'Sair'}).click();
   await page.getByRole('button',{name:'Tenho um código temporário'}).click();
   await page.getByLabel('Código temporário').fill(temporary);
   await page.getByLabel('Nova senha (12+ caracteres)').fill(approverPassword);
   await page.getByRole('button',{name:'Ativar minha conta / trocar senha'}).click();
   await expect(page.getByRole('button',{name:'Revisão',exact:true})).toBeVisible();

   const waitIndexed=async(documentTitle:string)=>{
     await expect.poll(async()=>{
       const response=await page.request.get('http://localhost:5173/knowledge/mine');
       const data=await response.json() as {drafts:{title:string;status:string;index_status:string}[]};
       // Multiple versions can share a title; only wait for the new DRAFT.
       return data.drafts.find(d=>d.title===documentTitle&&d.status==='DRAFT')?.index_status||'MISSING';
     },{timeout:60_000,intervals:[500,1000,1500]}).toBe('READY');
   };

   await page.getByRole('button',{name:'Conhecimento',exact:true}).click();
   await page.getByRole('button',{name:'Novo conhecimento'}).click();
   await page.getByRole('textbox',{name:'Título'}).fill(title);
   await page.getByRole('textbox',{name:'Procedimento'}).fill(
     'Confira o DNS em cada ambiente de homologação, registre os endereços consultados e valide os testes de conectividade.'
   );
   await page.getByRole('button',{name:'Criar rascunho'}).click();
   await waitIndexed(title);
   await page.getByRole('button',{name:'Atualizar',exact:true}).click();
   const draft=page.locator('.draft-row',{hasText:title});
   await expect(draft).toContainText('READY');
   await draft.getByRole('button',{name:'Ações de '+title}).click();
   await page.getByRole('menuitem',{name:'Enviar para revisão'}).click();
   await page.getByRole('button',{name:'Revisão',exact:true}).click();
   const submitted=page.locator('.review',{hasText:title});
   await expect(submitted).toBeVisible();
   await submitted.getByRole('button',{name:'Publicar'}).click();

   await page.getByRole('button',{name:'Conhecimento',exact:true}).click();
   await expect(page.locator('.knowledge-table tr',{hasText:title})).toBeVisible();
   await page.getByRole('button',{name:'Novo conhecimento'}).click();
   await page.getByRole('textbox',{name:'Título'}).fill(title);
   await page.getByRole('textbox',{name:'Procedimento'}).fill(
     'Este segundo rascunho de DNS tem o mesmo título e deve solicitar reconhecimento explícito de duplicidade.'
   );
   await page.getByRole('button',{name:'Criar rascunho'}).click();
   await expect(page.locator('.duplicate-panel')).toBeVisible();
   await expect(page.locator('.duplicate-item',{hasText:title})).toBeVisible();
   await page.locator('.duplicate-item',{hasText:title}).getByRole('button',{name:'Abrir artigo'}).click();
   await expect(page.locator('.document')).toContainText(title);
   await page.keyboard.press('Escape');
   await page.keyboard.press('Escape');
   await page.getByRole('button',{name:'Novo conhecimento'}).click();

   // Negative uploads exercise the actual browser/API boundary.
   const chooser=page.locator('label.upload input[type=file]');
   await chooser.setInputFiles({name:'forged-upload.txt',mimeType:'text/plain',
     buffer:Buffer.from('%PDF-1.7\\nnot-a-real-pdf')});
   await expect(page.getByRole('alert')).toContainText('Formato não suportado');
   const blankPdf=await PDFDocument.create();
   blankPdf.addPage([600,400]);
   const blankName='sem-texto-'+Date.now()+'.pdf';
   await chooser.setInputFiles({name:blankName,mimeType:'application/pdf',
     buffer:Buffer.from(await blankPdf.save({useObjectStreams:false}))});
   await expect.poll(async()=>{
     const response=await page.request.get('http://localhost:5173/knowledge/mine');
     const result=await response.json() as {drafts:{title:string;index_status:string}[]};
     return result.drafts.find(d=>d.title===blankName)?.index_status;
   },{timeout:30_000}).toBe('FAILED');
   await page.getByRole('button',{name:'Atualizar',exact:true}).click();
   const blankDraft=page.locator('.draft-row',{hasText:blankName});
   await expect(blankDraft).toContainText('FAILED');
   await blankDraft.getByRole('button',{name:'Ações de '+blankName}).click();
   await expect(page.getByRole('menuitem',{name:'Enviar para revisão'})).toHaveCount(0);
   await page.keyboard.press('Escape');
   await page.getByRole('button',{name:'Novo conhecimento'}).click();

   const encryptedName='protegido-'+Date.now()+'.pdf';
   const encrypted=await readFile('apps/api/test-fixtures/encrypted-lab.pdf');
   await chooser.setInputFiles({name:encryptedName,mimeType:'application/pdf',buffer:encrypted});
   await expect.poll(async()=>{
     const response=await page.request.get('http://localhost:5173/knowledge/mine');
     const result=await response.json() as {drafts:{title:string;index_status:string}[]};
     return result.drafts.find(d=>d.title===encryptedName)?.index_status;
   },{timeout:30_000}).toBe('FAILED');
   await page.getByRole('button',{name:'Atualizar',exact:true}).click();
   const encryptedDraft=page.locator('.draft-row',{hasText:encryptedName});
   await expect(encryptedDraft).toContainText('FAILED');
   await encryptedDraft.getByRole('button',{name:'Ações de '+encryptedName}).click();
   await expect(page.getByRole('menuitem',{name:'Enviar para revisão'})).toHaveCount(0);
   await page.keyboard.press('Escape');
   await page.getByRole('button',{name:'Novo conhecimento'}).click();

   const tooLarge=Buffer.alloc(8*1024*1024+8192,0x20);
   tooLarge.write('%PDF-1.7');
   const uploadResponse=page.waitForResponse(r=>r.url().includes('/knowledge/pdfs')&&r.request().method()==='POST');
   await chooser.setInputFiles({name:'mais-de-8mb.pdf',mimeType:'application/pdf',buffer:tooLarge});
   expect((await uploadResponse).status()).toBe(413);
   const pdf=await PDFDocument.create();
   const pagePdf=pdf.addPage([600,400]);
   const font=await pdf.embedFont(StandardFonts.Helvetica);
   pagePdf.drawText('Procedimento de infraestrutura: verifique logs, backups, disponibilidade e integridade do ambiente antes da entrega.',{
     x:30,y:330,size:12,font,maxWidth:540
   });
   const bytes=Buffer.from(await pdf.save({useObjectStreams:false}));
   await page.locator('label.upload input[type=file]').setInputFiles({
     name:pdfName,mimeType:'application/pdf',buffer:bytes
   });
   await waitIndexed(pdfName);
   await page.getByRole('button',{name:'Atualizar',exact:true}).click();
   const pdfDraft=page.locator('.draft-row',{hasText:pdfName});
   await expect(pdfDraft).toContainText('READY');
   await pdfDraft.getByRole('button',{name:'Ações de '+pdfName}).click();
   await page.getByRole('menuitem',{name:'Enviar para revisão'}).click();
   await page.getByRole('button',{name:'Revisão',exact:true}).click();
   const pdfReview=page.locator('.review',{hasText:pdfName});
   await expect(pdfReview).toBeVisible();
   await pdfReview.getByRole('button',{name:'Publicar'}).click();
   await page.getByRole('button',{name:'Conhecimento',exact:true}).click();
   await expect(page.locator('.knowledge-table tr',{hasText:pdfName})).toBeVisible();

   // Revising an article must render its before/after summary without overwriting the live document.
   await page.getByRole('button',{name:'Ações de '+title}).click();
   await page.getByRole('menuitem',{name:'Criar revisão deste artigo'}).click();
   await page.getByRole('textbox',{name:'Procedimento'}).fill('Revisão para homologação: verifique os servidores DNS, confirme a resolução e registre o resultado na auditoria.');
   await page.getByText('Comparar alterações com a versão publicada').click();
   await expect(page.locator('.diff-added')).toContainText('Revisão para homologação');
   await expect(page.locator('.diff-removed')).toContainText('Confira o DNS');
   await page.getByRole('button',{name:'Salvar proposta de revisão'}).click();
   await waitIndexed(title);
   await page.getByRole('button',{name:'Atualizar',exact:true}).click();
   const articleDraft=page.locator('.draft-row',{hasText:title});
   await articleDraft.getByRole('button',{name:'Ações de '+title}).click();
   await page.getByRole('menuitem',{name:'Enviar para revisão'}).click();
   await page.getByRole('button',{name:'Revisão',exact:true}).click();
   const revisionReview=page.locator('.review',{hasText:title});
   await expect(revisionReview).toBeVisible();
   await revisionReview.getByText('O que mudou em relação à versão publicada?').click();
   await expect(revisionReview.locator('.diff-added')).toContainText('Revisão para homologação');
   await revisionReview.getByRole('button',{name:'Publicar'}).click();

   // A published PDF can be updated in-place while its current version stays visible.
   await page.getByRole('button',{name:'Conhecimento',exact:true}).click();
   await page.getByRole('button',{name:'Ações de '+pdfName}).click();
   await page.getByRole('menuitem',{name:'Enviar nova versão deste PDF'}).click();
   const newPdf=await PDFDocument.create();
   const revisedPdfPage=newPdf.addPage([600,400]);
   const pdfFont=await newPdf.embedFont(StandardFonts.Helvetica);
   revisedPdfPage.drawText('Checklist de infraestrutura revisado: registre auditoria, backups, disponibilidade e logs de suporte.',{
     x:30,y:330,size:12,font:pdfFont,maxWidth:540
   });
   await page.locator('label.upload input[type=file]').setInputFiles({
     name:'proposta-corrigida.pdf',mimeType:'application/pdf',
     buffer:Buffer.from(await newPdf.save({useObjectStreams:false}))
   });
   await waitIndexed(pdfName);
   await page.getByRole('button',{name:'Atualizar',exact:true}).click();
   const currentPdfDraft=page.locator('.draft-row',{hasText:pdfName});
   await currentPdfDraft.getByRole('button',{name:'Ações de '+pdfName}).click();
   await page.getByRole('menuitem',{name:'Enviar para revisão'}).click();
   await page.getByRole('button',{name:'Revisão',exact:true}).click();
   const currentPdfReview=page.locator('.review',{hasText:pdfName});
   await currentPdfReview.getByRole('button',{name:'Solicitar ajustes'}).click();
   await currentPdfReview.getByPlaceholder('Escreva um parecer claro para o autor...').fill('Adicione a verificação de integridade dos backups ao checklist de infraestrutura.');
   await currentPdfReview.getByRole('button',{name:'Enviar pedido de ajustes'}).click();
   await page.getByRole('button',{name:'Conhecimento',exact:true}).click();
   const correctionDraft=page.locator('.draft-row',{hasText:pdfName});
   await expect(correctionDraft).toContainText('Ajustes solicitados');
   await expect(correctionDraft).toContainText('verificação de integridade');
   await correctionDraft.getByRole('button',{name:'Ações de '+pdfName}).click();
   await page.getByRole('menuitem',{name:'Enviar PDF corrigido'}).click();
   await expect(page.getByText('Selecionar arquivo corrigido: '+pdfName)).toBeVisible();
   const finalPdf=await PDFDocument.create();
   const finalPage=finalPdf.addPage([600,400]);
   const finalFont=await finalPdf.embedFont(StandardFonts.Helvetica);
   finalPage.drawText('Checklist atualizado: valide a integridade dos backups, analise logs e registre evidencias de cada verificacao.',{
     x:30,y:330,size:12,font:finalFont,maxWidth:540
   });
   await page.locator('label.upload input[type=file]').setInputFiles({
     name:'versao-final.pdf',mimeType:'application/pdf',
     buffer:Buffer.from(await finalPdf.save({useObjectStreams:false}))
   });
   await waitIndexed(pdfName);
   await page.getByRole('button',{name:'Atualizar',exact:true}).click();
   const finalDraft=page.locator('.draft-row',{hasText:pdfName});
   await expect(finalDraft).not.toContainText('Ajustes solicitados');
   await finalDraft.getByRole('button',{name:'Ações de '+pdfName}).click();
   await page.getByRole('menuitem',{name:'Enviar para revisão'}).click();
   await page.getByRole('button',{name:'Revisão',exact:true}).click();
   await page.locator('.review',{hasText:pdfName}).getByRole('button',{name:'Publicar'}).click();
   await page.getByRole('button',{name:'Conhecimento',exact:true}).click();
   await page.getByRole('button',{name:'Ações de '+pdfName}).click();
   await page.getByRole('menuitem',{name:'Ver conteúdo'}).click();
   await expect(page.locator('.document')).toContainText('integridade dos backups');
   await page.keyboard.press('Escape');

   // Archive and restore from the real browser. No archived knowledge can
   // remain visible as a published document between these actions.
   page.once('dialog',dialog=>{void dialog.accept();});
   await page.getByRole('button',{name:'Ações de '+pdfName}).click();
   await page.getByRole('menuitem',{name:'Arquivar documento'}).click();
   await expect(page.locator('.knowledge-table tr',{hasText:pdfName})).toHaveCount(0);

   await page.getByRole('button',{name:'Revisão',exact:true}).click();
   const archivedPdf=page.locator('.draft-item',{hasText:pdfName});
   await expect(archivedPdf).toContainText('Arquivado em');
   page.once('dialog',dialog=>{void dialog.accept();});
   await archivedPdf.getByRole('button',{name:'Restaurar versão publicada'}).click();
   await expect(archivedPdf).toHaveCount(0);

   await page.getByRole('button',{name:'Conhecimento',exact:true}).click();
   await expect(page.locator('.knowledge-table tr',{hasText:pdfName})).toBeVisible();
 });
});

test('navegação responsiva e revisão administrativa',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 await page.goto('/');
 await page.getByLabel('E-mail').fill(process.env.E2E_ADMIN_EMAIL||'e2e-admin@example.test');
 await page.getByLabel('Senha').fill(process.env.E2E_ADMIN_PASSWORD||'E2e-Secure-Password-Example-123!');
 await page.getByRole('button',{name:'Entrar'}).click();
 const menu=page.getByRole('button',{name:'Abrir menu'});
 await expect(menu).toBeVisible();await menu.click();
 await expect(page.getByRole('button',{name:'Revisão',exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Usuários',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Usuários',exact:true})).toBeVisible();
 await expect(page.getByRole('button',{name:'Novo usuário'})).toBeVisible();
 await expect(page.getByRole('heading',{name:'Departamentos',exact:true})).toHaveCount(0);
 await page.getByRole('searchbox').fill('usuario-inexistente@example.test');
 await expect(page.getByText('Nenhum usuário encontrado.')).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBeTruthy();
 await menu.click();await page.getByRole('button',{name:'Revisão',exact:true}).click();
 await expect(menu).toHaveAttribute('aria-expanded','false');
 await menu.click();await page.getByRole('button',{name:'Assistente',exact:true}).click();
 await expect(page.getByPlaceholder('Digite sua pergunta...')).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBeTruthy();
});

test('lista administrativa pagina, filtra e abre as ações pelo menu',async({page})=>{
 await page.goto('/');
 await page.getByLabel('E-mail').fill(process.env.E2E_ADMIN_EMAIL||'e2e-admin@example.test');
 await page.getByLabel('Senha').fill(process.env.E2E_ADMIN_PASSWORD||'E2e-Secure-Password-Example-123!');
 await page.getByRole('button',{name:'Entrar'}).click();
 await page.getByRole('button',{name:'Usuários',exact:true}).click();
 const prefix='page-'+Date.now();
 for(let index=1;index<=11;index++){
  const created=await page.request.post('/admin/users',{
   headers:{origin:process.env.APP_ORIGIN||'http://localhost:5173'},
   data:{email:prefix+'-'+String(index).padStart(2,'0')+'@example.test',role:'USER'}
  });
  expect(created.ok()).toBeTruthy();
 }
 await page.getByRole('searchbox').fill(prefix);
 await expect(page.getByText('Mostrando 1–10 de 11')).toBeVisible();
 await page.getByRole('button',{name:'Próxima'}).click();
 await expect(page.getByText('Mostrando 11–11 de 11')).toBeVisible();
 await page.getByLabel('Por página').selectOption('25');
 await expect(page.getByText('Mostrando 1–11 de 11')).toBeVisible();
 await page.getByRole('button',{name:'Ações de '+prefix+'-01@example.test'}).click();
 await expect(page.getByRole('menuitem',{name:'Permissões de conhecimento…'})).toBeVisible();
 await page.getByRole('menuitem',{name:'Permissões de conhecimento…'}).click();
 await expect(page.getByLabel('Permissão em Conhecimento geral')).toHaveValue('READ');
 await page.keyboard.press('Escape');
});