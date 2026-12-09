'use strict';
// Private player recovery: bounded transverse angular impulse only.
// No linear force, transform setter, spin-energy gain or hit mutation.
const START_Y=Math.cos(20*Math.PI/180),READY_Y=Math.cos(12*Math.PI/180),MAX_TORQUE=14,SECONDS=.8,STABLE_STEPS=4;
const dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z,mag=a=>Math.hypot(a.x,a.y,a.z);
const axis=q=>({x:2*(q.x*q.y-q.z*q.w),y:1-2*(q.x*q.x+q.z*q.z),z:2*(q.y*q.z+q.x*q.w)});
function pose(p){const n=axis(p.body.rotation()),w=p.body.angvel(),spin=dot(w,n),trans={x:w.x-spin*n.x,y:w.y-spin*n.y,z:w.z-spin*n.z};return {n,spin,trans,rate:mag(trans)};}
function valid(p){if(!p.alive||p.fallen||p.launchPending||p.spinEnergy<13)return false;const q=p.body.translation(),a=pose(p);return q.y>-.1&&Math.hypot(q.x,q.z)<6.38&&a.n.y>.12&&Math.abs(a.spin)>p.initialSpin*.13;}
function block(r,p){if(r.status!=='playing'||!valid(p))return 'blocked';if(p.recovery)return 'used';const a=pose(p);if(a.n.y>START_Y&&!(a.n.y<.985&&a.rate>6&&r.age<(p.lightReboundUntil??-1)))return 'steady';return null;}
function start(r,p,id){if(block(r,p))return false;p.recovery={requestId:id,at:r.age,until:r.age+SECONDS,state:'active',steps:0,stableSteps:0,hitAt:p.lastHitAt,reboundUntil:p.lightReboundUntil??-1};return true;}
function sameContact(p,q){return p.lastHitAt===q.hitAt&&(p.lightReboundUntil??-1)===q.reboundUntil;}
function stable(p){const a=pose(p);return a.n.y>=READY_Y&&a.rate<=7;}
function step(r,p,dt){const q=p.recovery;if(q?.state!=='active')return;
 if(!valid(p)||!sameContact(p,q)||r.age>=q.until){q.state='failed';return;}
 const {n,spin,trans}=pose(p),cross={x:-n.z,y:0,z:n.x},up={x:-n.x*n.y,y:1-n.y*n.y,z:-n.z*n.y};
 const u={x:(cross.x*10-trans.x)*.55+up.x*spin*.13,y:(cross.y*10-trans.y)*.55+up.y*spin*.13,z:(cross.z*10-trans.z)*.55+up.z*spin*.13};
 const d=dot(u,n);u.x-=d*n.x;u.y-=d*n.y;u.z-=d*n.z;
 const k=Math.min(1,MAX_TORQUE/(mag(u)||1))*dt;
 p.body.applyTorqueImpulse({x:u.x*k,y:u.y*k,z:u.z*k},true);q.steps++;
}
function observe(r,p){const q=p.recovery;if(q?.state!=='active')return;
 if(!valid(p)||!sameContact(p,q)){q.state='failed';return;}
 q.stableSteps=stable(p)?q.stableSteps+1:0;
 if(q.stableSteps>=STABLE_STEPS){q.state='recovered';q.completedAt=r.age;}
}
function allows(r,p,gateImpact){const q=p.recovery;if(q?.state!=='recovered'||!sameContact(p,q)||!valid(p))return false;
 const a=pose(p);if(a.n.y<START_Y||a.rate>12)return false;
 const pos=p.body.translation(),v=p.body.linvel();
 if(gateImpact&&Math.abs(pos.x)<2&&Math.abs(pos.z)>4&&v.z*Math.sign(pos.z)>0)return false;
 return true;
}
module.exports={START_Y,READY_Y,MAX_TORQUE,SECONDS,axis,pose,block,start,step,observe,allows,stable};
