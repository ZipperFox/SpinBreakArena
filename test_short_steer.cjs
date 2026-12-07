'use strict';
const assert=require('node:assert/strict'),S=require('./short-steer.cjs');
let v={x:4,y:.3,z:0},p={alive:true,railTimer:0,stunUntil:0,chargeUntil:0,spinEnergy:100,body:{linvel:()=>({...v}),mass:()=>2,applyImpulse:i=>{v.x+=i.x/2;v.y+=i.y/2;v.z+=i.z/2;}}};
S.command(p,1,1);
for(let i=0;i<100;i++){const age=1+i/90;S.command(p,1,age);S.step(p,age,1/90);}
assert(Math.abs(p.steer.used-.75)<1e-8);assert(Math.abs(p.steer.turn-.75*S.RATE)<1e-8);assert(Math.abs(p.spinEnergy-97.75)<1e-8);assert(Math.abs(Math.hypot(v.x,v.z)-4)<1e-8);assert.equal(v.y,.3);
S.command(p,0,2.2);S.command(p,-1,2.3);assert(!p.steer.held);S.command(p,-1,3);assert(p.steer.held);S.step(p,3,1/90);S.cancel(p,3);const prev=p.steer.turn;S.step(p,3.1,1/90);assert.equal(p.steer.turn,prev);
console.log('RC188_STEER_LIMITS '+JSON.stringify({duration:S.MAX,rateDeg:S.RATE*180/Math.PI,cost:S.COST*S.MAX,speedPreserved:true,lease:S.LEASE,rest:S.REST}));
