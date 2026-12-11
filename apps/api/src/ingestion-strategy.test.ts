import {test} from 'node:test';
import assert from 'node:assert/strict';
import {chunks} from './chunking.js';
import {ACTIVE_INGESTION_STRATEGY,LEGACY_INGESTION,CONTEXTUAL_INGESTION,documentSections,ingestionManifest,ingestionSettings,prepareIngestion,contextualEmbeddingInput} from './ingestion-strategy.js';
import {collectPreparedIndexEmbeddings} from './index-embeddings.js';

const settings=ingestionSettings('text-embedding-3-small',1536,CONTEXTUAL_INGESTION);
const example='# Operação\n## Parâmetros\nNome da conexão: Nuvem - Adm\nGateway remoto: 192.0.2.40\n- [ ] Porta Customizada: 8443\n- [x] Registrar teste\nNão altere o perfil.\n';

test('SA01.3-C: baseline stays byte-identical and is the only active worker strategy',()=>{
 assert.equal(ACTIVE_INGESTION_STRATEGY,LEGACY_INGESTION);
 for(const body of [example,example.replace(/\n/g,'\r\n'),'Linha sem título.\n'.repeat(150)]){
  const prepared=prepareIngestion('Manual sintético',body,ingestionSettings(settings.embeddingModel,settings.embeddingDimensions));
  assert.deepEqual(prepared.chunks.map(c=>c.content),chunks(body));
  assert.ok(prepared.chunks.every(c=>c.content===c.embeddingInput&&c.sectionOrdinal===null));
 }
});

test('SA01.3-C: hierarchy, sibling identity and heading inside a code fence',()=>{
 const input=['Preâmbulo.','# Área','## Configuração','Campo: 18','~~~md','# Texto dentro de código','~~~','### Verificação','Valide a leitura.','## Configuração','Campo: 22','# Outra área','Conclusão.'].join('\n');
 const sections=documentSections(input);
 assert.equal(sections.map(section=>section.text).join(''),input);
 assert.deepEqual(sections.map(section=>section.path.map(h=>h.title)),[[],['Área'],['Área','Configuração'],['Área','Configuração','Verificação'],['Área','Configuração'],['Outra área']]);
 assert.equal(new Set(sections.map(section=>section.ordinal)).size,sections.length);
 const batch=prepareIngestion('Manual de bancada',input,settings);
 assert.ok(batch.chunks.some(chunk=>chunk.content.includes('# Texto dentro de código')&&chunk.sectionPath.at(-1)?.title==='Configuração'));
 assert.ok(batch.chunks.every((c,i)=>c.ordinal===i));
});

test('SA01.3-C: contextual embedding preserves original evidence, markers and scope',async()=>{
 const title='Manual de conexão';
 const input=example.replace(/\n/g,'\r\n');
 const batch=prepareIngestion(title,input,{...settings,size:125,overlap:20});
 const body=batch.chunks.map(chunk=>chunk.content).join('');
 assert.equal(body,example);
 const port=batch.chunks.find(c=>c.content.includes('- [ ] Porta Customizada: 8443'))!;
 assert.ok(port);
 assert.deepEqual(port.sectionPath.map(h=>h.title),['Operação','Parâmetros']);
 assert.ok(port.embeddingInput.includes('Documento: Manual de conexão'));
 assert.ok(port.embeddingInput.includes('Operação'));
 assert.ok(port.embeddingInput.includes('Parâmetros'));
 assert.ok(port.embeddingInput.endsWith(port.content));
 assert.doesNotMatch(body,/Documento: Manual de conexão/);
 const inputs:string[]=[];
 const result=await collectPreparedIndexEmbeddings(batch,async()=>true,async input=>{inputs.push(input);return {status:'disabled'};});
 assert.deepEqual(inputs,batch.chunks.map(c=>c.embeddingInput));
 assert.equal(result?.summary.mode,'disabled');
 assert.equal(result?.vectors.length,batch.chunks.length);
});

test('SA01.3-C: absent headings, title ablations and repeated title deduplication',()=>{
 const bare=prepareIngestion('Calendário', 'Vagas: 18\nNão inscrever sem revisão.',settings);
 assert.deepEqual(bare.chunks[0].sectionPath,[]);
 assert.equal(bare.chunks[0].embeddingInput,'Documento: Calendário\n\nVagas: 18\nNão inscrever sem revisão.');
 const heading='# Calendário\nVagas: 18';
 const path=[{level:1,title:'Calendário'}];
 assert.equal(contextualEmbeddingInput('Calendário',path,heading),heading);
 assert.equal(contextualEmbeddingInput('Calendário',path,'Vagas: 18','none'),'Vagas: 18');
 assert.equal(contextualEmbeddingInput('Manual',path,'Vagas: 18','title'),'Documento: Manual\n\nVagas: 18');
 assert.equal(contextualEmbeddingInput('Manual',path,'Vagas: 18','section'),'Seção: Calendário\n\nVagas: 18');
});

test('SA01.3-C: long tables repeat real headers; long headings and lines retain content',()=>{
 const header='| Campo | Valor |\n| --- | --- |\n';
 const rows=Array.from({length:30},(_,i)=>'| Campo '+i+' | valor-'+i+' |\n');
 const heading='# '+('Seção muito longa '.repeat(15))+'\n';
 const text=heading+header+rows.join('');
 const batch=prepareIngestion('Tabela fictícia',text,{...settings,size:140,overlap:20});
 assert.ok(batch.chunks.every(c=>c.content.length<=140&&c.content.trim()));
 for(const row of rows){
  const found=batch.chunks.find(c=>c.content.includes(row));
  assert.ok(found,row);assert.ok(found.content.includes(header));
 }
 assert.ok(batch.chunks.some(c=>c.content.includes('Seção muito longa')));
 assert.ok(batch.chunks.every(c=>c.sectionPath[0].title===heading.slice(2).trim()));
 const long='x'.repeat(620)+'Z';
 const split=prepareIngestion('Linha',long,{...settings,size:140,overlap:20});
 assert.equal(split.chunks.at(-1)?.content.at(-1),'Z');
 assert.ok(split.chunks.length<10);
});

test('SA01.3-C: limits, secret rejection before provider requests, and partial embeddings',async()=>{
 assert.throws(()=>prepareIngestion('Manual','   ',settings));
 assert.throws(()=>prepareIngestion('Manual',example,{...settings,size:20,overlap:20}));
 assert.throws(()=>prepareIngestion('password=Ficticia12345!',example,settings),/credencial/);
 assert.throws(()=>prepareIngestion('Manual','Senha: ficticia12345',settings),/credencial/);
 const batch=prepareIngestion('Manual',example,{...settings,size:125,overlap:20});
 let calls=0;
 const result=await collectPreparedIndexEmbeddings(batch,async()=>true,async()=>++calls===1?
  {status:'available',vector:[1,...Array<number>(1535).fill(0)]}:{status:'failed',reason:'provider_error'});
 assert.equal(result?.summary.mode,'partial');
 assert.equal(result?.summary.embeddedChunks,1);
 assert.equal(result?.vectors[1],null);
 let leases=0;
 assert.equal(await collectPreparedIndexEmbeddings(batch,async()=>++leases===1,async()=>({status:'disabled'})),null);
 const tampered={...batch,chunks:[{...batch.chunks[0],embeddingInput:'Senha: ficticia12345'}]};
 await assert.rejects(collectPreparedIndexEmbeddings(tampered,async()=>true,async()=>{throw Error('must not call provider');}),/credencial/);
});

test('SA01.4-C: configuration identity is deterministic and changes with each index-affecting parameter',()=>{
 const baseline=ingestionManifest(ingestionSettings(settings.embeddingModel,settings.embeddingDimensions));
 const candidate=ingestionManifest(settings);
 assert.equal(candidate.configurationHash,ingestionManifest({...settings}).configurationHash);
 assert.notEqual(baseline.configurationHash,candidate.configurationHash);
 for(const variant of [{...settings,size:900},{...settings,overlap:90},{...settings,embeddingModel:'another-synthetic-model'},{...settings,embeddingDimensions:768}]){
  assert.notEqual(ingestionManifest(variant).configurationHash,candidate.configurationHash);
 }
 assert.equal(candidate.configurationHash.length,64);
});


test('SA01.3-C: bounded segmentation preserves supplementary Unicode and rejects excessive output',()=>{
 const input='🌿'.repeat(100)+' fim';
 const prepared=prepareIngestion('Manual',input,{...settings,size:65,overlap:9});
 assert.equal(prepared.chunks.at(-1)?.content.endsWith(' fim'),true);
 for(const chunk of prepared.chunks){
  assert.doesNotMatch(chunk.content,/[\uD800-\uDBFF]$/);
  assert.doesNotMatch(chunk.content,/^[\uDC00-\uDFFF]/);
 }
 assert.throws(()=>prepareIngestion('Manual','x'.repeat(10000),{...settings,size:10,overlap:0}),/limite/);
});


test('SA01.3-C: headings with no body travel with descendant evidence instead of occupying retrieval slots',()=>{
 const text='# Operação\n## Inspeção\n'+Array.from({length:20},(_,i)=>'Registro '+i+': anote o resultado.\n').join('')+'## Verificação\nResultado: 18\n';
 const prepared=prepareIngestion('Manual',text,{...settings,size:120,overlap:10});
 assert.equal(prepared.chunks.map(chunk=>chunk.content).join(''),text);
 assert.ok(prepared.chunks.every(chunk=>chunk.content.split('\n').some(line=>line.trim()&&!/^#{1,6}\s/.test(line))));
 assert.ok(prepared.chunks[0].content.startsWith('# Operação\n## Inspeção\nRegistro 0'));
 assert.deepEqual(prepared.chunks[0].sectionPath.map(heading=>heading.title),['Operação','Inspeção']);
 assert.ok(prepared.chunks.some(chunk=>chunk.content.includes('Resultado: 18')&&chunk.sectionPath.at(-1)?.title==='Verificação'));
 const table='# Lista\n## Prazos\n| Campo | Prazo |\n| --- | --- |\n'+Array.from({length:12},(_,i)=>'| Item '+i+' | 18 dias |\n').join('');
 const rows=prepareIngestion('Manual',table,{...settings,size:100,overlap:10});
 assert.ok(rows.chunks[0].content.includes('# Lista\n## Prazos\n| Campo | Prazo |'));
 assert.ok(rows.chunks[0].content.includes('| Item 0 | 18 dias |'));
 assert.ok(rows.chunks.every(chunk=>chunk.content.length<=100));
 const shortTable='# Lista\n## Prazos\n| Campo | Prazo |\n| --- | --- |\n| A | 18 dias |\n| B | 20 dias |\n| C | 22 dias |\n';
 const shortRows=prepareIngestion('Manual',shortTable,{...settings,size:90,overlap:10});
 for(const row of ['| A | 18 dias |','| B | 20 dias |','| C | 22 dias |']){
  const owner=shortRows.chunks.find(chunk=>chunk.content.includes(row));
  assert.ok(owner);assert.ok(owner.content.includes('| Campo | Prazo |\n| --- | --- |'));
 }
});
