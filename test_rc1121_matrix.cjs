'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),{spawn}=require('node:child_process');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const phys='physics3d.js',original=fs.readFileSync(phys,'utf8');
const needle='if(started)openingContact(r,c1,c2);';
assert.equal(original.split(needle).length,2);
// Local checkout observation only, no simulation input or deployed code change.
fs.writeFileSync(phys,original.replace(needle,needle+"   if(started&&!r.auditFirst){const a=phy.byCollider.get(c1),b=phy.byCollider.get(c2);if(a&&b&&a!==b){r.auditFirst={at:r.age,a,b,positions:r.fighters.map(p=>({id:p.id,pos:p.body.translation(),vel:p.body.linvel()}))};console.log('RC1121_RAW '+JSON.stringify({room:r.code||'fixture',...r.auditFirst}));}}".replace(/^\n/,' ')));
const {TOPS,PARTS,validLaunch,validBuild}=require('./server');
const {init,makeEngine}=require('./physics3d'),SHORT=require('./short-score.cjs');
const side={power:100,angle:-30,lane:1},ordinary={power:100,angle:35,lane:0};
const build=validBuild({ratchet:'wide7',bit:'taper',core:'alloy'});
function trial(mode,shortMode,launch,seed=120,rivalTop='raptor',rivalBuild=build){
 let n=seed;const rand=Math.random;Math.random=()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296);
 const r={arena:'colosseum',status:'playing',chaos:false,age:0,shortMode,shortOpening:mode,players:[{id:'P1'}],bots:1};
 const members=[{id:'P1',name:'Player',top:'phoenix',build,launch:validLaunch(launch),bot:false},{id:'bot0',name:'Rival',top:rivalTop,build:rivalBuild,launch:validLaunch({angle:-16,power:78,lane:-1}),bot:true}];
 const events=[];let seq=0,entered=null,exit=null,after=null;
 const engine=makeEngine(TOPS,PARTS,{event:(r,kind,msg,id,amount,extra={})=>{const e={kind,id,amount,at:r.age,seq:String(++seq),...extra};events.push(e);if(r.shortScore)SHORT.observe(r.shortScore,e);},ko:(r,p,reason,observation={})=>{p.alive=false;p.body.setEnabled(false);p.koReason=reason;if(reason==='擊出場外'){assert.equal(observation.gateConfirmed,true);assert(Math.abs(observation.exitY)>255.2&&Math.abs(observation.exitX)<50);}const recent=p.lastContact&&r.age-p.lastContact.at<=1.6?p.lastContact:null;const e={kind:'ko',id:p.id,reason,at:r.age,gateConfirmed:observation.gateConfirmed===true,lastContact:recent,...observation};events.push(e);if(r.shortScore)SHORT.observe(r.shortScore,e);},finish:r=>{r.status='results';}});
 try{
  r.fighters=engine.create(r,members);r.shortScore=shortMode?SHORT.create(members.map(m=>m.id)):null;
  const initial=r.fighters.map(p=>({id:p.id,top:p.top,build:p.build,pos:p.body.translation(),vel:p.body.linvel(),launch:p.launch,arcade:!!p.arcadeOpening}));
  for(let i=0;i<150&&r.status==='playing';i++){
   engine.tick(r,1/30);const p=r.fighters[0],pos=p.body.translation();
   if(!entered&&p.railTimer>0&&pos.x>0)entered={at:r.age,x:pos.x,z:pos.z};
   if(!exit)exit=events.find(e=>e.kind==='rail_exit'&&e.id==='P1'&&e.side===1)||null;
   if(exit&&!after)after=events.find(e=>e.kind==='hit'&&e.at>exit.at&&(e.id==='P1'||e.otherId==='P1'))||null;
   if(r.shortScore&&(r.age>=SHORT.SECONDS-1e-7||Object.values(r.shortScore.points).some(x=>x>=SHORT.GOAL)))r.status='results';
  }
  const hits=events.filter(e=>e.kind==='hit');for(const e of hits){assert(e.force>0);assert(e.id!==e.otherId);}
  const gates=events.filter(e=>e.kind==='ko'&&e.gateConfirmed);
  return {initial,raw:r.auditFirst||null,firstHit:hits[0]||null,entered,exit,after:after&&{at:after.at,id:after.id,otherId:after.otherId,force:after.force},hits:hits.length,gates,end:r.age,points:r.shortScore?.points};
 }finally{engine.free(r);Math.random=rand;}
}


(async()=>{try{await init();
 const normalBuild=validBuild({ratchet:'heavy5',bit:'rush',core:'alloy'});
 const results=[];
 for(const top of TOPS){const x=trial('side',true,side,120,top.id,normalBuild);results.push({top:top.id,build:normalBuild,firstRaw:x.raw?.at??null,firstHit:x.firstHit?.at??null,entry:x.entered?.at??null,exit:x.exit?.at??null,firstContactBeforeEntry:!!x.raw&&(!x.entered||x.raw.at<x.entered.at)});}
 console.log('RC1121_ALL_NORMAL_TYPES '+JSON.stringify(results));
 console.log('RC1121_MATRIX_DONE');
}finally{fs.writeFileSync(phys,original);}})().catch(e=>{console.error(e);process.exitCode=1;});
