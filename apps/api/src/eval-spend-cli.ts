import fs from 'node:fs';
import {EvalSpendError,EvalSpendLedger,defaultLedgerPath,type LedgerStatus} from './eval-spend-ledger.js';

/**
 * Operator CLI for the evaluation spend ledger.
 *
 * Examples (run from apps/api):
 *   node --import tsx src/eval-spend-cli.ts --status
 *   node --import tsx src/eval-spend-cli.ts --init-mission --mission baseline-2026-12 --limit-nano 500000000
 *
 * The ledger stays outside the repository by default. `--init-mission` is the
 * only path that creates a ledger; every other command fails closed when the
 * file is missing. Output never includes prompts, documents or API keys.
 */

type Parsed={
  command:'status'|'init-mission'|'seed-pre-mission';
  mission?:string;
  limitNano?:number;
  ledgerPath:string;
  preMissionNano?:number;
  note?:string;
};

function fail(message:string):never{
  throw new EvalSpendError('guard_misconfigured',message);
}

function parse(argv:string[]):Parsed{
  let command:Parsed['command']|undefined;
  let mission:string|undefined;
  let limitNano:number|undefined;
  let ledgerPath=defaultLedgerPath();
  let preMissionNano:number|undefined;
  let note:string|undefined;
  for(let i=0;i<argv.length;i++){
    const arg=argv[i];
    const value=()=>{
      const next=argv[++i];
      if(next===undefined)throw new EvalSpendError('guard_misconfigured','missing value for '+arg);
      return next;
    };
    if(arg==='--status')command='status';
    else if(arg==='--init-mission')command='init-mission';
    else if(arg==='--seed-pre-mission')command='seed-pre-mission';
    else if(arg==='--mission')mission=value().trim();
    else if(arg==='--limit-nano'){
      const raw=value();
      if(!/^[0-9]+$/.test(raw))fail('--limit-nano must be an integer');
      limitNano=Number(raw);
    }
    else if(arg==='--ledger')ledgerPath=value();
    else if(arg==='--pre-mission-nano'){
      const raw=value();
      if(!/^[0-9]+$/.test(raw))fail('--pre-mission-nano must be an integer');
      preMissionNano=Number(raw);
    }
    else if(arg==='--note')note=value();
    else fail('unknown argument: '+arg);
  }
  if(!command)fail('one of --status, --init-mission or --seed-pre-mission is required');
  return {command,mission,limitNano,ledgerPath,preMissionNano,note};
}

function readLedgerIdentity(ledgerPath:string):{missionId:string;limitNanoUsd:number}{
  let raw:unknown;
  try{raw=JSON.parse(fs.readFileSync(ledgerPath,'utf8'));}
  catch{throw new EvalSpendError('ledger_invalid','the mission ledger could not be read');}
  if(!raw||typeof raw!=='object')throw new EvalSpendError('ledger_invalid','the mission ledger has no document');
  const value=raw as {missionId?:unknown;limitNanoUsd?:unknown};
  if(typeof value.missionId!=='string'||!value.missionId)throw new EvalSpendError('ledger_invalid','the mission ledger has no mission');
  if(typeof value.limitNanoUsd!=='number'||!Number.isSafeInteger(value.limitNanoUsd)||value.limitNanoUsd<=0)
    throw new EvalSpendError('ledger_invalid','the mission ledger has no valid limit');
  return {missionId:value.missionId,limitNanoUsd:value.limitNanoUsd};
}

function ledgerFor(args:Parsed,createIfMissing:boolean):EvalSpendLedger{
  let missionId=args.mission;
  let limitNanoUsd=args.limitNano;
  if((!missionId||!limitNanoUsd)&&fs.existsSync(args.ledgerPath)){
    const identity=readLedgerIdentity(args.ledgerPath);
    missionId=missionId??identity.missionId;
    limitNanoUsd=limitNanoUsd??identity.limitNanoUsd;
  }
  if(!missionId)fail('--mission is required');
  if(!limitNanoUsd)fail('--limit-nano is required');
  return new EvalSpendLedger({path:args.ledgerPath,missionId,limitNanoUsd,createIfMissing});
}

function print(status:LedgerStatus){
  console.log(JSON.stringify({ok:true,status},null,2));
}

function main(){
  const args=parse(process.argv.slice(2));
  if(args.command==='init-mission'){
    const ledger=ledgerFor(args,true);
    print(ledger.status());
    return;
  }
  if(args.command==='seed-pre-mission'){
    if(args.preMissionNano===undefined)fail('--pre-mission-nano is required');
    if(!args.note?.trim())fail('--note is required');
    const ledger=ledgerFor(args,false);
    print(ledger.seedPreMission(args.preMissionNano,args.note.trim()));
    return;
  }
  const ledger=ledgerFor(args,false);
  print(ledger.status());
}

try{
  main();
}catch(error){
  if(error instanceof EvalSpendError){
    console.error(JSON.stringify({ok:false,code:error.code,detail:error.detail}));
    process.exitCode=1;
  }else{
    console.error(JSON.stringify({ok:false,code:'unexpected_error'}));
    process.exitCode=1;
  }
}
