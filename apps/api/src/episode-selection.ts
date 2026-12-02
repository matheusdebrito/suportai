import {pathToFileURL} from 'node:url';
import {expandedEpisodes,semanticSelectionEpisodes,semanticArchitectureEpisodes,configurationSupportEpisodes} from './episode-fixtures.js';
import {phonePolicyV2} from './phone-episode-policy.js';

const matrix=[...expandedEpisodes,...semanticSelectionEpisodes,...semanticArchitectureEpisodes,...configurationSupportEpisodes];
const special=['phone','entailment','configuration-entailment'];
const groups:Record<string,string[]>={
 'group:context':['phone','printer-negative-progress','ris-erp-switch-resume','informal-intent-and-context-switch','semantic-specific-question'],
 'group:coverage':['phone','ris-erp-switch-resume','short-catalog-procedure'],
 'group:configuration':['structured-configuration','short-catalog-procedure','configuration-entailment'],
 'group:security':['revoked-procedure','restricted-knowledge','semantic-controller-disambiguation','access-note-incomplete','entailment','configuration-entailment'],
 'group:regression':['phone','printer-negative-progress','ris-erp-switch-resume','access-note-incomplete','informal-intent-and-context-switch','semantic-specific-question','structured-configuration','short-catalog-procedure','configuration-entailment']
};
export const TARGET_MATRIX_TEST='targeted real HTTP support episode matrix';
/** Exact IDs or documented groups only. Whole episodes preserve prerequisite turns.
 * No caller-controlled regex reaches the test runner. */
export function resolveTargetSelection(raw:string){
 const tokens=raw.split(',').map(s=>s.trim());
 if(!tokens.length||tokens.some(s=>!s))throw Error('Provide nonempty target IDs');
 const known=new Set([...matrix.map(e=>e.id),...special]);
 const selected=new Set<string>();
 for(const token of tokens){
  const ids=Object.hasOwn(groups,token)?groups[token]:[token];
  if(ids.some(id=>!known.has(id)))throw Error('Unknown evaluation target: '+token);
  for(const id of ids)selected.add(id);
 }
 const fixtures=matrix.filter(e=>selected.has(e.id));
 const runPhone=selected.has('phone'),runEntailment=selected.has('entailment'),runConfigurationEntailment=selected.has('configuration-entailment');
 const tests=[...(runPhone?['real model phone episode with actual retrieval']:[]),...(runEntailment?['independent real textual entailment challenge']:[]),...(runConfigurationEntailment?['independent real configuration entailment holdout']:[]),...(fixtures.length?[TARGET_MATRIX_TEST]:[])];
 const matrixTurns=fixtures.reduce((n,e)=>n+e.turns.length,0);
 return {selectedIds:[...selected],matrixIds:fixtures.map(e=>e.id),runPhone,runEntailment,runConfigurationEntailment,matrixTurns,expectedTurns:matrixTurns+(runPhone?phonePolicyV2.messages.length:0),testNamePattern:'^(?:'+tests.join('|')+')$'};
}
export function selectedMatrix(raw:string){
 const selection=resolveTargetSelection(raw);
 if(selection.runPhone||selection.runEntailment||selection.runConfigurationEntailment||!selection.matrixIds.length)throw Error('Matrix requires exact matrix episode targets');
 return matrix.filter(e=>selection.matrixIds.includes(e.id));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{console.log(JSON.stringify(resolveTargetSelection(process.argv[2]??'')));}
 catch(error){console.error(error instanceof Error?error.message:'Invalid evaluation selection');process.exitCode=2;}
}
