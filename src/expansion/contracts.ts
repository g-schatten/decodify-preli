import type {Profile,Telemetry} from '../protocol/model';
export const CONTRACTS = {
 archive:{name:'Archive Hunter',description:'Recover at least one memory',check:(s:Telemetry)=>s.secrets>=1},
 quiet:{name:'Silent Operator',description:'Finish without requesting a hint',check:(s:Telemetry)=>s.hints===0},
 precision:{name:'Clean Signal',description:'Finish with no deaths',check:(s:Telemetry)=>s.deaths===0},
 sprint:{name:'Rapid Relay',description:'Finish within 60 seconds',check:(s:Telemetry)=>s.seconds<=60},
} as const;
export type Contract=keyof typeof CONTRACTS;
export function selectContract(profile:Profile):Contract {return profile==='explorer'?'archive':profile==='speedrunner'?'sprint':profile==='support'?'quiet':'precision';}
