'use strict';
// Product route template. Fixed initial conditions and forward thrust only.
// No target, steering to player, snapping, lateral correction or speed increase.
const SPEED=2.6,ACCEL=5,END=2.65;
const ROUTE={"x":3,"z":-0.7,"angle":145,"hx":0.4,"hz":1.35};
const H={x:Math.cos(ROUTE.angle*Math.PI/180),z:Math.sin(ROUTE.angle*Math.PI/180)};
function eligible(r,m){return !!(r.shortMode&&!r.practice&&r.arena==='colosseum'&&!r.duelExchange&&!r.launchObserve&&(m.length===2&&m.filter(p=>p.bot).length===1||r.shortOpponent==='dual'&&r.chaos===false&&m.length===3&&m.filter(p=>p.bot).length===2));}
function spawn(bot){return bot?{x:ROUTE.x,z:ROUTE.z,vx:SPEED*H.x,vz:SPEED*H.z}:{x:ROUTE.hx,z:ROUTE.hz,vx:.3,vz:-.12};}
function stop(r,p,reason){if(p?.arcadeOpening&&!p.arcadeOpening.ended){p.arcadeOpening.ended=true;p.arcadeOpening.reason=reason;p.arcadeOpening.endedAt=r.age;}}
function active(r,p){if(!r.shortScore||!p.bot||!p.arcadeOpening||p.arcadeOpening.ended)return false;if(r.age>=END||!p.alive||p.fallen||p.railTimer>0||p.stunUntil>r.age||p.spinEnergy<=10){stop(r,p,'completed-or-interrupted');return false;}return true;}
function step(r,p,dt){if(!active(r,p))return;const b=p.body,v=b.linvel();const d=Math.min(ACCEL*dt,Math.max(0,SPEED-v.x*H.x-v.z*H.z));if(d>0){const m=b.mass();b.applyImpulse({x:d*H.x*m,y:0,z:d*H.z*m},true);p.arcadeOpening.steps++;}}
module.exports={eligible,spawn,stop,active,step,SPEED,ACCEL,END,ROUTE,H};
