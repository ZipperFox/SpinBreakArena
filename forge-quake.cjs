'use strict';
const RADIUS=2.8,DELTA=4.5,COST=2.8;
const eligible=r=>!!(r&&!r.practice&&!r.shortMode&&r.arena==='colosseum'&&r.chaos===false&&r.players?.length===1&&r.bots===3&&r.players[0].top==='phoenix');
const active=r=>eligible(r)&&r.forgeQuakeTrial===true;
const scope=(r,p)=>active(r)&&!p.bot&&p.id===r.players[0].id&&p.top==='phoenix';
const fighting=p=>!!(p?.alive&&!p.launchPending&&!p.fallen&&p.posture!=='stopped'&&p.spin>=12);
function cast(r,p,requestId){
 const spinBefore=p.spinEnergy,reason=!scope(r,p)||r.status!=='playing'?'scope':p.forgeQuakeUsed?'used':!fighting(p)||p.railTimer>0||p.stunUntil>r.age||spinBefore<COST?'blocked':null;
 if(reason)return {accepted:false,reason,requestId,used:!!p.forgeQuakeUsed,spinBefore,spinAfter:spinBefore};
 const a=p.body.translation(),targets=[];
 p.forgeQuakeUsed=true;p.skillCount++;p.spinEnergy=Math.max(0,spinBefore-COST);
 for(const q of r.fighters){
  if(q.id===p.id||!fighting(q))continue;
  const b=q.body.translation(),dx=b.x-a.x,dz=b.z-a.z,d=Math.hypot(dx,dz);
  if(d<=1e-6||d>RADIUS)continue;
  const n=[dx/d,dz/d],v=q.body.linvel(),before=[v.x,v.z],mass=q.body.mass();
  q.body.applyImpulse({x:n[0]*DELTA*mass,y:0,z:n[1]*DELTA*mass},true);
  const w=q.body.linvel(),after=[w.x,w.z],delta=[after[0]-before[0],after[1]-before[1]],outward=delta[0]*n[0]+delta[1]*n[1];
  if(outward>.01)targets.push({id:q.id,x:b.x*40,y:b.z*40,distance:d,normal:n,before,after,delta,outward});
 }
 return {accepted:true,reason:targets.length?'pushed':'miss',requestId,used:true,owner:p.id,x:a.x*40,y:a.z*40,radius:RADIUS*40,spinBefore,spinAfter:p.spinEnergy,targets};
}
module.exports={eligible,active,scope,cast,RADIUS,DELTA,COST};
