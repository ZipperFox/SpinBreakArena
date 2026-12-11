'use strict';
const LINE=require('./short-line-control.cjs');
const ARCADE=require('./short-arcade-opening.cjs');
const SENTINEL=require('./short-sentinel-ai.cjs');
const MANUAL_CHARGE=require('./short-manual-charge.cjs');
const ALIGNED_CHARGE=require('./short-aligned-charge.cjs');
const SMASH=require('./short-spin-smash.cjs');
const RING_BREAK=require('./ring-break.cjs');
const GATE=require('./short-forge-gate.cjs');
const SHORT=require('./short-score.cjs');
// Server-authoritative THREE-DIMENSIONAL rigid-body arena physics powered by Rapier 3D.
// Units: metre, kilogram, second. X/Z = stadium floor, Y = height.
const R = require('@dimforge/rapier3d-compat');
let initialized = false;
const U=40, RING=5.75, TICK=1/90, TAU=Math.PI*2;
const READ_OPENING_SCALE=.60; // RC1.67 B: same planar launch fraction for both participants.
// V9.2: the lethal N/S gates are narrow, and a confirmed opponent impact is
// required for a gate KO. This reduces unforced accidents without removing KOs.
const EXIT_HALF_ANGLE=.185;
const EXIT_CONFIRM_Z=6.38;
const EXIT_IMPACT_WINDOW=1.6;
const EXIT_MIN_HIT_SPEED=3.5;
const EXIT_MIN_OUTWARD_SPEED=3.1;
const gateImpact=(r,p)=>p.lastHitAt>0 && r.age-p.lastHitAt<=EXIT_IMPACT_WINDOW && p.lastHitSpeed>=EXIT_MIN_HIT_SPEED;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const length=(x,z)=>Math.hypot(x,z);
const norm=(x,z)=>{const v=Math.max(.0001,length(x,z));return [x/v,z/v]};
const quatAxis=q=>({x:2*(q.x*q.y-q.z*q.w),y:1-2*(q.x*q.x+q.z*q.z),z:2*(q.y*q.z+q.x*q.w)});
// RC1.66 experiment: rotate existing planar momentum, never accelerate it.
 // The original charge strength is the maximum delta-v budget, not an added boost.
 // One command, one turn, no follow-up steering or target correction.
 function limitedCompassTurn(vx,vz,aim,strength){
  const speed=length(vx,vz);
  if(speed<1e-6)return {x:vx,z:vz,turn:0,delta:0};
  const heading=Math.atan2(vz,vx),desired=aim*Math.PI/4;
  const diff=Math.atan2(Math.sin(desired-heading),Math.cos(desired-heading));
  const cap=Math.min(Math.PI/3,2*Math.asin(clamp(strength/(2*speed),0,1)));
  const turn=clamp(diff,-cap,cap),x=speed*Math.cos(heading+turn),z=speed*Math.sin(heading+turn);
  return {x,z,turn,delta:length(x-vx,z-vz)};
 }
const V=(x,y,z)=>({x,y,z});
const yaw=a=>({x:0,y:Math.sin(a/2),z:0,w:Math.cos(a/2)});
const ANOMALIES={
 blackhole:{name:'深淵黑洞',warning:'黑洞即將形成！遠離中心或利用引力衝鋒',duration:4.6,color:'#bb79ff'},
 meteor:{name:'隕石碎片雨',warning:'上空出現墜落警告！留意紅色落點',duration:4.4,color:'#ffae70'},
 cyclone:{name:'極速風暴',warning:'風場正在增強！小心橫向推力',duration:5.2,color:'#68f4d2'},
 magnet:{name:'雙極磁場',warning:'磁場即將啟動！場地中央將出現斥力',duration:4.5,color:'#7db9ff'},
 shockwave:{name:'重力震盪',warning:'地面共振警報！短暫失衡即將發生',duration:3.6,color:'#ffdf78'}
};
const ANOMALY_IDS=Object.keys(ANOMALIES);
const EVENT_RADIUS=3.7;
const randomPoint=()=>{const a=Math.random()*TAU,r=.7+Math.sqrt(Math.random())*2.5;return {x:+(Math.cos(a)*r).toFixed(2),z:+(Math.sin(a)*r).toFixed(2)};};
const anomalyInfo=(r)=>{const e=r.anomaly||{};return {kind:e.kind||null,phase:e.phase||'idle',name:ANOMALIES[e.kind]?.name||'',x:e.x||0,z:e.z||0,until:e.until||0,nextAt:r.nextAnomalyAt||0,spawns:e.spawns||[]};};
const PLACES={
 colosseum:[[0,-3.2,.42],[0,3.2,.42]],
 vortex:[[-2.8,-2.35,.42],[2.8,2.35,.42],[-2.8,2.35,.38],[2.8,-2.35,.38]],
 tempest:[[0,-3.35,.46],[0,3.35,.46]],
 volcano:[[-2.9,-2.65,.50],[2.9,2.65,.50]],
 eclipse:[[-2.5,0,.44],[2.5,0,.44]],
};
const OBSERVE_LAUNCH_SECONDS=2;
function makeEngine(tops,parts,callbacks){
 const topBy=Object.fromEntries(tops.map(t=>[t.id,t]));
 const rats=Object.fromEntries(parts.ratchets.map(t=>[t.id,t]));
 const bits=Object.fromEntries(parts.bits.map(t=>[t.id,t]));
 const cores=Object.fromEntries((parts.cores||[{id:'alloy',mass:.20,radius:.176,y:.178,stability:1,drain:1,drive:1,armor:1}]).map(t=>[t.id,t]));
 const getParts=p=>({rat:rats[p.build?.ratchet]||rats.wide7,bit:bits[p.build?.bit]||bits.taper,core:cores[p.build?.core]||cores.alloy});
 const stats=p=>{const t=topBy[p.top],{rat,bit,core}=getParts(p);return {mass:clamp((1+(t.d-5)*.073+(t.type==='防禦'?.09:0))*(1+rat.mass),.7,1.6),grip:bit.grip,drive:bit.drive*core.drive,rail:bit.rail,drain:bit.spinDrain*core.drain,stability:rat.stability+(core.stability-1)*.3,core,damage:(t.a-4)*.13,stamina:t.e};};
 const chargeStrength=p=>(7.6+topBy[p.top].s*.33)*stats(p).drive;
 const contactRadius=p=>{const shape=topBy[p.top].blade||{reach:.39,tip:.13};return U*Math.max(.31,shape.reach+shape.tip);};
 function fixed(r,shape,x,y,z,restitution=.87,friction=.5){const c=r.physics.world.createCollider(shape.setTranslation(x,y,z).setRestitution(restitution).setFriction(friction));return c;}
 function makeArena(r,members){
  // Ordinary vortex duel only: preserve northeast bank; shift southwest x outward 0.80m.
  const duel=!r.practice&&r.arena==='vortex'&&members.length===2&&members.filter(p=>!p.bot).length===1&&members.filter(p=>p.bot).length===1;
  const pillars=duel?PLACES.vortex.map(([x,z,rad],i)=>[i===2?-3.6:x,i===3?-2.15:z,rad]):PLACES[r.arena]||PLACES.colosseum;
  const world=new R.World(V(0,-17.5,0));
  world.timestep=TICK;
  // Solver stabilization and accurate fast impact collision.
  world.numSolverIterations=10;
  r.physics={world,queue:new R.EventQueue(true),debris:[],debrisColliders:new Set(),byCollider:new Map(),guardColliders:new Set(),railColliders:new Set(),contactTimes:new Map(),pillarColliders:new Map(),pillarTimes:new Map(),rails:[],pillars};
  if(typeof callbacks.diagnostic==='function')r.physics.trace={step:0,actors:new Map(),fixed:[]};
  const floor=R.ColliderDesc.cuboid(8.15,.17,8.15);
  r.physics.floor=fixed(r,floor,0,-.19,0,.08,.65);
  r.physics.trace?.fixed.push({label:'floor',col:r.physics.floor});
  r.physics.openingPace=duel&&r.openingPace==='read'?{active:true,progress:0,reason:null,endedAt:null}:null;
  r.physics.firstArenaContact=null;
  r.physics.forgeGate=GATE.active(r)?GATE.create():null;const gate=r.physics.forgeGate;
  r.physics.firstDuelAttack=!r.practice&&r.duelExchange===true&&members.length===2&&members.filter(p=>!p.bot).length===1&&members.filter(p=>p.bot).length===1&&['colosseum','vortex'].includes(r.arena)?{phase:'waiting',deadline:12}:null;
  // Tall overlapping upright cylinders, NOT low spheres. A rounded horizontal row
  // acts like a ramp and can vault a fast spinning top over the barrier.
  // The two N/S pockets remain genuine ring-out openings; E/W are return-lane gates.
  for(let i=0;i<104;i++){
   const a=(i+.5)*TAU/104;
   const danger=Math.abs(Math.cos(a))<Math.sin(EXIT_HALF_ANGLE);
   const portal=Math.abs(Math.sin(a))<.19;
   if(danger||(portal&&!gate))continue;
   const guard=fixed(r,R.ColliderDesc.cylinder(1.68,.225),5.75*Math.cos(a),1.50,5.75*Math.sin(a),.58,.10);
   r.physics.guardColliders.add(guard.handle);if(gate&&GATE.sector(a))gate.segments.push({collider:guard,x:5.75*Math.cos(a),z:5.75*Math.sin(a),rad:.225,kind:'guard'});
  }
  // RC1.82: only the existing two Colosseum pillars in a normal 1v1.
  // Min is stronger than the default Average rule on the unchanged rotor
  // colliders. No geometry, friction, floor, gate, AI or velocity override.
  const dampedPillars=!r.practice&&r.arena==='colosseum'&&members.length===2&&members.filter(p=>!p.bot).length===1&&members.filter(p=>p.bot).length===1;
  for(const [x,z,rad] of r.physics.pillars){const c=fixed(r,R.ColliderDesc.cylinder(.35,rad),x,.38,z,dampedPillars?.10:.86,.27);if(dampedPillars)c.setRestitutionCombineRule(R.CoefficientCombineRule.Min);if(r.physics.trace){callbacks.diagnostic({kind:'pillar-material',x,z,restitution:c.restitution(),rule:c.restitutionCombineRule(),min:R.CoefficientCombineRule.Min,friction:c.friction()});}if(r.physics.trace)r.physics.trace.fixed.push({label:z<0?'north-pillar':'south-pillar',col:c,center:[x,.38,z]});if(r.arena==='vortex'){c.setActiveEvents(R.ActiveEvents.COLLISION_EVENTS);r.physics.pillarColliders.set(c.handle,{x,z,rad});}}
  // The return lanes also have genuinely tall outer walls so fast tops cannot
  // jump their low spherical bumpers or escape the outer lane at speed.
  for(const side of [-1,1])for(let i=0;i<22;i++){
   const a=(side===1?0:Math.PI)+(i-10.5)*.043;
   const wall=fixed(r,R.ColliderDesc.cylinder(1.40,.245),6.84*Math.cos(a),1.27,6.84*Math.sin(a),.50,.08);
   r.physics.railColliders.add(wall.handle);if(gate&&GATE.sector(a))gate.segments.push({collider:wall,x:6.84*Math.cos(a),z:6.84*Math.sin(a),rad:.245,kind:'rail'});
  }
 }
 function create(r,members){
  if(r.physics?.world)r.physics.world.free();makeArena(r,members);
  r.anomaly={phase:'idle',kind:null,x:0,z:0,until:0};r.nextAnomalyAt=7+Math.random()*3;r.lastAnomaly=null;
  const membersCount=members.length,arcade=ARCADE.eligible(r,members),sentinel=SENTINEL.eligible(r,members);
  // Ordinary central preset only: offset opposing starting lines across the
  // open middle. No moving target, forced collision or post-launch assistance.
  const human=members.find(p=>!p.bot),plan=human?.launch;
  const centralDuel=!r.practice&&r.arena==='colosseum'&&membersCount===2&&members.filter(p=>!p.bot).length===1&&members.filter(p=>p.bot).length===1&&plan?.power===100&&plan.angle===35&&plan.lane===0;
  return members.map((p,i)=>{
   const a=TAU*i/membersCount-Math.PI/2+.48;
   const launch=p.launch||{angle:0,power:85,lane:0};
   const lane=clamp(launch.lane||0,-1,1),angle=clamp(launch.angle||0,-40,40)*Math.PI/180;
   const theta=a+lane*.22,launchSpeed=(1.4+clamp(launch.power||85,55,100)*.025)*stats(p).drive;
   const patrol=sentinel&&p.bot&&(r.shortOpponent!=='dual'||p.id==='bot1');
   // In the three-person room B uses its ordinary third spawn slot, avoiding the overlap of the two original duel spawns. A and the player retain the original opening.
   const open=patrol?(r.shortOpponent==='dual'?null:SENTINEL.spawn()):arcade?ARCADE.spawn(p.bot):null,x=open?open.x:centralDuel?(p.bot?2.65:-2.65):(1.92+Math.abs(lane)*.22)*Math.cos(theta),z=open?open.z:centralDuel?(p.bot?.78:-.78):(1.92+Math.abs(lane)*.22)*Math.sin(theta),t=topBy[p.top];
   const st=stats(p),rad=.48,spinRate=(77+st.stamina*3)*(0.79+clamp(launch.power||85,55,100)*.0025);
   const direct=centralDuel?(p.bot?Math.PI+.08:.08):theta+Math.PI/2+angle;
   // Top-shaped compound collision body: bottom tip + mid ratchet + large attack rim.
   const lean=.025+(i%3)*.01;
   const body=r.physics.world.createRigidBody(R.RigidBodyDesc.dynamic()
     .setTranslation(x,.39,z).setRotation({x:Math.cos(a)*Math.sin(lean/2),y:0,z:Math.sin(a)*Math.sin(lean/2),w:Math.cos(lean/2)})
     .setLinvel(open?open.vx:Math.cos(direct)*launchSpeed*(r.physics.openingPace?READ_OPENING_SCALE:1),open?0:.18,open?open.vz:Math.sin(direct)*launchSpeed*(r.physics.openingPace?READ_OPENING_SCALE:1))
     .setAngvel(V(.6,spinRate,.6))
     .setLinearDamping(.18).setAngularDamping(.055).setCcdEnabled(true).setCanSleep(false));
   const events=R.ActiveEvents.COLLISION_EVENTS|R.ActiveEvents.CONTACT_FORCE_EVENTS;
   // Real collision silhouette: a central hub plus independently positioned, rotating
   // lobe colliders. Density creates a different inertia tensor for each blade.
   const shape=t.blade||{lobes:5,reach:.39,tip:.13};
   const rim=r.physics.world.createCollider(R.ColliderDesc.cylinder(.125,.31)
     .setTranslation(0,.05,0).setDensity(st.mass*4.7).setFriction(.23*st.grip)
     .setRestitution(.89).setActiveEvents(events).setContactForceEventThreshold(.2),body);
   const contacts=[rim];
   // Core mass is a distinct compound collider; it changes the true Rapier mass, COM and inertia.
   // Scale all three variants consistently to the existing arena physics units.
   const core=st.core,coreHeight=.08;
   const coreShape=r.physics.world.createCollider(R.ColliderDesc.cylinder(coreHeight/2,core.radius).setTranslation(0,core.y,0).setDensity(core.mass*.38/(Math.PI*core.radius**2*coreHeight)).setFriction(.17).setRestitution(.52),body);
   contacts.push(coreShape);
   for(let j=0;j<shape.lobes;j++){
     const az=TAU*j/shape.lobes + (shape.shape==='swept'?.10:0);
     const rr=shape.reach-(j%2&&shape.shape==='hammer'?.04:0);
     const cc=r.physics.world.createCollider(R.ColliderDesc.ball(shape.tip)
       .setTranslation(Math.cos(az)*rr,.05+(shape.shape==='axe'?.07:0),Math.sin(az)*rr)
       .setDensity(st.mass*(shape.shape==='shield'?1.30:1.65)/shape.lobes*4)
       .setFriction(.19*st.grip).setRestitution(.95)
       .setActiveEvents(events).setContactForceEventThreshold(.2),body);
     contacts.push(cc);
   }
   // Ratchet teeth change the compound body's mass distribution and lower striking surface.
   const ratchetCount=clamp(getParts(p).rat.gear||5,2,9);
   const ratchet=r.physics.world.createCollider(R.ColliderDesc.cylinder(.065,.235)
     .setTranslation(0,-.115,0).setDensity(st.mass*1.35).setFriction(.26).setRestitution(.8),body);
   contacts.push(ratchet);
   for(let j=0;j<ratchetCount;j++){
     const az=TAU*j/ratchetCount;
     contacts.push(r.physics.world.createCollider(R.ColliderDesc.ball(.055)
       .setTranslation(Math.cos(az)*.235,-.115,Math.sin(az)*.235)
       .setDensity(st.mass*.42).setFriction(.32).setRestitution(.83),body));
   }
   const tipRadius=getParts(p).bit.id==='ball'?.15:getParts(p).bit.id==='needle'?.085:getParts(p).bit.id==='rubber'?.145:.115;
   const tip=r.physics.world.createCollider(R.ColliderDesc.ball(tipRadius)
     .setTranslation(0,-.25,0).setDensity(st.mass*.7).setFriction(.40*st.grip).setRestitution(.18),body);
   contacts.push(tip);
   for(const c of contacts)r.physics.byCollider.set(c.handle,p.id);
   if(r.physics.trace){callbacks.diagnostic({kind:'rotor-material',id:p.id,blade:contacts[2].restitution(),rule:contacts[2].restitutionCombineRule(),average:R.CoefficientCombineRule.Average});const names=['rim','core',...Array.from({length:shape.lobes},(_,j)=>'blade-'+j),'ratchet',...Array.from({length:ratchetCount},(_,j)=>'tooth-'+j),'tip'];r.physics.trace.actors.set(p.id,contacts.map((col,i)=>({col,label:p.id+':'+names[i]})));}
   // The reserved launcher is not a combat body until release. The ordinary
   // spawn, initial velocities, collider and spin are identical on release.
   const launchPending=!!(!p.bot&&!r.practice&&!r.duelExchange&&r.launchObserve&&r.arena==='colosseum'&&membersCount===2&&members.filter(f=>!f.bot).length===1&&members.filter(f=>f.bot).length===1);
   const launchState=launchPending?{v:body.linvel(),w:body.angvel()}:null;
   if(launchPending){body.setEnabled(false);}
   return {...p,...(patrol?{sentinelAI:SENTINEL.create()}:arcade&&p.bot?{arcadeOpening:{ended:false,steps:0}}:{}),launchPending,launchState,x:x*U,y:z*U,h:body.translation().y*U,vx:0,vy:0,q:[0,0,0,1],body,
      supportColliders:contacts.slice(0,-1),posture:'upright',groundedFall:0,groundGap:0,fallen:false,fallDamping:false,bodyGrounded:false,initialSpin:spinRate,visualPhase:0,launchStrength:launchSpeed,openingOrigin:r.physics.openingPace?{x,z}:null,spin:100,spinEnergy:100,wobble:0,alive:true,koReason:'',cool:0,chargeCd:0,
      chargeUntil:0,counterUntil:0,counterCd:0,counterCount:0,precisionCount:0,boostUntil:0,fortressUntil:0,fortressArmed:false,fortressUsed:false,fortressQuad:false,foxCut:null,phaseUntil:0,bladeUntil:0,slowUntil:0,stunUntil:0,
      impact:0,skillCount:0,railTimer:0,railCooldown:0,railSign:1,railAngle:0,bot:!!p.bot,
      input:{targetId:null},aiTimer:0,orbitSign:i%2?-1:1,orbitPhase:i*2.2,
      lastHit:null,lastHitAt:-100,lastHitSpeed:0,lastContact:null,lastImpactAt:-100,chargeCount:0,flightCount:0,score:0};
  });
 }
 function releaseLaunch(r,p,reason='manual'){
  if(r.status!=='playing'||!p?.alive||!p.launchPending||!p.launchState)return false;
  const {v,w}=p.launchState;p.launchPending=false;p.launchState=null;p.body.setEnabled(true);p.body.setLinvel(v,true);p.body.setAngvel(w,true);p.launchedAt=r.age;sync(p);
  callbacks.event(r,'launch_release',p.name+' · 發射',p.id,0,{x:p.x,y:p.y,vx:p.vx,vy:p.vy,rpm:Math.round(p.physicalSpin*p.initialSpin/100*60/(Math.PI*2)),reason});return true;
 }
 function sync(p){const pos=p.body.translation(),vel=p.body.linvel(),q=p.body.rotation(),w=p.body.angvel(),ax=quatAxis(q);
  p.x=pos.x*U;p.y=pos.z*U;p.h=pos.y*U;p.vx=vel.x*U;p.vy=vel.z*U;p.q=[q.x,q.y,q.z,q.w];
  const topSpin=Math.abs(w.x*ax.x+w.y*ax.y+w.z*ax.z);
  p.physicalSpin=clamp(topSpin/p.initialSpin*100,0,105);
  p.spin=clamp(p.spinEnergy,0,100);
  p.wobble=clamp(Math.acos(clamp(ax.y,-1,1))*100/1.2,0,100);
 }
 function target(r,p,id){return r.fighters.find(f=>f.alive&&!f.launchPending&&f.id!==p.id&&f.id===id)||r.fighters.filter(f=>f.alive&&!f.launchPending&&f.id!==p.id).sort((a,b)=>length(a.x-p.x,a.y-p.y)-length(b.x-p.x,b.y-p.y))[0];}
 function burst(r,p,other,strength,lift=.2){if(!p?.alive)return;const pos=p.body.translation();let dx=pos.x, dz=pos.z;if(other){const from=other.body.translation();dx=pos.x-from.x;dz=pos.z-from.z;}const [nx,nz]=norm(dx,dz);const mass=p.body.mass();
  const impulse=V(nx*strength*mass,lift*mass,nz*strength*mass);
  p.body.applyImpulseAtPoint(impulse,V(pos.x,pos.y+.13,pos.z),true);
  p.impact=.5;
 }
 // RC1.29 observation only: exact body state in snapshot units, sampled before the charge impulse.
 function routeSample(r){return r.fighters.filter(f=>f.alive).map(f=>{const pos=f.body.translation(),v=f.body.linvel();return {id:f.id,x:pos.x*U,y:pos.z*U,vx:v.x*U,vy:v.z*U,rail:f.railTimer>0};});}
 function endOpeningPace(r,reason){const o=r.physics?.openingPace;if(o?.active){o.active=false;o.reason=reason;o.endedAt=r.age;}}
 function openingContact(r,c1,c2){const phy=r.physics,a=phy.byCollider.get(c1),b=phy.byCollider.get(c2);const barrier=c=>phy.pillarColliders.has(c)||phy.guardColliders.has(c)||phy.railColliders.has(c);if((a&&b&&a!==b)||((a||b)&&(barrier(c1)||barrier(c2)))){if(!phy.firstArenaContact)phy.firstArenaContact={at:r.age,kind:a&&b?'rival':'arena'};endOpeningPace(r,'contact');}}
 function limitOpeningPace(r){const o=r.physics.openingPace;if(!o?.active)return;
  // RC1.68: launch speed is unchanged from B. After the launch settles,
  // pace against the existing nominal 2.2 m/s coast reference, not launch speed.
  // Both participants share the same geometric release at the east/west pillar line.
  const travel=Math.max(...r.fighters.map(p=>{const pos=p.body.translation(),s=p.openingOrigin;return s?length(pos.x-s.x,pos.z-s.z):0;}));
  const line=Math.min(...r.physics.pillars.map(([x])=>Math.abs(x)));
  const lateral=Math.max(...r.fighters.map(p=>Math.abs(p.body.translation().x)));
  const progress=clamp(Math.max(o.progress,(lateral-line)/1.0,r.age-3),0,1);o.progress=progress;
  if(progress>=1){endOpeningPace(r,lateral>=line+1?'landmark':'timeout');return;}
  const ease=progress*progress*(3-2*progress);
  const settle=clamp(travel/.80,0,1),settled=settle*settle*(3-2*settle);
  for(const p of r.fighters){if(!p.alive||p.launchPending)continue;const v=p.body.linvel(),speed=length(v.x,v.z),coast=Math.min(p.launchStrength,2.2)*READ_OPENING_SCALE,launch=p.launchStrength*READ_OPENING_SCALE,base=launch+(coast-launch)*settled,cap=base+(p.launchStrength-base)*ease;if(speed>cap)bSet(p,v,speed,cap);}
 }
 function bSet(p,v,speed,cap){p.body.setLinvel(V(v.x*cap/speed,v.y,v.z*cap/speed),true);}
 function smashScope(r,p){return !!(r.shortScore&&!p.bot&&ARCADE.eligible(r,r.fighters));}
 function smashBlock(r,p){if(!smashScope(r,p))return null;if(r.status!=='playing')return 'not-playing';if(!p.alive)return 'not-alive';if(p.launchPending||p.fallen)return 'blocked';if(p.chargeCd>0)return 'cooldown';if(p.spin<13)return 'low-spin';if(p.railTimer>0||p.railPrep)return 'rail';if(p.stunUntil>r.age)return 'stunned';if(!ALIGNED_CHARGE.permitted(r,p,gateImpact(r,p)))return 'rebound';if(!target(r,p,null))return 'no-opponent';return null;}
 function charge(r,p,id,aim=null,requestedOverride=undefined,cut=null,source='charge'){if(smashBlock(r,p))return false;if(!p.alive||p.launchPending||p.fallen||p.chargeCd>0||p.spin<13||p.railTimer>0||p.stunUntil>r.age)return false;
  const q=target(r,p,id||p.input.targetId);if(!q)return false;
  const shortManual=!!(r.shortScore&&!p.bot&&!r.practice&&r.arena==='colosseum'),ownVelocity=p.body.linvel(),chosen=shortManual?MANUAL_CHARGE.direction(aim,ownVelocity.x,ownVelocity.z):null;
  if(shortManual&&!chosen)return false;
  endOpeningPace(r,'charge');
  const a=p.body.translation(),b=q.body.translation(),vel=q.body.linvel();
  // Explicit human-only, one-shot compass impulse. No subsequent steering.
  const manualArena=r.arena==='colosseum'||r.arena==='vortex'&&r.players?.length===1&&r.bots===1;
  const manual=!p.bot&&!r.practice&&manualArena&&Number.isInteger(aim)&&aim>=0&&aim<8;
  const frozen=p.bot&&r.shortScore&&cut&&p.shortCut===cut&&cut.phase==='release'&&cut.targetId===q.id;let [nx,nz]=frozen?[cut.dx,cut.dz]:shortManual?[chosen.x,chosen.z]:manual?[Math.cos(aim*Math.PI/4),Math.sin(aim*Math.PI/4)]:norm(b.x+vel.x*.12-a.x,b.z+vel.z*.12-a.z);
  const strength=chargeStrength(p);
  const spinSmash=shortManual&&ARCADE.eligible(r,r.fighters);
  let smash=spinSmash&&SMASH.impulse(ownVelocity.x,ownVelocity.z,nx,nz,strength);
  let coarseCut=null;
  if(smash&&manual&&MANUAL_CHARGE.scope(r,p)){
   const original=smash,choice=MANUAL_CHARGE.select(aim,a,r.fighters.filter(f=>f.bot&&f.alive&&!f.launchPending).map(f=>{const pos=f.body.translation();return {id:f.id,x:pos.x,z:pos.z};}));
   let applied=0,selected=choice.selected;
   if(selected&&Math.abs(choice.turn)>1e-9){const heading=choice.angle+choice.turn,cx=Math.cos(heading),cz=Math.sin(heading),candidate=SMASH.impulse(ownVelocity.x,ownVelocity.z,cx,cz,strength),capped=candidate&&MANUAL_CHARGE.capSpeed(candidate,original,ownVelocity.x,ownVelocity.z);if(capped){nx=cx;nz=cz;smash=capped;applied=choice.turn;}else selected=null;}
   const vx=ownVelocity.x+smash.x,vz=ownVelocity.z+smash.z;
   coarseCut={selected,requested:choice.selected,aim,turnDeg:applied*180/Math.PI,candidates:choice.candidates,requestId:r.shortInput?.requestId??null,originalDelta:Math.hypot(original.x,original.z),actualDelta:Math.hypot(smash.x,smash.z),originalSpeed:Math.hypot(ownVelocity.x+original.x,ownVelocity.z+original.z),actualSpeed:Math.hypot(vx,vz),actualHeading:{x:vx/Math.max(1e-9,Math.hypot(vx,vz)),z:vz/Math.max(1e-9,Math.hypot(vx,vz))}};
  }
  if(spinSmash&&!smash)return false;
  const alignOnset=shortManual&&manual&&!spinSmash&&ARCADE.eligible(r,r.fighters);
  const aligned=alignOnset&&ALIGNED_CHARGE.permitted(r,p,gateImpact(r,p))?ALIGNED_CHARGE.aligned(ownVelocity.x,ownVelocity.z,nx,nz,strength):null;
  if(alignOnset&&!aligned)return false;
  const routeObservation=!p.bot&&!r.practice&&manualArena?{requested:coarseCut?coarseCut.selected:requestedOverride===undefined?(id||p.input.targetId||null):requestedOverride,leadSeconds:shortManual||manual?0:.12,aim:manual?aim:null,mode:shortManual?chosen.mode:manual?'cut':'direct',...(shortManual?{manualDirection:true,heading:{x:nx,z:nz},ownVelocity:{x:ownVelocity.x,z:ownVelocity.z}}:{}),impulse:strength*U,actors:routeSample(r),...(coarseCut?{coarseCut}:{})}:null;
  if(smash){const mass=p.body.mass();p.body.applyImpulse(V(smash.x*mass,mass*.22,smash.z*mass),true);p.spinSmash={at:r.age,nx,nz,requestId:r.shortInput?.requestId??null,used:false,cancelled:null};if(routeObservation)routeObservation.spinSmash={budget:smash.budget*U,deltaV:Math.hypot(smash.x,smash.z)*U,trim:smash.trim*U,forward:smash.forward*U};
  }else if(aligned){
   const mass=p.body.mass();
   p.body.applyImpulse(V(aligned.x*mass,mass*.22,aligned.z*mass),true);
   if(routeObservation)routeObservation.alignedOnset={budget:strength*U,deltaV:aligned.delta*U,crossBefore:aligned.cross*U,afterSpeed:aligned.speed*U};
  }else if(manual&&r.arena==='vortex'){
   const v=p.body.linvel(),turn=limitedCompassTurn(v.x,v.z,aim,strength),mass=p.body.mass();
   // No additional lift or planar acceleration: preserve full linear speed.
   // Retain the existing angular kick, energy cost, cooldown and collision window.
   p.body.applyImpulse(V((turn.x-v.x)*mass,0,(turn.z-v.z)*mass),true);
   if(routeObservation)routeObservation.turn={limitDeg:60,appliedDeg:turn.turn*180/Math.PI,deltaV:turn.delta*U,budget:strength*U,beforeSpeed:length(v.x,v.z)*U,afterSpeed:length(turn.x,turn.z)*U};
  }else p.body.applyImpulse(V(nx*p.body.mass()*strength,p.body.mass()*.22,nz*p.body.mass()*strength),true);
  p.body.applyTorqueImpulse(V(-nz*.35*p.body.mass(),0,nx*.35*p.body.mass()),true);
  p.chargeCd=spinSmash?SMASH.COOLDOWN:4.0;p.chargeUntil=r.age+(spinSmash?SMASH.WINDOW:.75);p.chargeCount++;
  RING_BREAK.arm(r,p,q,source);
  p.spinEnergy=Math.max(0,p.spinEnergy-3.8);
  callbacks.event(r,'charge',`${p.name} · ${spinSmash?'爆旋重擊':'極限衝鋒'}！`,p.id,Math.round((smash?.budget??strength)*40),{x:p.x,y:p.y,targetId:coarseCut?coarseCut.selected:q.id,dx:nx,dz:nz,...(spinSmash?{spinSmash:{owner:p.id,requestId:p.spinSmash.requestId,chargeAt:+r.age.toFixed(4),kind:'spin-smash'}}:{}),...(frozen?{shortCut:{id:cut.id,started:cut.start,dx:cut.dx,dz:cut.dz}}:{}),...(routeObservation?{routeObservation:{...routeObservation,after:routeSample(r).find(f=>f.id===p.id)}}:{})});return true;
 }
 function stanceBlock(r,p){if(!smashScope(r,p))return 'not-preview';if(r.status!=='playing'||!p.alive||p.launchPending||p.fallen)return 'blocked';if(p.counterCd>0)return 'cooldown';if(p.spinEnergy<10)return 'low-spin';if(p.railTimer>0||p.railPrep)return 'rail';if(p.stunUntil>r.age||!ALIGNED_CHARGE.permitted(r,p,gateImpact(r,p)))return 'rebound';return null;}
 function counter(r,p,requestId=null){
  if(smashScope(r,p)){if(stanceBlock(r,p)||typeof requestId!=='string'||!requestId.length||requestId.length>64)return false;p.counterUntil=r.age+2.5;p.counterCd=6.8;p.spinEnergy=Math.max(0,p.spinEnergy-2.1);p.recoilStance={requestId,at:+r.age.toFixed(4),until:p.counterUntil};callbacks.event(r,'counter_ready',`${p.name} · 反震架勢`,p.id,0,{x:p.x,y:p.y,recoilStance:{owner:p.id,...p.recoilStance}});return true;}
  if(!p.alive||p.launchPending||p.fallen||p.counterCd>0||p.spinEnergy<10||p.railTimer>0)return false;
  p.counterUntil=r.age+.55;p.counterCd=6.8;p.spinEnergy=Math.max(0,p.spinEnergy-2.1);
  callbacks.event(r,'counter_ready',`${p.name} · 反擊姿態！`,p.id,0,{x:p.x,y:p.y});return true;
 }
 // RC1.181: only Fortress is extended; never widen smashScope or other short rules.
 function fortressQuadEligible(r,p){return !!(p.top==='behemoth'&&!p.bot&&!r.practice&&!r.shortMode&&!r.shortScore&&r.arena==='colosseum'&&r.chaos===false&&r.players?.length===1&&r.bots===3&&r.players[0].id===p.id);}
 function fortressScope(r,p){return p.top==='behemoth'&&(smashScope(r,p)||(p.fortressQuad===true&&fortressQuadEligible(r,p)));}
 function fortressReady(r,p){return fortressScope(r,p)&&r.status==='playing'&&p.alive&&!p.launchPending&&!p.fallen&&p.fortressArmed===true;}
 // RC1.183: single self-only planar impulse. No target, steering, ghosting,
 // collision exemption or Space state. The .28 s lifetime is paint only.
 function foxCutEligible(r,p){return !!(p.top==='fox'&&!p.bot&&!r.practice&&!r.shortMode&&!r.shortScore&&r.arena==='colosseum'&&r.chaos===false&&r.players?.length===1&&(r.bots===3||r.bots===1&&!r.duelExchange&&!r.launchObserve)&&r.players[0].id===p.id);}
 function foxCutPlan(r,p,request){
  if(r.status!=='playing'||p.railTimer>0||p.railPrep||p.stunUntil>r.age)return null;
  const a=p.body.translation(),v=p.body.linvel(),aim=Number.isInteger(request.aim)&&request.aim>=0&&request.aim<8?request.aim:null;
  let nx,nz;
  if(aim!==null){nx=Math.cos(aim*Math.PI/4);nz=Math.sin(aim*Math.PI/4);}
  else{const radius=Math.hypot(a.x,a.z);let ix,iz;if(radius>.08){ix=-a.x/radius;iz=-a.z/radius;}else if(Math.hypot(v.x,v.z)>.08){[ix,iz]=norm(v.x,v.z);}else{ix=1;iz=0;}
   const sign=(-iz*v.x+ix*v.z)>=0?1:-1,angle=Math.PI/6*sign;nx=ix*Math.cos(angle)-iz*Math.sin(angle);nz=ix*Math.sin(angle)+iz*Math.cos(angle);}
  const dx=8.4*nx-v.x,dz=8.4*nz-v.z,magnitude=Math.hypot(dx,dz),cap=Math.min(1,12/Math.max(magnitude,1e-9));if(magnitude<.05)return null;
  return {aim,nx,nz,dx:dx*cap,dz:dz*cap,origin:[a.x,a.z],before:[v.x,v.y,v.z]};
 }
 function skill(r,p,pullTrial=false,fortressTrial=false,foxRequest=null){const quad=fortressTrial===true&&fortressQuadEligible(r,p);if(!p.alive||p.launchPending||p.fallen||p.cool>0||p.spin<12||((fortressScope(r,p)||quad)&&(r.status!=='playing'||p.fortressUsed)))return false;const fox=foxRequest&&typeof foxRequest==='object'&&foxCutEligible(r,p);const cut=fox?foxCutPlan(r,p,foxRequest):null;if(fox&&!cut)return false;if(quad)p.fortressQuad=true;const t=topBy[p.top],foes=r.fighters.filter(q=>q.alive&&!q.launchPending&&q.id!==p.id);
  endOpeningPace(r,'skill');p.cool=t.cd;p.skillCount++;
  const near=(distance,fn)=>foes.filter(q=>length((p.x-q.x)/U,(p.y-q.y)/U)<distance).forEach(fn);
  // Presentation receipt only, scoped to the existing private player short duel.
  const blastHeat=t.power==='blast'&&smashScope(r,p)?{x:p.x,y:p.y,radius:3.4*U,pushed:[]}:null;
  // RC1.180: receipt only, on the existing accepted J event. No change to the
  // impulse, radius, cooldown, cost, collision or AI. The client opt-in is
  // not a game mode; the server independently restricts the room/actor.
  const pull=pullTrial===true&&t.power==='vortex'&&p.top==='leviathan'&&!p.bot&&r.status==='playing'&&!r.practice&&!r.shortMode&&r.arena==='colosseum'&&r.chaos===false&&r.players?.length===1&&r.bots===3&&r.players[0].id===p.id?{x:p.x,y:p.y,pulled:[]}:null;
  switch(t.power){
   case 'blast':near(3.4,q=>{
    if(!blastHeat)return burst(r,q,p,6.0,1.5);
    const v=q.body.linvel(),x=q.x,y=q.y;
    burst(r,q,p,6.0,1.5);
    const a=q.body.linvel(),dv=[a.x-v.x,a.y-v.y,a.z-v.z];
    if(Math.hypot(...dv)>.01)blastHeat.pushed.push({id:q.id,x,y,dv});
   });break;
   case 'dash':case 'speed':p.boostUntil=r.age+3;charge(r,p,p.input.targetId,null,undefined,null,'skill');p.chargeCd=Math.min(p.chargeCd,2.3);break;
   case 'blade':p.bladeUntil=r.age+4.2;break;
   case 'fortress':case 'heal':if(fortressScope(r,p)){p.fortressArmed=true;p.fortressUsed=true;}else p.fortressUntil=r.age+5.5;p.body.setAngvel(V(0,Math.max(55,p.body.angvel().y),0),true);break;
   case 'ice':near(3.5,q=>{q.slowUntil=r.age+2.6;burst(r,q,p,4,.4);});break;
   case 'quake':near(3.6,q=>{burst(r,q,p,8,2.7);q.stunUntil=r.age+.35;});break;
   case 'phase':if(cut){
    const m=p.body.mass();p.body.applyImpulse(V(cut.dx*m,0,cut.dz*m),true);
    const v=p.body.linvel();p.foxCut={at:r.age,until:r.age+.28,x:cut.origin[0]*U,y:cut.origin[1]*U,nx:cut.nx,nz:cut.nz,aim:cut.aim,before:cut.before,after:[v.x,v.y,v.z],delta:[v.x-cut.before[0],v.z-cut.before[2]]};
   }else{p.phaseUntil=r.age+1.25;p.boostUntil=r.age+2;}break;
   case 'storm':p.bladeUntil=r.age+3.4;p.boostUntil=r.age+2;near(2.6,q=>burst(r,q,p,5,.8));break;
   case 'vortex':near(4.2,q=>{
    const a=p.body.translation(),b=q.body.translation(),[nx,nz]=norm(a.x-b.x,a.z-b.z),v=pull?q.body.linvel():null;
    q.body.applyImpulse(V(nx*2*q.body.mass(),.1,nz*2*q.body.mass()),true);
    if(pull){const w=q.body.linvel(),dx=w.x-v.x,dz=w.z-v.z;
     if(Math.hypot(dx,dz)>1e-5&&dx*nx+dz*nz>1e-5)pull.pulled.push({id:q.id,x:b.x*U,y:b.z*U,dx,dz});
    }
   });break;
   case 'nova':near(3.8,q=>burst(r,q,p,7,1.9));break;
  }
  p.spinEnergy=Math.max(0,p.spinEnergy-2.8);
  callbacks.event(r,'skill',`${p.name} · ${t.skill}！`,p.id,0,blastHeat?{x:blastHeat.x,y:blastHeat.y,blastHeat}:pull?{leviathanPull:pull}:cut?{foxCut:{...p.foxCut}}:{});return true;
 }
 // A floor manifold on the chassis/core, not tip contact or pose alone, is
 // required. A small separation tolerance accommodates discrete solver steps.
 function bodyOnFloor(r,p){
  if(p.body.translation().y>.72)return false;
  return p.supportColliders.some(c=>{let touching=false;r.physics.world.contactPair(c,r.physics.floor,m=>{
   for(let i=0;i<m.numSolverContacts();i++)if(m.solverContactDist(i)<=.012)touching=true;
  });return touching;});
 }
 function updatePosture(r,p){
  const b=p.body,axis=quatAxis(b.rotation()),w=b.angvel(),axial=Math.abs(w.x*axis.x+w.y*axis.y+w.z*axis.z);
  const contact=axis.y<.45&&bodyOnFloor(r,p);
  p.bodyGrounded=contact;
  if(axis.y>.45){p.groundedFall=0;p.groundGap=0;p.fallen=false;}
  else if(contact&&axis.y<.12){p.groundedFall+=TICK;p.groundGap=0;}
  else if(contact&&p.fallen){p.groundedFall+=TICK;p.groundGap=0;}
  else{p.groundGap+=TICK;if(p.groundGap>.075)p.groundedFall=0;}
  if(p.groundedFall>=.12&&!p.fallen){
   p.fallen=true;p.foxCut=null;
   // An incapacitated top can still be hit and can physically recover, but
   // cannot retain an active attack, parry, boost or powered lane.
   p.chargeUntil=p.counterUntil=p.boostUntil=p.bladeUntil=p.fortressUntil=p.phaseUntil=r.age;
   p.railTimer=0;
  }
  const braking=p.fallen&&contact;
  if(braking!==p.fallDamping){b.setAngularDamping(braking?8:.055);p.fallDamping=braking;}
  p.posture=p.fallen?'fallen':axis.y<.12?'tumbling':axis.y<.65?'leaning':'upright';
  if(braking)p.spinEnergy=Math.min(p.spinEnergy,clamp(axial/p.initialSpin*100,0,100));
  return {axis,axial,angular:Math.hypot(w.x,w.y,w.z),contact};
 }
 function spinStop(r,p){if(!p.alive)return;const pose=updatePosture(r,p);sync(p);const pos=p.body.translation(),v=p.body.linvel();
  if(pos.y<-.65||length(pos.x,pos.z)>8.25){callbacks.ko(r,p,'擊出場外');return;}
  if(p.spin<5.5){p.deadTime=(p.deadTime||0)+TICK;}else p.deadTime=0;
  if(p.fallen&&pose.contact&&p.groundedFall>=.55&&pose.axial<=p.initialSpin*.08&&pose.angular<=p.initialSpin*.12){
   p.spinEnergy=p.spin=p.physicalSpin=0;p.posture='stopped';callbacks.ko(r,p,'倒地停轉');return;
  }
  if(!p.fallen&&pose.axis.y>.12&&r.age>7&&p.spin<5.5&&p.deadTime>.75){callbacks.ko(r,p,'停止轉動');return;}
  if(Math.abs(v.x)+Math.abs(v.z)<.1&&p.spin<7.5){p.deadTime+=TICK;}
 }
 function enterLane(r,p){if(p.railTimer>0||p.railCooldown>0||!p.alive||p.fallen)return;
  const t=p.body.translation(),v=p.body.linvel(),dist=length(t.x,t.z);
  if(GATE.corridor(r.physics.forgeGate,t))return;
  if(dist<5.85||Math.abs(t.z)>1.6||Math.abs(t.x)<5.3)return;
  // Real colliders still govern the top. Original arcade rail applies acceleration and steering impulses.
  SMASH.cancel(p,'rail');p.railTimer=.85;p.railCooldown=5.6;p.railSign=t.z<0?1:-1;
  if(r.arena==='colosseum'&&!r.practice)p.railExitObservation={side:Math.sign(t.x),enteredAt:r.age};
  callbacks.event(r,'rail',`${p.name} · 極限軌道加速！`,p.id,Math.round(length(v.x,v.z)*U),{x:p.x,y:p.y});
 }
 function spawnDebris(r){
  const phy=r.physics,world=phy.world,e=r.anomaly;
  for(let i=0;i<5;i++){
   const pos=e.spawns?.[i]||randomPoint(),radius=.20+(i%3)*.045;
   const body=world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(pos.x,3.6+i*.55,pos.z)
     .setLinvel(0,-.7,0).setAngularDamping(.1).setCcdEnabled(true));
   const collider=world.createCollider(R.ColliderDesc.ball(radius).setDensity(.65).setRestitution(.66)
     .setFriction(.35).setActiveEvents(R.ActiveEvents.CONTACT_FORCE_EVENTS).setContactForceEventThreshold(.3),body);
   phy.debrisColliders.add(collider.handle);
   phy.debris.push({id:i,body,collider,expires:r.age+5.7,r:radius});
  }
 }
 function updateAnomaly(r){
  if(r.chaos!==true||r.status!=='playing')return;
  const e=r.anomaly;
  if(e.phase==='idle'&&r.age>=r.nextAnomalyAt){
    let kinds=ANOMALY_IDS.filter(k=>k!==r.lastAnomaly),kind=r.arena==='colosseum'&&!r.lastAnomaly?'blackhole':kinds[Math.floor(Math.random()*kinds.length)];
    const pos=kind==='blackhole'?{x:0,z:0}:randomPoint();
    Object.assign(e,{kind,x:pos.x,z:pos.z,spawns:kind==='meteor'?Array.from({length:5},randomPoint):[],phase:'warning',until:r.age+2.2});
    callbacks.event(r,'anomaly_warning',ANOMALIES[kind].warning,'',0,{anomaly:anomalyInfo(r)});
  }else if(e.phase==='warning'&&r.age>=e.until){
    e.phase='active';e.until=r.age+ANOMALIES[e.kind].duration;r.lastAnomaly=e.kind;
    if(e.kind==='meteor')spawnDebris(r);
    callbacks.event(r,'anomaly_start',`場地異變：${ANOMALIES[e.kind].name}！`,'',0,{anomaly:anomalyInfo(r)});
  }else if(e.phase==='active'&&r.age>=e.until){
    callbacks.event(r,'anomaly_end',`${ANOMALIES[e.kind].name}結束`, '',0,{anomaly:anomalyInfo(r)});
    Object.assign(e,{phase:'idle',kind:null,until:0});
    r.nextAnomalyAt=r.age+9+Math.random()*4;
  }
 }
 function anomalyImpulse(r,p){
  if(r.chaos!==true||r.anomaly?.phase!=='active')return;
  const e=r.anomaly,b=p.body,pos=b.translation(),vx=b.linvel().x,vz=b.linvel().z;
  const dx=e.x-pos.x,dz=e.z-pos.z,d=length(dx,dz),[nx,nz]=norm(dx,dz),m=b.mass();
  // Anomaly forces are deliberately bounded and mostly central. They must not
  // invalidate the guarded rim and the V9.2 earned ring-out rule.
  if(e.kind==='blackhole'&&d<EVENT_RADIUS){
   const force=clamp((EVENT_RADIUS-d)*.55,.12,1.4)*TICK*m;
   b.applyImpulse(V(nx*force,0,nz*force),true);
   if(d<.8)b.applyImpulse(V(-nx*.20*TICK*m,0,-nz*.20*TICK*m),true);
  }else if(e.kind==='cyclone'){
   const s=Math.sin(r.age*3+pos.z*.65);b.applyImpulse(V(s*.45*TICK*m,0,.24*Math.cos(r.age*2+pos.x)*TICK*m),true);
  }else if(e.kind==='magnet'&&d<3.2){
   const repulse=.95*TICK*m*(1-d/3.2);b.applyImpulse(V(-nx*repulse,0,-nz*repulse),true);
  }else if(e.kind==='shockwave'&&d<3.7){
   const phase=(r.age-(e.until-ANOMALIES.shockwave.duration));
   const radius=.65+phase*1.05;if(Math.abs(d-radius)<.33){
     const push=.65*TICK*m;b.applyImpulse(V(-nx*push,.24*TICK*m,-nz*push),true);
   }
  }
  // Nothing turns anomalies into uncontrolled outward acceleration near the rim.
  const speed=length(vx,vz);if(speed>13){b.setLinvel(V(vx*13/speed,b.linvel().y,vz*13/speed),true);}
 }
 // Read-only diagnosis, used only by a standalone replay. No collision
 // event flags, force thresholds, solver parameters or gameplay state altered.
 const vec=v=>[v.x,v.y,v.z];
 function traceBody(p){return {id:p.id,alive:p.alive,position:vec(p.body.translation()),velocity:vec(p.body.linvel()),angular:vec(p.body.angvel()),rotation:p.body.rotation(),lastHitAt:p.lastHitAt,lastHitSpeed:p.lastHitSpeed,posture:p.posture};}
 function tracePairs(r){
  const tr=r.physics.trace,own=tr.actors.get('P1')||[],others=[...tr.fixed,...(tr.actors.get('bot0')||[])],pairs=[];
  for(const a of own)for(const b of others){
   const manifolds=[];
   r.physics.world.contactPair(a.col,b.col,(m,flipped)=>{
    const contacts=[],solver=[];
    for(let j=0;j<m.numContacts();j++)contacts.push({dist:m.contactDist(j),impulse:m.contactImpulse(j),local1:vec(m.localContactPoint1(j)),local2:vec(m.localContactPoint2(j))});
    for(let j=0;j<m.numSolverContacts();j++)solver.push({dist:m.solverContactDist(j),point:vec(m.solverContactPoint(j))});
    manifolds.push({flipped,normal:vec(m.normal()),contacts,solver});
   });
   if(manifolds.length)pairs.push({a:a.label,b:b.label,handles:[a.col.handle,b.col.handle],manifolds});
  }
  return pairs;
 }
 function traceStage(r,stage,pairs=false){
  const tr=r.physics.trace;if(!tr||tr.step*TICK<1.42||tr.step*TICK>1.56)return;
  callbacks.diagnostic({kind:'stage',step:tr.step,physicalTime:tr.step*TICK,roomAge:r.age,stage,actors:r.fighters.map(traceBody),...(pairs?{pairs:tracePairs(r)}:{})});
 }
 function physicsStep(r){
  const phy=r.physics;if(phy.trace){phy.trace.step++;traceStage(r,'step-entry',true);}
  for(const p of r.fighters){if(!p.alive||p.launchPending)continue;
   const b=p.body,pos=b.translation(),w=b.angvel(),v=b.linvel(),axis=quatAxis(b.rotation()),st=stats(p);
   anomalyImpulse(r,p);
   // Real angular speed, tip friction and angular momentum: extra spin stabilization is an arcade assist.
   const spinSpeed=w.x*axis.x+w.y*axis.y+w.z*axis.z;
   // Motorized launch: retain the physical spin axis while gradually losing launch energy.
   // The world still resolves 3D tilt, inertia, contact and impacts; this only represents
   // a game-like, low-loss bearing instead of the exaggerated drag of a sphere tip.
   p.spinEnergy=clamp(p.spinEnergy-TICK*(.85+(p.bladeUntil>r.age?.15:0))*st.drain,0,100);
   const desired=p.initialSpin*(p.spinEnergy/100);
   const correction=clamp((desired-spinSpeed)*.20,-9,9);
   // Never motor an inverted or incapacitated body; recovery can resume normal assist.
   if(!p.fallen&&axis.y>0)b.applyTorqueImpulse(V(axis.x*correction*.045,axis.y*correction*.045,axis.z*correction*.045),true);
   const lateral=length(v.x,v.z);const radius=length(pos.x,pos.z),outwardGate=gateImpact(r,p)&&Math.abs(pos.x)<2&&Math.abs(pos.z)>4&&v.z*Math.sign(pos.z)>0,heldAim=outwardGate?null:LINE.aim(r,p,axis);
   if(p.spinEnergy>10&&!p.fallen&&axis.y>0){
    const strength=(2.4+st.stability*2.0)*clamp(p.spinEnergy/100,.15,1);
    b.applyTorqueImpulse(V(-axis.z*strength*TICK,0,axis.x*strength*TICK),true);
    // Very light autonomous curvature from tip geometry, never player steering.
    if(heldAim===null&&!ARCADE.active(r,p)&&p.stunUntil<=r.age&&p.chargeUntil<=r.age&&p.railTimer<=0){const [nx,nz]=norm(pos.x,pos.z);const torque=clamp((2.2-lateral)*.038,.002,.11)*st.drive;
      b.applyImpulse(V(-nz*p.orbitSign*torque,0,nx*p.orbitSign*torque),true);
    }
   }
   if(GATE.corridor(phy.forgeGate,pos)&&p.railTimer>0){p.railTimer=0;p.railExitObservation=null;if(p.railPrep)p.railPrep.invalid=true;}
   if(p.railTimer>0){ // real guided impulses; no teleport and no instant elimination.
     const [nx,nz]=norm(pos.x,pos.z),vRad=v.x*nx+v.z*nz;
     const tx=-nz*p.railSign,tz=nx*p.railSign;
     const vTan=v.x*tx+v.z*tz;
     // Strong enough to turn back even a maximum-speed charge within the lane.
     const desiredRad=radius>5.8?-6.2:-2.4;
     const radialKick=clamp((desiredRad-vRad)*.19,-4,1.4);
     const tangentialKick=clamp(((6.6+st.rail*1.2)-vTan)*.065,-.7,.7);
     if(tangentialKick>0)p.spinEnergy=Math.max(0,p.spinEnergy-tangentialKick*.08);
     b.applyImpulse(V((nx*radialKick+tx*tangentialKick)*b.mass(),0,(nz*radialKick+tz*tangentialKick)*b.mass()),true);
   }
   // The mouth of each N/S gate has an arcade-style return lip. Passive orbiting,
   // missed charges and gentle side bumps should bend back into the arena; a
   // recent *strong opponent hit* still has a genuine free exit route.
   if(Math.abs(pos.z)>4.75 && Math.abs(pos.x)<1.45 && !gateImpact(r,p)){
      const sign=pos.z>=0?1:-1,outward=v.z*sign;
      if(outward>0 && Math.abs(pos.z)>5.02){
        const redirect=clamp((outward+2.4)*.165,0,2.6);
        b.applyImpulse(V(0,0,-sign*redirect*b.mass()),true);
      }
   }
   // Shallow bowl guidance near the perimeter: reduces accidental self-ring-outs.
   // It is intentionally weak; charged impacts can still overwhelm it.
   if(radius>4.2&&p.chargeUntil<=r.age&&p.railTimer<=0){const pull=Math.min(.7,(radius-4.2)*.28);b.applyImpulse(V(-pos.x/radius*pull*TICK*b.mass(),0,-pos.z/radius*pull*TICK*b.mass()),true);}
   if(radius>4.8&&r.arena==='vortex')b.applyImpulse(V(-pos.x/radius*.024,0,-pos.z/radius*.024),true);
   if(r.arena==='tempest')b.applyImpulse(V(-pos.z*.002,0,pos.x*.002),true);
   if(r.arena==='volcano'&&r.age%8>6&&r.age%8<7&&Math.abs(pos.x)<2) b.applyImpulse(V(.045,.06,.025),true);
   const speed=length(v.x,v.z),max=15;if(speed>max){const s=max/speed;b.setLinvel(V(v.x*s,v.y,v.z*s),true);}
   LINE.step(p,heldAim,TICK);if(p.sentinelAI)SENTINEL.step(r,p,TICK);else if(p.bot)ARCADE.step(r,p,TICK);
   const decay=(.005+(p.bladeUntil>r.age?.002:0)+Math.max(0,1-st.stamina*.11)*.003)*st.drain;
   b.applyTorqueImpulse(V(-w.x*.003*TICK,-w.y*decay*TICK,-w.z*.003*TICK),true);
  }
  // Capture approach velocity before the solver reverses it; hit feedback must follow contact, not separation.
  limitOpeningPace(r);
  const preContact=new Map(r.fighters.filter(p=>p.alive).map(p=>[p.id,p.body.linvel()]));
  const gateBefore=phy.forgeGate?.phase==='open'?new Map(r.fighters.filter(p=>p.alive).map(p=>[p.id,p.body.translation()])):null;
  if(phy.trace)traceStage(r,'pre-solver',true);
  phy.world.step(phy.queue);
  if(phy.trace)traceStage(r,'post-solver',true);
  for(const p of r.fighters){
   if(!p.alive||p.launchPending)continue;
   const q=p.body.rotation(),w=p.body.angvel(),axis=quatAxis(q);
   p.visualPhase+=(w.x*axis.x+w.y*axis.y+w.z*axis.z)*TICK;
  }
  // Contact force events and real velocity impulses measured by Rapier.
  phy.queue.drainContactForceEvents(c=>{
   if(phy.trace&&phy.trace.step*TICK>=1.42&&phy.trace.step*TICK<=1.56)callbacks.diagnostic({kind:'raw-force',step:phy.trace.step,roomAge:r.age,handles:[c.collider1(),c.collider2()],maxForce:c.maxForceMagnitude?.(),totalForce:vec(c.totalForce()),totalMagnitude:c.totalForceMagnitude?.()});
   openingContact(r,c.collider1(),c.collider2());
   const aid=phy.byCollider.get(c.collider1()),bid=phy.byCollider.get(c.collider2());
   if(!aid&&!bid)return;
   // End the motion mark on a qualified true opposing/arena contact, before
   // hit-event throttling. The solver and all response code below are untouched.
   if((c.maxForceMagnitude?.()||0)>=38&&aid!==bid){
    const barrier=k=>phy.guardColliders.has(k)||phy.railColliders.has(k)||phy.pillarColliders.has(k)||phy.debrisColliders.has(k);
    if(aid&&bid||barrier(c.collider1())||barrier(c.collider2()))for(const id of [aid,bid]){const f=r.fighters.find(x=>x.id===id);if(f?.foxCut)f.foxCut=null;}
   }
   const fallingDebris=phy.debrisColliders.has(c.collider1())||phy.debrisColliders.has(c.collider2());
   if(aid&&bid&&aid===bid)return;
   const a=r.fighters.find(p=>p.id===aid),b=r.fighters.find(p=>p.id===bid);
   if(c.collider1()!==phy.floor.handle&&c.collider2()!==phy.floor.handle&&(c.maxForceMagnitude?.()||0)>=38){SENTINEL.pause(r,a);SENTINEL.pause(r,b);}
   // Preserve solver rebound before any event throttling. No change to
   // existing collision response or contact qualification.
   if(r.shortScore&&(c.maxForceMagnitude?.()||0)>=38){if(c.collider1()!==phy.floor.handle&&c.collider2()!==phy.floor.handle){ARCADE.stop(r,a,'real-contact');ARCADE.stop(r,b,'real-contact');}const barrier=k=>phy.pillarColliders.has(k)||phy.guardColliders.has(k)||phy.railColliders.has(k);if(a&&b||barrier(c.collider1())||barrier(c.collider2())||fallingDebris){LINE.protect(r,a);LINE.protect(r,b);}}
   if(!a||!b){const barrier=k=>phy.pillarColliders.has(k)||phy.guardColliders.has(k)||phy.railColliders.has(k);if(barrier(c.collider1())||barrier(c.collider2())||fallingDebris)SMASH.cancel(a||b,'barrier');}
   const key=[aid||'W'+c.collider1(),bid||'W'+c.collider2()].sort().join(':');
   if(r.age-(phy.contactTimes.get(key)||-99)<.19)return;
   const impulse=c.maxForceMagnitude?.()||0;
   if(impulse<38)return;
   phy.contactTimes.set(key,r.age);
   if(a&&!a.alive||b&&!b.alive)return;
   const who=a||b,other=b||a;
   const pos=who.body.translation(),bb=other?.body.translation();
   const vx=who.body.linvel(),ov=other?.body.linvel()||V(0,0,0);
   const before=preContact.get(who.id)||vx,otherBefore=other?(preContact.get(other.id)||ov):V(0,0,0);
   const normal=other?norm(bb.x-pos.x,bb.z-pos.z):norm(pos.x,pos.z);
   const approach=Math.max(0,(before.x-otherBefore.x)*normal[0]+(before.z-otherBefore.z)*normal[1]);
   const rel=other?Math.max(approach,Math.min(length(vx.x-ov.x,vx.z-ov.z),approach+2.0)):Math.max(approach,length(vx.x,vx.z));
   const contactX=other?(pos.x+bb.x)*U/2:pos.x*U,contactY=other?(pos.z+bb.z)*U/2:pos.z*U;
   // Observation only: retain the actual approach, tangential component and post-contact velocities.
   const tangentSpeed=Math.abs((before.x-otherBefore.x)*(-normal[1])+(before.z-otherBefore.z)*normal[0]);
   const planarRelative=Math.hypot(before.x-otherBefore.x,before.z-otherBefore.z);
   const round2=n=>Math.round(n*100)/100;
   const contactTelemetry=()=>{const after=who.body.linvel(),afterOther=other?.body.linvel()||V(0,0,0);return {approach:round2(approach),tangent:round2(tangentSpeed),alignment:round2(planarRelative>0.001?approach/planarRelative:0),rebound:round2(((afterOther.x-after.x)*normal[0]+(afterOther.z-after.z)*normal[1])),before:[round2(before.x),round2(before.z)],after:[round2(after.x),round2(after.z)],otherBefore:other?[round2(otherBefore.x),round2(otherBefore.z)]:null,otherAfter:other?[round2(afterOther.x),round2(afterOther.z)]:null};};
   if(fallingDebris&&!other){
     if(r.age-(who.lastDebrisHitAt??-99)>.55){who.lastDebrisHitAt=r.age;
       who.spinEnergy=Math.max(0,who.spinEnergy-1.6);
       callbacks.event(r,'debris_hit',`${who.name} 撞上墜落碎片！`,who.id,140,{x:who.x,y:who.y});
     }
   }else if(other){
     // Arcade amplification on top of *real* rigid body contact impulse.
     const charged=(a.chargeUntil>r.age||b.chargeUntil>r.age);
     const bladeFactor=clamp(((topBy[a.top].blade?.reach||.39)+(topBy[b.top].blade?.reach||.39))/.78,.8,1.25);
     let extra=clamp((rel*.32+(charged&&rel>2?2.4:0)+impulse*.000055)*bladeFactor,.35,6.2);
     // Counter rewards reading a charge, not button spamming.
     let parrier=null,attacker=null,stanceHit=null;
     // Private preview: only an actual approaching opponent can consume the stance.
     const defender=[a,b].find(p=>smashScope(r,p)&&p.recoilStance&&p.counterUntil>r.age&&!p.fallen&&!p.railTimer&&p.chargeUntil<=r.age&&approach>=1.5&&((p===a?-otherBefore.x:before.x)*normal[0]+(p===a?-otherBefore.z:before.z)*normal[1])>=.6);
     if(defender){parrier=defender;attacker=defender===a?b:a;const sign=defender===a?-1:1,nx=normal[0]*sign,nz=normal[1]*sign,v=defender.body.linvel(),pre=defender===a?before:otherBefore,raw=v.x*nx+v.z*nz,change=raw-(pre.x*nx+pre.z*nz),trim=Math.min(14,Math.max(0,raw),Math.max(0,change)*.68);if(trim>.05){const mass=defender.body.mass();defender.body.applyImpulse(V(-nx*trim*mass,0,-nz*trim*mass),true);burst(r,attacker,defender,Math.min(9.2,extra+3),.15);defender.counterUntil=0;defender.counterCount++;stanceHit={owner:defender.id,requestId:defender.recoilStance.requestId,armedAt:defender.recoilStance.at,attacker:attacker.id,rawRetreat:round2(raw),trim:round2(trim),normal:[nx,nz]};}else{parrier=null;attacker=null;}}
     if(!parrier&&!smashScope(r,a)&&a.counterUntil>r.age&&b.chargeUntil>r.age){parrier=a;attacker=b;}
     else if(!parrier&&!smashScope(r,b)&&b.counterUntil>r.age&&a.chargeUntil>r.age){parrier=b;attacker=a;}
     if(stanceHit){/* response already applied at the actual contact */}
     else if(parrier){
       burst(r,attacker,parrier,extra+3,clamp(rel*.12,.1,1.2));
       burst(r,parrier,attacker,.6,.10);
       attacker.spinEnergy=Math.max(0,attacker.spinEnergy-2.8);
       parrier.counterUntil=0;parrier.counterCount++;
       callbacks.event(r,'counter_success',`${parrier.name} · 完美反擊！`,parrier.id,260,{x:parrier.x,y:parrier.y});
     }else{
       const precision=charged&&rel>5.2&&length(a.x-b.x,a.y-b.y)<3.5*U;
       if(precision){extra=Math.min(7.2,extra+1.0);(a.chargeUntil>r.age?a:b).precisionCount++;}
       burst(r,a,b,extra,clamp(rel*.13+(charged?1.0:0),.12,2.6));
       burst(r,b,a,extra,clamp(rel*.13+(charged?1.0:0),.12,2.6));
       if(precision)callbacks.event(r,'precision',`強力碰撞！`,(a.chargeUntil>r.age?a:b).id,Math.round(rel*40),{x:(a.x+b.x)/2,y:(a.y+b.y)/2});
     }
     // Off-axis opposing impulses add visible tipping/gyro reaction (not health damage).
     const sa=topBy[a.top].blade,sb=topBy[b.top].blade;
     const tangent=norm(b.body.translation().x-a.body.translation().x,b.body.translation().z-a.body.translation().z);
     const torque=clamp(rel*.065,.10,.70);
     a.body.applyTorqueImpulse(V(tangent[1]*torque*a.body.mass(),0,-tangent[0]*torque*a.body.mass()),true);
     b.body.applyTorqueImpulse(V(-tangent[1]*torque*b.body.mass(),0,tangent[0]*torque*b.body.mass()),true);
     a.lastHit=b.name;b.lastHit=a.name;a.lastHitAt=b.lastHitAt=r.age;a.lastHitSpeed=b.lastHitSpeed=rel;
     // Presentation provenance only; not read by any simulation rule.
     a.lastContact={otherId:b.id,at:r.age,x:contactX,y:contactY,amount:Math.round(rel*40)};b.lastContact={otherId:a.id,at:r.age,x:contactX,y:contactY,amount:Math.round(rel*40)};
     const loss=clamp(rel*.20+(charged?3.0:0)+impulse*.0002,.6,9.0);
     a.spinEnergy=Math.max(0,a.spinEnergy-loss*stats(a).drain);
     b.spinEnergy=Math.max(0,b.spinEnergy-loss*stats(b).drain);
     const amount=Math.round(rel*40),heavy=amount>=160,originalTelemetry=contactTelemetry(),spinSmash=SMASH.contact(a,b,r.age,normal,before,otherBefore,originalTelemetry,heavy,parrier);
     // After the ordinary collision response and original smash qualification.
     // Retain the opposing body's impulse, hit damage, torque and all K logic.
     // A true opposing contact with actual positive outward recoil consumes J.
     let fortressHit=null;
     const tank=!parrier&&[a,b].find(p=>fortressReady(r,p));
     if(tank){
      const sign=tank===a?-1:1,nx=normal[0]*sign,nz=normal[1]*sign;
      const v=tank.body.linvel(),pre=tank===a?before:otherBefore;
      const raw=v.x*nx+v.z*nz,prior=pre.x*nx+pre.z*nz;
      const trim=.5*Math.min(Math.max(0,raw),Math.max(0,raw-prior));
      if(trim>.05){
       const m=tank.body.mass();tank.body.applyImpulse(V(-nx*trim*m,0,-nz*trim*m),true);
       const w=tank.body.linvel();tank.fortressArmed=false;
       fortressHit={owner:tank.id,attacker:(tank===a?b:a).id,normal:[nx,nz],rawRetreat:raw,priorRetreat:prior,trim,retreat:w.x*nx+w.z*nz,rawVelocity:[v.x,v.y,v.z],afterVelocity:[w.x,w.y,w.z]};
       if(tank.fortressQuad){let point=null,best=Infinity;const ca=phy.world.getCollider(c.collider1()),cb=phy.world.getCollider(c.collider2());if(ca&&cb)phy.world.contactPair(ca,cb,manifold=>{for(let i=0;i<manifold.numSolverContacts();i++){const pt=manifold.solverContactPoint(i),dist=manifold.solverContactDist(i);if(pt&&Number.isFinite(pt.x)&&Number.isFinite(pt.z)&&dist<best){point=pt;best=dist;}}});fortressHit.quad=true;fortressHit.point=point?{x:point.x*U,y:point.z*U,source:'solver'}:{x:contactX,y:contactY,source:'hit-midpoint'};}
      }
     }
     const telemetry=fortressHit?contactTelemetry():originalTelemetry;
     const hitEvent={kind:'hit',id:a.id,amount,x:contactX,y:contactY,critical:charged&&heavy,force:Math.round(impulse),otherId:b.id,impactTier:heavy?'heavy':amount>=70?'medium':'light',dx:normal[0],dz:normal[1],chargedIds:[a,b].filter(p=>p.chargeUntil>r.age).map(p=>p.id),counterBy:parrier?.id||null,contact:telemetry,...(stanceHit?{recoilStance:stanceHit}:{}),...(fortressHit?{fortressHit}:{}),...(spinSmash?{spinSmash}:{})};
     let ringBreak=null;
     if(RING_BREAK.active(r)&&heavy&&hitEvent.chargedIds.length===1&&!parrier){
      let point=null,best=Infinity;const ca=phy.world.getCollider(c.collider1()),cb=phy.world.getCollider(c.collider2());
      if(ca&&cb)phy.world.contactPair(ca,cb,m=>{for(let i=0;i<m.numSolverContacts();i++){const pt=m.solverContactPoint(i),dist=m.solverContactDist(i);if(pt&&Number.isFinite(pt.x)&&Number.isFinite(pt.z)&&dist<best){point={x:pt.x*U,y:pt.z*U,source:'solver'};best=dist;}}});
      ringBreak=RING_BREAK.contact(r,a,b,hitEvent,point||{x:contactX,y:contactY,source:'hit-midpoint'});
     }
     const {kind,id,amount:hitAmount,...extraHit}=hitEvent;
     callbacks.event(r,kind,`${a.name} × ${b.name} · ${heavy?'重擊':'碰撞'}`,id,hitAmount,{...extraHit,...(ringBreak?{ringBreak}:{})});
   }else{
     who.impact=.35;
     const guard=phy.guardColliders.has(c.collider1())||phy.guardColliders.has(c.collider2());
     const laneWall=phy.railColliders.has(c.collider1())||phy.railColliders.has(c.collider2());
     if((guard||laneWall)&&r.age-(who.lastGuardAt??-99)>.11){
       who.lastGuardAt=r.age;
       const wp=who.body.translation(),wv=who.body.linvel(),rad=Math.max(.01,length(wp.x,wp.z));
       const nx=wp.x/rad,nz=wp.z/rad,outward=wv.x*nx+wv.z*nz;
       // Enforce an inward *wall rebound* only at a real guard contact.
       // Never boost tops outward or add upward energy at a barrier.
       if(outward>0.6)who.body.applyImpulse(V(-nx*(outward*1.55)*who.body.mass(),0,-nz*(outward*1.55)*who.body.mass()),true);
       if(wv.y>1.65)who.body.setLinvel(V(wv.x,1.65,wv.z),true);
     }
     if((guard||laneWall)&&approach>1.6)callbacks.event(r,'wall',approach>=4?'護欄重撞反彈！':'護欄擦碰',who.id,Math.round(approach*40),{x:contactX,y:contactY,impactTier:approach>=4?'heavy':approach>=1.75?'medium':'light',dx:-normal[0],dz:-normal[1],contact:contactTelemetry()});
   }
  });
  if(phy.trace)traceStage(r,'post-force-callbacks',false);
  // Collider-pair start is authoritative even when a spinning lobe transfers
  // angular energy and the force callback has already missed the approach.
  // This is presentation telemetry only: no impulses, contacts or state changes.
  phy.queue.drainCollisionEvents((c1,c2,started)=>{
   if(phy.trace&&phy.trace.step*TICK>=1.42&&phy.trace.step*TICK<=1.56)callbacks.diagnostic({kind:'raw-collision',step:phy.trace.step,roomAge:r.age,handles:[c1,c2],started});
   if(started)openingContact(r,c1,c2);
   if(started&&r.shortScore){const a=phy.byCollider.get(c1),b=phy.byCollider.get(c2),barrier=k=>phy.pillarColliders.has(k)||phy.guardColliders.has(k)||phy.railColliders.has(k);if((a||b)&&(barrier(c1)||barrier(c2)))SMASH.cancel(r.fighters.find(f=>f.id===(a||b)),'barrier');}
   if(started&&r.shortScore){const a=phy.byCollider.get(c1),b=phy.byCollider.get(c2),barrier=k=>phy.pillarColliders.has(k)||phy.guardColliders.has(k)||phy.railColliders.has(k);if(a&&b&&a!==b||((a||b)&&(barrier(c1)||barrier(c2))))for(const id of [a,b]){const f=r.fighters.find(x=>x.id===id);if(f){const before=preContact.get(id),after=f.body.linvel();if(before&&Math.hypot(after.x-before.x,after.z-before.z)>.35){LINE.protect(r,f);ARCADE.stop(r,f,'real-contact');}}}}
   if(!started||r.arena!=='vortex')return;
   const pillar=phy.pillarColliders.get(c1)||phy.pillarColliders.get(c2);
   const id=phy.pillarColliders.has(c1)?phy.byCollider.get(c2):phy.byCollider.get(c1),p=r.fighters.find(f=>f.id===id);
   if(!pillar||!p?.alive)return;
   const k=id+':'+pillar.x+':'+pillar.z;if(r.age-(phy.pillarTimes.get(k)??-99)<.19)return;
   const pos=p.body.translation(),after=p.body.linvel(),before=preContact.get(id)||after,n=norm(pillar.x-pos.x,pillar.z-pos.z),approach=Math.max(0,before.x*n[0]+before.z*n[1]),tangent=Math.abs(-before.x*n[1]+before.z*n[0]),delta=Math.hypot(after.x-before.x,after.z-before.z);
   if(delta<.35&&approach<.35&&tangent<1.15)return;
   phy.pillarTimes.set(k,r.age);const round2=x=>Math.round(x*100)/100;
   callbacks.event(r,'wall',p.name+' · 緩衝墩接觸',id,Math.round(Math.max(approach,delta)*40),{surface:'pillar',witness:'collider-start',pillar:{x:pillar.x*U,y:pillar.z*U,r:pillar.rad*U},x:(pillar.x-n[0]*pillar.rad)*U,y:(pillar.z-n[1]*pillar.rad)*U,impactTier:delta>=4?'heavy':delta>=1.75?'medium':'light',dx:-n[0],dz:-n[1],contact:{approach:round2(approach),tangent:round2(tangent),before:[round2(before.x),round2(before.z)],after:[round2(after.x),round2(after.z)],rebound:round2(-after.x*n[0]-after.z*n[1])}});
  });
  for(let i=phy.debris.length-1;i>=0;i--){const d=phy.debris[i];
    if(r.age>=d.expires||d.body.translation().y<-.9){
      phy.debrisColliders.delete(d.collider.handle);
      phy.world.removeRigidBody(d.body);phy.debris.splice(i,1);
    }
  }
  if(phy.trace)traceStage(r,'post-collision-callbacks',false);
  // Anti-vault safety: a normal bumper contact must not turn top spin into a
  // vertical catapult. Only act in the protected rim, leaving real N/S exit
  // pockets and the E/W return lanes untouched. Center-field aerial KOs stay.
  for(const p of r.fighters){if(!p.alive||p.launchPending)continue;
   const b=p.body,pos=b.translation(),dist=length(pos.x,pos.z),sine=dist>0?Math.abs(pos.z/dist):0;
   const crossed=GATE.crossing(phy.forgeGate,gateBefore?.get(p.id),pos);
   if(crossed){const hit=gateImpact(r,p),receipt={side:crossed.side,x:pos.x*U,y:pos.z*U,crossZ:crossed.crossZ*U,at:+r.age.toFixed(4),id:p.id,hit,hitAt:p.lastHitAt||null};phy.forgeGate.exit=receipt;callbacks.ko(r,p,'擊出場外',{gateConfirmed:hit,exitX:receipt.x,exitY:receipt.y,forgeGateExit:receipt});if(r.status!=='playing')return;continue;}
   const protectedWall=!GATE.corridor(phy.forgeGate,pos)&&dist>4.35&&dist<6.55&&sine>=.20&&sine<=Math.cos(EXIT_HALF_ANGLE);
   if(protectedWall){
      const vel=b.linvel();
      if(pos.y>.72&&vel.y>.55)b.setLinvel(V(vel.x,.55,vel.z),true);
      if(dist>5.96){ // emergency guard containment only if the rigid-body solver leaked through a segment
         const nx=pos.x/dist,nz=pos.z/dist,outward=vel.x*nx+vel.z*nz;
         b.setTranslation(V(nx*5.48,Math.min(pos.y,1.72),nz*5.48),true);
         b.setLinvel(V(vel.x-nx*Math.max(0,outward)*1.6,Math.min(vel.y,.4),vel.z-nz*Math.max(0,outward)*1.6),true);
      }
   }
   spinStop(r,p);if(p.railPrep&&(!p.alive||p.fallen||p.posture==='tumbling'||p.spin<13||p.stunUntil>r.age||p.chargeCd>0))p.railPrep.invalid=true;if(!p.alive)continue;enterLane(r,p);
   if(p.railTimer>0)p.railTimer=Math.max(0,p.railTimer-TICK);
   p.railCooldown=Math.max(0,p.railCooldown-TICK);
   if(p.impact>0)p.impact=Math.max(0,p.impact-TICK);
   // Only a genuinely strong opponent impact can finish via the N/S gates.
   // The previous >5.9 radius test eliminated tops *inside* the exit mouth.
   const nowPos=p.body.translation(),v=p.body.linvel(),sign=nowPos.z>=0?1:-1;
   if(Math.abs(nowPos.z)>EXIT_CONFIRM_Z && Math.abs(nowPos.x)<1.25){
     const outward=v.z*sign;
     if(phy.trace&&p.id==='P1')callbacks.diagnostic({kind:'gate',step:phy.trace.step,physicalTime:phy.trace.step*TICK,roomAge:r.age,side:sign>0?'south':'north',position:vec(nowPos),velocity:vec(v),outward,lastHitAt:p.lastHitAt,lastHitSpeed:p.lastHitSpeed,lastHitAge:r.age-p.lastHitAt,eligible:gateImpact(r,p),confirmed:gateImpact(r,p)&&outward>EXIT_MIN_OUTWARD_SPEED});
     if(gateImpact(r,p)&&outward>EXIT_MIN_OUTWARD_SPEED){
       callbacks.ko(r,p,'擊出場外',{gateConfirmed:true,exitX:nowPos.x*U,exitY:nowPos.z*U});
     }else{
       // Returning from a missed shot is a controlled impact, not teleportation.
       // Keep the rigid body in the lane and reflect only excessive outward speed.
       if(outward>0.0){
         p.body.setLinvel(V(v.x*.85,Math.min(v.y,1.1),-sign*Math.max(3.2,outward*.46)),true);
         if(r.age-(p.lastExitSaveAt??-100)>.8){
           p.lastExitSaveAt=r.age;
           callbacks.event(r,'rail',`${p.name} · 安全回場反彈！`,p.id,Math.round(outward*40),{x:p.x,y:p.y});
         }
       }
     }
   }
   // Observation only: the guided phase has ended AND the survivor is
   // actually back inside the rim. A knocked-down, out-of-bounds or
   // cancelled rail never emits a successful release. No force changes.
   const release=p.railExitObservation;
   if(release){
    if(!p.alive||p.fallen||r.age-release.enteredAt>1.65)p.railExitObservation=null;
    else if(p.railTimer<=0&&Math.hypot(nowPos.x,nowPos.z)<5.35&&Math.abs(nowPos.x)<5.3&&Math.hypot(v.x,v.z)>.35){
     p.railExitObservation=null;
     callbacks.event(r,'rail_exit',p.name+' · 導槽回場',p.id,Math.round(Math.hypot(v.x,v.z)*U),{x:nowPos.x*U,y:nowPos.z*U,vx:v.x*U,vy:v.z*U,side:release.side,enteredAt:release.enteredAt,railExit:true});
    }
   }
  }
  // Ordinary out-of-bounds / stop checks above retain priority for this substep.
  if(RING_BREAK.active(r)&&r.status==='playing')for(const p of r.fighters){if(p.alive&&p.ringBreak?.count===2){callbacks.ko(r,p,'外環爆裂');break;}}
  if(phy.trace)traceStage(r,'post-field',false);
 }
 // One deliberate ordinary AI attack. No movement override, no special
 // collision, no counter assist, and no aim updates after the normal impulse.
 function firstDuelAttack(r,p){const plan=r.physics.firstDuelAttack;if(!plan||plan.phase==='done')return false;
  const q=r.fighters.find(f=>!f.bot&&f.alive);
  if(!q){plan.phase='done';p.windup=null;return false;}
  if(plan.phase==='released'){if(r.age>=plan.resumeAt){plan.phase='done';return false;}return true;}
  if(plan.phase==='waiting'&&r.age>=plan.deadline){plan.phase='done';return false;}
  const a=p.body.translation(),b=q.body.translation(),distance=length(b.x-a.x,b.z-a.z),[dx,dz]=norm(b.x-a.x,b.z-a.z);
  const ready=p.alive&&!p.fallen&&p.railTimer<=0&&p.stunUntil<=r.age&&p.chargeCd<=0&&p.spinEnergy>=13;
  if(plan.phase==='waiting'){
   // Only start a tell in a real, reachable middle-field encounter.
   // The opponent continues ordinary natural physics throughout the tell.
   if(r.age<.4||!ready||distance<2.2||distance>4.4||length(a.x,a.z)>3.9||length(b.x,b.z)>3.9)return true;
   plan.phase='windup';plan.start=r.age;plan.until=r.age+.72;plan.targetId=q.id;
   p.windup={start:plan.start,until:plan.until,dx,dz,targetId:q.id};
   callbacks.event(r,'duel_windup',p.name+' · 蓄力',p.id,80,{x:a.x*U,y:a.z*U,dx,dz,targetId:q.id,until:plan.until});
   return true;
  }
  if(!ready){p.windup=null;plan.phase='done';return false;}
  // Wind-up faces the selected player; the release samples once using the
  // existing direct-charge lead and impulse, then the rigid bodies coast.
  p.windup={start:plan.start,until:plan.until,dx,dz,targetId:q.id};
  if(r.age<plan.until)return true;
  p.windup=null;
  const accepted=charge(r,p,q.id);
  plan.phase=accepted?'released':'done';plan.resumeAt=r.age+.75;return accepted;
 }
 // One readable natural attack after a real paired contact. This is a
 // one-shot input decision, not an autonomous chase or a scripted hit.
 function shortCutReady(r,p){return p.alive&&!p.launchPending&&!p.fallen&&p.railTimer<=0&&p.stunUntil<=r.age&&p.chargeCd<=0&&p.spin>=13;}
 function beginShortCut(r,p,q){
  if(!r.shortScore||!p.bot||!ARCADE.eligible(r,r.fighters)||p.shortCut||!q?.alive||q.fallen||q.railTimer>0||q.launchPending||!shortCutReady(r,p)||q.stunUntil>r.age||!ALIGNED_CHARGE.permitted(r,q,gateImpact(r,q))||!p.lastContact||p.lastContact.otherId!==q.id||r.age-p.lastHitAt<.65)return false;
  const a=p.body.translation(),b=q.body.translation(),v=p.body.linvel(),w=q.body.linvel(),dx=b.x-a.x,dz=b.z-a.z,dist=length(dx,dz);
  if(dist<2.3||dist>4.5||length(a.x,a.z)>4.4||length(b.x,b.z)>4.4||Math.hypot(v.x,v.z)>5.0)return false;
  // The same fixed decision samples current relative drift once. Limit the
  // compensation to a short distance; no future target sampling at release.
  const rx=(w.x-v.x)*.35,rz=(w.z-v.z)*.35,k=Math.min(1,.8/Math.max(.001,length(rx,rz))),[nx,nz]=norm(dx+rx*k,dz+rz*k);
  const cut=p.shortCut={id:'cut:'+r.round+':'+p.id,phase:'windup',start:r.age,until:r.age+.56,dx:nx,dz:nz,targetId:q.id,hitAt:p.lastHitAt,guardAt:p.lastGuardAt??-99};
  p.windup={kind:'short-cut',id:cut.id,start:cut.start,until:cut.until,dx:nx,dz:nz,targetId:q.id};
  callbacks.event(r,'short_cut_ready',p.name+' · 切入準備',p.id,0,{x:a.x*U,y:a.z*U,shortCut:{id:cut.id,start:cut.start,until:cut.until,dx:nx,dz:nz},targetId:q.id});
  return true;
 }
 function stepShortCut(r,p){
  const cut=p.shortCut;if(!cut||cut.phase!=='windup')return false;
  const q=r.fighters.find(f=>f.id===cut.targetId&&f.alive);
  if(!q||!shortCutReady(r,p)||p.lastHitAt!==cut.hitAt||(p.lastGuardAt??-99)!==cut.guardAt||!r.shortScore||!ARCADE.eligible(r,r.fighters)){p.windup=null;cut.phase='cancelled';callbacks.event(r,'short_cut_cancel',p.name+' · 切入中止',p.id,0,{shortCut:{id:cut.id}});return true;}
  if(r.age<cut.until)return true;
  p.windup=null;cut.phase='release';const accepted=charge(r,p,cut.targetId,null,undefined,cut);cut.phase=accepted?'released':'cancelled';if(!accepted)callbacks.event(r,'short_cut_cancel',p.name+' · 切入中止',p.id,0,{shortCut:{id:cut.id}});return true;
 }
 function tick(r,dt){if(r.status!=='playing')return;r.age+=dt;
  const phy=r.physics,transition=GATE.update(phy.forgeGate,r.age,s=>{phy.guardColliders.delete(s.collider.handle);phy.railColliders.delete(s.collider.handle);phy.world.removeCollider(s.collider,true);});
  if(transition)callbacks.event(r,'forge_gate_'+transition,transition==='open'?'鍛門開啟':'鍛門預警','',0,{phase:transition});
  if(r.age>=OBSERVE_LAUNCH_SECONDS)for(const p of r.fighters)if(p.launchPending)releaseLaunch(r,p,'timeout');
  updateAnomaly(r);
  for(const p of r.fighters){if(!p.alive||p.launchPending)continue;
   p.cool=Math.max(0,p.cool-dt);p.chargeCd=Math.max(0,p.chargeCd-dt);p.counterCd=Math.max(0,p.counterCd-dt);
   if(p.bot){if(p.sentinelAI){SENTINEL.decide(r,p,r.fighters.find(q=>!q.bot&&q.alive));continue;}if(ARCADE.active(r,p)||firstDuelAttack(r,p)||stepShortCut(r,p))continue;
     // Choose the single mid-round cut at a physically available encounter,
     // not only when an independent random attack roll happens to coincide.
     // No check of the human K cooldown, and no steering after commitment.
     if(r.shortScore&&!p.shortCut&&p.lastContact&&beginShortCut(r,p,target(r,p)))continue;
     p.aiTimer-=dt;if(p.aiTimer<=0){p.aiTimer=.4+Math.random()*.6;p.input.targetId=target(r,p)?.id||null;
      if(r.age>2.6&&Math.random()<.56)charge(r,p,p.input.targetId);if(r.age>2.0&&Math.random()<.22)skill(r,p);if(r.age>3&&Math.random()<.09)counter(r,p);}}
  }
  for(let i=0;i<3&&r.status==='playing';i++){
   physicsStep(r);
   // Stop KOs in the opt-in trial are finalized after both actors have
   // been checked in THIS solver substep, never after the first actor.
   if(r.status==='playing'&&SHORT.survivalActive(r)&&r.fighters.filter(p=>p.alive).length<=1){callbacks.finish(r);break;}
  }
  if(r.status!=='playing')return;
  if(r.age>=90){callbacks.finish(r);return;} // A time-limit decision is not a physical KO.
  if(r.fighters.filter(p=>p.alive).length<=1)callbacks.finish(r);
 }
 function snapshot(r){return {t:'tick',physics:'rapier3d',time:+r.age.toFixed(4),radius:Math.round(RING*U),arena:r.arena,
   ...(r.physics?.forgeGate?{forgeGate:GATE.publicState(r.physics.forgeGate,r.age)}:{}),
    geometry:{pillars:(r.physics?.pillars||PLACES[r.arena]||PLACES.colosseum).map(([x,z,rad])=>({x:x*U,y:z*U,r:rad*U})),lanes:true,exitAngles:[Math.PI/2,-Math.PI/2]},
   openingPace:r.physics?.openingPace?{...r.physics.openingPace}:null,
   chaos:r.chaos===true,anomaly:anomalyInfo(r),hazards:(r.physics?.debris||[]).map(d=>{
     const p=d.body.translation();return {id:d.id,x:+p.x.toFixed(2),y:+p.y.toFixed(2),z:+p.z.toFixed(2),r:d.r};
   }),
   fighters:r.fighters.map(p=>{if(p.alive)sync(p);return {id:p.id,name:p.name,top:p.top,build:p.build,bot:p.bot,
    x:+p.x.toFixed(2),y:+p.y.toFixed(2),h:+(p.h||0).toFixed(2),q:p.q,spinPhase:+(p.visualPhase||0).toFixed(4),vx:p.launchPending?0:Math.round(p.vx),vy:p.launchPending?0:Math.round(p.vy),
    ...(p.launchPending?{launchPending:true,launchDeadline:OBSERVE_LAUNCH_SECONDS}:p.launchedAt!==undefined?{launchedAt:p.launchedAt}:{}),
    ...(r.shortScore&&!p.bot?{lightControl:p.lightControl?{...p.lightControl}:null,lightReboundUntil:p.lightReboundUntil??null}:{}),...(r.shortScore&&p.bot&&p.arcadeOpening?{arcadeOpening:{...p.arcadeOpening}}:{}),...(r.shortScore&&p.sentinelAI?{sentinelAI:SENTINEL.snapshot(p.sentinelAI)}:{}),spin:Math.round(p.spin),wobble:Math.round(p.wobble),alive:p.alive,reason:p.koReason||'',rail:p.railTimer>0,
    posture:p.posture,bodyGrounded:p.bodyGrounded,groundedFall:+p.groundedFall.toFixed(3),actionBlocked:!!p.fallen||!!p.launchPending,
    railPrepAvailable:!!(r.status==='playing'&&!r.practice&&r.arena==='colosseum'&&!p.bot&&p.alive&&!p.fallen&&p.posture!=='tumbling'&&p.chargeCd<=0&&p.spin>=13&&p.railTimer>0&&p.railExitObservation&&p.stunUntil<=r.age&&!p.railPrep),railPrep:p.railPrep&&!p.railPrep.invalid?{aim:p.railPrep.aim,side:p.railPrep.side,at:p.railPrep.at,expiresAt:p.railPrep.expiresAt,requestId:p.railPrep.requestId}:null,...(smashScope(r,p)?{chargeBlock:smashBlock(r,p)}:{}),chargeAvailable:smashScope(r,p)?!smashBlock(r,p):!!(p.alive&&!p.launchPending&&!p.fallen&&p.chargeCd<=0&&p.spin>=13&&p.railTimer<=0&&p.stunUntil<=r.age),chargeImpulse:chargeStrength(p)*U,contactRadius:contactRadius(p),
    ...(RING_BREAK.active(r)&&p.ringBreak?{ringBreak:{...p.ringBreak}}:{}),windup:p.windup?{...p.windup}:null,
    ...(smashScope(r,p)?{stanceAvailable:!stanceBlock(r,p),stanceBlock:stanceBlock(r,p),stance:p.counterUntil>r.age&&p.recoilStance?{...p.recoilStance}:null}:{}),cool:+p.cool.toFixed(1),chargeCd:+p.chargeCd.toFixed(1),counterCd:+p.counterCd.toFixed(1),countering:p.counterUntil>r.age,charging:p.chargeUntil>r.age,shield:fortressScope(r,p)?false:p.fortressUntil>r.age,...(fortressScope(r,p)?{fortressArmed:fortressReady(r,p),fortressUsed:p.fortressUsed===true,...(p.fortressQuad?{fortressQuad:true}:{})}:{}),
    ...(p.foxCut&&p.alive&&!p.fallen&&r.status==='playing'&&r.age<p.foxCut.until?{foxCut:{...p.foxCut}}:{}),phase:p.phaseUntil>r.age,boost:p.boostUntil>r.age,blade:p.bladeUntil>r.age,impact:p.impact>0,skillCount:p.skillCount,
    rpm:p.launchPending?0:Math.round((p.physicalSpin??p.spin)*p.initialSpin/100*60/(Math.PI*2)),mass:+p.body.mass().toFixed(4),launch:p.launch};})};
 }
 function free(r){if(r.physics?.world)r.physics.world.free();r.physics=null;}
 return {create,tick,charge,counter,skill,snapshot,free,stats,releaseLaunch,smashBlock,stanceBlock};
}
async function init(){if(!initialized){await R.init();initialized=true;}return R;}
module.exports={init,makeEngine,limitedCompassTurn};
