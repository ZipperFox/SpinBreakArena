'use strict';
// Search only legal launch configurations using the unchanged production
// Rapier engine. The chosen drill is an initial layout, not a replay or a
// trajectory override. No automatic inputs in a real practice room.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {TOPS,PARTS}=require('../server'),{init,makeEngine}=require('../physics3d'),P=require('../practice-launch.cjs');
const {opportunity}=require('../public/combat-readability.js');
const out=path.resolve(__dirname,'../practice-route.json');
const round=n=>+n.toFixed(4);
function run(plan,shot=null,mode='side'){
 const progress=P.newProgress(),events=[],r={arena:'colosseum',status:'playing',chaos:false,age:0};
 if(shot)progress.goalTarget=shot.id;
 let observation=null;
 const engine=makeEngine(TOPS,PARTS,{
  event(room,kind,msg,id,amount,extra){const e={kind,id,amount,at:round(room.age),...extra};events.push(e);P.observeEvent(progress,e,'you',kind==='charge'?observation:null);},
  ko(room,f,reason,extra){f.alive=false;f.koReason=reason;f.body?.setEnabled(false);const last=f.lastContact&&room.age-f.lastContact.at<=1.6?f.lastContact:null;const e={kind:'ko',id:f.id,reason,at:round(room.age),lastContact:last,...extra};events.push(e);P.observeEvent(progress,e,'you');if(room.fighters.filter(x=>x.alive).length<=1)room.status='results';},
  finish:room=>room.status='results'
 });
 r.fighters=engine.create(r,P.members({id:'you',name:'玩家'},mode,plan));
 const me=r.fighters[0];progress.initial=P.initialState(engine.snapshot(r),'you');
 const active=new Map(),windows=[];let entry=null,exit=null,firstKO=null,attempted=false,readySince=null,readyEnd=null;
 try{
  for(let i=0;i<P.SECONDS*30&&r.status==='playing'&&me.alive;i++){
   engine.tick(r,1/30);P.observeRail(progress,me,r.age);
   if(firstKO===null&&r.fighters.some(f=>!f.alive))firstKO=round(r.age);
   if(progress.railEntry!==null&&!entry){const a=me.body.translation(),v=me.body.linvel();entry={at:progress.railEntry,x:a.x,z:a.z,speed:Math.hypot(v.x,v.z)};}
   if(progress.railExit!==null&&!exit){const a=me.body.translation(),v=me.body.linvel();exit={at:progress.railExit,x:a.x,z:a.z,speed:Math.hypot(v.x,v.z)};}
   if(!exit)continue;
   const snap=engine.snapshot(r),own=snap.fighters[0],ready=me.chargeCd<=0&&me.railTimer<=0&&me.spin>=13&&me.stunUntil<=r.age;
   if(ready){readySince??=r.age;readyEnd=r.age;}
   const valid=new Set();
   if(ready&&firstKO===null)for(const q of snap.fighters.slice(1)){
    const cue=opportunity(snap,'you',q.id);
    // The target must visibly be on the gate side of the player, with
    // current positions—not an extrapolated flight line—near the opening.
    if(!q.alive||!cue?.aligned||Math.abs(q.y)-Math.abs(own.y)<20||Math.abs(q.y)<105||Math.abs(q.x)>80)continue;
    valid.add(q.id);
    let w=active.get(q.id);
    if(!w){w={id:q.id,start:snap.time,end:snap.time,gate:Math.sign(q.y),first:{self:[own.x,own.y],target:[q.x,q.y]}};active.set(q.id,w);}
    w.end=snap.time;w.last={self:[own.x,own.y],target:[q.x,q.y]};
   }
   for(const [id,w] of active)if(!valid.has(id)){windows.push(w);active.delete(id);}
   if(shot&&!attempted&&r.age>=shot.at-.00001){
    attempted=true;const target=r.fighters.find(f=>f.id===shot.id);
    if(target?.alive&&ready){P.select(progress,me,target,r.age);observation=opportunity(snap,'you',shot.id);engine.charge(r,me,shot.id);observation=null;}
   }
  }
  windows.push(...active.values());const summary=P.summarize(progress);
  return {entry,exit,firstKO,readyMs:readySince===null?0:Math.round((readyEnd-readySince)*1000),windows:windows.map(w=>({...w,durationMs:Math.round((w.end-w.start)*1000)})),complete:progress.complete,charge:progress.charge,summary,events:events.filter(e=>e.kind==='ko'||e.kind==='charge'&&e.id==='you'||e.kind==='hit'&&(e.id==='you'||e.otherId==='you'))};
 }finally{engine.free(r);}
}
async function main(){
 await init();
 const defaultSide=P.SIDE_CANDIDATES[0], tried=[];let chosen=null,best=null;
 // Keep the existing legal side launch where possible. Other legal launch
 // angles remain available only in the fixed drill, never the ordinary room.
 const sides=[defaultSide,...P.SIDE_CANDIDATES.filter(s=>s!==defaultSide)];
 const count=300;
 for(let i=0;i<count;i++){
  const side=i<180?defaultSide:sides[1+(i-180)%(sides.length-1)],plan={side,rivals:P.rivalCandidates(i)};
  const pass=run(plan);
  if(!pass.entry||!pass.exit||pass.readyMs<1000)continue;
  const ranked=pass.windows.filter(w=>w.durationMs>=450).sort((a,b)=>b.durationMs-a.durationMs||a.start-b.start);
  const w=ranked[0];
  const longest=Math.max(0,...pass.windows.map(w=>w.durationMs));
  if(!best||longest>best.longest)best={index:i,side,rivals:plan.rivals,longest,exit:pass.exit.at,firstKO:pass.firstKO,windows:pass.windows};
  if(!w)continue;
  // Require successful contact from two separately timed inputs inside
  // the observed window. Neither input is performed by the actual game.
  const t1=round(w.start+.20),t2=round(w.start+Math.min(.40,(w.end-w.start)*.72));
  const action=run(plan,{id:w.id,at:t1}),repeat=run(plan,{id:w.id,at:t2});
  tried.push({index:i,window:w,contact:action.complete,repeat:repeat.complete,heavy:action.charge?.heavy||repeat.charge?.heavy||false});
  if(!action.complete||!repeat.complete||action.firstKO!==null&&action.firstKO<t1||repeat.firstKO!==null&&repeat.firstKO<t2)continue;
  assert.deepEqual(action.summary.initial,repeat.summary.initial);assert.deepEqual(action.summary.initial,pass.summary.initial);
  chosen={...plan,goalTarget:w.id,window:w,pass,action,repeat};break;
 }
 console.log('PRACTICE_DEMO_SEARCH',JSON.stringify({tried,best,chosen:chosen?{side:chosen.side,rivals:chosen.rivals,goalTarget:chosen.goalTarget,window:chosen.window}:null}));
 assert(chosen,'No legal initial layout found with >=450 ms gate-side window and two real paired contacts before premature KO. Do not publish uncalibrated drill.');
 const {side,rivals,goalTarget,window,pass,action,repeat}=chosen;
 const brief=x=>({entry:x.entry,exit:x.exit,firstKO:x.firstKO,readyMs:x.readyMs,complete:x.complete,charge:x.charge,windows:x.windows,summary:{...x.summary,initial:undefined}});
 fs.writeFileSync(out,JSON.stringify({version:1,side,rivals,goalTarget,window,central:P.CENTRAL,pass:brief(pass),action:brief(action),repeat:brief(repeat)},null,2));
 console.log('PRACTICE_DEMO_PASS',JSON.stringify({side,rivals,goalTarget,window,pass:brief(pass),action:brief(action),repeat:brief(repeat)}));
 console.log('PRACTICE_ROUTE_PASS',JSON.stringify({side,entry:pass.entry,exit:pass.exit,readyMs:pass.readyMs,charge:action.charge,repeat:repeat.charge}));
}
main().catch(e=>{console.error(e);process.exitCode=1;});
