'use strict';
const assert=require('node:assert/strict'),L=require('./short-line-control.cjs');
let v={x:5,y:.2,z:0},p={alive:true,spinEnergy:100,railTimer:0,stunUntil:0,chargeUntil:0,input:{lightAim:4,lightLease:1.25},body:{linvel:()=>({...v}),mass:()=>2,translation:()=>({x:0,z:0}),applyImpulse:i=>{v.x+=i.x/2;v.y+=i.y/2;v.z+=i.z/2;}}};
const r={shortScore:{},age:1},axis={y:1};
for(let i=0;i<20;i++){r.age+=1/90;p.input.lightLease=r.age+.25;L.step(p,L.aim(r,p,axis),1/90);}
assert(Math.abs(v.x-3)<1e-8);
for(let i=0;i<100;i++){r.age+=1/90;p.input.lightLease=r.age+.25;L.step(p,L.aim(r,p,axis),1/90);}
assert(Math.abs(v.x+6)<1e-8);assert.equal(v.y,.2);assert(p.lightControl.brakeSteps>0&&p.lightControl.accelerateSteps>0);assert(p.lightControl.maxStep<=.100000001);
v={x:13,y:.2,z:0};p.input.lightAim=0;L.step(p,L.aim(r,p,axis),1/90);assert.equal(v.x,13);p.input.lightAim=4;L.protect(r,p);assert.equal(L.aim(r,p,axis),null);L.step(p,L.aim(r,p,axis),1/90);assert.equal(v.x,13);
r.age+=.41;p.input.lightLease=r.age+.25;L.step(p,L.aim(r,p,axis),1/90);assert(Math.abs(v.x-12.9)<1e-8);const old=JSON.stringify(v);p.input.lightAim=null;L.step(p,L.aim(r,p,axis),1/90);assert.equal(JSON.stringify(v),old);
p.input.lightAim=0;r.age+=1;assert.equal(L.aim(r,p,axis),null);p.input.lightLease=r.age+1;p.railTimer=.1;assert.equal(L.aim(r,p,axis),null);p.railTimer=0;p.railExitObservation={};assert.equal(L.aim(r,p,axis),null);p.railExitObservation=null;p.chargeUntil=r.age+.1;assert.equal(L.aim(r,p,axis),null);p.chargeUntil=0;assert.equal(L.aim({...r,shortScore:null},p,axis),null);p.bot=true;assert.equal(L.aim(r,p,axis),null);
const side=L.thrust(3,0,2,1/90);assert(Math.abs(side.z-.1)<1e-9&&Math.abs(side.x)<1e-9);
console.log('RC197_THRUST_RULES pass '+JSON.stringify(p.lightControl));
