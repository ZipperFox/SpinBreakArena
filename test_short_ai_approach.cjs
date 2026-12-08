'use strict';
const assert=require('node:assert/strict'),A=require('./short-ai-approach.cjs');
let pos={x:4.2,z:1.55},v={x:2,y:.3,z:0},impulses=0;
const p={bot:true,alive:true,spinEnergy:90,railTimer:0,stunUntil:0,body:{translation:()=>({...pos}),linvel:()=>({...v}),mass:()=>2,applyImpulse:i=>{assert.equal(i.y,0);assert(Math.hypot(i.x,i.z)<=2*A.ACCEL/90+1e-9);v.x+=i.x/2;v.z+=i.z/2;impulses++;}}};
const r={shortScore:{},arena:'colosseum',players:[{id:'P1'}],bots:1,age:1};
for(let i=0;i<90&&p.shortApproach?.phase!=='committed';i++){r.age+=1/90;A.step(r,p,1/90);}
assert.equal(p.shortApproach.phase,'committed');assert.equal(v.y,.3);
const before={...v};pos={x:-2,z:3};v={x:before.x+.4,y:.3,z:before.z-.2};
const cross=v.x*(-A.HEADING.z)+v.z*A.HEADING.x;A.step(r,p,1/90);assert(Math.abs(v.x*(-A.HEADING.z)+v.z*A.HEADING.x-cross)<1e-8);
A.stop(r,p,'real-contact');const n=impulses;A.step(r,p,1/90);assert.equal(impulses,n);
const q={...p,shortApproach:undefined};assert(!A.active({...r,shortScore:null},q));assert(!q.shortApproach);assert(!A.active(r,{...q,bot:false}));
const t={...q,shortApproach:{phase:'committed',committedAt:1}};assert(!A.active({...r,age:2.61},t));assert.equal(t.shortApproach.reason,'completed');
console.log('RC198_APPROACH_RULES pass');
