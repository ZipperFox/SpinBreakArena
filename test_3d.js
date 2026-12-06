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
 const v0=r.fighters[0].body.linvel();assert.equal(engine.charge(r,r.fighters[0],'B'),true,'charge should commit real 3D windup');
 const v1=r.fighters[0].body.linvel();assert.deepEqual([v1.x,v1.y,v1.z],[v0.x,v0.y,v0.z]);assert(r.fighters[0].windup);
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
  let blocked=false,tumbleBlocked=false;
  const capture=()=>{const s=e.snapshot(rr).fighters[0];observations.push({time:rr.age,h:s.h,q:s.q,rpm:s.rpm,spin:s.spin,posture:s.posture,ground:s.bodyGrounded,groundedFall:s.groundedFall,blocked:s.actionBlocked,alive:s.alive,reason:s.reason});};
  capture();
  const steps=mode==='airborne'?8:mode==='normal'?30:120;
  for(let i=0;i<steps&&rr.status==='playing';i++){
   e.tick(rr,1/30);capture();
   if(a.alive&&a.posture==='tumbling'&&!tumbleBlocked){assert.equal(e.charge(rr,a,b.id),false,'not yet recovered: charge refused');assert.equal(a.windup,null);tumbleBlocked=true;}
   if(a.fallen&&a.alive&&!blocked){
    assert.equal(e.charge(rr,a,b.id),false,'fallen charge blocked');assert.equal(e.counter(rr,a),false,'fallen counter blocked');assert.equal(e.skill(rr,a),false,'fallen skill blocked');blocked=true;
   }
  }
  const last=observations.at(-1),axisY=s=>1-2*(s.q[0]**2+s.q[2]**2);
  console.log('POSTURE_FIXTURE',JSON.stringify({mode,blocked,ko,observations}));
  if(mode==='airborne'){assert(observations.some(s=>axisY(s)<0&&!s.ground),'initial airborne inversion');assert(observations.some(s=>axisY(s)>.45&&!s.blocked&&s.alive),'short flip physically recovered upright');assert(last.alive&&!blocked,'short airborne tumble cannot auto-KO');assert(tumbleBlocked,'in-flight unrecovered charge must be refused');}
  if(mode==='normal'){assert(last.alive&&!blocked&&last.rpm>300&&last.spin>75,'normal upright rotor maintains rotation');}
  if(mode==='inverted'){assert(observations.some(s=>s.ground&&s.posture==='fallen'&&s.alive&&s.blocked),'actual chassis contact and incapacitated decay');assert(blocked,'all authoritative skills rejected while down');assert.equal(last.reason,'倒地停轉');assert.equal(last.rpm,0);assert.equal(last.alive,false);}
  e.free(rr);
  return {mode,observations,ko,blocked};
 }
 const fixtureReport=['airborne','normal','inverted'].map(fixture);
 if(process.env.POSTURE_QA_OUT){const fs=require('node:fs');fs.mkdirSync(require('node:path').dirname(process.env.POSTURE_QA_OUT),{recursive:true});fs.writeFileSync(process.env.POSTURE_QA_OUT,JSON.stringify(fixtureReport,null,2));}
 // The previous shortFlip only demonstrated recovery while airborne. Extend
 // the real engine experiment through first floor contact, supported spin,
 // and an accepted player action. All poses and velocities below are initial
 // conditions, never forced during stepping. Sample every physics substep.
 function landingTrial(spec){
  const events=[],ko=[],milestones=[],trace=[];let firstFloor=null,stable=0,tipSteps=0,accepted=false,blockedEver=false,seenInverted=false,step=0;
  const e=makeEngine(TOPS,PARTS,{event:(r,kind,msg,id,amount,extra)=>events.push({kind,id,at:r.age,targetId:extra?.targetId,windup:extra?.windup,dx:extra?.dx,dz:extra?.dz}),ko:(r,p,reason)=>{p.alive=false;p.koReason=reason;p.body.setEnabled(false);ko.push({id:p.id,reason,at:r.age});},finish:r=>{r.status='results';}});
  const rr={arena:'colosseum',age:0,status:'playing',fighters:[],players:members.slice(0,2),chaos:false};
  rr.fighters=e.create(rr,rr.players);const [a,b]=rr.fighters;
  b.body.setTranslation({x:3.5,y:.39,z:0},true);b.body.setLinvel({x:0,y:0,z:0},true);
  const angle=spec.angle*Math.PI/180;
  a.body.setTranslation({x:0,y:spec.height,z:0},true);
  a.body.setRotation({x:Math.sin(angle/2),y:0,z:0,w:Math.cos(angle/2)},true);
  a.body.setLinvel({x:0,y:spec.vy??0,z:0},true);const axial=spec.axial??0;a.body.setAngvel({x:spec.omega,y:Math.cos(angle)*axial,z:Math.sin(angle)*axial},true);
  const world=rr.physics.world,tip=a.body.collider(a.body.numColliders()-1);
  const touching=c=>{let hit=false;world.contactPair(c,rr.physics.floor,m=>{for(let i=0;i<m.numSolverContacts();i++)if(m.solverContactDist(i)<=.012)hit=true;});return hit;};
  const pose=()=>{const q=a.body.rotation(),w=a.body.angvel(),axis={x:2*(q.x*q.y-q.z*q.w),y:1-2*(q.x*q.x+q.z*q.z),z:2*(q.y*q.z+q.x*q.w)};return {t:+(step/90).toFixed(4),axisY:+axis.y.toFixed(3),height:+a.body.translation().y.toFixed(4),rpm:Math.round(Math.abs(w.x*axis.x+w.y*axis.y+w.z*axis.z)*60/(2*Math.PI)),tip:touching(tip),chassis:a.supportColliders.some(touching),alive:a.alive,blocked:a.fallen};};
  const initial=pose();seenInverted=initial.axisY<0&&!initial.tip&&!initial.chassis;milestones.push({kind:'airborne-inverted',...initial});
  const originalStep=world.step.bind(world);
  world.step=(...args)=>{const result=originalStep(...args);step++;const p=pose();trace.push(p);if(!firstFloor&&(p.tip||p.chassis)){firstFloor=p;milestones.push({kind:'first-floor',...p});}
   if(firstFloor?.tip&&!firstFloor.chassis&&!p.chassis&&p.axisY>.65&&p.height<.48&&p.rpm>=300&&p.alive&&!p.blocked){stable++;if(p.tip)tipSteps++;}else{stable=0;tipSteps=0;}
   return result;};
  for(let i=0;i<90&&rr.status==='playing'&&a.alive;i++){
   e.tick(rr,1/30);blockedEver ||= a.fallen;
   if(seenInverted&&firstFloor?.tip&&!firstFloor.chassis&&stable>=12&&tipSteps>=6&&pose().tip&&!blockedEver){
    const snap=e.snapshot(rr).fighters[0];milestones.push({kind:'supported-spin',...pose(),continuousSeconds:stable/90,actualTipContactSteps:tipSteps,posture:snap.posture});
    const before=events.length,velocity=a.body.linvel();accepted=e.charge(rr,a,b.id);
    const wind=events.slice(before).find(x=>x.kind==='charge_windup'&&x.id===a.id&&x.targetId===b.id),immediate=events.slice(before).some(x=>x.kind==='charge'&&x.id===a.id),v=a.body.linvel();
    milestones.push({kind:'player-windup',accepted,serverEvent:wind||null,...pose()});
    if(!accepted||!wind||immediate||[v.x,v.y,v.z].some((n,i)=>n!==[velocity.x,velocity.y,velocity.z][i])){accepted=false;break;}
    for(let k=0;k<18&&rr.status==='playing'&&a.alive&&!events.slice(before).some(x=>['charge','charge_cancel'].includes(x.kind)&&x.id===a.id);k++){e.tick(rr,1/30);blockedEver ||= a.fallen;}
    const event=events.slice(before).find(x=>x.kind==='charge'&&x.id===a.id&&x.targetId===b.id);
    milestones.push({kind:'player-charge-release',serverEvent:event||null,...pose()});
    accepted=!!event&&Math.abs(event.at-wind.at-.50)<.034&&event.dx===wind.windup.nx&&event.dz===wind.windup.nz;break;
   }
  }
  const pass=seenInverted&&firstFloor?.tip&&!firstFloor.chassis&&!blockedEver&&accepted;
  const result={spec,pass:!!pass,firstFloor,blockedEver,ko,milestones,final:trace.at(-1),trace};
  console.log('RC131_LANDING_TRIAL',JSON.stringify({...result,trace:undefined}));
  e.free(rr);return result;
 }
 // Original fixture first, then explicitly declared alternate initial
 // ballistic conditions. Record every attempt; a physical side-first
 // landing is not silently reclassified as a tip-first recovery.
 const landingSpecs=[{angle:150,height:1.5,omega:-17},{angle:105,height:1.0,omega:-22},{angle:110,height:1.0,omega:-28},{angle:100,height:.8,omega:-20},{angle:120,height:1.2,omega:-35},{angle:95,height:.85,omega:-25},{angle:100,height:1.4,omega:-35},{angle:110,height:1.5,omega:-45}];
 // Short falling flights after a collision, with the flip already in progress.
 // These initial velocities/poses are chosen before simulation, not applied to a live rotor.
 for(const angle of [95,110,125])for(const omega of [-25,-35,-45])for(const vy of [-1.5,-2.5,-3.5])for(const axial of [0,20])landingSpecs.push({angle,height:.68,omega,vy,axial});
 const landingTrials=[];for(const spec of landingSpecs){const trial=landingTrial(spec);landingTrials.push(trial);if(trial.pass)break;}
 const landed=landingTrials.find(x=>x.pass);
 console.log('RC131_LANDING_RESULT',JSON.stringify({pass:!!landed,attempts:landingTrials.map(({trace,...x})=>x),events:landed?.milestones||[]}));
 if(process.env.POSTURE_QA_OUT){const fs=require('node:fs');fs.writeFileSync(process.env.POSTURE_QA_OUT,JSON.stringify({fixtures:fixtureReport,landingTrials},null,2));}
 assert(landed,'No actual tip-first landing, sustained supported spin and accepted player charge; do not deploy');
 console.log('RC131_POSTURE_PASS realFloorContact=true shortFlip=true uprightControl=true invertedStop=true actionsBlocked=true tipFirstLanding=true recoveredAction=true');
})().catch(e=>{console.error('3D_PHYSICS_FAIL',e?.stack||e);process.exit(1)});
