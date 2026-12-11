'use strict';
// One bounded force system replacing the RC1.93 velocity rotation.
// No speed clipping: when above the drive cap, control can only preserve
// or reduce actual speed with the same finite impulse budget.
const ACCEL=9,SPEED_CAP=6,LEASE=.25,REBOUND=.4;
function aim(r,p,axis){
 const a=p.input?.lightAim;
 return r.shortScore&&!p.bot&&p.alive&&!p.launchPending&&!p.fallen&&axis.y>0&&p.spinEnergy>10&&p.railTimer<=0&&!p.railExitObservation&&p.stunUntil<=r.age&&p.chargeUntil<=r.age&&r.age>=(p.lightReboundUntil??-1)&&Number.isInteger(a)&&a>=0&&a<8&&r.age<=p.input.lightLease?a:null;
}
function thrust(vx,vz,a,dt){
 const dx=Math.cos(a*Math.PI/4),dz=Math.sin(a*Math.PI/4),budget=ACCEL*dt,speed=Math.hypot(vx,vz),limit=Math.max(SPEED_CAP,speed);
 // Solve |v + n*t| <= limit for a nonnegative t. Apply only the allowed
 // part of this increment. In particular, never clamp a fast rebound.
 const along=vx*dx+vz*dz,room=Math.max(0,limit*limit-speed*speed),max=-along+Math.sqrt(along*along+room),t=Math.min(budget,Math.max(0,max));
 return {x:dx*t,z:dz*t};
}
function protect(r,p){
 if(r.shortScore&&p&&!p.bot)p.lightReboundUntil=Math.max(p.lightReboundUntil??-1,r.age+REBOUND);
}
function step(p,a,dt){
 if(a===null)return;
 const b=p.body,v=b.linvel(),d=thrust(v.x,v.z,a,dt),size=Math.hypot(d.x,d.z);
 if(size<1e-8)return;
 const m=b.mass();b.applyImpulse({x:d.x*m,y:0,z:d.z*m},true);
 const after=b.linvel(),beforeSpeed=Math.hypot(v.x,v.z),afterSpeed=Math.hypot(after.x,after.z);
 const record=p.lightControl||(p.lightControl={steps:0,seconds:0,deltaV:0,maxStep:0,brakeSteps:0,accelerateSteps:0,maxCapExcess:0,first:null,last:null});
 const pos=b.translation();const sample={x:pos.x*40,y:pos.z*40,before:[v.x,v.z],after:[after.x,after.z],aim:a};
 record.steps++;record.seconds+=dt;record.deltaV+=size;record.maxStep=Math.max(record.maxStep,size);record.brakeSteps+=Number(afterSpeed<beforeSpeed-1e-7);record.accelerateSteps+=Number(afterSpeed>beforeSpeed+1e-7);record.maxCapExcess=Math.max(record.maxCapExcess,afterSpeed-Math.max(SPEED_CAP,beforeSpeed));record.first??=sample;record.last=sample;
}
module.exports={ACCEL,SPEED_CAP,LEASE,REBOUND,aim,thrust,step,protect};
