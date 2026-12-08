'use strict';
// Single opening decision; no player coordinates, target, collision or
// path-position correction after the turn. All motion uses real impulses.
const EDGE={x:4.35,z:1.55},HEADING={x:-.65,z:-Math.sqrt(1-.65*.65)},ACCEL=8,APPROACH_SPEED=3.1,CUT_SPEED=2.5,DEADLINE=5.5,COMMIT_SECONDS=1.6;
const scope=(r,p)=>!!(r.shortScore&&r.arena==='colosseum'&&!r.practice&&p.bot&&r.players?.length===1&&r.bots===1);
function stop(r,p,reason){
 const a=p?.shortApproach;if(a&&a.phase!=='done'){a.phase='done';a.reason=reason;a.endedAt=r.age;}
}
function active(r,p){
 if(!scope(r,p))return false;
 if(!p.shortApproach)p.shortApproach={phase:'approach',startedAt:r.age,committedAt:null,endedAt:null,reason:null,steps:0,maxStep:0};
 const a=p.shortApproach;
 if(a.phase==='done')return false;
 if(!p.alive||p.fallen||p.launchPending||p.railTimer>0||p.stunUntil>r.age||p.spinEnergy<=10){stop(r,p,'interrupted');return false;}
 if(a.phase!=='committed'&&r.age>=DEADLINE){stop(r,p,'deadline');return false;}
 if(a.phase==='committed'&&r.age-a.committedAt>=COMMIT_SECONDS){stop(r,p,'completed');return false;}
 return true;
}
function step(r,p,dt){
 if(!active(r,p))return;
 const a=p.shortApproach,b=p.body,pos=b.translation(),v=b.linvel(),speed=Math.hypot(v.x,v.z);
 if(a.phase==='approach'&&Math.hypot(pos.x-EDGE.x,pos.z-EDGE.z)<.72){a.phase='turn';a.turnAt=r.age;}
 const along=v.x*HEADING.x+v.z*HEADING.z;
 if(a.phase==='turn'&&along>=1.8&&speed>0&&along/speed>=.96){
  a.phase='committed';a.committedAt=r.age;a.commitPose={x:pos.x,z:pos.z,vx:v.x,vz:v.z};
 }
 let dx=0,dz=0;
 if(a.phase==='approach'){
  const x=EDGE.x-pos.x,z=EDGE.z-pos.z,len=Math.hypot(x,z),target=Math.min(APPROACH_SPEED,Math.sqrt(2*ACCEL*len));
  if(len>.001){dx=x/len*target-v.x;dz=z/len*target-v.z;}
 }else if(a.phase==='turn'){
  dx=HEADING.x*CUT_SPEED-v.x;dz=HEADING.z*CUT_SPEED-v.z;
 }else if(a.phase==='committed'){
  // Open-loop forward thrust only. No lateral correction to the chosen line.
  // Never brake a faster collision or force the body to a point.
  const delta=Math.max(0,CUT_SPEED-along);
  dx=HEADING.x*delta;dz=HEADING.z*delta;
 }
 const size=Math.hypot(dx,dz),scale=size>0?Math.min(1,ACCEL*dt/size):0;
 if(scale){const m=b.mass();b.applyImpulse({x:dx*scale*m,y:0,z:dz*scale*m},true);a.steps++;a.maxStep=Math.max(a.maxStep,size*scale);}
}
module.exports={scope,active,step,stop,EDGE,HEADING,ACCEL,COMMIT_SECONDS};
