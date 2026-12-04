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
function members(player,mode,plan){
 return [{...player,top:'phoenix',build:{...BUILD},launch:playerLaunch(mode,plan),bot:false},...RIVALS.map(p=>({...p,build:{...BUILD},launch:{...p.launch},bot:false}))];
}
function newProgress(){return {railEntry:null,railExit:null,selected:null,charge:null,contacts:0,gateExits:0,complete:false,endReason:null,charges:[],heavyContacts:0,initial:null};}
function observeRail(progress,p,at){
 if(!p?.alive)return;
 if(p.railTimer>0&&progress.railEntry===null){progress.railEntry=+at.toFixed(4);}
 if(progress.railEntry!==null&&progress.railExit===null&&p.railTimer<=0){progress.railExit=+at.toFixed(4);}
}
function select(progress,player,target,at){
 if(progress.railExit===null||progress.complete||!player?.alive||!target?.alive||target.id===player.id)return false;
 progress.selected={id:target.id,name:target.name,at:+at.toFixed(4)};return true;
}
function observeEvent(progress,ev,ownId,observation=null){
 if(ev.kind==='charge'&&ev.id===ownId){
  progress.charges.push({at:ev.at,id:ev.targetId,afterReturn:progress.railExit!==null&&ev.at>=progress.railExit,aligned:observation?.aligned??null,angleKind:observation?.kind??null,contact:false,heavy:false});
 }
 if(ev.kind==='hit'&&(ev.id===ownId||ev.otherId===ownId)){
  if(ev.impactTier==='heavy')progress.heavyContacts++;
  const other=ev.id===ownId?ev.otherId:ev.id;
  const charge=progress.charges.at(-1);
  if(charge&&charge.id===other&&ev.at>=charge.at&&ev.at-charge.at<=.7501){charge.contact=true;if(ev.impactTier==='heavy')charge.heavy=true;}
 }

 if(ev.kind==='charge'&&ev.id===ownId&&progress.railExit!==null&&progress.selected?.id===ev.targetId&&ev.at>=progress.selected.at&&!progress.complete){
  progress.charge={id:ev.targetId,at:ev.at};progress.complete=true;
 }
 if(ev.kind==='hit'&&(ev.id===ownId||ev.otherId===ownId))progress.contacts++;
 if(ev.kind==='ko'&&ev.id!==ownId&&ev.gateConfirmed&&ev.lastContact?.otherId===ownId)progress.gateExits++;
}
function initialState(snapshot,ownId){
 return (snapshot.fighters||[]).map(p=>({id:p.id===ownId?'self':p.id,top:p.top,build:p.build,launch:p.launch,x:p.x,y:p.y,h:p.h,vx:p.vx,vy:p.vy,spin:p.spin,spinPhase:p.spinPhase,q:p.q}));
}
function summarize(p){return {initial:p.initial,railEntry:p.railEntry,railExit:p.railExit,charges:p.charges.length,afterReturn:p.charges.filter(x=>x.afterReturn).length,aligned:p.charges.filter(x=>x.afterReturn&&x.aligned===true).length,paired:p.charges.filter(x=>x.afterReturn&&x.contact).length,heavy:p.charges.filter(x=>x.afterReturn&&x.heavy).length,contacts:p.contacts,heavyContacts:p.heavyContacts,gateExits:p.gateExits,endReason:p.endReason,actions:p.charges.map(x=>({...x}))};}
module.exports={BUILD,POWER,SECONDS,CENTRAL,SIDE_CANDIDATES,RIVALS,MODES,comparisonMode,playerLaunch,members,newProgress,observeRail,select,observeEvent,initialState,summarize};