'use strict';
// Optional fixed core. No changes to rotor collision, charge, AI or KO rules.
const RADIUS=.85,RANGE=2.8,MIN_APPROACH=.85,MAX_DV=4.5;
function eligible(r,m){return !!(r.coreTrial===true&&r.shortMode&&!r.practice&&r.arena==='colosseum'&&r.chaos===false&&r.shortOpponent==='dual'&&!r.duelExchange&&!r.launchObserve&&m.length===3&&m.filter(p=>!p.bot).length===1&&m.filter(p=>p.bot).length===2);}
function strike(p,age,pos,v,force){
 const q=p.spinSmash,d=Math.hypot(pos.x,pos.z),speed=Math.hypot(v.x,v.z);
 if(!p.alive||p.bot||p.launchPending||p.fallen||p.railTimer>0||!q||q.used||q.cancelled||age<q.at||p.chargeUntil<=age||force<.2||d<.001||speed<.001)return null;
 const approach=-(v.x*pos.x+v.z*pos.z)/d;
 if(approach<MIN_APPROACH)return null;
 return {dx:v.x/speed,dz:v.z/speed,approach,chargeAt:q.at,requestId:q.requestId};
}
function push(pos,dx,dz){const d=Math.hypot(pos.x,pos.z);if(d>=RANGE)return null;
 const ax=(d>.001?pos.x/d:dx)+.65*dx,az=(d>.001?pos.z/d:dz)+.65*dz,n=Math.hypot(ax,az);
 const strength=MAX_DV*(1-.65*d/RANGE);return {x:ax/n*strength,z:az/n*strength};
}
module.exports={RADIUS,RANGE,MIN_APPROACH,MAX_DV,eligible,strike,push};
