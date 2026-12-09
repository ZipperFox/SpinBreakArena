'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),{TOPS,PARTS,validBuild,validLaunch}=require('./server'),{init,makeEngine}=require('./physics3d'),SHORT=require('./short-score.cjs');
const out='captures-nextgen/rc1131';fs.mkdirSync(out,{recursive:true});
function run(on,aim,near=true,normal=false,blocked=false,press=true){
 let n=131;const rand=Math.random;Math.random=()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296);
 const members=[{id:'P1',name:'Player',top:'phoenix',build:validBuild({ratchet:'wide7',bit:'taper',core:'alloy'}),launch:validLaunch({power:85,angle:0,lane:0}),bot:false},{id:'bot0',name:'Rival',top:'raptor',build:validBuild({ratchet:'heavy5',bit:'rush'}),launch:validLaunch({power:78,angle:-16,lane:-1}),bot:true}];
 const r={arena:'colosseum',status:'playing',age:1,round:1,chaos:false,shortMode:!normal,blastSlipTrial:on,players:[members[0]],bots:1};
 const events=[],frames=[];
 const e=makeEngine(TOPS,PARTS,{event:(r,kind,msg,id,amount,extra={})=>{const ev={kind,id,amount,at:r.age,...extra};events.push(ev);SHORT.observe(r.shortScore,ev);},ko:(r,p,reason,obs={})=>{p.alive=false;p.koReason=reason;p.body.setEnabled(false);events.push({kind:'ko',id:p.id,at:r.age,reason,...obs});},finish:r=>{r.status='results';}});
 try{r.fighters=e.create(r,members);r.shortScore=normal?null:SHORT.create(members.map(x=>x.id));const [a,b]=r.fighters;
  a.body.setTranslation({x:0,y:.39,z:0},true);a.body.setLinvel({x:1.2,y:.1,z:.7},true);
  b.body.setTranslation({x:near?2.3:4.4,y:.39,z:0},true);b.body.setLinvel({x:-2,y:0,z:0},true);
  e.snapshot(r);if(blocked)a.cool=4;
  const snap=p=>({pos:p.body.translation(),v:p.body.linvel(),w:p.body.angvel(),energy:p.spinEnergy,cool:p.cool,hitAt:p.lastHitAt,hitSpeed:p.lastHitSpeed,contact:p.lastContact,alive:p.alive});
  const before=r.fighters.map(snap),scoreBefore=JSON.stringify(r.shortScore),accepted=press?e.skill(r,a,aim):null,after=r.fighters.map(snap);
  assert.equal(JSON.stringify(r.shortScore),scoreBefore,'no score change');
  assert.deepEqual(after.map(x=>[x.hitAt,x.hitSpeed,x.contact]),before.map(x=>[x.hitAt,x.hitSpeed,x.contact]));
  for(let i=0;i<45&&r.status==='playing';i++){e.tick(r,1/30);frames.push({at:r.age,actors:r.fighters.map(snap)});}
  return {on,aim,near,normal,blocked,press,accepted,before,after,events,frames,skill:events.find(e=>e.kind==='skill'&&e.id==='P1')||null};
 }finally{e.free(r);Math.random=rand;}
}
(async()=>{await init();
 const a=run(false,4),b=run(true,4),plainA=run(false,null),plainB=run(true,null),missA=run(false,4,false),missB=run(true,4,false),normalA=run(false,4,true,true),normalB=run(true,4,true,true),badA=run(false,99),badB=run(true,99),blocked=run(true,4,true,false,true),noneA=run(false,4,true,false,false,false),noneB=run(true,4,true,false,false,false),right=run(true,0);
 const cases=[a,b,plainA,plainB,missA,missB,normalA,normalB,badA,badB,blocked,noneA,noneB,right];
 fs.writeFileSync(out+'/fixed.json',JSON.stringify(cases,null,2));
 const summary=cases.map(x=>({on:x.on,aim:x.aim,near:x.near,normal:x.normal,blocked:x.blocked,press:x.press,accepted:x.accepted,ownBefore:x.before[0].v,ownAfter:x.after[0].v,enemyBefore:x.before[1].v,enemyAfter:x.after[1].v,receipt:x.skill?.blastSlip||null,push:x.skill?.blastHeat?.pushed||[],ownAt05:x.frames[14]?.actors[0].pos,enemyAt05:x.frames[14]?.actors[1].pos}));
 console.log('RC1131_FIXED '+JSON.stringify(summary));
 assert(a.accepted&&b.accepted&&b.skill.blastSlip&&right.skill.blastSlip);
 assert.deepEqual(a.before,b.before);assert.deepEqual(a.after[1],b.after[1],'enemy exact same impulse/energy/state');
 assert.deepEqual(a.after[0].pos,b.after[0].pos);assert.deepEqual(a.after[0].w,b.after[0].w);
 assert.equal(a.after[0].energy,b.after[0].energy);assert.equal(a.after[0].cool,b.after[0].cool);
 assert(Math.abs(b.skill.blastSlip.dv[0]+2.8)<.001&&Math.abs(b.skill.blastSlip.dv[1])<.001&&Math.abs(b.skill.blastSlip.dv[2])<.001);
 assert(Math.abs(right.skill.blastSlip.dv[0]-2.8)<.001);
 for(const [x,y] of [[plainA,plainB],[missA,missB],[normalA,normalB],[badA,badB],[noneA,noneB]]){assert.deepEqual(x.after,y.after);assert.deepEqual(x.frames,y.frames);assert(!y.skill?.blastSlip);}
 assert(!blocked.accepted&&!blocked.skill&&JSON.stringify(blocked.before)===JSON.stringify(blocked.after));
 console.log('RC1131_FIXED_PASS');
})().catch(e=>{console.error(e);process.exitCode=1;});
