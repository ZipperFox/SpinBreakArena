'use strict';
// A distinct provenance receipt, not a synthetic hit, impulse or score.
// Deliberately conservative: do not claim an already committed exit path.
// Shared gate dimensions, speed and lifetime come from the existing engine.
function arm(owner,target,round,at,pos,origin,before,after,limits){
 const {line,halfWidth,minSpeed,life}=limits,sign=Math.sign(pos.z);
 if(!sign||sign*pos.z>=line||sign*(pos.z-origin.z)<=0)return null;
 const delta=(after.z-before.z)*sign,prior=before.z*sign,outward=after.z*sign;
 // Require a material outward component of the actual 6 m/s push.
 // This is attribution, not a new force or player timing requirement.
 if(delta<2||outward<=minSpeed)return null;
 const t=prior>minSpeed?(line-sign*pos.z)/prior:Infinity;
 if(t<=life&&Math.abs(pos.x+before.x*t)<halfWidth)return null;
 return {owner,target,round,at,sign,delta,prior,outward,previousZ:sign*pos.z};
}
function active(g,round,age,pos,v,limits){
 return !!g&&g.round===round&&age>=g.at&&age-g.at<=limits.life&&g.sign*pos.z>0&&g.sign*v.z>0;
}
function crossed(g,round,age,pos,v,limits){
 return active(g,round,age,pos,v,limits)&&g.previousZ<=limits.line&&g.sign*pos.z>limits.line&&Math.abs(pos.x)<limits.halfWidth&&g.sign*v.z>limits.minSpeed;
}
module.exports={arm,active,crossed};
