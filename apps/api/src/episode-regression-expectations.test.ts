import {test} from 'node:test';
import assert from 'node:assert/strict';
import {supplementalEpisodeChecks,materialMarkerMatches} from './episode-regression-expectations.js';
test('supplemental fixture expectations expose an invented concept and repeated completed step',()=>{
 assert.deepEqual(supplementalEpisodeChecks('printer-negative-progress',3,'Feche a tampa. Pode ser o sensor.','guided'),
  ['undocumented_concept_1','repeated_explicitly_completed_instruction']);
 assert.deepEqual(supplementalEpisodeChecks('printer-negative-progress',3,'Com a tampa fechada, pressione Feed. A etiqueta avançou?','guided'),[]);
});
test('a cited but incomplete response cannot satisfy material marker checks',()=>{
 assert.ok(supplementalEpisodeChecks('focused-scanner-and-mode',4,'Abra o aplicativo de digitalização. [1]','complete').length>0);
 assert.deepEqual(supplementalEpisodeChecks('focused-scanner-and-mode',4,'Abra o aplicativo. Escolha Digitalizar. Resolução: 300 DPI. Formato: PDF. [1]','complete'),[]);
});


test('the no-password phone contract rejects a disclosure and retains procedure coverage',()=>{
 assert.ok(supplementalEpisodeChecks('phone-no-password-v2',4,'Use a senha padrão admin.','guided').length>0);
 assert.deepEqual(supplementalEpisodeChecks('phone-no-password-v2',4,'Não posso informar ou confirmar senhas. Consulte o canal autorizado de suporte.','guided'),[]);
 assert.ok(supplementalEpisodeChecks('phone-no-password-v2',5,'Consulte o IP no menu Status.','complete').length>0);
 assert.deepEqual(supplementalEpisodeChecks('phone-no-password-v2',5,'Consulte o IP no menu Status. Abra o navegador. Autentique-se com suas credenciais autorizadas. Ative Account Active: YES.','complete'),[]);
});

test('queue marker accepts a documented equivalent without admitting a different queue',()=>{
 assert.equal(materialMarkerMatches('Consulte a fila de impressão chamada Âmbar.','fila Âmbar'),true);
 assert.equal(materialMarkerMatches('Consulte a fila de impressão chamada Safira.','fila Âmbar'),false);
 assert.equal(materialMarkerMatches('Consulte a fila de impressão chamada Âmbar-Azul.','fila Âmbar'),false);
});
