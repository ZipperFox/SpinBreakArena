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
function trial(mode,shortMode,launch,seed=120){
 let n=seed;const rand=Math.random;Math.random=()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296);
 const r={arena:'colosseum',status:'playing',chaos:false,age:0,shortMode,shortOpening:mode,players:[{id:'P1'}],bots:1};
 const members=[{id:'P1',name:'Player',top:'phoenix',build,launch:validLaunch(launch),bot:false},{id:'bot0',name:'Rival',top:TOPS[1].id,build,launch:validLaunch({angle:-16,power:78,lane:-1}),bot:true}];
 const events=[];let seq=0,entered=null,exit=null,after=null;
 const engine=makeEngine(TOPS,PARTS,{event:(r,kind,msg,id,amount,extra={})=>{const e={kind,id,amount,at:r.age,seq:String(++seq),...extra};events.push(e);if(r.shortScore)SHORT.observe(r.shortScore,e);},ko:(r,p,reason,observation={})=>{p.alive=false;p.body.setEnabled(false);p.koReason=reason;if(reason==='擊出場外'){assert.equal(observation.gateConfirmed,true);assert(Math.abs(observation.exitY)>255.2&&Math.abs(observation.exitX)<50);}const recent=p.lastContact&&r.age-p.lastContact.at<=1.6?p.lastContact:null;const e={kind:'ko',id:p.id,reason,at:r.age,gateConfirmed:observation.gateConfirmed===true,lastContact:recent,...observation};events.push(e);if(r.shortScore)SHORT.observe(r.shortScore,e);},finish:r=>{r.status='results';}});
 try{
  r.fighters=engine.create(r,members);r.shortScore=shortMode?SHORT.create(members.map(m=>m.id)):null;
  const initial=r.fighters.map(p=>({id:p.id,top:p.top,build:p.build,pos:p.body.translation(),vel:p.body.linvel(),launch:p.launch,arcade:!!p.arcadeOpening}));
  for(let i=0;i<180&&r.status==='playing';i++){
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

async function normal(){
 const port=31992,url='http://127.0.0.1:'+port;
 // Same fixed seed as previous fixture; do not reroll the normal rival.
 const preload='rc1121-seed.cjs';fs.writeFileSync(preload,"let n=120;Math.random=()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296);");
 const server=spawn(process.execPath,['--require','./'+preload,'server.js'],{env:{...process.env,PORT:String(port),HOST:'127.0.0.1'},stdio:['ignore','pipe','inherit']});
 let output='',ws;server.stdout.on('data',d=>{output+=d;process.stdout.write(d);});
 try{
  let ok=false;for(let i=0;i<100;i++){try{ok=(await(await fetch(url+'/health')).json()).version==='11.0-rc1.120';if(ok)break;}catch{}await sleep(100);}assert(ok);
  const wire=[],sent=[];ws=new WebSocket(url.replace('http','ws')+'/ws');ws.addEventListener('message',e=>wire.push(JSON.parse(e.data)));
  async function wait(f){for(let i=0;i<500;i++){const x=f();if(x)return x;await sleep(20);}throw Error('protocol timeout');}
  const send=m=>{sent.push(m);ws.send(JSON.stringify(m));},room=()=>wire.filter(m=>m.room).at(-1)?.room;
  await wait(()=>wire.find(m=>m.t==='hello'));
  send({t:'create',name:'EntryAudit',top:'phoenix',build:{ratchet:'wide7',bit:'taper',core:'alloy',paint:null},launch:{power:85,angle:0,lane:0}});
  await wait(()=>room()?.status==='lobby');
  send({t:'chaos',enabled:false});await wait(()=>room()?.chaos===false);
  send({t:'short_score',enabled:true});await wait(()=>room()?.shortMode&&room()?.shortOpening==='direct');
  send({t:'short_opening',mode:'side'});await wait(()=>room()?.shortOpening==='side');
  send({t:'start'});await wait(()=>room()?.status==='playing');
  const initial=await wait(()=>wire.find(m=>m.t==='tick'&&m.round===1));
  assert.equal(initial.time,0);
  await wait(()=>wire.find(m=>m.t==='tick'&&m.time>=5.99)||wire.find(m=>m.t==='result'));
  const events=wire.filter(m=>m.t==='event'&&m.round===1),ticks=wire.filter(m=>m.t==='tick'&&m.round===1),human=initial.fighters.find(f=>!f.bot);
  assert.deepEqual(human.launch,{angle:-30,power:100,lane:1});assert.equal(human.top,'phoenix');assert.equal(human.build.ratchet,'wide7');assert.equal(human.build.bit,'taper');assert.equal(human.build.core,'alloy');
  const toActor=f=>({id:f.id,top:f.top,build:{...f.build,core:f.build?.core||'alloy'},launch:f.launch,pos:[f.x/40,f.y/40],vel:[f.vx/40,f.vy/40],arcadeOpening:f.arcadeOpening||null,mass:f.mass});
  const raw=output.split('\n').filter(s=>s.startsWith('RC1121_RAW ')).map(s=>JSON.parse(s.slice(11))).find(r=>r.room===room().code)||null;
  const rail=events.filter(e=>e.kind==='rail'&&e.id===human.id&&Math.abs(e.x)>200&&Math.abs(e.y)<70&&e.msg.includes('極限'));
  const result={sent,room:{shortMode:room().shortMode,shortOpening:room().shortOpening,chaos:room().chaos},initial:initial.fighters.map(toActor),raw,firstHit:events.find(e=>e.kind==='hit')||null,rail,exit:events.filter(e=>e.kind==='rail_exit'&&e.id===human.id),samples:ticks.filter((t,i)=>i%30===0).map(t=>({time:t.time,fighters:t.fighters.map(f=>({id:f.id,x:f.x,y:f.y,rail:f.rail,posture:f.posture,chargeBlock:f.chargeBlock}))})),inputCount:sent.filter(m=>['input','light_control'].includes(m.t)).length};
  console.log('RC1121_NORMAL '+JSON.stringify(result));assert.equal(result.inputCount,0);
 }finally{ws?.close();server.kill();fs.unlinkSync(preload);}
}
(async()=>{try{await init();console.log('RC1121_FIXTURE '+JSON.stringify(trial('side',true,side)));await normal();console.log('RC1121_AUDIT_DONE');}finally{fs.writeFileSync(phys,original);}})().catch(e=>{console.error(e);process.exitCode=1;});
