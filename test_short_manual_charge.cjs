'use strict';
const assert=require('node:assert/strict'),M=require('./short-manual-charge.cjs');
for(let a=0;a<8;a++){const d=M.direction(a,3,-7);assert.equal(d.aim,a);assert.equal(d.mode,'cut');assert(Math.abs(Math.hypot(d.x,d.z)-1)<1e-9);assert.deepEqual(d,M.direction(a,-50,2));}
assert.deepEqual(M.direction(null,3,4),{x:.6,z:.8,mode:'momentum',aim:null});assert.equal(M.direction(null,0,0),null);assert.equal(M.direction(null,.1,.1),null);
console.log('RC196_DIRECTION_RULES pass');
