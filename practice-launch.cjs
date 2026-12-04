'use strict';
// Practice is an isolated short room, not a physics variant. The same Rapier
// creation, collisions, rail impulses, charge, cooldown and KO rules apply.
const BUILD=Object.freeze({ratchet:'wide7',bit:'taper',core:'alloy',paint:null});
const POWER=100,SECONDS=16;
const CENTRAL=Object.freeze({power:POWER,angle:35,lane:0});
const SIDE_CANDIDATES=Object.freeze([1,-1].flatMap(lane=>[-40,-35,-30,-25,-20,-15,-10,0,10,20,30,40].map(angle=>Object.freeze({power:POWER,angle,lane}))));
const RIVALS=Object.freeze([
 Object.freeze({id:'bot0',name:'巡航對手 A',top:'behemoth',launch:Object.freeze({power:55,angle:25,lane:0})}),
 Object.freeze({id:'bot1',name:'巡航對手 B',top:'solar',launch:Object.freeze({power:55,angle:30,lane:0})}),
 Object.freeze({id:'bot2',name:'巡航對手 C',top:'glacier',launch:Object.freeze({power:55,angle:25,lane:0})})
]);
const MODES=Object.freeze(['central','side','side-angle','side-ready']);
const comparisonMode=mode=>mode==='side-angle'||mode==='side-ready';
function playerLaunch(mode,plan){return {...(mode==='central'?CENTRAL:plan.side)};}
// Only legal initial launch controls differ in the side drill. No mid-round
// spawn, steering, invulnerability or altered collision/skill parameters.
function members(player,mode,plan){
 const rivals=mode==='central'?RIVALS:(plan.rivals||RIVALS);
 return [{...player,top:'phoenix',build:{...BUILD},launch:playerLaunch(mode,plan),bot:false},...rivals.map(p=>({...p,build:{...BUILD},launch:{...p.launch},bot:false}))];
}
// Preserve RC1.21 player, B and C exactly. Only A's legal initial
// launch is varied. No runtime steering or body repositioning.
const SIDE_RIVALS=Object.freeze([
 {...RIVALS[0],launch:{power:75,angle:40,lane:1}},
 {...RIVALS[1],launch:{power:55,angle:-20,lane:1}},
 {...RIVALS[2],launch:{power:95,angle:0,lane:0}}
]);
const TARGET_CANDIDATES=Object.freeze(
 [1,0,-1].flatMap(lane=>Array.from({length:17},(_,i)=>-40+5*i).flatMap(angle=>
 Array.from({length:10},(_,i)=>55+5*i).map(power=>({power,angle,lane}))))
 .sort((a,b)=>cost(a)-cost(b))
);
function cost(x){return Math.abs(x.angle-40)/5+Math.abs(x.power-75)/5+Math.abs(x.lane-1)*3;}
function rivalCandidates(index){
 const launch=TARGET_CANDIDATES[index];if(!launch)throw Error('invalid target candidate');
 return SIDE_RIVALS.map((p,i)=>({...p,launch:{...(i===0?launch:p.launch)}}));
}
// Prefer separated four-way launch routes. Fall back to a genuine two-body
// tutorial, without changing the engine's speed, collision or skill rules.
function routeCandidate(index,duel=false){
 let seed=Math.imul(index+1,2654435761)>>>0;const next=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return Math.floor(seed/4294967296*n);};
 const route=()=>({power:55+5*next(10),angle:-40+5*next(17),lane:next(3)-1});
 const side=index%5===0?{power:100,angle:-40,lane:1}:SIDE_CANDIDATES[next(SIDE_CANDIDATES.length)];
 const rivals=duel?[{...SIDE_RIVALS[0],launch:route()}]:SIDE_RIVALS.map(p=>({...p,launch:route()}));
 const startOffset=duel&&index>=160?(-Math.PI+next(24)*Math.PI/12):0;
 return {side,rivals,startOffset};
}
function createFighters(engine,room,player,mode,plan){
 const fighters=engine.create(room,members(player,mode,plan));
 if(mode!=='central'&&plan.rivals?.length===1&&Number.isFinite(plan.startOffset)&&plan.startOffset!==0){
  const target=fighters[1],b=target.body,p=b.translation(),v=b.linvel(),c=Math.cos(plan.startOffset),s=Math.sin(plan.startOffset);
  const own=fighters[0].body.translation(),x=p.x*c-p.z*s,z=p.x*s+p.z*c;
  // Initial placement only, before any simulation tick or public snapshot.
  // Rotate the existing legal launch velocity, preserving speed.
  if(Math.hypot(x-own.x,z-own.z)<1.25){engine.free(room);throw Error('overlapping practice start');}
  b.setTranslation({x,y:p.y,z},true);b.setLinvel({x:v.x*c-v.z*s,y:v.y,z:v.x*s+v.z*c},true);
 }
 return fighters;
}
function rivalCount(mode,plan){return mode==='central'?3:plan.rivals.length;}
function newProgress(){return {railEntry:null,railExit:null,selected:null,charge:null,contacts:0,gateExits:0,complete:false,endReason:null,charges:[],heavyContacts:0,initial:null};}
function observeRail(progress,p,at){
 if(!p?.alive)return;
 if(p.railTimer>0&&progress.railEntry===null){progress.railEntry=+at.toFixed(4);}
 if(progress.railEntry!==null&&progress.railExit===null&&p.railTimer<=0){progress.railExit=+at.toFixed(4);}
}
function select(progress,player,target,at,allowEarly=false){
 if(!allowEarly&&progress.railExit===null||progress.complete||!player?.alive||!target?.alive||target.id===player.id)return false;
 progress.selected={id:target.id,name:target.name,at:+at.toFixed(4)};return true;
}
function observeEvent(progress,ev,ownId,observation=null){
 if(ev.kind==='charge'&&ev.id===ownId){
  progress.charges.push({at:ev.at,id:ev.targetId,afterReturn:progress.railExit!==null&&ev.at>=progress.railExit,explicit:progress.selected?.id===ev.targetId,aligned:observation?.aligned??null,angleKind:observation?.kind??null,contact:false,heavy:false});
 }
 if(ev.kind==='hit'&&(ev.id===ownId||ev.otherId===ownId)){
  if(ev.impactTier==='heavy')progress.heavyContacts++;
  const other=ev.id===ownId?ev.otherId:ev.id;
  const charge=progress.charges.at(-1);
  if(charge&&charge.id===other&&ev.at>=charge.at&&ev.at-charge.at<=.7501){charge.contact=true;if(ev.impactTier==='heavy')charge.heavy=true;if(charge.afterReturn&&charge.explicit&&(!progress.goalTarget||other===progress.goalTarget)){progress.complete=true;progress.charge={id:other,at:charge.at,contactAt:ev.at,heavy:charge.heavy};}}
 }

 // An accepted charge alone is not a completed drill. A paired real contact is required.
 if(ev.kind==='hit'&&(ev.id===ownId||ev.otherId===ownId))progress.contacts++;
 if(ev.kind==='ko'&&ev.id!==ownId&&ev.gateConfirmed&&ev.lastContact?.otherId===ownId){progress.gateExits++;const c=progress.charges.findLast(x=>x.afterReturn&&x.explicit&&x.id===ev.id&&x.contact&&ev.lastContact.at>=x.at&&ev.lastContact.at-x.at<=.7501);if(c&&(!progress.goalTarget||ev.id===progress.goalTarget))progress.chargeGateExits=(progress.chargeGateExits||0)+1;}
}
function initialState(snapshot,ownId){
 return (snapshot.fighters||[]).map(p=>({id:p.id===ownId?'self':p.id,top:p.top,build:p.build,launch:p.launch,x:p.x,y:p.y,h:p.h,vx:p.vx,vy:p.vy,spin:p.spin,spinPhase:p.spinPhase,q:p.q}));
}
function summarize(p){return {initial:p.initial,railEntry:p.railEntry,railExit:p.railExit,charges:p.charges.length,afterReturn:p.charges.filter(x=>x.afterReturn).length,aligned:p.charges.filter(x=>x.afterReturn&&x.aligned===true).length,paired:p.charges.filter(x=>x.afterReturn&&x.contact).length,heavy:p.charges.filter(x=>x.afterReturn&&x.heavy).length,contacts:p.contacts,heavyContacts:p.heavyContacts,gateExits:p.gateExits,chargeGateExits:p.chargeGateExits||0,endReason:p.endReason,actions:p.charges.map(x=>({...x}))};}
module.exports={BUILD,POWER,SECONDS,CENTRAL,SIDE_CANDIDATES,RIVALS,SIDE_RIVALS,TARGET_CANDIDATES,rivalCandidates,routeCandidate,createFighters,rivalCount,MODES,comparisonMode,playerLaunch,members,newProgress,observeRail,select,observeEvent,initialState,summarize};