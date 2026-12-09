'use strict';
const assert=require('node:assert/strict'),{TOPS,PARTS,validBuild,validLaunch}=require('./server'),base=require('./physics3d.rc1142-test.js'),cur=require('./physics3d'),SHORT=require('./short-score.cjs');
function run(mod,{trial=false,top='behemoth',mode='normal',sign=1,short=true,press=true}={}){
 let n=144;const rand=Math.random;Math.random=()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296);
 const members=[{id:'P1',name:'P',top,build:validBuild({ratchet:'wide7',bit:'taper',core:'alloy'}),launch:validLaunch({power:85,angle:0,lane:0}),bot:false},{id:'bot0',name:'R',top:'raptor',build:validBuild({ratchet:'heavy5',bit:'rush'}),launch:validLaunch({power:78,angle:-16,lane:-1}),bot:true}];
 const r={arena:'colosseum',status:'playing',age:1,round:1,chaos:false,shortMode:short,breakLineTrial:trial,players:[members[0]],bots:1},events=[],frames=[];
 const e=mod.makeEngine(TOPS,PARTS,{event:(r,kind,msg,id,amount,extra={})=>{const ev={kind,id,at:r.age,seq:String(events.length+1),...extra};events.push(ev);SHORT.observe(r.shortScore,ev);},ko:(r,p,reason)=>{p.alive=false;p.body.setEnabled(false);},finish:r=>{r.status='results';}});
 const snap=p=>({pos:p.body.translation(),v:p.body.linvel(),w:p.body.angvel(),energy:p.spinEnergy,cool:p.cool,skillCount:p.skillCount,hitAt:p.lastHitAt,hitSpeed:p.lastHitSpeed,armed:p.fortressArmed,used:p.fortressUsed});
 try{
  r.fighters=e.create(r,members);r.shortScore=short?SHORT.create(members.map(x=>x.id)):null;const [a,b]=r.fighters;
  a.body.setTranslation({x:sign*2.6,y:.39,z:.6},true);a.body.setRotation({x:0,y:0,z:0,w:1},true);a.body.setLinvel({x:0,y:0,z:0},true);
  b.body.setTranslation({x:-sign*3,y:.39,z:-1.5},true);b.body.setLinvel({x:0,y:0,z:0},true);b.aiTimer=100;if(b.arcadeOpening)b.arcadeOpening.ended=true;
  for(let i=0;i<16;i++)e.tick(r,1/30);
  const ground=a.body.translation(),axis=a.body.rotation();a.body.setLinvel({x:mode==='slow'?0:mode==='inward'?-sign*3:sign*3,y:0,z:mode==='slow'?0:1.7},true);
  if(mode==='air')a.body.setTranslation({x:ground.x,y:1.5,z:ground.z},true);
  if(mode==='gate'){a.lastHitAt=r.age;a.lastHitSpeed=6;}
  e.snapshot(r);const before=r.fighters.map(snap),accepted=press?e.skill(r,a):null,after=r.fighters.map(snap);
  for(let i=0;i<18&&r.status==='playing';i++){e.tick(r,1/30);frames.push({at:r.age,actors:r.fighters.map(snap),cut:e.snapshot(r).fighters[0].breakLine??null});}
  return {before,accepted,after,frames,events,cut:a.breakLine??null,score:SHORT.publicState(r.shortScore)};
 }finally{e.free(r);Math.random=rand;}
}
(async()=>{await base.init();await cur.init();
 const a=run(base),a2=run(cur),b=run(cur,{trial:true}),left=run(cur,{trial:true,sign:-1});
 assert.deepEqual(a,a2,'A is old physics');assert(b.accepted&&left.accepted);
 for(const x of [b,left]){const ev=x.events.find(e=>e.breakLine);assert(ev);assert.equal(x.after[0].cool,10);assert(Math.abs(x.after[0].energy-x.before[0].energy+2.8)<1e-7);assert.deepEqual(x.before[1],x.after[1]);assert.deepEqual(x.before[0].pos,x.after[0].pos);assert.equal(x.before[0].v.y,x.after[0].v.y);assert(Math.hypot(x.after[0].v.x,x.after[0].v.z)<=Math.hypot(x.before[0].v.x,x.before[0].v.z)+1e-5);assert(ev.breakLine.afterOut<0&&Math.abs(ev.breakLine.afterTan-ev.breakLine.tan)<1e-5);assert(!x.after[0].armed);assert(x.cut.maxSpeedGain<1e-5&&x.cut.steps===1);assert(x.frames.every(f=>!f.cut||f.cut.steps===1));const minRadius=Math.min(...x.frames.slice(0,12).map(f=>Math.hypot(f.actors[0].pos.x,f.actors[0].pos.z)));assert(minRadius<ev.breakLine.radius-.25);assert(x.cut.path.length>2);assert(x.events.filter(e=>e.breakLine).length===1);assert(x.score.awards.length===0);}
 for(const mode of ['slow','inward','air','gate']){const x=run(cur,{trial:true,mode});assert.equal(x.accepted,false,mode);assert.deepEqual(x.before,x.after,mode);assert(!x.cut);}
 for(const cfg of [{top:'phoenix'},{short:false}])assert.deepEqual(run(base,cfg),run(cur,{...cfg,trial:true}));
 console.log('RC1145_FIXED '+JSON.stringify([b,left].map(x=>({cast:x.events.find(e=>e.breakLine),cut:x.cut}))));
 console.log('RC1145_FIXED_PASS');
})().catch(e=>{console.error(e);process.exitCode=1;});
