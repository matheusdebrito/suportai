import {test} from 'node:test';
import assert from 'node:assert/strict';
import type OpenAI from 'openai';
import {AgentBudget,DEFAULT_AGENT_LIMITS} from './agent-budget.js';
import {sameDocumentedStatement,literalComposition,parseEntailment,reviewEntailment,entailmentFormat,type EntailmentUnit} from './grounding-entailment.js';
const units:EntailmentUnit[]=[
 {unit:2,statement:'Verifique a luz indicadora.',quotes:['Confira a luz de estado.']},
 {unit:4,statement:'Uma falha do motor explica a luz apagada.',quotes:['Confira a luz de estado.']}
];
const provider=(content:string,calls:any[]=[])=>({chat:{completions:{create:async(request:any)=>{
 calls.push(request);
 return {choices:[{message:{content},finish_reason:'stop'}],usage:{prompt_tokens:30,completion_tokens:12}};
}}}}) as unknown as OpenAI;
test('literal equivalence normalizes formatting but not changes in facts or conditions',()=>{
 assert.equal(sameDocumentedStatement('Confira a luz de estado.','1. Confira a luz de estado.'),true);
 assert.equal(sameDocumentedStatement('Abra o painel.','Não abra o painel.'),false);
 assert.equal(sameDocumentedStatement('Valor: Ativo','Valor: ativo'),false);
 assert.equal(sameDocumentedStatement('Abra o painel.','Abra o painel. Depois, confira a trava.'),false);
});
test('entailment contract is strict, complete and keyed by server units',()=>{
 assert.deepEqual(entailmentFormat(units).json_schema.schema.required,['u2','u4']);
 assert.deepEqual(parseEntailment({u2:'entailed',u4:'unsupported'},units),['entailed','unsupported']);
 for(const raw of [{u2:'entailed'},{u2:'entailed',u4:'entailed',extra:true},{u2:'entailed',u4:'yes'},null])
  assert.equal(parseEntailment(raw,units),null);
});
test('independent audit rejects unsupported causal claims even if adjacent paraphrases are faithful',async()=>{
 const calls:any[]=[],budget=new AgentBudget();
 const result=await reviewEntailment(provider(JSON.stringify({u2:'entailed',u4:'unsupported'}),calls),budget,units);
 assert.deepEqual(result,{status:'unsupported',attempted:true,rejectedUnits:[4],diagnostics:[{unit:4,issue:'unsupported'}],usageObserved:true});
 assert.equal(budget.steps,1);assert.equal(budget.promptTokens,30);assert.equal(budget.completionTokens,12);
 assert.deepEqual(JSON.parse(calls[0].messages[1].content),units.map(u=>({key:'u'+u.unit,statement:u.statement,quotes:u.quotes})));
});
test('incomplete or unavailable audit fails closed and consumes no unallocated model call',async()=>{
 const calls:any[]=[],budget=new AgentBudget({...DEFAULT_AGENT_LIMITS,maxSteps:1});
 assert.deepEqual(await reviewEntailment(provider('{}',calls),budget,units),{status:'unavailable',attempted:true,rejectedUnits:[],usageObserved:true});
 assert.deepEqual(await reviewEntailment(provider('{}',calls),budget,units),{status:'unavailable',attempted:false,rejectedUnits:[],usageObserved:false});
 assert.equal(calls.length,1);
});

test('categorical diagnostics preserve server unit identity and reject invented keys or categories',async()=>{
 const budget=new AgentBudget();
 const result=await reviewEntailment(provider(JSON.stringify({u2:'entailed',u4:'invented_condition'})),budget,units);
 assert.deepEqual(result.diagnostics,[{unit:4,issue:'invented_condition'}]);
 assert.equal(result.status,'unsupported');
 assert.equal(parseEntailment({u2:'entailed',u4:'arbitrary explanation'},units),null);
 assert.equal(parseEntailment({u2:'entailed',u5:'state_mismatch'},units),null);
});


test('LUNA-13: source context is paired with its own quotation and malformed associations fail closed',async()=>{
 const calls:any[]=[],budget=new AgentBudget();
 const contexts=[{title:'Terminal fictício',versionNumber:2,historical:false},{title:'Rotina anterior',versionNumber:1,historical:true}];
 const unit={unit:1,statement:'Confira o indicador do terminal.',quotes:['Confira o indicador.','Consulte a indicação anterior.'],sourceContext:contexts};
 assert.equal((await reviewEntailment(provider('{"u1":"entailed"}',calls),budget,[unit])).status,'supported');
 assert.deepEqual(JSON.parse(calls[0].messages[1].content)[0].sourceContext,contexts);
 for(const sourceContext of [[contexts[0]],[...contexts,{...contexts[0]}],[{...contexts[0],title:'Senha padrão: valor-fixture'},contexts[1]]]){
  const result=await reviewEntailment(provider('{"u1":"entailed"}',calls),budget,[{...unit,sourceContext}]);
  assert.equal(result.status,'unavailable');assert.equal(result.attempted,false);
 }
 assert.equal(calls.length,1);
});

test('LUNA-17: literal composition checks every character including short commands and negations',()=>{
 const quotes=['1. Desligue o equipamento.','2. Abra a proteção.'];
 assert.equal(literalComposition('Desligue o equipamento. Abra a proteção.',quotes),true);
 for(const text of ['Desligue o equipamento. Reinicie.','Não. Desligue o equipamento. Abra a proteção.',
  'Desligue o equipamento. Abra a proteção. Sim.','Abra a proteção. Desligue o equipamento.','Abra a proteção.',
  'Desligue o equipamento. abra a proteção.'])assert.equal(literalComposition(text,quotes),false,text);
 assert.equal(literalComposition('Confira a luz de estado. Reinicie.',['Confira a luz de estado.']),false);
 assert.equal(literalComposition('Não.',['Não.']),true);
});
