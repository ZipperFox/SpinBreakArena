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
function playerLaunch(mode,plan){return {...(mode==='side'?plan.side:CENTRAL)};}
function members(player,mode,plan){
 return [{...player,top:'phoenix',build:{...BUILD},launch:playerLaunch(mode,plan),bot:false},...RIVALS.map(p=>({...p,build:{...BUILD},launch:{...p.launch},bot:false}))];
}
function newProgress(){return {railEntry:null,railExit:null,selected:null,charge:null,contacts:0,gateExits:0,complete:false,endReason:null};}
function observeRail(progress,p,at){
 if(!p?.alive)return;
 if(p.railTimer>0&&progress.railEntry===null){progress.railEntry=+at.toFixed(4);}
 if(progress.railEntry!==null&&progress.railExit===null&&p.railTimer<=0){progress.railExit=+at.toFixed(4);}
}
function select(progress,player,target,at){
 if(progress.railExit===null||progress.complete||!player?.alive||!target?.alive||target.id===player.id)return false;
 progress.selected={id:target.id,name:target.name,at:+at.toFixed(4)};return true;
}
function observeEvent(progress,ev,ownId){
 if(ev.kind==='charge'&&ev.id===ownId&&progress.railExit!==null&&progress.selected?.id===ev.targetId&&ev.at>=progress.selected.at&&!progress.complete){
  progress.charge={id:ev.targetId,at:ev.at};progress.complete=true;
 }
 if(ev.kind==='hit'&&(ev.id===ownId||ev.otherId===ownId))progress.contacts++;
 if(ev.kind==='ko'&&ev.id!==ownId&&ev.gateConfirmed&&ev.lastContact?.otherId===ownId)progress.gateExits++;
}
module.exports={BUILD,POWER,SECONDS,CENTRAL,SIDE_CANDIDATES,RIVALS,playerLaunch,members,newProgress,observeRail,select,observeEvent};