export interface Peer {x:number;y:number;flip:boolean;ping:number;frame:number;echoX:number|null;echoY:number|null}
export interface SharedBot {disabled:boolean;hackUntil:number;stunUntil:number}
export interface Snapshot {code:string;level:string;done?:number;complete?:boolean;banks:Record<string,string>;phase:number;revision:number;bots:Record<string,SharedBot>;serverTime:number;peers:Peer[];players:number;ack?:number;id?:string}
interface Op {seq:number;kind:'wire'|'phase'|'ping'|'hack'|'disable'|'stun'|'finish';bank?:string;robot?:number;duration?:number}
async function post(action:string,data:unknown):Promise<Snapshot> {const response=await fetch(`/coop/${action}`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),signal:AbortSignal.timeout(1800)});const result=await response.json();if(!response.ok)throw Error(result.error??'Co-op unavailable');return result as Snapshot;}
/** The room this browser is in. Survives level changes so the pair stays together across stages. */
let session:{id:string;code:string}|null=null;
export class CoopClient {
 /** Called once when the room moves to another stage, or finishes the campaign. */
 onStage?:(s:Snapshot)=>void;private staged=false;
 snapshot:Snapshot|null=null;status='Solo';private id='';private queue:Op[]=[];private seq=0;private generation=0;private timer:ReturnType<typeof setInterval>|undefined;private busy=false;private failures=0;private lastOk=0;
 constructor(private level:string,private position:()=>Omit<Peer,'ping'>,private onSnapshot:(s:Snapshot)=>void,private notice:(msg:string)=>void){}
 get active(){return !!this.id;}
 get peers():Peer[]{return this.snapshot&&Date.now()-this.lastOk<4000?this.snapshot.peers:[];}
 async join(code:string,banks:Record<string,string>,phase:number){this.leave();const g=this.generation;this.status='Connecting';try{const s=await post('join',{code:code.trim(),level:this.level,banks,phase});if(g!==this.generation){if(s.id)void post('leave',{id:s.id,code:s.code}).catch(()=>{});return;}if(!s.id)throw Error('Invalid room');this.id=s.id;session={id:s.id,code:s.code};this.apply(s);this.timer=setInterval(()=>void this.tick(),100);void this.tick();this.notice(`Room ${s.code} ready — share code with partner`);}catch(e){if(g===this.generation){this.leave();this.status=e instanceof Error?`Solo — ${e.message}`:'Solo — co-op unavailable';this.notice(this.status);}}}
 send(kind:Op['kind'],bank?:string,robot?:number,duration?:number){if(!this.active)return false;if(this.queue.length>=16)return false;this.queue.push({kind,bank,robot,duration,seq:++this.seq});return true;}
 pending(kind:Op['kind'],robot:number){return this.queue.some(o=>o.kind===kind&&o.robot===robot);}
 private apply(s:Snapshot){for(const p of s.peers)if(p.ping)p.ping=Date.now()-(s.serverTime-p.ping);this.snapshot=s;this.lastOk=Date.now();this.status=`ROOM ${s.code} | ${s.peers.length+1}/2${s.done?` | AT EXIT ${s.done}/${s.players}`:''}`;if((s.level!==this.level||s.complete)&&!this.staged){this.staged=true;this.onStage?.(s);return;}this.onSnapshot(s);}
 private async tick(){if(this.busy||!this.id||!this.snapshot)return;this.busy=true;const g=this.generation;try{const s=await post('sync',{id:this.id,code:this.snapshot.code,level:this.level,...this.position(),ops:this.queue});if(g!==this.generation)return;this.failures=0;this.queue=this.queue.filter(o=>o.seq>(s.ack??0));this.apply(s);}catch{if(g===this.generation&&++this.failures>=2){this.leave();this.notice('Co-op connection lost; continuing solo with last circuit state.');}}finally{if(g===this.generation)this.busy=false;}}
 leave(){const id=this.id,code=this.snapshot?.code;this.generation++;clearInterval(this.timer);this.id='';this.snapshot=null;this.queue=[];this.seq=0;this.failures=0;this.busy=false;this.status='Solo';session=null;if(id&&code)void post('leave',{id,code}).catch(()=>{});}
 /** Leave the carried-over room for good (back to menus, game over, campaign done). */
 static endSession(){const s=session;session=null;if(s)void post('leave',s).catch(()=>{});}
 /** Stop syncing without leaving the room: the next stage's client picks the session up. */
 detach(){this.generation++;clearInterval(this.timer);this.id='';this.queue=[];}
 /** Rejoin the room carried over from the previous stage, if any. */
 resume(){if(!session||this.id)return;this.id=session.id;this.snapshot={code:session.code,level:this.level,banks:{},phase:0,revision:0,bots:{},serverTime:Date.now(),peers:[],players:2};this.status=`ROOM ${session.code}`;this.timer=setInterval(()=>void this.tick(),100);void this.tick();this.notice(`Co-op: continuing together in room ${session.code}`);}
}
