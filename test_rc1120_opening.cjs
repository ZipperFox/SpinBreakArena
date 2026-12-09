'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const {TOPS,PARTS,validLaunch,validBuild}=require('./server');
const {init,makeEngine}=require('./physics3d'),SHORT=require('./short-score.cjs');
const {execFileSync}=require('node:child_process');
const base='0dc23b542d8a26ee74380659ab59d0abb151bc95';
const original=execFileSync('git',['show',base+':physics3d.js'],{encoding:'utf8'});
assert.equal(fs.readFileSync('physics3d.js','utf8'),original.replace('const open=arcade?ARCADE.spawn(p.bot):null',"const open=arcade&&(p.bot||r.shortOpening!=='side')?ARCADE.spawn(p.bot):null"));
assert.equal(SHORT.SECONDS,20);assert.equal(SHORT.GOAL,2);
const src=fs.readFileSync('server.js','utf8'),client=fs.readFileSync('public/client.js','utf8'),html=fs.readFileSync('public/index.html','utf8');
assert(src.includes("r.shortMode&&r.shortOpening==='side'&&SHORT.eligible(r)"));
assert(src.includes("r.shortMode=msg.enabled;r.shortOpening='direct'"));
assert(client.includes("send({t:'short_opening',mode:e.target.value})"));assert(html.includes('id="shortOpening"'));
const side={power:100,angle:-30,lane:1},ordinary={power:100,angle:35,lane:0};
const build=validBuild({ratchet:'wide7',bit:'taper',core:'alloy'});
function trial(mode,shortMode,launch,seed=120){
 let n=seed;const rand=Math.random;Math.random=()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296);
 const r={arena:'colosseum',status:'playing',chaos:false,age:0,shortMode,shortOpening:mode,players:[{id:'P1'}],bots:1};
 const members=[{id:'P1',name:'Player',top:'phoenix',build,launch:validLaunch(launch),bot:false},{id:'bot0',name:'Rival',top:TOPS[1].id,build,launch:validLaunch({angle:-16,power:78,lane:-1}),bot:true}];
 const events=[];let seq=0,entered=null,exit=null,after=null;
 const engine=makeEngine(TOPS,PARTS,{event:(r,kind,msg,id,amount,extra={})=>{const e={kind,id,amount,at:r.age,seq:String(++seq),...extra};events.push(e);if(r.shortScore)SHORT.observe(r.shortScore,e);},ko:(r,p,reason,observation={})=>{p.alive=false;p.body.setEnabled(false);p.koReason=reason;if(reason==='擊出場外'){assert.equal(observation.gateConfirmed,true);assert(Math.abs(observation.exitY)>255.2&&Math.abs(observation.exitX)<50);}const recent=p.lastContact&&r.age-p.lastContact.at<=1.6?p.lastContact:null;const e={kind:'ko',id:p.id,reason,at:r.age,gateConfirmed:observation.gateConfirmed===true,lastContact:recent,...observation};events.push(e);if(r.shortScore)SHORT.observe(r.shortScore,e);},finish:r=>{r.status='results';}});
 try{
  r.fighters=engine.create(r,members);r.shortScore=shortMode?SHORT.create(members.map(m=>m.id)):null;
  const initial=r.fighters.map(p=>({pos:p.body.translation(),vel:p.body.linvel(),launch:p.launch,arcade:!!p.arcadeOpening}));
  for(let i=0;i<600&&r.status==='playing';i++){
   engine.tick(r,1/30);const p=r.fighters[0],pos=p.body.translation();
   if(!entered&&p.railTimer>0&&pos.x>0)entered={at:r.age,x:pos.x,z:pos.z};
   if(!exit)exit=events.find(e=>e.kind==='rail_exit'&&e.id==='P1'&&e.side===1)||null;
   if(exit&&!after)after=events.find(e=>e.kind==='hit'&&e.at>exit.at&&(e.id==='P1'||e.otherId==='P1'))||null;
   if(r.shortScore&&(r.age>=SHORT.SECONDS-1e-7||Object.values(r.shortScore.points).some(x=>x>=SHORT.GOAL)))r.status='results';
  }
  const hits=events.filter(e=>e.kind==='hit');for(const e of hits){assert(e.force>0);assert(e.id!==e.otherId);}
  const gates=events.filter(e=>e.kind==='ko'&&e.gateConfirmed);
  return {initial,entered,exit,after:after&&{at:after.at,id:after.id,otherId:after.otherId,force:after.force},hits:hits.length,gates,end:r.age,points:r.shortScore?.points};
 }finally{engine.free(r);Math.random=rand;}
}
(async()=>{await init();
 const a=trial('direct',true,ordinary),b=trial('side',true,side),n=trial('direct',false,side),n2=trial('side',false,side);
 console.log('RC1120_PHYSICS '+JSON.stringify({direct:a,side:b,normal:n,normalStaleSelection:n2}));
 assert.deepEqual(a.initial[1],b.initial[1],'AI spawn unchanged');
 assert.notDeepEqual(a.initial[0].pos,b.initial[0].pos);
 assert.notDeepEqual(a.initial[0].vel,b.initial[0].vel);
 assert.deepEqual(b.initial[0],n.initial[0],'reuse ordinary side physical launch');
 assert.deepEqual(n,n2,'normal room ignores short selection');
 assert(b.entered&&b.exit,'actual east rail entry and physical return required');
 assert(b.after,'no natural fighter contact after the return; retain live baseline');
 console.log('RC1120_TARGETED_PASS');
})().catch(e=>{console.error(e);process.exitCode=1;});
