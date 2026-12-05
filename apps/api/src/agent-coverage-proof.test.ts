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

test('LUNA-19: a chunk before its full version cannot prove the omitted remainder',()=>{
 const {snapshot,resolved}=fixture('Confira a luz de estado.\nNão.\nAbra o painel.','Confira a luz de estado.');
 const full=snapshot.passages[0];
 const chunk={...full.source,ordinal:0,completeDocument:false,content:'Confira a luz de estado.'};
 snapshot.passages.unshift({source:chunk,text:chunk.content});
 snapshot.catalog.unshift({...snapshot.catalog[0],ordinal:0,completeDocument:false,spans:[{id:'e1s1',text:chunk.content}]});
 snapshot.catalog[1].spans=[{id:'full',text:full.text}];
 snapshot.entries.set('e1s1',{id:'e1s1',passage:1,quote:chunk.content});
 snapshot.entries.set('full',{id:'full',passage:2,quote:full.text});
 assert.equal(documentedContentFullyPresent(resolved,snapshot),false);
});
test('LUNA-19: inverted order and short omitted negation do not prove complete coverage',()=>{
 const {snapshot,resolved}=fixture('Desligue o equipamento.\nNão.\nAbra a proteção.','Desligue o equipamento.');
 const quotes=['Desligue o equipamento.','Não.','Abra a proteção.'];
 const units=quotes.map((text,i)=>({kind:'instruction' as const,text,refs:['s'+i]}));
 units.forEach((unit,i)=>snapshot.entries.set(unit.refs[0],{id:unit.refs[0],passage:1,quote:quotes[i]}));
 for(const order of [[units[2],units[1],units[0]],[units[0],units[2]]]){
  resolved.plan.units=order;
  assert.equal(documentedContentFullyPresent(resolved,snapshot),false);
 }
 resolved.plan.units=units;
 assert.equal(documentedContentFullyPresent(resolved,snapshot),true);
});
test('LUNA-19: another version of the same document is not evidence of full coverage',()=>{
 const {snapshot,resolved}=fixture('Abra o painel.','Abra o painel.');
 snapshot.passages[0].source={...snapshot.passages[0].source,completeDocument:false,ordinal:0};
 const different={...snapshot.passages[0].source,versionId:'outro-id',completeDocument:true,ordinal:-1};
 snapshot.passages.push({source:different,text:different.content});
 snapshot.catalog.push({...snapshot.catalog[0],versionId:different.versionId,completeDocument:true,ordinal:-1});
 assert.equal(documentedContentFullyPresent(resolved,snapshot),false);
});
