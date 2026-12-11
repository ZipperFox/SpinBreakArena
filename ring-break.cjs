'use strict';
// RC1.184: opt-in ordinary solo duel. No alteration to any impact threshold.
const eligible=r=>!!(r&&!r.practice&&!r.shortMode&&!r.shortScore&&!r.duelExchange&&!r.launchObserve&&r.arena==='colosseum'&&r.chaos===false&&r.players?.length===1&&r.bots===1);
const active=r=>eligible(r)&&r.ringBreakTrial===true;
function arm(r,p,target,source){
 if(!active(r))return;
 p.ringStrike=source==='skill'?null:{at:r.age,target:target.id,used:false};
}
// Same normal duel heavy receipt: exclusive accepted charge, chosen victim,
// 0.75 s existing charge interval, actual heavy hit, victim delta >= .65,
// valid resulting direction, no counter. Rebound comes from actual telemetry.
function contact(r,a,b,event,point){
 if(!active(r)||r.status!=='playing'||!a.alive||!b.alive||event.impactTier!=='heavy'||event.counterBy||event.chargedIds.length!==1||event.force<38)return null;
 const owner=event.chargedIds[0]===a.id?a:event.chargedIds[0]===b.id?b:null;if(!owner)return null;
 const victim=owner===a?b:a,s=owner.ringStrike,t=event.contact,pre=victim===a?t.before:t.otherBefore,post=victim===a?t.after:t.otherAfter;
 if(!s||s.used||s.target!==victim.id||r.age<s.at||r.age-s.at>.7501||!Array.isArray(pre)||!Array.isArray(post)||![...pre,...post].every(Number.isFinite)||Math.hypot(post[0]-pre[0],post[1]-pre[1])<.65||Math.hypot(...post)<=1e-6||!point||![point.x,point.y].every(Number.isFinite))return null;
 s.used=true;
 const count=(victim.ringBreak?.count||0)+1;if(count>2)return null;
 const pos=victim.body.translation(),phase=victim.visualPhase||0,side=Math.atan2(point.y-pos.z*40,point.x-pos.x*40)-phase;
 const receipt={owner:owner.id,victim:victim.id,count,at:r.age,chargeAt:s.at,point,velocity:[...post],angle:count===1?side:victim.ringBreak.angle,amount:event.amount};
 victim.ringBreak=receipt;
 return receipt;
}
module.exports={eligible,active,arm,contact};
