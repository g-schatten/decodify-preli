export const SKILLS = [
 {id:'stride',branch:'Runner',name:'Overclock',description:'+12% running speed',cost:1,requires:''},
 {id:'grace',branch:'Runner',name:'Edge Walker',description:'+90 ms coyote time and jump buffer',cost:1,requires:'stride'},
 {id:'dash',branch:'Runner',name:'Pulse Dash',description:'Shift: horizontal dash, 2.5s cooldown',cost:2,requires:'grace'},
 {id:'range',branch:'Engineer',name:'Long Signal',description:'+40px terminal and +60px hack range',cost:1,requires:''},
 {id:'hack',branch:'Engineer',name:'Root Access',description:'Hacked robots stay friendly for 14s',cost:1,requires:'range'},
 {id:'emp',branch:'Engineer',name:'Blackout',description:'C: stun nearby robots for 4s, 12s cooldown',cost:2,requires:'hack'},
 {id:'echo',branch:'Chronomancer',name:'Deep Memory',description:'Echo recordings last up to 10s',cost:1,requires:''},
 {id:'phase',branch:'Chronomancer',name:'Phase Armor',description:'Brief protection after a phase shift',cost:1,requires:'echo'},
 {id:'recall',branch:'Chronomancer',name:'Recall',description:'L: return to checkpoint, 30s cooldown',cost:2,requires:'phase'},
 {id:'shield',branch:'Guardian',name:'Failsafe',description:'One non-fall hit blocked per stage',cost:1,requires:''},
 {id:'salvage',branch:'Guardian',name:'Salvager',description:'Extra salvage from defeated robots',cost:1,requires:'shield'},
 {id:'medic',branch:'Guardian',name:'Recovery Loop',description:'Restore one life at first checkpoint reached while injured',cost:2,requires:'salvage'},
] as const;
export type Skill = typeof SKILLS[number]['id'];
export const ITEMS = [
 {id:'repair',name:'Repair Kit',type:'consumable',description:'Restore one life (maximum 3)',price:3},
 {id:'capacitor',name:'Shield Cell',type:'consumable',description:'Block the next non-fall hit',price:3},
 {id:'pulse',name:'EMP Charge',type:'consumable',description:'Disable nearby enemy attacks for 4s',price:4},
 {id:'boots',name:'Flux Boots',type:'gear',description:'+8% jump velocity',price:6},
 {id:'lens',name:'Signal Lens',type:'gear',description:'+50px interaction range',price:6},
 {id:'armor',name:'Aegis Module',type:'gear',description:'One extra shield per stage',price:6},
] as const;
export type Item = typeof ITEMS[number]['id'];
export interface Profile { xp:number; points:number; salvage:number; skills:Skill[]; items:Partial<Record<Item,number>>; equipped:Item|null; claimed:string[]; eggs:string[] }
const key='decodify.expansion.v1';
export function fresh():Profile {return {xp:0,points:2,salvage:0,skills:[],items:{repair:1},equipped:null,claimed:[],eggs:[]};}
export function sanitize(value:unknown):Profile {
 const out=fresh(); if(!value||typeof value!=='object')return out; const v=value as Partial<Profile>;
 for(const k of ['xp','points','salvage'] as const)if(Number.isSafeInteger(v[k])&&v[k]!>=0)out[k]=Math.min(100000,v[k]!);
 if(Array.isArray(v.skills))for(const s of SKILLS){if(v.skills.includes(s.id)&&(!s.requires||out.skills.includes(s.requires)))out.skills.push(s.id);}
 if(v.items&&typeof v.items==='object')for(const i of ITEMS){const n=v.items[i.id];if(Number.isSafeInteger(n)&&n!>=0)out.items[i.id]=Math.min(99,n!);}
 if(ITEMS.some(i=>i.id===v.equipped&&i.type==='gear'&&(out.items[i.id]??0)>0))out.equipped=v.equipped!;
 for(const k of ['claimed','eggs'] as const)if(Array.isArray(v[k]))out[k]=Array.from(new Set(v[k].filter(x=>typeof x==='string'&&x.length<100))).slice(0,3000);
 return out;
}
function load():Profile {try{return sanitize(JSON.parse(localStorage.getItem(key)??'null'));}catch{return fresh();}}
export class Progression {
 data:Profile=load();
 save(){try{localStorage.setItem(key,JSON.stringify(this.data));}catch{/* private browsing */}}
 has(id:Skill){return this.data.skills.includes(id);}
 gear(id:Item){return this.data.equipped===id;}
 unlock(id:Skill):boolean {const s=SKILLS.find(x=>x.id===id);if(!s||this.has(id)||this.data.points<s.cost||(s.requires&&!this.has(s.requires)))return false;this.data.points-=s.cost;this.data.skills.push(id);this.save();return true;}
 reward(id:string,xp:number,salvage:number):boolean {if(this.data.claimed.includes(id))return false;const before=Math.floor(this.data.xp/100);this.data.claimed.push(id);this.data.xp+=xp;this.data.points+=Math.floor(this.data.xp/100)-before;this.data.salvage+=salvage;this.save();return true;}
 add(id:Item,n=1){this.data.items[id]=Math.min(99,(this.data.items[id]??0)+n);this.save();}
 buy(id:Item):boolean {const i=ITEMS.find(x=>x.id===id);if(!i||this.data.salvage<i.price||(i.type==='gear'&&this.data.items[id])||(this.data.items[id]??0)>=99)return false;this.data.salvage-=i.price;this.add(id);return true;}
 equip(id:Item):boolean {if(!ITEMS.some(i=>i.id===id&&i.type==='gear')||!this.data.items[id])return false;this.data.equipped=this.data.equipped===id?null:id;this.save();return true;}
 consume(id:Item):boolean {if(!ITEMS.some(i=>i.id===id&&i.type==='consumable')||!this.data.items[id])return false;this.data.items[id]!--;this.save();return true;}
 egg(id:string):boolean {if(this.data.eggs.includes(id))return false;this.data.eggs.push(id);this.reward('egg:'+id,50,3);this.save();return true;}
}
export const progression=new Progression();
