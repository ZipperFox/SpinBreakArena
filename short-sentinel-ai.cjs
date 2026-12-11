'use strict';
// Private short-room rival policy. Ordinary bounded horizontal AI drive,
// no body relocation, contact override, synthetic attack, score or immunity.
const WAYPOINTS=[[1.55,-.95],[-1.55,-.95],[-1.55,.95],[1.55,.95]];
const SPEED=2.2,NEAR_SPEED=3.2,ACCEL=5,NEAR=1.85,COMMIT=.38,RECOVER=.65;
const norm=(x,z)=>{const n=Math.hypot(x,z);return n>1e-6?[x/n,z/n]:[0,0];};
function eligible(r,m){return ['sentinel','dual'].includes(r.shortOpponent)&&r.shortMode&&r.chaos===false&&!r.practice&&r.arena==='colosseum'&&!r.duelExchange&&!r.launchObserve&&(r.shortOpponent==='sentinel'&&m.length===2&&m.filter(p=>p.bot).length===1||r.shortOpponent==='dual'&&m.length===3&&m.filter(p=>p.bot).length===2);}
function spawn(){return {x:2.4,z:-1.2,vx:-1.3,vz:-.3};}
function create(){return {waypoint:0,mode:'patrol',until:0,nextMeet:0,pausedUntil:0,dir:null,encounters:[],patrolSteps:0,meetSteps:0,pausedSteps:0,driveDistance:0,last:null};}
function pause(r,p){const s=p?.sentinelAI;if(!s)return;s.pausedUntil=Math.max(s.pausedUntil,r.age+RECOVER);s.mode='recover';s.until=0;s.dir=null;s.nextMeet=Math.max(s.nextMeet,s.pausedUntil+.3);}
function allowed(r,p){return r.status==='playing'&&p.alive&&!p.launchPending&&!p.fallen&&p.railTimer<=0&&!p.railPrep&&!p.railExitObservation&&p.stunUntil<=r.age&&p.chargeUntil<=r.age&&p.spinEnergy>10&&r.age>=p.sentinelAI.pausedUntil&&!(p.lastHitAt>0&&r.age-p.lastHitAt<=1.6&&p.lastHitSpeed>=3.5);}
function decide(r,p,q){
 const s=p.sentinelAI;if(!allowed(r,p)){s.mode='recover';s.dir=null;s.until=0;return;}
 const a=p.body.translation(),b=q?.body.translation(),rad=Math.hypot(a.x,a.z);
 if(s.mode==='meet'&&r.age<s.until)return;
 if(s.mode==='meet'){s.mode='patrol';s.dir=null;s.nextMeet=r.age+1.1;}
 if(b&&q.alive&&!q.launchPending&&!q.fallen&&rad<2.6&&Math.hypot(b.x,b.z)<3.0&&r.age>=s.nextMeet){
  const dx=b.x-a.x,dz=b.z-a.z,d=Math.hypot(dx,dz);
  if(d>0.8&&d<=NEAR){s.mode='meet';s.dir=norm(dx,dz);s.until=r.age+COMMIT;s.encounters.push({at:r.age,distance:d,own:[a.x,a.z],other:[b.x,b.z],direction:s.dir.slice()});return;}
 }
 s.mode='patrol';
 const w=WAYPOINTS[s.waypoint];if(Math.hypot(w[0]-a.x,w[1]-a.z)<.55)s.waypoint=(s.waypoint+1)%WAYPOINTS.length;
}
function step(r,p,dt){
 const s=p.sentinelAI;if(!s||!allowed(r,p)){if(s)s.pausedSteps++;return;}
 const b=p.body,a=b.translation(),v=b.linvel();
 const meet=s.mode==='meet'&&r.age<s.until&&s.dir;
 const w=WAYPOINTS[s.waypoint],dir=meet?s.dir:norm(w[0]-a.x,w[1]-a.z),speed=meet?NEAR_SPEED:SPEED;
 // Same bounded force budget as the original opening drive. A convex
 // velocity adjustment cannot exceed the prior speed or the drive target.
 const dx=dir[0]*speed-v.x,dz=dir[1]*speed-v.z,k=Math.min(1,ACCEL*dt/Math.max(1e-8,Math.hypot(dx,dz)));
 const m=b.mass();b.applyImpulse({x:dx*k*m,y:0,z:dz*k*m},true);
 s[meet?'meetSteps':'patrolSteps']++;s.driveDistance+=Math.hypot(v.x,v.z)*dt;
 s.last={at:r.age,mode:meet?'meet':'patrol',target:meet?s.dir.slice():w.slice()};
}
function snapshot(s){return {mode:s.mode,waypoint:s.waypoint,encounters:s.encounters.slice(),patrolSteps:s.patrolSteps,meetSteps:s.meetSteps,pausedSteps:s.pausedSteps,driveDistance:s.driveDistance,last:s.last};}
module.exports={eligible,spawn,create,pause,decide,step,snapshot,NEAR,WAYPOINTS};
