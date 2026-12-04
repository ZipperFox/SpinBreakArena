'use strict';
// Calibrate by running the production engine with legal launch controls only.
// No setTranslation, synthetic events, injected velocity, or player auto-hit.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {TOPS,PARTS}=require('../server'),{init,makeEngine}=require('../physics3d'),P=require('../practice-launch.cjs');
const out=path.resolve(__dirname,'../practice-route.json');
const {opportunity}=require('../public/combat-readability.js');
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
 // Observational benchmark after the same first rail return. It uses the
 // existing geometry classifier only in the offline test, never in gameplay.
 function compare(side,policy){
  const p=P.newProgress(),events=[],room={arena:'colosseum',status:'playing',chaos:false,age:0};
  let observation=null;
  const engine=makeEngine(TOPS,PARTS,{event(r,kind,msg,id,amount,extra){const e={kind,id,amount,at:+r.age.toFixed(4),...extra};events.push(e);P.observeEvent(p,e,'you',kind==='charge'?observation:null);},ko(r,f,reason,extra){f.alive=false;f.koReason=reason;const recent=f.lastContact&&r.age-f.lastContact.at<=1.6?f.lastContact:null;const e={kind:'ko',id:f.id,reason,at:r.age,lastContact:recent,...extra};events.push(e);P.observeEvent(p,e,'you');if(r.fighters.filter(x=>x.alive).length<=1)r.status='results';},finish:r=>r.status='results'});
  room.fighters=engine.create(room,P.members({id:'you',name:'玩家'},policy==='angle'?'side-angle':'side-ready',{side}));
  p.initial=P.initialState(engine.snapshot(room),'you');
  const me=room.fighters[0],windows=[],active=new Map();let firstReady=null;
  try{
   for(let i=0;i<P.SECONDS*30&&room.status==='playing'&&me.alive;i++){
    engine.tick(room,1/30);P.observeRail(p,me,room.age);
    if(p.railExit===null)continue;
    const snap=engine.snapshot(room),foes=snap.fighters.filter(x=>x.id!=='you'&&x.alive);
    const available=me.chargeCd<=0&&me.railTimer<=0&&me.spin>=13&&me.stunUntil<=room.age;
    const own=snap.fighters.find(x=>x.id==='you');
    const cues=foes.map(q=>({q,cue:opportunity(snap,'you',q.id)})).filter(x=>x.cue);
    const aligned=available?cues.filter(x=>x.cue.aligned):[];
    const ids=new Set(aligned.map(x=>x.q.id));
    for(const [id,w] of active)if(!ids.has(id)){windows.push(w);active.delete(id);}
    for(const x of aligned){let w=active.get(x.q.id);if(!w){w={id:x.q.id,start:snap.time,end:snap.time,frames:0};active.set(x.q.id,w);}w.end=snap.time;w.frames++;}
    if(available&&firstReady===null)firstReady=snap.time;
    if(!available||!foes.length||policy==='observe')continue;
    const candidates=policy==='angle'?aligned:cues;
    if(!candidates.length)continue;
    // Use a sustained 0.20 s observed alignment as the benchmark rule.
    // No claim of human reaction or simulated future contact.
    const choices=candidates.filter(x=>policy!=='angle'||snap.time-active.get(x.q.id).start>=.20);
    if(!choices.length)continue;
    choices.sort((a,b)=>Math.hypot(a.q.x-own.x,a.q.y-own.y)-Math.hypot(b.q.x-own.x,b.q.y-own.y));
    const chosen=choices[0],target=room.fighters.find(x=>x.id===chosen.q.id);
    P.select(p,me,target,room.age);observation=chosen.cue;engine.charge(room,me,target.id);observation=null;
   }
   windows.push(...active.values());p.endReason=me.alive?'觀察結束':'玩家淘汰';
   return {policy,firstReady,summary:P.summarize(p),windows:windows.map(w=>({...w,durationMs:Math.round((w.end-w.start)*1000)})),ko:events.filter(e=>e.kind==='ko'&&e.gateConfirmed)};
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
 const observe=compare(chosen.side,'observe'),angle=compare(chosen.side,'angle'),ready=compare(chosen.side,'ready');
 assert.deepEqual(angle.summary.initial,ready.summary.initial,'comparison initial state');
 assert.deepEqual(observe.summary.initial,angle.summary.initial,'observation initial state');
 assert.equal(angle.summary.railExit,ready.summary.railExit);
 const brief=x=>({...x,summary:{...x.summary,initial:undefined}});
 const comparison={initialEqual:true,observe:brief(observe),angle:brief(angle),ready:brief(ready)};
 console.log('PRACTICE_COMPARE',JSON.stringify(comparison));
 fs.writeFileSync(out,JSON.stringify({version:1,side:chosen.side,central:P.CENTRAL,pass:chosen.pass,action:chosen.action,repeat,comparison},null,2));
 console.log('PRACTICE_ROUTE_PASS',JSON.stringify({side:chosen.side,entry:chosen.pass.entry,exit:chosen.pass.exit,readyMs:chosen.pass.readyMs,charge:chosen.action.charge,repeat:repeat.charge,central}));
}
main().catch(e=>{console.error(e);process.exitCode=1;});