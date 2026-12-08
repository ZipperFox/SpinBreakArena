'use strict';
// One bounded horizontal impulse at explicit short-arcade charge onset.
// No target, position input, continuous correction or velocity setter.
function aligned(vx,vz,nx,nz,budget){
 if(![vx,vz,nx,nz,budget].every(Number.isFinite)||budget<=0||Math.abs(Math.hypot(nx,nz)-1)>1e-8)return null;
 const along=vx*nx+vz*nz,cross=-vx*nz+vz*nx;
 if(Math.abs(cross)>budget)return null;
 const speed=along+Math.sqrt(Math.max(0,budget*budget-cross*cross));
 if(speed<=1e-6)return null;
 const x=nx*speed-vx,z=nz*speed-vz,delta=Math.hypot(x,z);
 if(delta>budget+1e-8)return null;
 return {x,z,speed,delta,cross};
}
function permitted(r,p,gateImpact){return r.age>=(p.lightReboundUntil??-1)&&!gateImpact;}
module.exports={aligned,permitted};
