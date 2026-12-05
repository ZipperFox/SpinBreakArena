'use strict';
const assert=require('node:assert/strict');
const {Timeline,mixFrame,spinWitness}=require('./public/sync.js');
const run=()=>{
 const f=(seq,t,now,x)=>({t:'tick',round:1,seq,serverNow:now,time:t,arena:'colosseum',fighters:[{id:'A',x,y:0,h:15,spin:80,wobble:0,q:[0,0,0,1],spinPhase:seq*4.1,alive:true}],hazards:[]});
 const simA=new Timeline(160),simB=new Timeline(160);
 // Two devices have different local wall clock, fluctuating delay and different display FPS.
 // Ping samples align their local clocks to the same server clock.
 assert(simA.pong({sentAt:10000,serverNow:10050},10100));
 assert(simB.pong({sentAt:20000,serverNow:10050},20100));
 for(let seq=0;seq<=20;seq++){
   const stamp=10080+seq*33.333,time=seq/30;
   const state=f(seq,time,stamp,seq*6);
   assert(simA.receive(state,stamp+8));
   assert(simB.receive(state,stamp+15+(seq%5)*4));
 }
 const a=simA.sample(10800),b=simB.sample(20800);
 assert.equal(a.seq,b.seq);assert(Math.abs(a.fighters[0].x-b.fighters[0].x)<.001);
 assert(Math.abs(a.time-b.time)<1e-9);
 assert(a.fighters[0].spinPhase>0);
 assert(simA.visualTime>0.45);
 assert.equal(simA.receive(f(1,0.03,11000,20)),false,'out of order frame ignored');
 const frame=simA.sample(20000);assert.equal(frame.seq,20,'Never extrapolate motion past latest server frame');
 assert.equal(simA.receive({...f(0,0,21000,0),round:2}),true,'New round resets timeline');
 assert.equal(simA.lastSeq,0);
 const impact=mixFrame(f(0,0,200,0),f(1,0.033,233,10),.5);
 assert.equal(impact.fighters[0].x,5);
 assert.equal(impact.fighters[0].spinPhase,2.05);
 const fast=spinWitness({alive:true,rpm:2400,spinPhase:8,q:[0,0,0,1]},1,{time:.984,phase:4});
 const slow=spinWitness({alive:true,rpm:120,spinPhase:8,q:[.3,0,0,Math.sqrt(.91)]},1,{time:.984,phase:7.8});
 assert(fast.exposure>slow.exposure&&fast.contrast<slow.contrast);
 const pose={alive:true,rpm:675,spinPhase:8,q:[0,0,0,1]};const a30=spinWitness(pose,1,{time:1-1/30,phase:8-675*Math.PI/30/30}),a60=spinWitness(pose,1,{time:1-1/60,phase:8-675*Math.PI/30/60});assert.equal(a30.exposure,a60.exposure);assert.equal(a30.contrast,a60.contrast);assert.equal(a30.exposureSeconds,.025);assert.equal(a30.direction,1);assert.equal(a60.direction,1);
 const stopped=spinWitness({alive:false,rpm:120,spinPhase:8,q:[.7,0,0,Math.sqrt(.51)]},1,{time:.984,phase:7.8});assert.equal(stopped.delta,0);assert.equal(stopped.phase,8);assert.equal(stopped.rpm,0);
 const repeat=spinWitness({alive:true,rpm:2400,spinPhase:8,q:[0,0,0,1]},1,fast);assert.equal(repeat.delta,0);assert.equal(repeat.exposure,fast.exposure);
 const stale=spinWitness({alive:true,rpm:2400,spinPhase:8,q:[0,0,0,1]},1,{time:.1,phase:0});assert.equal(stale.delta,0);
 console.log('SYNC_TIMELINE_PASS identicalPose=true variedFPS=true clockSkew=true noExtrapolation=true roundReset=true continuousSpin=true');
};
run();
