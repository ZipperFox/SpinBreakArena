'use strict';
const fs=require('node:fs'),path=require('node:path');
const {TOPS,PARTS,validBuild}=require('../../../server.js');
const {init,makeEngine}=require('../../../physics3d.js');
const dir=path.resolve('captures-nextgen/r5b9p-diagnostic');fs.mkdirSync(dir,{recursive:true});
const members=[{id:'P1',name:'挑戰者',top:'phoenix',build:validBuild({ratchet:'wide7',bit:'taper',core:'alloy'}),launch:{angle:35,power:100,lane:0},bot:false},{id:'bot0',name:'烈焰機神',top:'leviathan',build:{ratchet:'heavy5',bit:'rush'},launch:{angle:-16,power:78,lane:-1},bot:true}];
const records=[],events=[],ticks=[],r={code:'R5B9P-replay',arena:'colosseum',status:'playing',chaos:false,age:0,players:[members[0]],bots:1,duelExchange:false,launchObserve:false};
(async()=>{await init();
 const e=makeEngine(TOPS,PARTS,{diagnostic:x=>records.push(x),event:(r,kind,msg,id,amount,extra)=>events.push({kind,id,at:r.age,amount,...extra}),ko:(r,p,reason,observation)=>{events.push({kind:'ko',id:p.id,at:r.age,reason,...observation});p.alive=false;p.koReason=reason;p.body.setEnabled(false);if(r.fighters.filter(f=>f.alive).length<=1)r.status='results';},finish:r=>{r.status='results';}});
 try{
  r.fighters=e.create(r,members);const save=()=>ticks.push(e.snapshot(r));save();
  // Single execution. No input, no random-loadout search or retry.
  for(let i=0;i<75&&r.status==='playing';i++){e.tick(r,1/30);save();}
  const stages=records.filter(x=>x.kind==='stage'),gates=records.filter(x=>x.kind==='gate');
  const compact=x=>{const a=x.actors.find(a=>a.id==='P1');return {step:x.step,t:x.physicalTime,age:x.roomAge,stage:x.stage,position:a.position,velocity:a.velocity,angular:a.angular,pairs:x.pairs?.map(p=>({a:p.a,b:p.b,manifolds:p.manifolds.map(m=>({contacts:m.contacts.map(c=>({dist:c.dist,impulse:c.impulse})),solver:m.solver,normal:m.normal,flipped:m.flipped}))}))};};
  console.log('RC181_INITIAL '+JSON.stringify({members,initial:ticks[0].fighters}));
  console.log('RC181_EVENTS '+JSON.stringify(events));
  for(const x of stages)console.log('RC181_STEP '+JSON.stringify(compact(x)));
  for(const x of records.filter(x=>x.kind==='raw-force'||x.kind==='raw-collision'))console.log('RC181_RAW '+JSON.stringify(x));
  for(const x of gates)console.log('RC181_GATE '+JSON.stringify(x));
  const jumps=[];for(let i=1;i<stages.length;i++){const a=stages[i-1],b=stages[i],v=a.actors.find(x=>x.id==='P1').velocity,w=b.actors.find(x=>x.id==='P1').velocity,d=w.map((n,j)=>n-v[j]);if(Math.hypot(...d)>2)jumps.push({from:compact(a),to:compact(b),delta:d});}
  const report={members,records,events,ticks,jumps,gates};
  fs.writeFileSync(path.join(dir,'diagnostic.json'),JSON.stringify(report,null,2));
  console.log('RC181_JUMPS '+JSON.stringify(jumps));console.log('RC181_DONE '+JSON.stringify({steps:r.physics.trace.step,stageCount:stages.length,gateCount:gates.length,finalStatus:r.status}));
 }finally{e.free(r);}
})().catch(e=>{console.error(e);fs.writeFileSync(path.join(dir,'partial.json'),JSON.stringify({members,records,events,ticks,error:String(e)},null,2));process.exitCode=1;});
