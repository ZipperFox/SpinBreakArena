'use strict';
const assert=require('node:assert/strict'),L=require('./short-line-control.cjs');
let v={x:5,y:.2,z:0},p={alive:true,spinEnergy:100,railTimer:0,stunUntil:0,chargeUntil:0,input:{lightAim:2,lightLease:1.25},body:{linvel:()=>({...v}),mass:()=>2,applyImpulse:i=>{v.x+=i.x/2;v.y+=i.y/2;v.z+=i.z/2;}}};
const r={shortScore:{},age:1},axis={y:1};
assert.equal(L.aim(r,p,axis),2);
for(let i=0;i<90;i++){r.age=1+i/90;p.input.lightLease=r.age+L.LEASE;L.step(p,L.aim(r,p,axis),1/90);}
assert(p.lightControl.steps>70);assert(Math.abs(Math.atan2(v.z,v.x)-Math.PI/2)<1e-6);assert(Math.abs(Math.hypot(v.x,v.z)-5)<1e-8);assert.equal(v.y,.2);assert(p.lightControl.maxStep<=L.RATE/90+1e-8);
const old=JSON.stringify(v);p.input.lightAim=null;L.step(p,L.aim(r,p,axis),1/90);assert.equal(JSON.stringify(v),old);
p.input.lightAim=0;r.age+=1;assert.equal(L.aim(r,p,axis),null);p.input.lightLease=r.age+1;p.railTimer=.1;assert.equal(L.aim(r,p,axis),null);p.railTimer=0;p.railExitObservation={};assert.equal(L.aim(r,p,axis),null);p.railExitObservation=null;p.chargeUntil=r.age+.1;assert.equal(L.aim(r,p,axis),null);p.chargeUntil=0;assert.equal(L.aim({...r,shortScore:null},p,axis),null);p.bot=true;assert.equal(L.aim(r,p,axis),null);console.log('RC193_LIMITS '+JSON.stringify(p.lightControl));
