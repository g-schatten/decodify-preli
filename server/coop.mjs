import http from 'node:http';
import {randomBytes} from 'node:crypto';
import {readFile,stat} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const order=['1-1','1-2','1-3','1-4','1-5'];
const levels=new Map();for(let i=1;i<=5;i++){const def=JSON.parse(await readFile(resolve(root,`src/levels/world1/1-${i}.json`),'utf8'));levels.set(def.id,def);}
const rooms=new Map();const expiry=25000;const MAX_ROOMS=100;
const token=()=>randomBytes(18).toString('hex');const roomCode=()=>randomBytes(4).toString('hex').toUpperCase();
const finite=(v)=>typeof v==='number'&&Number.isFinite(v);
function clean(){const now=Date.now();for(const [code,r] of rooms){for(const [id,p] of r.players)if(now-p.seen>expiry)r.players.delete(id);if(!r.players.size||now-r.seen>expiry)rooms.delete(code);}}
function snapshot(r,id){return {code:r.code,level:r.level,done:[...r.players.values()].filter(p=>p.done).length,complete:!!r.complete,banks:r.banks,phase:r.phase,revision:r.revision,bots:r.bots,serverTime:Date.now(),peers:[...r.players].filter(([k,p])=>k!==id&&Date.now()-p.seen<5000).map(([,p])=>({x:p.x,y:p.y,flip:p.flip,ping:p.ping,frame:p.frame,echoX:p.echoX,echoY:p.echoY})),players:r.players.size};}
function reply(res,status,data){res.writeHead(status,{'content-type':'application/json','cache-control':'no-store'});res.end(JSON.stringify(data));}
async function body(req){let raw='';for await(const c of req){raw+=c;if(raw.length>8192)throw Error('Request too large');}return JSON.parse(raw||'{}');}
export function createCoopServer({staticRoot=resolve(root,'dist')}={}){return http.createServer(async(req,res)=>{
 try {const url=new URL(req.url,'http://localhost');if(url.pathname.startsWith('/coop/')){
 if(req.method!=='POST')return reply(res,405,{error:'POST required'});const b=await body(req);clean();const now=Date.now();const action=url.pathname.slice(6);
 if(action==='join'){
  const def=levels.get(b.level);if(!def)return reply(res,400,{error:'Co-op supports campaign levels 1–5'});
  let r;if(b.code){r=rooms.get(String(b.code).toUpperCase());if(!r)return reply(res,404,{error:'Room not found'});if(r.level!==b.level)return reply(res,409,{error:`Room is playing ${r.level}. Select that level first.`});if(r.players.size>=2)return reply(res,409,{error:'Room is full'});if(r.complete)return reply(res,409,{error:'That room finished the campaign'});}
  else {if(rooms.size>=MAX_ROOMS)return reply(res,503,{error:'Room capacity reached'});let code=roomCode();while(rooms.has(code))code=roomCode();r={code,level:b.level,banks:{},phase:0,revision:0,bots:{},players:new Map(),seen:now,complete:false};for(const t of def.protocol.terminals){const v=b.banks?.[t.bank];if(t.targets.includes(v))r.banks[t.bank]=v;}if(b.phase===1&&def.protocol.devices.some(d=>d.phase!==undefined))r.phase=1;rooms.set(code,r);}
  const id=token();r.players.set(id,{seen:now,x:-1000,y:-1000,flip:false,ping:0,frame:0,echoX:null,echoY:null,lastSeq:0,done:false});r.seen=now;return reply(res,200,{id,...snapshot(r,id)});
 }
 const r=rooms.get(String(b.code??'').toUpperCase()),p=r?.players.get(b.id);if(!r||!p)return reply(res,404,{error:'Room expired or disconnected'});
 if(action==='leave'){r.players.delete(b.id);clean();return reply(res,200,{ok:true});}
 if(action!=='sync')return reply(res,404,{error:'Unknown action'});
 const def=levels.get(r.level),width=def.map[0].length*32,height=def.map.length*32;
 // A client still on the previous stage (mid-transition) only refreshes; its position belongs to the old map.
 if(b.level!==undefined&&b.level!==r.level){p.seen=now;r.seen=now;return reply(res,200,{...snapshot(r,b.id),ack:p.lastSeq});}
 if(!finite(b.x)||!finite(b.y)||b.x < -500||b.x>width+500||b.y < -500||b.y>height+500)return reply(res,400,{error:'Invalid position'});
 p.x=b.x;p.y=b.y;p.flip=b.flip===true;p.frame=Number.isInteger(b.frame)&&b.frame>=0&&b.frame<=7?b.frame:0;p.echoX=finite(b.echoX)&&b.echoX>=0&&b.echoX<=width?b.echoX:null;p.echoY=finite(b.echoY)&&b.echoY>=0&&b.echoY<=height?b.echoY:null;p.seen=now;r.seen=now;
 if(Array.isArray(b.ops))for(const op of b.ops.slice(0,16)){if(!op||typeof op!=='object'||!Number.isSafeInteger(op.seq)||op.seq<=p.lastSeq)continue;p.lastSeq=op.seq;
 if(op.kind==='wire'){const t=def.protocol.terminals.find(t=>t.bank===op.bank);if(t&&Math.hypot(p.x-(t.x+.5)*32,p.y-(t.y+.5)*32)<180){r.banks[t.bank]=t.targets[(t.targets.indexOf(r.banks[t.bank])+1)%t.targets.length];r.revision++;}}
 else if(op.kind==='phase'&&def.protocol.devices.some(d=>d.phase!==undefined)){r.phase=1-r.phase;r.revision++;}
 else if(op.kind==='ping')p.ping=now;
 else if(op.kind==='finish')p.done=true;
 else if(['hack','disable','stun'].includes(op.kind)&&Number.isInteger(op.robot)){
  const bot=def.protocol.enemies[op.robot];if(!bot||Math.hypot(p.x-(bot.x+.5)*32,p.y-(bot.y+.5)*32)>400)continue;
  const state=r.bots[op.robot]??={disabled:false,hackUntil:0,stunUntil:0};
  if(!state.disabled){if(op.kind==='disable')state.disabled=true;else if(op.kind==='hack')state.hackUntil=Math.max(state.hackUntil,now+(op.duration===14?14000:8000));else state.stunUntil=Math.max(state.stunUntil,now+4000);r.revision++;}
 }}
 // Everyone still in the room reached the exit: the whole room moves on together.
 if(!r.complete&&[...r.players.values()].every(x=>x.done)){const next=order[order.indexOf(r.level)+1];if(next){r.level=next;r.banks={};r.phase=0;r.bots={};r.revision++;for(const x of r.players.values()){x.done=false;x.x=-1000;x.y=-1000;x.echoX=null;x.echoY=null;}}else r.complete=true;}
 return reply(res,200,{...snapshot(r,b.id),ack:p.lastSeq});
 }
 if(req.method!=='GET'&&req.method!=='HEAD'){res.writeHead(405);return res.end();}let relative=decodeURIComponent(url.pathname).replace(/^\/+/, '')||'index.html';const path=resolve(staticRoot,relative);if(path!==staticRoot&&!path.startsWith(staticRoot+sep)){res.writeHead(403);return res.end();}const info=await stat(path);if(!info.isFile()){res.writeHead(404);return res.end();}const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.mp3':'audio/mpeg','.ogg':'audio/ogg','.wav':'audio/wav','.svg':'image/svg+xml'};res.writeHead(200,{'content-type':mime[extname(path)]||'application/octet-stream','content-length':info.size});res.end(req.method==='HEAD'?undefined:await readFile(path));
 }catch(e){if(!res.headersSent)reply(res,400,{error:'Invalid request or missing static file'});else res.end();}
});}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){const port=Number(process.env.PORT||process.argv[2]||8787);createCoopServer().listen(port,'0.0.0.0',()=>console.log(`Decodify co-op: http://localhost:${port}`));}
