'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),{TOPS,PARTS,validBuild,validLaunch}=require('./server'),{init,makeEngine}=require('./physics3d'),SHORT=require('./short-score.cjs'),G=require('./short-blast-gate.cjs');
const L={line:6.38,halfWidth:1.25,minSpeed:3.1,life:1.6};
const pos=(x,z)=>({x,y:.39,z}),vel=(x,z)=>({x,y:0,z});
const cfg={
 gate:{a:[0,2.65],b:[0,5.05],v:[0,.35]},
 miss:{a:[0,-1],b:[0,5.05],v:[0,.35]},
 guard:{a:[2.3,0],b:[4.65,0],v:[0,0]},
 noCross:{a:[-2,0],b:[0,0.5],v:[0,0]},
 already:{a:[0,3.7],b:[0,5.05],v:[0,8]}
};
function run(name,on,press,normal=false){
 let n=129;const rand=Math.random;Math.random=()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296);
 const members=[{id:'P1',name:'Player',top:'phoenix',build:validBuild({ratchet:'wide7',bit:'taper',core:'alloy'}),launch:validLaunch({power:85,angle:0,lane:0}),bot:false},{id:'bot0',name:'Rival',top:'raptor',build:validBuild({ratchet:'heavy5',bit:'rush'}),launch:validLaunch({power:78,angle:-16,lane:-1}),bot:true}];
 const r={arena:'colosseum',status:'playing',age:1,round:1,chaos:false,shortMode:!normal,blastGateTrial:on,players:[members[0]],bots:1};
 const events=[],frames=[];let seq=0;
 const e=makeEngine(TOPS,PARTS,{event:(r,kind,msg,id,amount,extra={})=>{const ev={kind,id,amount,at:r.age,seq:String(++seq),...extra};events.push(ev);SHORT.observe(r.shortScore,ev);},ko:(r,p,reason,obs={})=>{p.alive=false;p.koReason=reason;p.body.setEnabled(false);const ev={kind:'ko',id:p.id,reason,at:r.age,...obs,lastContact:p.lastContact};events.push(ev);SHORT.observe(r.shortScore,ev);r.status='results';},finish:r=>{r.status='results';}});
 try{
  r.fighters=e.create(r,members);r.shortScore=normal?null:SHORT.create(members.map(x=>x.id));
  const [a,b]=r.fighters,k=cfg[name];
  for(const [p,xy,v] of [[a,k.a,[0,0]],[b,k.b,k.v]]){p.body.setTranslation(pos(...xy),true);p.body.setRotation({x:0,y:0,z:0,w:1},true);p.body.setLinvel(vel(...v),true);p.body.setAngvel({x:0,y:p.initialSpin,z:0},true);}
  e.snapshot(r);
  const snap=p=>({id:p.id,pos:p.body.translation(),v:p.body.linvel(),hitAt:p.lastHitAt,hitSpeed:p.lastHitSpeed,contact:p.lastContact,cool:p.cool,energy:p.spinEnergy,token:p.blastGate?{...p.blastGate}:null,alive:p.alive});
  const before=r.fighters.map(snap),accepted=press?e.skill(r,a):null,after=r.fighters.map(snap);
  assert.deepEqual(after.map(x=>[x.hitAt,x.hitSpeed,x.contact]),before.map(x=>[x.hitAt,x.hitSpeed,x.contact]),'J must not invent contact');
  for(let i=0;i<54&&r.status==='playing';i++){e.tick(r,1/30);frames.push({at:r.age,actors:r.fighters.map(snap)});}
  const outcome=r.shortScore?SHORT.finish(r.shortScore,'time'):null;
  return {name,on,press,normal,before,after,accepted,events,frames,outcome,gate:events.find(x=>x.kind==='ko'&&x.gateConfirmed&&x.id==='bot0')||null};
 }finally{e.free(r);Math.random=rand;}
}
(async()=>{await init();
 const cases=[run('gate',false,false),run('gate',true,false),run('gate',false,true),run('gate',true,true),run('miss',true,true),run('guard',true,true),run('noCross',true,true),run('already',true,true),run('gate',false,true,true),run('gate',true,true,true)];
 const [n0,n1,a,b,miss,guard,noCross,already,o0,o1]=cases;
 const brief=x=>({name:x.name,on:x.on,press:x.press,normal:x.normal,accepted:x.accepted,before:x.before,after:x.after,gate:x.gate,events:x.events.map(e=>({kind:e.kind,id:e.id,at:e.at,blastHeat:e.blastHeat,blastGate:e.blastGate,gateConfirmed:e.gateConfirmed,reason:e.reason})),outcome:x.outcome});
 fs.mkdirSync('captures-nextgen/rc1129',{recursive:true});fs.writeFileSync('captures-nextgen/rc1129/physical.json',JSON.stringify(cases,null,2));console.log('RC1129_FIXED '+JSON.stringify(cases.map(brief)));
 assert.deepEqual(n0.frames,n1.frames,'no J leaves physics identical');assert.deepEqual(a.before,b.before);
 assert(a.accepted&&b.accepted&&a.after[1].v.z===b.after[1].v.z&&a.after[1].v.z-a.before[1].v.z>5.9,'same actual impulse');
 assert(!a.gate&&!n0.gate&&!n1.gate&&b.gate?.blastGate?.owner==='P1'&&b.outcome.winnerId==='P1'&&b.outcome.reason==='gate','only qualifying J may produce independent physical gate');
 assert(b.gate.exitY>255.2&&Math.abs(b.gate.exitX)<50&&b.gate.blastGate.exitOutward>3.1);
 assert(!b.events.some(e=>e.kind==='hit'&&e.at<=b.gate.at),'no prior collision required');
 assert(!miss.after[1].token&&!guard.gate?.blastGate&&!noCross.gate?.blastGate&&!already.after[1].token);
 assert.deepEqual(o0.frames,o1.frames,'ordinary room ignores trial flag');assert(!o1.gate?.blastGate);
 const g=G.arm('P1','bot0',1,1,pos(0,5),pos(0,3),vel(0,.5),vel(0,6.5),L);assert(g);
 assert(!G.crossed(g,1,1.2,pos(0,6),vel(0,6),L));assert(!G.crossed(g,1,2.7,pos(0,6.5),vel(0,6),L));assert(!G.crossed(g,1,1.2,pos(2,6.5),vel(0,6),L));assert(!G.crossed(g,1,1.2,pos(0,6.5),vel(0,3),L));assert(!G.crossed(g,1,1.2,pos(0,-6.5),vel(0,-6),L));
 assert(!G.arm('P1','bot0',1,1,pos(0,6.4),pos(0,4),vel(0,8),vel(0,9),L));
 assert(!G.arm('P1','bot0',1,1,pos(0,5),pos(0,3),vel(0,8),vel(0,8.3),L));
 console.log('RC1129_FIXED_PASS');
})().catch(e=>{console.error(e);process.exitCode=1;});
