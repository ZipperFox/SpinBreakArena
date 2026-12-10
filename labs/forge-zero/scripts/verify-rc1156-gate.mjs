import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import vm from 'node:vm';
const require=createRequire(import.meta.url),GATE=require('../../../short-forge-gate.cjs'),PHYSICS=require('../../../physics3d.js'),SHORT=require('../../../short-score.cjs'),{TOPS,PARTS,validBuild,validLaunch,ko,finish,publicRoom}=require('../../../server.js');
const out='captures-nextgen/rc1173',url='http://127.0.0.1:31996',sleep=ms=>new Promise(r=>setTimeout(r,ms));
await fs.mkdir(out,{recursive:true});
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31996',HOST:'127.0.0.1'},stdio:'inherit'});
let browser,ctx;const report={rule:'One near/far boundary regression; two ordinary four-way rounds: one visible near opponent or wait for two. No fixed-time trigger or reroll.',rounds:[]};
try{
 let healthy=false;for(let i=0;i<120;i++){try{healthy=(await(await fetch(url+'/health')).json()).version==='11.0-rc1.138';if(healthy)break;}catch{}await sleep(100);}assert(healthy);
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--disable-webgl']});
 ctx=await browser.newContext({viewport:{width:1348,height:936},recordVideo:{dir:out,size:{width:1348,height:936}}});
 const p=await ctx.newPage(),wire=[],sent=[],errors=[];p.on('pageerror',e=>errors.push(e.message));
 p.on('websocket',ws=>{ws.on('framereceived',f=>{try{wire.push(JSON.parse(String(f.payload)));}catch{}});ws.on('framesent',f=>{try{sent.push(JSON.parse(String(f.payload)));}catch{}});});
 const wait=(f,a,t=30000)=>p.waitForFunction(f,a,{timeout:t,polling:50}),tap=id=>p.locator(id).click({timeout:20000}),read=()=>p.evaluate(()=>window.SPINBREAK_3D_BRIDGE.getMeta());
 await p.goto(url);await wait(()=>window.SPINBREAK_BOOT?.state.catalog==='ready'&&!document.getElementById('btnCreate').disabled);
 await wait(()=>!window.SPIN3D_READY&&window.SPINBREAK_BOOT?.state.renderer==='failed',null,90000);
 await tap('#overlayPlay');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.code);
 await p.selectOption('#botCount','3');await p.selectOption('#chaosSelect','off');await p.selectOption('#arenaSelect','colosseum');
 await p.locator('.settings-fold summary').click();await p.locator('#graphicsQuality').selectOption({label:'流暢'});await p.locator('#combatText').uncheck();await p.locator('.settings-fold summary').click();
 await p.locator('.workshop-fold summary').click();await p.selectOption('#bladeSelect','phoenix');await p.selectOption('#ratchetSelect','wide7');await p.selectOption('#bitSelect','taper');await p.selectOption('#coreSelect','alloy');await p.locator('.workshop-fold summary').click();
 // One boundary regression using the actual cast function with simple
 // impulse-integrating bodies. Not evidence of a natural play outcome.
 const Q=require('../../../forge-quake.cjs');
 const mock=(id,x)=>{let v={x:0,y:0,z:0};return {id,top:'phoenix',alive:true,spin:100,spinEnergy:100,railTimer:0,stunUntil:0,skillCount:0,bot:id!=='P',body:{translation:()=>({x,y:.39,z:0}),linvel:()=>({...v}),mass:()=>2,applyImpulse:j=>{v={x:v.x+j.x/2,y:v.y+j.y/2,z:v.z+j.z/2};}}};};
 {const p0=mock('P',0),near=mock('N',Q.RADIUS-.001),far=mock('F',Q.RADIUS+.001),dead=mock('D',1);dead.alive=false;const r={arena:'colosseum',chaos:false,players:[p0],bots:3,forgeQuakeTrial:true,status:'playing',age:0,fighters:[p0,near,far,dead]};const x=Q.cast(r,p0,'boundary');assert(x.accepted&&x.targets.length===1&&x.targets[0].id==='N');assert(Math.abs(x.targets[0].outward-Q.DELTA)<.00001);assert.equal(far.body.linvel().x,0);assert.equal(dead.body.linvel().x,0);assert.equal(p0.body.linvel().x,0);assert.equal(Q.cast(r,p0,'again').accepted,false);const p1=mock('P',0);r.players=[p1];r.fighters=[p1,far,dead];const miss=Q.cast(r,p1,'miss');assert(miss.accepted&&miss.reason==='miss'&&p1.forgeQuakeUsed&&p1.skillCount===1);report.boundary={near:x.targets,far:far.body.linvel(),miss,repeatRejected:true};console.log('RC1173_BOUNDARY '+JSON.stringify(report.boundary));}
 const initial=await read(),code=initial.room.code,own=initial.ownId;assert.equal(initial.room.bots,3);assert(!initial.room.shortMode);assert.equal(initial.room.chaos,false);assert(!await p.locator('#quadTrial').isChecked());assert(!await p.locator('#forgeQuakeTrial').isChecked());
 await p.locator('.settings-fold summary').click();await p.locator('#forgeQuakeTrial').check();await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.forgeQuakeTrial);await p.locator('.settings-fold summary').click();
 await p.evaluate(()=>{window.__quakeFrames=[];window.__quakePictures={};function sample(){const d=window.SPINBREAK_SPIN_DIAGNOSTICS;if(d?.renderer==='2d'&&d.quakePaint){window.__quakeFrames.push({round:d.round,time:d.time,...d.quakePaint});const key=d.round+':'+d.quakePaint.seq;if(!window.__quakePictures[key]){const a=document.getElementById('stage'),b=document.getElementById('combatCues'),c=document.createElement('canvas');c.width=a.width;c.height=a.height;const g=c.getContext('2d');g.drawImage(a,0,0);g.drawImage(b,0,0,c.width,c.height);window.__quakePictures[key]={round:d.round,time:d.time,mark:d.quakePaint,image:c.toDataURL('image/png')};}}requestAnimationFrame(sample);}requestAnimationFrame(sample);});
 for(const mode of ['one','two']){
  await tap('#dynamicOverlayBtn');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='playing');const start=await read(),round=start.room.round;assert.equal(start.room.code,code);assert(start.room.forgeQuakeTrial);
  await wait(r=>{const d=window.SPINBREAK_SPIN_DIAGNOSTICS;return d?.renderer==='2d'&&d.round===r&&d.actors?.length===4&&d.time>=0;},round);
  const first=wire.find(e=>e.t==='tick'&&e.round===round),roster=first.fighters.map(a=>({id:a.id,top:a.top,build:a.build}));assert.equal(roster.find(a=>a.id===own).top,'phoenix');
  let press=null,maxVisibleNear=0;
  // Read current normally presented positions and press once when the
  // specified number is visible within the range, not a fixed game time.
  for(let i=0;i<1200;i++){const m=await p.evaluate(()=>{const b=window.SPINBREAK_3D_BRIDGE,meta=b.getMeta(),v=b.getState(),d=window.SPINBREAK_SPIN_DIAGNOSTICS;return {room:meta.room,ownId:meta.ownId,latest:meta.latest,visual:v.latest,draw:d};});const a=m.visual?.fighters?.find(f=>f.id===own),raw=m.latest?.fighters?.find(f=>f.id===own);
   if(m.room.status!=='playing'||!raw?.alive)break;
   const near=a?m.visual.fighters.filter(b=>b.id!==own&&b.alive&&!b.actionBlocked&&b.spin>=12&&Math.hypot(b.x-a.x,b.y-a.y)/40<=Q.RADIUS).map(b=>({id:b.id,distance:Math.hypot(b.x-a.x,b.y-a.y)/40})):[];maxVisibleNear=Math.max(maxVisibleNear,near.length);
   if(raw.forgeQuakeAvailable&&m.draw?.round===round&&near.length===(mode==='one'?1:2)){press={time:m.visual.time,rawTime:m.latest.time,near};await p.keyboard.press('j');break;}await sleep(65);
  }
  await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='results',null,110000);await wait(()=>!document.getElementById('centerOverlay').classList.contains('hidden'),null,15000);
  const end=await read(),ev=wire.filter(e=>e.t==='event'&&e.round===round),frames=wire.filter(e=>e.t==='tick'&&e.round===round),requests=sent.filter(e=>e.t==='input'&&e.burst===true&&e.round===round&&e.quakeRequestId),acks=wire.filter(e=>e.t==='forge_quake_ack'&&e.round===round),casts=ev.filter(e=>e.kind==='forge_quake'&&e.id===own),cast=casts[0],q=cast?.forgeQuake,paint=await p.evaluate(r=>window.__quakeFrames.filter(f=>f.round===r),round),pic=cast?await p.evaluate(k=>window.__quakePictures[k]||null,round+':'+cast.seq):null;
  assert(casts.length<=1&&requests.length<=1&&acks.length<=1);
  if(cast){assert(acks[0]?.accepted&&requests[0]?.quakeRequestId===q.requestId&&acks[0].requestId===q.requestId&&Math.abs(q.spinBefore-q.spinAfter-Q.COST)<.0001);assert(q.targets.every(t=>t.distance<=Q.RADIUS&&t.outward>0&&t.outward<=Q.DELTA+.001));assert(!cast.scoreAward);assert(paint.every(p=>p.pushed.every(t=>q.targets.some(x=>x.id===t.id))));}
  if(pic){const {image,...rest}=pic;await fs.writeFile(out+'/quake-'+mode+'.png',Buffer.from(image.split(',')[1],'base64'));pic.image=undefined;}
  const displacement=q?q.targets.map(t=>({id:t.id,direction:t.normal,delta:t.delta,outward:t.outward,following:frames.filter(f=>f.time>=cast.at&&f.time<=cast.at+.6).filter((_,i)=>i%3===0).map(f=>{const a=f.fighters.find(a=>a.id===t.id);return {time:f.time,x:a.x,y:a.y,vx:a.vx,vy:a.vy,outwardTravel:((a.x-t.x)*t.normal[0]+(a.y-t.y)*t.normal[1])/40,alive:a.alive};})})):[],summary={mode,code,round,roster,press,maxVisibleNear,requests,acks,cast,painted:paint.length,paintTargets:paint[0]?.pushed||[],picture:pic,displacement,results:end.room.results,reason:!press?'no visible opportunity':!cast?'not accepted':q.targets.length===0?'accepted miss':q.targets.length!==(mode==='one'?1:2)?'different actual target count':'requested target count confirmed'};
  report.rounds.push({...summary,frames,events:ev,paint});console.log('RC1173_ROUND '+JSON.stringify(summary));await p.screenshot({path:out+'/result-'+mode+'.png'});
  if(mode==='one'){await tap('#dynamicOverlayBtn');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='lobby');assert.equal((await read()).room.code,code);}
 }
 const [one,two]=report.rounds,gate={twoRounds:report.rounds.length===2,one:one.cast?.forgeQuake.targets.length===1&&one.paintTargets.length===1,two:two.cast?.forgeQuake.targets.length===2&&two.paintTargets.length===2};report.gate=gate;report.errors=errors;console.log('RC1173_GATE '+JSON.stringify(gate));assert.deepEqual(errors.filter(e=>!/WebGL|Error creating WebGL context/i.test(e)),[]);console.log(Object.values(gate).every(Boolean)?'RC1173_CAPTURE review normal-speed video, human choice unverified':'RC1173_STOP natural choice not demonstrated; no extra round or parameter changes');
}finally{await fs.writeFile(out+'/results.json',JSON.stringify(report,null,2));await ctx?.close();await browser?.close();server.kill();}
