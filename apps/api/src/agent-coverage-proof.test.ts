import {test} from 'node:test';
import assert from 'node:assert/strict';
import {documentedContentFullyPresent} from './agent-verifier.js';
import type {EvidenceSnapshot,ResolvedResponsePlan} from './response-plan.js';
import type {Source} from './retrieval.js';

function fixture(content:string,unitText:string,refs=['e1s1']){
 const source:Source={documentId:'doc-sintetico',versionId:'versao-sintetica',versionNumber:1,ordinal:-1,
  title:'Documento sintético de categoria',content,score:1,completeDocument:true};
 const snapshot:EvidenceSnapshot={
  passages:[{source,text:content}],
  entries:new Map([['e1s1',{id:'e1s1',passage:1,quote:content}]]),
  catalog:[{documentId:source.documentId,versionId:source.versionId,versionNumber:1,title:source.title,ordinal:-1,
   historical:false,completeDocument:true,accessOnly:false,spans:[{id:'e1s1',text:content}]}]
 };
 const resolved:ResolvedResponsePlan={plan:{operation:'Cadastrar categoria',coverage:'sufficient',
  units:[{kind:'instruction',text:unitText,refs}],progress:null},answer:'',units:[],claims:[],versionIds:[source.versionId]};
 return {snapshot,resolved};
}

test('a short complete document fully quoted in the proposal refutes a documented omission',()=>{
 const {snapshot,resolved}=fixture('No portal, abra o menu Registro e escolha a categoria Jade.',
  'No portal, abra o menu Registro e escolha a categoria Jade.');
 assert.equal(documentedContentFullyPresent(resolved,snapshot),true);
});

test('an omitted sentence of the complete document keeps the omission possible',()=>{
 const {snapshot,resolved}=fixture('Abra o menu Registro.\nEscolha a categoria Jade.','Abra o menu Registro.');
 assert.equal(documentedContentFullyPresent(resolved,snapshot),false);
});

test('a paraphrase is not treated as literal proof of full coverage',()=>{
 const {snapshot,resolved}=fixture('Abra o menu Registro e escolha a categoria Jade.','Acesse o cadastro e selecione o item Jade.');
 assert.equal(documentedContentFullyPresent(resolved,snapshot),false);
});

test('a reference outside the complete current document never proves coverage',()=>{
 const {snapshot,resolved}=fixture('Abra o menu Registro.','Abra o menu Registro.',['desconhecido']);
 assert.equal(documentedContentFullyPresent(resolved,snapshot),false);
});
