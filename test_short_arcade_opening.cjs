'use strict';
const assert=require('node:assert/strict'),A=require('./short-arcade-opening.cjs');
const r={shortMode:true,shortScore:{},arena:'colosseum',age:.1},members=[{bot:false},{bot:true}];
assert(A.eligible(r,members));assert(!A.eligible({...r,shortMode:false},members));assert(!A.eligible({...r,launchObserve:true},members));assert(!A.eligible({...r,duelExchange:true},members));assert(!A.eligible({...r,arena:'vortex'},members));assert(A.spawn(true).x<A.spawn(false).x);
let v={x:1,y:.2,z:.7},n=0;
const p={bot:true,alive:true,spinEnergy:100,railTimer:0,stunUntil:0,arcadeOpening:{ended:false,steps:0},body:{translation:()=>({x:-3,z:1}),linvel:()=>({...v}),mass:()=>2,applyImpulse:i=>{assert.equal(i.y,0);assert.equal(i.z,0);assert(i.x<=2*A.ACCEL/90+1e-9);v.x+=i.x/2;n++;}}};
A.step(r,p,1/90);assert(n===1&&v.z===.7&&v.y===.2);A.stop(r,p,'real-contact');A.step(r,p,1/90);assert(n===1);
const p2={...p,arcadeOpening:{ended:false,steps:0}};assert(!A.active({...r,age:A.END},p2));assert(p2.arcadeOpening.ended);
console.log('RC199_ARCADE_RULES pass');
