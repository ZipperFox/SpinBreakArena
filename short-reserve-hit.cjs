'use strict';
// One held J in a private pure-competition Phoenix 1v1. No timer, no targeting,
// no scoring receipt and no changes to the ordinary contact classification.
const eligible=r=>r.shortMode===true&&!r.practice&&r.arena==='colosseum'&&r.chaos===false&&r.players.length===1&&r.players[0].top==='phoenix'&&r.bots===1&&r.shortOpponent!=='dual'&&!r.duelExchange&&!r.launchObserve&&!r.forgeGateTrial;
const enabled=r=>eligible(r)&&r.reserveHitTrial===true;
const scope=(r,p)=>enabled(r)&&!p.bot&&p.top==='phoenix'&&r.players[0].id===p.id;
const state=(r,p)=>!scope(r,p)?null:r.status!=='playing'||!p.alive?'ended':p.reserveHit?.spent?'spent':p.reserveHit?'armed':'ready';
function arm(r,p){if(state(r,p)!=='ready'||p.launchPending||p.fallen||p.spin<12)return false;p.reserveHit={at:r.age,spent:false};return true;}
// Real paired Rapier contact has already passed the engine force threshold.
// Require meaningful normal approach and separation, not a sliding graze.
// Keep original counter resolution: parried contacts are not successful hits.
function contact(r,a,b,n,t,force,parrier){
 const owner=[a,b].find(p=>state(r,p)==='armed');
 if(!owner||parrier||!a.alive||!b.alive||force<38||!Number.isFinite(force)||!n.every(Number.isFinite)||Math.abs(Math.hypot(...n)-1)>.001||!t||t.approach<1.5||t.alignment<.5||t.rebound<=0||![t.approach,t.alignment,t.rebound].every(Number.isFinite))return null;
 const victim=owner===a?b:a,sign=owner===a?1:-1,normal=n.map(x=>x*sign),ma=owner.body.mass(),mb=victim.body.mass();
 if(![ma,mb].every(m=>Number.isFinite(m)&&m>0))return null;
 const velocity=p=>{const v=p.body.linvel();return [v.x,v.z];},beforeOwner=velocity(owner),beforeVictim=velocity(victim);
 if(![...beforeOwner,...beforeVictim].every(Number.isFinite))return null;
 // Fixed one-time 8 m/s relative separation budget distributed by mass.
 // Equal/opposite momentum, no vertical thrust, no velocity snap.
 const impulse=8/(1/ma+1/mb);
 owner.reserveHit.spent=true;
 owner.body.applyImpulse({x:-normal[0]*impulse,y:0,z:-normal[1]*impulse},true);
 victim.body.applyImpulse({x:normal[0]*impulse,y:0,z:normal[1]*impulse},true);
 return {owner:owner.id,victim:victim.id,armedAt:+owner.reserveHit.at.toFixed(4),normal,impulse,masses:[ma,mb],beforeOwner,beforeVictim,afterOwner:velocity(owner),afterVictim:velocity(victim),approach:t.approach,alignment:t.alignment};
}
module.exports={eligible,enabled,scope,state,arm,contact};
