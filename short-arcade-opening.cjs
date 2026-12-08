'use strict';
// Product-only initial conditions, not a test fixture. No target or player
// position is read after spawn. The rival moves on actual momentum.
const SPEED=2.6,ACCEL=5,END=2.65;
function eligible(r,m){return !!(r.shortMode&&!r.practice&&r.arena==='colosseum'&&!r.duelExchange&&!r.launchObserve&&m.length===2&&m.filter(p=>p.bot).length===1);}
function spawn(bot){return bot?{x:-4,z:-.35,vx:SPEED,vz:0}:{x:-.55,z:1.85,vx:.3,vz:-.12};}
function stop(r,p,reason){if(p?.arcadeOpening&&!p.arcadeOpening.ended){p.arcadeOpening.ended=true;p.arcadeOpening.reason=reason;p.arcadeOpening.endedAt=r.age;}}
function active(r,p){
 if(!r.shortScore||!p.bot||!p.arcadeOpening||p.arcadeOpening.ended)return false;
 if(r.age>=END||!p.alive||p.fallen||p.railTimer>0||p.stunUntil>r.age||p.spinEnergy<=10){stop(r,p,'completed-or-interrupted');return false;}
 return true;
}
function step(r,p,dt){
 if(!active(r,p))return;
 const b=p.body,v=b.linvel(),pos=b.translation();
 if(pos.x>=2.5){stop(r,p,'crossed');return;}
 // Forward thrust alone compensates drag. No lateral rail, no setLinvel,
 // no brakes, no snap to the start line and no response to human location.
 const dx=Math.min(ACCEL*dt,Math.max(0,SPEED-v.x));
 if(dx>0){b.applyImpulse({x:dx*b.mass(),y:0,z:0},true);p.arcadeOpening.steps++;}
}
module.exports={eligible,spawn,stop,active,step,SPEED,ACCEL,END};
