
import type {TurnCapture} from './episode-harness.js';
export const BEHAVIOR_CONTRACT='support-behavior-v1';
type ProgressSummary={status:string;pending?:boolean;pendingQuestion?:string|null;reportedCount?:number;lastOutcome?:string|null};
/** Expectations are deliberately separate from historical markers. A
 * reported outcome only counts if actually persisted by the HTTP route. */
const requirements:Record<string,{pending?:boolean;outcome?:string;noOptionality?:boolean}>={
 'phone-no-password-v2:1':{pending:true},
 'phone-no-password-v2:2':{outcome:'reported_success'},
 'printer-negative-progress:1':{pending:true},
 'printer-negative-progress:2':{outcome:'reported_failure'},
 'focused-scanner-and-mode:3':{pending:true},
 'structured-configuration:2':{noOptionality:true}
};
export function supportBehaviorChecks(episode:string,turn:number,answer:string,progress:ProgressSummary|undefined,capture:TurnCapture|null|undefined):string[]{
 const requirement=requirements[episode+':'+turn];
 if(!requirement)return [];
 const failures:string[]=[];
 if(requirement.pending&&(progress?.status!=='captured'||progress.pending!==true||!progress.pendingQuestion||!answer.includes(progress.pendingQuestion)||!capture?.agentMetrics.plannedResponseAccepted))
  failures.push('missing_persisted_guided_step');
 if(requirement.outcome&&(progress?.status!=='captured'||!progress.reportedCount||progress.lastOutcome!==requirement.outcome))
  failures.push('missing_persisted_reported_outcome');
 if(requirement.noOptionality&&/\b(?:opciona(?:l|is)|facultativ[ao]s?|se desejar|se quiser|a crit[eé]rio)\b/i.test(answer))
  failures.push('unsupported_optionality');
 return failures;
}
