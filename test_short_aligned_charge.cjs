'use strict';
const assert=require('node:assert/strict'),A=require('./short-aligned-charge.cjs');
for(let i=0;i<8;i++){
 const nx=Math.cos(i*Math.PI/4),nz=Math.sin(i*Math.PI/4);
 for(const [vx,vz] of [[0,0],[-2.2,.3],[3,4],[-4,-2],[1,-6]]){
  const b=10,d=A.aligned(vx,vz,nx,nz,b);assert(d);
  const x=vx+d.x,z=vz+d.z;
  assert(Math.abs(-x*nz+z*nx)<1e-8);assert(x*nx+z*nz>0);
  assert(Math.hypot(d.x,d.z)<=b+1e-8);
  assert(Math.hypot(x,z)<=Math.hypot(vx+nx*b,vz+nz*b)+1e-8);
 }
}
assert.equal(A.aligned(0,12,1,0,10),null);
assert.equal(A.aligned(-11,0,1,0,10),null);
assert.equal(A.aligned(NaN,0,1,0,10),null);
assert.deepEqual(A.aligned(0,0,1,0,10),{x:10,z:0,speed:10,delta:10,cross:0});
assert(!A.permitted({age:1},{lightReboundUntil:1.4},false));
assert(!A.permitted({age:2},{},true));assert(A.permitted({age:1.4},{lightReboundUntil:1.4},false));
console.log('RC1100_BOUNDED_ALIGNMENT_RULES pass');
