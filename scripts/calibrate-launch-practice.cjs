'use strict';
// Search only legal launch configurations using the unchanged production
// Rapier engine. The chosen drill is an initial layout, not a replay or a
// trajectory override. No automatic inputs in a real practice room.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {TOPS,PARTS}=require('../server'),{init,makeEngine}=require('../physics3d'),P=require('../practice-launch.cjs');
const {opportunity}=require('../public/combat-readability.js');
const out=path.resolve(__dirname,'../practice-route.json');
const round=n=>+n.toFixed(4);
function run(plan,shot=null,mode='side',screenOnly=false){
 const progress=P.newProgress(),events=[],r={arena:'colosseum',status:'playing',chaos:false,age:0};
 if(shot)progress.goalTarget=shot.id;
 let observation=null;
 const engine=makeEngine(TOPS,PARTS,{
  event(room,kind,msg,id,amount,extra){const e={kind,id,amount,at:round(room.age),...extra};events.push(e);P.observeEvent(progress,e,'you',kind==='charge'?observation:null);},
  ko(room,f,reason,extra){f.alive=false;f.koReason=reason;f.body?.setEnabled(false);const last=f.lastContact&&room.age-f.lastContact.at<=1.6?f.lastContact:null;const e={kind:'ko',id:f.id,reason,at:round(room.age),lastContact:last,...extra};events.push(e);P.observeEvent(progress,e,'you');if(room.fighters.filter(x=>x.alive).length<=1)room.status='results';},
  finish:room=>room.status='results'
 });
 try{r.fighters=P.createFighters(engine,r,{id:'you',name:'玩家'},mode,plan);}catch(e){if(e.message==='overlapping practice start')return null;throw e;}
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
    if(q.id!=='bot0'||!q.alive||!cue?.aligned||Math.abs(q.y)-Math.abs(own.y)<20||Math.abs(q.y)<105||Math.abs(q.x)>80)continue;
    valid.add(q.id);
    let w=active.get(q.id);
    if(!w){w={id:q.id,start:snap.time,end:snap.time,gate:Math.sign(q.y),first:{self:[own.x,own.y],target:[q.x,q.y]}};active.set(q.id,w);}
    w.end=snap.time;w.last={self:[own.x,own.y],target:[q.x,q.y]};
   }
   for(const [id,w] of active)if(!valid.has(id)){windows.push(w);active.delete(id);}
   if(screenOnly&&(windows.length||firstKO!==null))break;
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
 const tried=[];let chosen=null,best=null,tested=0;const tierStats=[];
 // First separate all four launch paths, then reduce to one live opponent
 // if interference prevents a reliable first gate-side window.
 for(const tier of [{duel:false,count:180},{duel:true,count:1800}]){
 const stats={duel:tier.duel,tested:0,eligible:0};tierStats.push(stats);
 for(let i=0;i<tier.count;i++){
  tested++;stats.tested++;
  const plan=P.routeCandidate(i,tier.duel),screen=run(plan,null,'side',true);
  if(!screen?.entry||!screen.exit||screen.firstKO!==null)continue;
  const first=screen.windows[0];if(!first)continue;
  if(!best||first.durationMs>best.window.durationMs)best={index:i,duel:tier.duel,side:plan.side,rivals:plan.rivals,startOffset:plan.startOffset,window:first};
  if(first.durationMs<450)continue;
  const pass=run(plan);
  if(!pass?.entry||!pass.exit||pass.readyMs<1000||pass.firstKO!==null||pass.complete||pass.summary.charges!==0)continue;
  stats.eligible++;
  // Never select a subsequent window or rank by longest. The first
  // visible gate-side alignment for the named target must work.
  const w=pass.windows[0];
  if(!w)continue;
  if(!best||w.durationMs>best.window.durationMs)best={index:i,rivals:plan.rivals,window:w};
  if(w.durationMs<450)continue;
  // Include onset, typical reaction delay and the late part of this
  // SAME first window. A miss at any sample rejects the layout.
  const offsets=[0,.10,.20,.30,.40],samples=[];
  for(const delay of offsets){
   const at=round(w.start+delay),result=run(plan,{id:w.id,at});
   samples.push({delay,at,contact:result.complete,heavy:!!result.charge?.heavy,contactAt:result.charge?.contactAt??null,result});
   if(!result.complete||result.firstKO!==null&&result.firstKO<at)break;
  }
  const passed=samples.length===offsets.length&&samples.every(x=>x.contact);
  tried.push({index:i,duel:tier.duel,window:w,samples:samples.map(({result,...x})=>x),passed});
  if(!passed)continue;
  for(const x of samples)assert.deepEqual(x.result.summary.initial,pass.summary.initial);
  chosen={...plan,goalTarget:w.id,window:w,pass,action:samples[2].result,repeat:samples[4].result,samples:samples.map(({result,...x})=>x)};break;
 }
 if(chosen)break;
 console.log('PRACTICE_TIER_EXHAUSTED',JSON.stringify(stats));
 }
 console.log('PRACTICE_FIRST_WINDOW_SEARCH',JSON.stringify({tested,tierStats,tried,best,chosen:chosen?{side:chosen.side,rivals:chosen.rivals,window:chosen.window,samples:chosen.samples}:null}));
 assert(chosen,'No separated four-way or two-body launch with first-window contact at all five samples and no passive KO. Keep previous live candidate.');
 const {side,rivals,startOffset,goalTarget,window,pass,action,repeat}=chosen;
 const brief=x=>({entry:x.entry,exit:x.exit,firstKO:x.firstKO,readyMs:x.readyMs,complete:x.complete,charge:x.charge,windows:x.windows,summary:{...x.summary,initial:undefined}});
 fs.writeFileSync(out,JSON.stringify({version:3,side,rivals,startOffset,goalTarget,window,samples:chosen.samples,central:P.CENTRAL,pass:brief(pass),action:brief(action),repeat:brief(repeat)},null,2));
 console.log('PRACTICE_FIRST_WINDOW_PASS',JSON.stringify({side,rivals,startOffset,goalTarget,window,samples:chosen.samples,pass:brief(pass),action:brief(action),repeat:brief(repeat)}));
 console.log('PRACTICE_ROUTE_PASS',JSON.stringify({side,entry:pass.entry,exit:pass.exit,readyMs:pass.readyMs,charge:action.charge,repeat:repeat.charge}));
}
main().catch(e=>{console.error(e);process.exitCode=1;});
