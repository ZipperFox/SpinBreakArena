'use strict';
const assert=require('node:assert/strict'),P=require('./short-sentinel-ai.cjs'),{TOPS,PARTS,validBuild,validLaunch}=require('./server'),old=require('./physics3d.rc1142-test.js'),cur=require('./physics3d'),SHORT=require('./short-score.cjs');
function run(mod,{opponent='pursuit',short=true,chaos=false}={}){
 let n=146;const rand=Math.random;Math.random=()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296);
 const members=[{id:'P1',name:'P',top:'behemoth',build:validBuild({ratchet:'wide7',bit:'taper',core:'alloy'}),launch:validLaunch({power:85,angle:0,lane:0}),bot:false},{id:'bot0',name:'R',top:'raptor',build:validBuild({ratchet:'heavy5',bit:'rush'}),launch:validLaunch({power:78,angle:-16,lane:-1}),bot:true}];
 const r={arena:'colosseum',status:'playing',age:0,round:1,chaos,shortMode:short,shortOpponent:opponent,players:[members[0]],bots:1},events=[],frames=[];
 const e=mod.makeEngine(TOPS,PARTS,{event:(r,kind,msg,id,amount,extra={})=>{const ev={kind,id,at:r.age,seq:String(events.length+1),...extra};events.push(ev);SHORT.observe(r.shortScore,ev);},ko:(r,p)=>{p.alive=false;p.body.setEnabled(false);},finish:r=>{r.status='results';}});
 try{r.fighters=e.create(r,members);r.shortScore=short?SHORT.create(members.map(x=>x.id)):null;
 for(let i=0;i<120&&r.status==='playing';i++){e.tick(r,1/30);frames.push(e.snapshot(r));}
 return {events,frames};
 }finally{e.free(r);Math.random=rand;}
}
(async()=>{await old.init();await cur.init();
 assert.deepEqual(run(old),run(cur),'original A physical snapshots and events identical');
 assert.deepEqual(run(old,{short:false}),run(cur,{short:false,opponent:'sentinel'}),'ordinary room unaffected');
 assert.deepEqual(run(old,{chaos:true}),run(cur,{chaos:true,opponent:'sentinel'}),'chaos unaffected');
 const b=run(cur,{opponent:'sentinel'}),f=b.frames.at(-1).fighters.find(f=>f.bot),s=f.sentinelAI;assert(s&&s.patrolSteps>0&&s.driveDistance>1);assert(!b.events.some(e=>e.id==='bot0'&&['charge','skill','counter_ready'].includes(e.kind)));assert(s.encounters.every(e=>e.distance<=P.NEAR&&Math.hypot(...e.own)<2.6));
 console.log('RC1146_POLICY_PASS '+JSON.stringify({patrol:s.patrolSteps,meet:s.meetSteps,encounters:s.encounters,driveDistance:s.driveDistance}));
})().catch(e=>{console.error(e);process.exitCode=1;});
