'use strict';
// Single finite impulse: no target/position input, no steering or snap.
const SCALE=1.12,WINDOW=.75,COOLDOWN=4,TRIM=.32;
function impulse(vx,vz,nx,nz,strength){
 if(![vx,vz,nx,nz,strength].every(Number.isFinite)||strength<=0||Math.abs(Math.hypot(nx,nz)-1)>1e-6)return null;
 const budget=strength*SCALE,side=-vx*nz+vz*nx,trim=Math.max(-budget*.40,Math.min(budget*.40,side*TRIM)),forward=Math.sqrt(budget*budget-trim*trim);
 return {x:nx*forward+nz*trim,z:nz*forward-nx*trim,budget,trim,forward};
}
function cancel(p,reason){if(p?.spinSmash&&!p.spinSmash.used&&!p.spinSmash.cancelled)p.spinSmash.cancelled=reason;}
function contact(a,b,now,normal,before,otherBefore,telemetry,heavy,parrier){
 const owner=[a,b].find(p=>p.spinSmash&&!p.spinSmash.used&&!p.spinSmash.cancelled&&now>=p.spinSmash.at&&now-p.spinSmash.at<=WINDOW+.00001);
 if(!owner)return null;
 const q=owner.spinSmash,sign=owner===a?1:-1,v=owner===a?before:otherBefore;q.used=true;
 if(!heavy||parrier||a.railTimer>0||b.railTimer>0||[a,b].some(p=>p!==owner&&p.chargeUntil>now)||!(telemetry.approach>0&&telemetry.rebound>0)||q.nx*normal[0]*sign+q.nz*normal[1]*sign<=.20||v.x*normal[0]*sign+v.z*normal[1]*sign<=0)return null;
 return {owner:owner.id,requestId:q.requestId,chargeAt:+q.at.toFixed(4),kind:'spin-smash'};
}
module.exports={SCALE,WINDOW,COOLDOWN,TRIM,impulse,cancel,contact};
