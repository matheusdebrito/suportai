import {test} from 'node:test';
import assert from 'node:assert/strict';
import {unsupportedNetworkLiterals,unsupportedConfigurationField,unsupportedNumbers} from './answer-evidence.js';

test('only an exact IPv4 address from an authorized excerpt supports an answer',()=>{
 const source=[{content:'Laboratório: DNS 192.0.2.53. Gateway 198.51.100.12.'}];
 assert.deepEqual(unsupportedNetworkLiterals('Use 192.0.2.53.',source),[]);
 assert.deepEqual(unsupportedNetworkLiterals('Use 192.0.2.5.',source),['192.0.2.5']);
 assert.deepEqual(unsupportedNetworkLiterals('Use 198.51.100.1.',source),['198.51.100.1']);
 assert.deepEqual(unsupportedNetworkLiterals('Use 192.0.2.53 e 192.0.2.54.',source),['192.0.2.54']);
});
test('a longer URL is not supported by a shorter URL in a document',()=>{
 const source=[{content:'Instruções fictícias: https://intranet.example.test/manual.'}];
 assert.deepEqual(unsupportedNetworkLiterals('Acesse https://intranet.example.test/manual',source),[]);
 assert.deepEqual(unsupportedNetworkLiterals('Acesse https://intranet.example.test/manual/segredo',source),
   ['https://intranet.example.test/manual/segredo']);
 assert.deepEqual(unsupportedNetworkLiterals('Acesse https://intranet.example.test',source),
   ['https://intranet.example.test']);
});
test('punctuation and case around exact citations are normalized',()=>{
 const source=[{content:'Acesse HTTPS://EXAMPLE.TEST/KB; ou 203.0.113.5.'}];
 assert.deepEqual(unsupportedNetworkLiterals('Veja (https://example.test/kb), IP 203.0.113.5!',source),[]);
 assert.deepEqual(unsupportedNetworkLiterals('Sem endereço aqui',source),[]);
});

test('configuration field values cannot be invented or silently changed',()=>{
 assert.equal(unsupportedConfigurationField('SIP Server: invented.example.test',['SIP Server: sip.example.test']),true);
 assert.equal(unsupportedConfigurationField('SIP Server: sip.example.test',['SIP Server: sip.example.test']),false);
 assert.equal(unsupportedConfigurationField('Account Active: NO',['Account Active: YES']),true);
 assert.equal(unsupportedConfigurationField('Senha: fixture-device-only.',['Senha: fixture-device-only.']),false);
 assert.equal(unsupportedConfigurationField('Senha: Fixture-device-only.',['Senha: fixture-device-only.']),true);
});

test('internal list numbering is not a technical value when each numbered action matches its cited span',()=>{
 const quotes=['1. Consulte o IP no menu Status.','2. Abra o IP no navegador.'];
 assert.equal(unsupportedNumbers('Siga estes passos: 1. Consulte o IP no menu Status do telefone.',quotes),false);
 assert.equal(unsupportedNumbers('O procedimento documentado disponível é: 1. Consulte o IP no menu Status. 2. Abra o IP no navegador.',quotes),false);
 assert.equal(unsupportedNumbers('Siga estes passos: 1. Consulte o IP no menu Status. 2. Abra o IP no navegador.',quotes.slice(0,1)),true);
 assert.equal(unsupportedNumbers('Porta: 1. Consulte o IP no menu Status.',quotes),true);
 assert.equal(unsupportedNumbers('Use o menu 2.',quotes),true);
 assert.equal(unsupportedNumbers('Siga estes passos: 1. Consulte o IP no menu Status. Configure a porta 5071.',[...quotes,'Porta 5070']),true);
 assert.equal(unsupportedNumbers('Siga estes passos: 1. Configure a resolução para 600 DPI.',['1. Configure a resolução para 300 DPI.']),true);
 assert.equal(unsupportedNumbers('Configure a resolução para 300 DPI.',['1. Configure a resolução para 300 DPI.']),false);
});

test('generic explicit assignments and checkbox markers cannot silently change a documented value or state',()=>{
 assert.equal(unsupportedConfigurationField('Formato: JSON',['Formato: CSV']),true);
 assert.equal(unsupportedConfigurationField('Formato: CSV.',['Formato: CSV']),false);
 assert.equal(unsupportedConfigurationField('- [x] Sincronização externa',['- [ ] Sincronização externa']),true);
 assert.equal(unsupportedConfigurationField('- [ ] Sincronização externa',['- [ ] Sincronização externa']),false);
 assert.equal(unsupportedConfigurationField('Escolha conforme necessidade.',['- [ ] Sincronização externa']),false); // semantic audit, not a literal comparison
});

test('descriptive prose following a label is evaluated semantically, not forced into literal assignment',()=>{
 assert.equal(unsupportedConfigurationField('Procedimento: confira se a luz está acesa.',['Procedimento: verifique se a luz de estado está acesa.']),false);
});
