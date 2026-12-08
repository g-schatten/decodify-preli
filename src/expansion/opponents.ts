export type BotKind='sentinel'|'guardian'|'mimic'|'stalker'|'drone';
export type BotMode='patrol'|'track'|'windup'|'strike'|'recover'|'stunned'|'friendly';
export interface Brain {mode:BotMode; until:number; direction:number; origin:number; target:number; pressure:number}
export interface Observation {now:number; x:number; anchor:number; playerX:number; playerY:number; y:number; playerVX:number; deaths:number; kind:BotKind; friendly:boolean; stunned:boolean; groundLeft:boolean; groundRight:boolean; dt:number}
export const createBrain=():Brain=>({mode:'patrol',until:0,direction:1,origin:0,target:0,pressure:0});
const clamp=(x:number,a:number,b:number)=>Math.min(b,Math.max(a,x));
/** Bounded deterministic state machine; attacks always telegraph before committing. */
export function think(b:Brain,o:Observation):{x:number;danger:boolean;mode:BotMode} {
 const d=o.playerX-o.x, visible=Math.abs(d)<180&&Math.abs(o.playerY-o.y)<85;
 const canMove=(dir:number)=>dir<0?o.groundLeft:o.groundRight;
 const baseSpeed={sentinel:65,guardian:42,mimic:80,stalker:90,drone:78}[o.kind];const speed=baseSpeed*(o.deaths>=3?.65:1), reach=o.kind==='guardian'?95:130;
 const finish=(x:number,danger=false)=>({x:clamp(x,o.anchor-reach,o.anchor+reach),danger,mode:b.mode});
 if(o.stunned||o.friendly){b.mode=o.stunned?'stunned':'friendly';b.until=o.now;return finish(o.x);}
 if(b.mode==='stunned'||b.mode==='friendly')b.mode='recover',b.until=o.now+.7;
 if(b.mode==='windup'){if(o.now>=b.until){b.mode='strike';b.until=o.now+(o.kind==='guardian'?.46:.36);}else return finish(o.x);}
 if(b.mode==='strike'){if(o.now>=b.until||!canMove(b.direction)){b.mode='recover';b.until=o.now+.9;return finish(o.x);}return finish(o.x+b.direction*(o.kind==='guardian'?155:190)*o.dt,true);}
 if(b.mode==='recover'){if(o.now<b.until)return finish(o.x);b.mode='patrol';}
 if(visible){b.mode='track';b.direction=Math.sign(d)||1; b.pressure=clamp(b.pressure+o.dt,0,2);if(Math.abs(d)<90&&b.pressure>.25){b.mode='windup';b.until=o.now+(o.deaths>=3?1.0:o.kind==='guardian'?.9:o.kind==='stalker'?.55:.65);b.target=clamp(o.playerX+o.playerVX*.18,o.anchor-reach,o.anchor+reach);b.direction=Math.sign(b.target-o.x)||b.direction;b.pressure=0;return finish(o.x);}return finish(o.x+(canMove(b.direction)?b.direction*speed*o.dt:0));}
 b.mode='patrol';b.pressure=0;if(!canMove(b.direction)||Math.abs(o.x-o.anchor)>reach-4)b.direction*=-1;return finish(o.x+(canMove(b.direction)?b.direction*speed*.55*o.dt:0));
}
