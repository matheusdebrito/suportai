import {test} from 'node:test';
import assert from 'node:assert/strict';
import {continuesActiveSubjectFrame} from './investigation-dialogue.js';

const orvalho={id:'a',topic:'Formato e intervalo do terminal Orvalho',equipmentOrSystem:'terminal Orvalho',environment:null,supportPreference:'adaptive' as const};
const cracha={id:'b',topic:'Emissão de crachá temporário para acesso ao laboratório Nimbo',equipmentOrSystem:'crachá temporário',environment:'laboratório Nimbo',supportPreference:'guided' as const};

test('a parameter follow-up about the active system keeps the same investigation',()=>{
 assert.equal(continuesActiveSubjectFrame(orvalho,'E a sincronização externa, fica como?','Sincronização externa do terminal Orvalho'),true);
 assert.equal(continuesActiveSubjectFrame(orvalho,'E o intervalo, qual é?','Intervalo do terminal Orvalho'),true);
});

test('a different symptom, incident or system is not forced into the active investigation',()=>{
 assert.equal(continuesActiveSubjectFrame(cracha,'A impressão aqui no Nimbo também saiu toda em branco, me ajuda?','Impressão em branco no Nimbo'),false);
 assert.equal(continuesActiveSubjectFrame(orvalho,'E agora o Orvalho não liga mais','Orvalho não liga'),false);
 assert.equal(continuesActiveSubjectFrame(orvalho,'E a sincronização externa do outro sistema?','Sincronização externa do outro sistema'),false);
 assert.equal(continuesActiveSubjectFrame(orvalho,'Mudando de assunto: e o backup?','Backup do ambiente'),false);
 assert.equal(continuesActiveSubjectFrame(undefined,'E a sincronização externa?','Sincronização externa'),false);
});
