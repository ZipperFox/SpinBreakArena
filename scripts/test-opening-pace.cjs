'use strict';
const assert=require('node:assert/strict');
const {TOPS,PARTS}=require('../server');
const {init,makeEngine}=require('../physics3d');
const build={ratchet:'wide7',bit:'taper',core:'alloy'};
const members=[{id:'you',name:'Phoenix',top:'phoenix',build,launch:{angle:0,power:100,lane:0},bot:false},{id:'bot0',name:'Rival',top:'unicorn',build:{ratchet:'heavy5',bit:'rush'},launch:{angle:-16,power:78,lane:-1},bot:true}];
const sample=s=>s.fighters.map(f=>({id:f.id,x:f.x,y:f.y,vx:f.vx,vy:f.vy,rpm:f.rpm,spin:f.spin,alive:f.alive,ready:f.chargeAvailable}));
function run(mode,policy,arena='vortex'){
 const random=Math.random;let seed=167;Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 const r={arena,status:'playing',chaos:false,age:0,openingPace:mode,players:[members[0]],bots:1};
 const events=[],engine=makeEngine(TOPS,PARTS,{event:(r,kind,msg,id,amount,extra)=>events.push({kind,id,at:r.age,...extra}),ko:(r,p,reason)=>{p.alive=false;p.koReason=reason;p.body.setEnabled(false);},finish:r=>{r.status='results';}});
 try{
  r.fighters=engine.create(r,members);const initial=sample(engine.snapshot(r)),geometry=engine.snapshot(r).geometry;
  let before=null,after=null,entered=null,exited=null,firstContact=null;const trace=[];
  for(let i=0;i<150&&r.status==='playing';i++){
   engine.tick(r,1/30);let s=engine.snapshot(r),f=s.fighters[0];
   if(!firstContact&&r.physics.firstArenaContact)firstContact={...r.physics.firstArenaContact};
   if(!entered&&f.x>=60&&f.x<112&&!firstContact)entered=s.time;
   if(entered!==null&&exited===null&&(f.x>=112||firstContact))exited=s.time;
   if(!before&&f.x>=60&&f.x<112&&f.chargeAvailable&&!firstContact){
     before=sample(s);
     if(policy!=='hold'){assert(engine.charge(r,r.fighters[0],'bot0',policy==='cut'?2:null));after=sample(engine.snapshot(r));}
   }
   if(i%5===0)trace.push({t:s.time,actors:sample(s),pace:s.openingPace});
  }
  return {mode,policy,initial,geometry,before,after,entered,exited,firstContact,pace:r.physics.openingPace,trace,charges:events.filter(e=>e.kind==='charge'&&e.id==='you'),hits:events.filter(e=>e.kind==='hit')};
 }finally{engine.free(r);Math.random=random;}
}
module.exports=async function(){
 await init();
 const A=run('original','hold'),B=run('read','hold'),cut=run('read','cut'),direct=run('read','direct');
 const brief=v=>({entered:v.entered,exited:v.exited,window:v.entered!==null&&v.exited!==null?+(v.exited-v.entered).toFixed(4):null,firstContact:v.firstContact,release:v.pace,before:v.before,after:v.after,charges:v.charges.length});
 console.log('RC168_WINDOW '+JSON.stringify({A:brief(A),B:brief(B),cut:brief(cut),direct:brief(direct),entryDelay:+(B.entered-A.entered).toFixed(4),exitDelay:+(B.exited-A.exited).toFixed(4),gain:+((B.exited-B.entered)-(A.exited-A.entered)).toFixed(4)}));
 console.log('RC168_PACE '+JSON.stringify({A,B,cut,direct}));
 assert.deepEqual(A.geometry,B.geometry);
 for(let i=0;i<2;i++){
  const a=A.initial[i],b=B.initial[i];assert.equal(a.x,b.x);assert.equal(a.y,b.y);assert.equal(a.rpm,b.rpm);assert.equal(a.spin,b.spin);
  assert(Math.abs(Math.hypot(b.vx,b.vy)/Math.hypot(a.vx,a.vy)-.60)<.02,'same launch scale');
 }
 assert(A.before&&B.before&&cut.before&&direct.before,'no comparable clear east-side state');
 assert.deepEqual(B.before,cut.before);assert.deepEqual(B.before,direct.before);
 assert.equal(cut.charges.length,1);assert.equal(direct.charges.length,1);assert.equal(B.charges.length,0);
 assert.equal(cut.charges[0].routeObservation.mode,'cut');assert.equal(direct.charges[0].routeObservation.mode,'direct');
 assert.equal(cut.pace.reason,'charge');assert.equal(direct.pace.reason,'charge');
 assert(Math.abs(cut.charges[0].routeObservation.turn.beforeSpeed-cut.charges[0].routeObservation.turn.afterSpeed)<.001);
 assert(A.entered!==null&&A.exited!==null&&B.entered!==null&&B.exited!==null,'no measured landmark window');
 assert(B.exited-B.entered>=A.exited-A.entered+.20,'B did not extend the clear landmark window by 0.20 s');
 const outsideA=run('original','hold','colosseum'),outsideB=run('read','hold','colosseum');
 assert.deepEqual(outsideA.initial,outsideB.initial);assert.equal(outsideB.pace,null);
};
if(require.main===module)module.exports().catch(e=>{console.error(e);process.exitCode=1;});
