'use strict';
const assert=require('node:assert/strict'),{TOPS,PARTS,validBuild,validLaunch}=require('./server'),old=require('./physics3d.rc1138-test.js'),current=require('./physics3d'),SHORT=require('./short-score.cjs');
function run(mod,{trial=false,d=3.8,v=-2,top='phoenix',short=true,repeat=false}={}){
 let n=140;const random=Math.random;Math.random=()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296);
 const members=[{id:'P1',name:'P',top,build:validBuild({ratchet:'wide7',bit:'taper',core:'alloy'}),launch:validLaunch({power:85,angle:0,lane:0}),bot:false},{id:'bot0',name:'R',top:'raptor',build:validBuild({ratchet:'heavy5',bit:'rush'}),launch:validLaunch({power:78,angle:-16,lane:-1}),bot:true}];
 const r={arena:'colosseum',status:'playing',age:1,round:1,chaos:false,shortMode:short,phoenixExhaustTrial:trial,players:[members[0]],bots:1};
 const events=[],frames=[];let seq=0;
 const e=mod.makeEngine(TOPS,PARTS,{event:(r,kind,msg,id,amount,extra={})=>{const ev={kind,id,at:r.age,seq:String(++seq),...extra};events.push(ev);SHORT.observe(r.shortScore,ev);},ko:(r,p,reason)=>{p.alive=false;p.body.setEnabled(false);},finish:r=>{r.status='results';}});
 function snap(p){return {pos:p.body.translation(),v:p.body.linvel(),w:p.body.angvel(),energy:p.spinEnergy,cool:p.cool,skillCount:p.skillCount,hitAt:p.lastHitAt,hitSpeed:p.lastHitSpeed,contact:p.lastContact};}
 try{
  r.fighters=e.create(r,members);r.shortScore=short?SHORT.create(members.map(x=>x.id)):null;const [a,b]=r.fighters;
  a.body.setTranslation({x:0,y:.39,z:0},true);b.body.setTranslation({x:d,y:.39,z:0},true);a.body.setLinvel({x:0,y:0,z:0},true);b.body.setLinvel({x:v,y:0,z:0},true);b.aiTimer=100;if(b.arcadeOpening)b.arcadeOpening.ended=true;
  e.snapshot(r);const before=r.fighters.map(snap),accepted=e.skill(r,a),after=r.fighters.map(snap);
  const state=()=>e.snapshot(r).fighters[0].phoenixExhaust??null;const armed=state();
  for(let i=0;i<30&&r.status==='playing';i++){e.tick(r,1/30);frames.push({at:r.age,arm:state(),actors:r.fighters.map(snap)});}
  const afterWindow=state(),recast=repeat?e.skill(r,a):null;
  return {before,accepted,after,armed,afterWindow,recast,events,frames,score:SHORT.publicState(r.shortScore)};
 }finally{e.free(r);Math.random=random;}
}
(async()=>{await old.init();await current.init();
 const a=run(old),a2=run(current),b=run(current,{trial:true,repeat:true}),miss=run(current,{trial:true,d:4.9,v:0}),nearA=run(old,{d:2.3,v:0}),nearB=run(current,{trial:true,d:2.3,v:0}),otherA=run(old,{top:'behemoth'}),otherB=run(current,{trial:true,top:'behemoth'}),outsideA=run(old,{short:false}),outsideB=run(current,{short:false,trial:true});
 const pushes=x=>x.events.filter(e=>e.blastHeat?.pushed?.length);
 assert.deepEqual(a,a2);assert.equal(pushes(a).length,0);assert.equal(pushes(b).length,1);assert(b.armed&&b.armed.until-b.armed.castAt<=.800001);assert.equal(b.afterWindow,null);assert.equal(b.recast,false);assert.deepEqual(a.after,b.after,'same immediate cost and no force while outside');
 const h=pushes(b)[0];assert(h.kind==='phoenix_exhaust_hit'&&h.at>1&&h.at<=1.800001&&h.blastHeat.exhaust.distance<3.4);assert(Math.abs(Math.hypot(h.blastHeat.pushed[0].dv[0],h.blastHeat.pushed[0].dv[2])-6)<.0001);
 assert.equal(pushes(miss).length,0);assert(miss.armed&&miss.afterWindow===null);assert.equal(miss.events.filter(e=>e.kind==='skill').length,1);
 assert.equal(pushes(nearB).length,1);assert.equal(pushes(nearB)[0].at,1);assert.equal(nearB.armed,null);assert.deepEqual(nearA.after,nearB.after);
 assert.deepEqual(otherA,otherB);assert.deepEqual(outsideA,outsideB);assert.deepEqual(a.score,b.score);assert.equal(b.after[0].energy,a.after[0].energy);assert.equal(b.after[0].cool,10);
 console.log('RC1140_FIXED '+JSON.stringify({aCast:a.events[0],bCast:b.events[0],delayed:h,missCast:miss.events[0],near:pushes(nearB)[0],recast:b.recast}));console.log('RC1140_FIXED_PASS');
})().catch(e=>{console.error(e);process.exitCode=1;});
