'use strict';
// Held screen direction, not a destination or target. Rotate existing
// planar momentum at a finite rate; no extra speed, no teleport or brake.
const RATE=100*Math.PI/180,LEASE=.25,MIN_SPEED=.6;
function aim(r,p,axis){
 const a=p.input?.lightAim;
 return r.shortScore&&!p.bot&&p.alive&&!p.launchPending&&!p.fallen&&axis.y>0&&p.spinEnergy>10&&p.railTimer<=0&&!p.railExitObservation&&p.stunUntil<=r.age&&p.chargeUntil<=r.age&&Number.isInteger(a)&&a>=0&&a<8&&r.age<=p.input.lightLease?a:null;
}
function turn(vx,vz,a,dt){
 const speed=Math.hypot(vx,vz);if(speed<MIN_SPEED)return {x:vx,z:vz,angle:0};
 const heading=Math.atan2(vz,vx),desired=a*Math.PI/4,diff=Math.atan2(Math.sin(desired-heading),Math.cos(desired-heading));
 const angle=Math.max(-RATE*dt,Math.min(RATE*dt,diff));
 return {x:speed*Math.cos(heading+angle),z:speed*Math.sin(heading+angle),angle};
}
function step(p,a,dt){
 if(a===null)return;
 const b=p.body,v=b.linvel(),t=turn(v.x,v.z,a,dt);
 if(Math.abs(t.angle)<1e-8)return;
 const m=b.mass();b.applyImpulse({x:(t.x-v.x)*m,y:0,z:(t.z-v.z)*m},true);
 const record=p.lightControl||(p.lightControl={steps:0,seconds:0,turn:0,maxStep:0,speedError:0});
 record.steps++;record.seconds+=dt;record.turn+=Math.abs(t.angle);record.maxStep=Math.max(record.maxStep,Math.abs(t.angle));const after=b.linvel();record.speedError=Math.max(record.speedError,Math.abs(Math.hypot(after.x,after.z)-Math.hypot(v.x,v.z)));
}
module.exports={RATE,LEASE,MIN_SPEED,aim,turn,step};
