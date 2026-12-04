'use strict';
// Calibrate by running the production engine with legal launch controls only.
// No setTranslation, synthetic events, injected velocity, or player auto-hit.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {TOPS,PARTS}=require('../server'),{init,makeEngine}=require('../physics3d'),P=require('../practice-launch.cjs');
const out=path.resolve(__dirname,'../practice-route.json');
async function main(){
 await init();
 function simulate(mode,side,manual=null){
  const p=P.newProgress(),events=[],room={arena:'colosseum',status:'playing',chaos:false,age:0};
  const engine=makeEngine(TOPS,PARTS,{event(r,kind,msg,id,amount,extra){const e={kind,id,amount,at:+r.age.toFixed(4),...extra};events.push(e);P.observeEvent(p,e,'you');},ko(r,f,reason,extra){f.alive=false;f.koReason=reason;events.push({kind:'ko',id:f.id,reason,at:r.age,...extra});if(r.fighters.filter(x=>x.alive).length<=1)r.status='results';},finish:r=>r.status='results'});
  room.fighters=engine.create(room,P.members({id:'you',name:'玩家'},mode,{side}));
  const me=room.fighters[0];let attempts=0,chosen=null,readySince=null,readyUntil=null,entry=null,exit=null,maxRadius=0;
  try{
   for(let i=0;i<P.SECONDS*30&&room.status==='playing'&&me.alive;i++){
    engine.tick(room,1/30);P.observeRail(p,me,room.age);
    const a=me.body.translation(),v=me.body.linvel(),r=Math.hypot(a.x,a.z);maxRadius=Math.max(maxRadius,r);
    if(p.railEntry!==null&&!entry)entry={at:p.railEntry,x:a.x,z:a.z,speed:Math.hypot(v.x,v.z)};
    if(p.railExit!==null&&!exit)exit={at:p.railExit,x:a.x,z:a.z,speed:Math.hypot(v.x,v.z)};
    if(exit&&me.chargeCd<=0&&me.railTimer<=0&&me.spin>=13&&room.fighters.some(q=>q.id!==me.id&&q.alive)){
     if(readySince===null)readySince=room.age;readyUntil=room.age;
     if(manual&&room.age>=exit.at+manual.delay&&attempts===0){const foes=room.fighters.filter(q=>q.id!==me.id&&q.alive);const q=foes.find(q=>q.id===manual.id)||foes[0];P.select(p,me,q,room.age);attempts++;chosen=q.id;engine.charge(room,me,q.id);}
    }else if(readySince!==null&&!manual)break;
   }
   return {launch:{...(mode==='side'?side:P.CENTRAL)},entry,exit,readyMs:readySince===null?0:Math.round((readyUntil-readySince)*1000),maxRadius:+maxRadius.toFixed(3),alive:me.alive,complete:p.complete,selected:chosen,charge:p.charge,contacts:p.contacts,events:events.filter(e=>e.kind==='rail'||e.kind==='charge'&&e.id==='you')};
  }finally{engine.free(room);}
 }
 const central=simulate('central',P.SIDE_CANDIDATES[0]);
 let tried=[],chosen=null;
 for(const side of P.SIDE_CANDIDATES){const pass=simulate('side',side);tried.push(pass);if(pass.entry&&pass.exit&&pass.readyMs>=1000){const action=simulate('side',side,{delay:.45,id:'bot1'});if(action.complete){chosen={side,pass,action};break;}}}
 console.log('PRACTICE_ROUTE_SEARCH',JSON.stringify({central,tried:tried.map(({launch,entry,exit,readyMs,maxRadius,alive})=>({launch,entry,exit,readyMs,maxRadius,alive})),chosen}));
 assert(chosen,'No legal side launch yielded a repeatable rail exit and accepted charge; practice not enabled');
 const repeat=simulate('side',chosen.side,{delay:.45,id:'bot1'});
 assert(repeat.complete&&repeat.entry&&repeat.exit,'repeat failed');
 assert.equal(repeat.entry.at,chosen.action.entry.at);assert.equal(repeat.exit.at,chosen.action.exit.at);
 assert.equal(repeat.charge.at,chosen.action.charge.at);
 fs.writeFileSync(out,JSON.stringify({version:1,side:chosen.side,central:P.CENTRAL,pass:chosen.pass,action:chosen.action,repeat},null,2));
 console.log('PRACTICE_ROUTE_PASS',JSON.stringify({side:chosen.side,entry:chosen.pass.entry,exit:chosen.pass.exit,readyMs:chosen.pass.readyMs,charge:chosen.action.charge,repeat:repeat.charge,central}));
}
main().catch(e=>{console.error(e);process.exitCode=1;});