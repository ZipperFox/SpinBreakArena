'use strict';
const assert = require('node:assert/strict');
const {TOPS,PARTS}=require('./server');
const {init,makeEngine}=require('./physics3d');
(async()=>{
 await init();
 let hits=0,koCount=0; const koReasons=[];
 const engine=makeEngine(TOPS,PARTS,{event:(r,k)=>{if(k==='hit')hits++;},ko:(r,p,reason)=>{p.alive=false;p.koReason=reason;koCount++;koReasons.push(`${p.id}:${reason}@${r.age.toFixed(1)}`);},finish:r=>{r.status='results';}});
 const members=[{id:'A',top:'phoenix',name:'A',build:{ratchet:'heavy5',bit:'flat'}},{id:'B',top:'golem',name:'B',build:{ratchet:'wide7',bit:'ball'}},{id:'C',top:'raptor',name:'C',build:{ratchet:'tall4',bit:'gear'}},{id:'D',top:'cobra',name:'D',build:{ratchet:'swift2',bit:'rush'}}];
 const r={arena:'colosseum',age:0,status:'playing',fighters:[],players:members};
 r.fighters=engine.create(r,members);
 assert.equal(r.fighters.length,4);
 assert.equal(r.fighters[0].body.isDynamic(),true);
 const initial=engine.snapshot(r);assert.equal(initial.physics,'rapier3d');
 assert(Array.isArray(initial.fighters[0].q));assert(Number.isFinite(initial.fighters[0].h));
 assert.equal(engine.charge(r,r.fighters[0],'B'),true,'charge should impart real 3D impulse');
 assert(r.fighters[0].body.linvel().x !== 0);
 assert.equal(engine.charge(r,r.fighters[0],'B'),false,'charge cooldown must be authoritative');
 for(let i=0;i<500;i++){engine.tick(r,1/30);if(i%150===149)console.log(`SIM t=${r.age.toFixed(1)}s events=${hits} alive=${r.fighters.filter(x=>x.alive).length} tops=${r.fighters.map(x=>`${x.id}[${Math.round(x.x)},${Math.round(x.y)},h${Math.round(x.h)},spin${Math.round(x.spin)}]`).join(' ')}`);if(r.status!=='playing')break;}
 const snap=engine.snapshot(r);
 assert(snap.fighters.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.h)&&p.q.every(Number.isFinite)));
 assert(snap.fighters.some(p=>p.h!==initial.fighters.find(f=>f.id===p.id).h),'three-dimensional vertical position should evolve');
 assert(snap.fighters.some(p=>p.q[0]!==0||p.q[2]!==0),'top orientation should change in 3D');
 console.log(`3D_PHYSICS_PASS players=${snap.fighters.length} events=${hits} KO=${koCount} reasons=${koReasons.join(',')} world=Rapier3D time=${snap.time}`);
 engine.free(r);
 // RC1.31: real Rapier scenarios, initial conditions only; no subsequent forced
 // rotation, fake collision or production debug endpoint.
 function fixture(mode){
  const observations=[],ko=[];
  const e=makeEngine(TOPS,PARTS,{event:()=>{},ko:(r,p,reason)=>{p.alive=false;p.koReason=reason;p.body.setEnabled(false);ko.push({id:p.id,at:r.age,reason});},finish:r=>{r.status='results';}});
  const rr={arena:'colosseum',age:0,status:'playing',fighters:[],players:members.slice(0,2),chaos:false};
  rr.fighters=e.create(rr,rr.players);const [a,b]=rr.fighters;
  b.body.setTranslation({x:3.5,y:.39,z:0},true);b.body.setLinvel({x:0,y:0,z:0},true);
  const angle=mode==='airborne'?Math.PI*5/6:mode==='inverted'?Math.PI:0;
  a.body.setTranslation({x:0,y:mode==='airborne'?1.5:mode==='inverted'?.26:.39,z:0},true);
  a.body.setRotation({x:Math.sin(angle/2),y:0,z:0,w:Math.cos(angle/2)},true);
  a.body.setLinvel({x:0,y:0,z:0},true);
  a.body.setAngvel(mode==='airborne'?{x:-17,y:0,z:0}:{x:0,y:mode==='inverted'?-a.initialSpin:a.initialSpin,z:0},true);
  let blocked=false;
  const capture=()=>{const s=e.snapshot(rr).fighters[0];observations.push({time:rr.age,h:s.h,q:s.q,rpm:s.rpm,spin:s.spin,posture:s.posture,ground:s.bodyGrounded,groundedFall:s.groundedFall,blocked:s.actionBlocked,alive:s.alive,reason:s.reason});};
  capture();
  const steps=mode==='airborne'?8:mode==='normal'?30:120;
  for(let i=0;i<steps&&rr.status==='playing';i++){
   e.tick(rr,1/30);capture();
   if(a.fallen&&a.alive&&!blocked){
    assert.equal(e.charge(rr,a,b.id),false,'fallen charge blocked');assert.equal(e.counter(rr,a),false,'fallen counter blocked');assert.equal(e.skill(rr,a),false,'fallen skill blocked');blocked=true;
   }
  }
  const last=observations.at(-1),axisY=s=>1-2*(s.q[0]**2+s.q[2]**2);
  console.log('POSTURE_FIXTURE',JSON.stringify({mode,blocked,ko,observations}));
  if(mode==='airborne'){assert(observations.some(s=>axisY(s)<0&&!s.ground),'initial airborne inversion');assert(observations.some(s=>axisY(s)>.45&&!s.blocked&&s.alive),'short flip physically recovered upright');assert(last.alive&&!blocked,'short airborne tumble cannot auto-KO');}
  if(mode==='normal'){assert(last.alive&&!blocked&&last.rpm>300&&last.spin>75,'normal upright rotor maintains rotation');}
  if(mode==='inverted'){assert(observations.some(s=>s.ground&&s.posture==='fallen'&&s.alive&&s.blocked),'actual chassis contact and incapacitated decay');assert(blocked,'all authoritative skills rejected while down');assert.equal(last.reason,'倒地停轉');assert.equal(last.rpm,0);assert.equal(last.alive,false);}
  e.free(rr);
  return {mode,observations,ko,blocked};
 }
 const fixtureReport=['airborne','normal','inverted'].map(fixture);
 if(process.env.POSTURE_QA_OUT){const fs=require('node:fs');fs.mkdirSync(require('node:path').dirname(process.env.POSTURE_QA_OUT),{recursive:true});fs.writeFileSync(process.env.POSTURE_QA_OUT,JSON.stringify(fixtureReport,null,2));}
 console.log('RC131_POSTURE_PASS realFloorContact=true shortFlip=true uprightControl=true invertedStop=true actionsBlocked=true');
})().catch(e=>{console.error('3D_PHYSICS_FAIL',e?.stack||e);process.exit(1)});
