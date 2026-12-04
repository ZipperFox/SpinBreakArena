import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
const out=path.resolve('captures-nextgen/gate-opportunity'),url='http://127.0.0.1:31863';
await fs.mkdir(out,{recursive:true});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const report={version:'11.0-rc1.14',rounds:[],practice:[],errors:[]};
const save=()=>fs.writeFile(path.join(out,'results.json'),JSON.stringify(report,null,2));
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31863',HOST:'127.0.0.1'},stdio:'inherit'});
const wait=(p,fn,arg,timeout=20000)=>p.waitForFunction(fn,arg,{timeout,polling:100});
let browser;
try{
 let healthy=false;for(let i=0;i<100;i++){try{const x=await fetch(url+'/health');if(x.ok&&(await x.json()).version===report.version){healthy=true;break}}catch{}await sleep(150)}assert(healthy,'server health/version');
 // Browser test only: deliberately exercise the existing fallback, not a 3D pass.
 browser=await chromium.launch({headless:true,args:['--disable-webgl','--disable-background-timer-throttling','--disable-renderer-backgrounding']});
 const ctx=await browser.newContext({viewport:{width:1100,height:800},deviceScaleFactor:1});
 const fixture=await ctx.newPage();
 await fixture.setContent('<body style="margin:0;background:#111923;color:white;font:16px system-ui"><div>固定繪製情境（非實戰）</div><canvas id="fixture" width="600" height="530"></canvas></body>');
 await fixture.addScriptTag({path:path.resolve('public/combat-readability.js')});
 const practice=await fixture.evaluate(()=>{
  const canvas=document.getElementById('fixture'),ctx=canvas.getContext('2d'),layer=window.SPINBREAK_COMBAT_READABILITY.create();
  const room={arena:'colosseum',status:'playing',code:'FIXTURE',round:2},base={alive:true,spin:90,chargeCd:0,vx:0,vy:0};
  const me={...base,id:'bot1',name:'閃電機神',x:30,y:75},q={...base,id:'bot0',name:'烈焰機神',x:50,y:165,vx:-40};
  const proj=p=>({x:300+p.x*.85,y:265+p.y*.85});
  const state={room,ownId:me.id,targetId:q.id,latest:{time:1,radius:230,fighters:[me,q],geometry:{pillars:[{x:0,y:128,r:16.8},{x:0,y:-128,r:16.8}]}}};
  function paint(title,now){ctx.fillStyle='#182532';ctx.fillRect(0,0,600,530);ctx.strokeStyle='#8ca8b4';ctx.lineWidth=4;ctx.beginPath();ctx.arc(300,265,230*.85,0,Math.PI*2);ctx.stroke();for(const y of [-255,255]){const p=proj({x:0,y});ctx.fillStyle='#a54539';ctx.fillRect(p.x-30,p.y-4,60,8);}for(const p of state.latest.geometry.pillars){const v=proj(p);ctx.fillStyle='#d9a666';ctx.beginPath();ctx.arc(v.x,v.y,p.r*.85,0,Math.PI*2);ctx.fill();}for(const p of state.latest.fighters){const v=proj(p);ctx.fillStyle=p.id===me.id?'#b87e46':'#467fa3';ctx.beginPath();ctx.arc(v.x,v.y,15,0,Math.PI*2);ctx.fill();}ctx.font='16px system-ui';ctx.fillStyle='white';ctx.fillText(title,12,22);const diag=layer.paint(ctx,600,530,proj,state,now);return {diag,image:canvas.toDataURL()};}
  const early=paint('準備：固定幾何情境',0);me.x=60;state.latest.time=1.1;const gold=paint('對齊：固定幾何情境',100);me.x=10;state.latest.time=1.2;const blocked=paint('角度失效：立即清除',200);
  // Recorded server event, RC1.13 run 47272252136, round 2, seq 47755c.
  const replay={t:'event',kind:'ko',msg:'烈焰機神 出界！',id:'bot0',amount:0,x:25.65934181213379,y:-256.3293266296387,reason:'擊出場外',gateConfirmed:true,lastContact:{otherId:'bot1',at:13.999999999999961,x:-135.63552856445312,y:-103.50207805633545,amount:360,age:.433},round:2,at:14.4333,seq:'47755c'};
  state.room.status='results';state.latest.time=14.4333;q.x=replay.x;q.y=replay.y;q.alive=false;me.x=-135;me.y=-103;
  layer.event(replay,state,300);const exit=paint('真實伺服器出界事件回放（非實戰）',350);
  return {early,gold,blocked,exit};
 });
 for(const [name,value] of Object.entries(practice)){await fs.writeFile(path.join(out,'fixture-'+name+'.png'),Buffer.from(value.image.split(',')[1],'base64'));report.practice.push({name,diag:value.diag});}
 assert.equal(practice.early.diag.focusCue?.kind,'prepare');assert.equal(practice.gold.diag.focusCue?.kind,'gate');assert.equal(practice.blocked.diag.focusCue,null);assert(practice.exit.diag.marks.some(m=>m.kind==='ko'&&m.confirmed&&m.seq==='47755c'));
 await fixture.close();await save();

 const p=await ctx.newPage(),events=[],results=[],ticks=[];
 p.on('pageerror',e=>{if(!/WebGL|Error creating WebGL context/i.test(e.message))report.errors.push(e.message);});
 p.on('websocket',ws=>ws.on('framereceived',frame=>{try{const m=JSON.parse(String(frame.payload));if(m.t==='event')events.push(m);if(m.t==='result')results.push(m);if(m.t==='tick')ticks.push(m);}catch{}}));
 await p.goto(url,{waitUntil:'domcontentloaded'});await wait(p,()=>window.SPINBREAK_BOOT?.state.catalog==='ready'&&window.SPINBREAK_BOOT?.state.renderer==='failed'&&window.SPINBREAK_CUES);
 await p.bringToFront();await p.selectOption('#bladeSelect','phoenix');await p.selectOption('#graphicsQuality','low');
 await p.locator('#btnCreate').click();await wait(p,()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.code);
 await p.selectOption('#botCount','3');await p.selectOption('#arenaSelect','colosseum');await p.selectOption('#chaosSelect','off');await p.selectOption('#ratchetSelect','wide7');await p.selectOption('#bitSelect','taper');
 for(let i=0;i<2;i++){
  const core='alloy';await p.selectOption('#coreSelect',core);
  await wait(p,core=>{const s=window.SPINBREAK_3D_BRIDGE.getMeta();return s.room?.status==='lobby'&&s.room.bots===3&&s.room.chaos===false&&s.room.arena==='colosseum'&&s.room.players.find(x=>x.id===s.ownId)?.build?.core===core&&s.room.players.find(x=>x.id===s.ownId)?.build?.ratchet==='wide7'&&s.room.players.find(x=>x.id===s.ownId)?.build?.bit==='taper';},core);
  const prior=await p.evaluate(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room.round);
  await p.locator('#btnStart').click();await wait(p,round=>{const s=window.SPINBREAK_3D_BRIDGE.getMeta();return s.room?.status==='playing'&&s.room.round===round&&s.latest?.fighters?.length===4;},prior+1);
  const start=await p.evaluate(()=>{const s=window.SPINBREAK_3D_BRIDGE.getMeta();return {id:s.ownId,room:s.room.code,round:s.room.round,core:s.latest.fighters.find(f=>f.id===s.ownId)?.build?.core,build:s.latest.fighters.find(f=>f.id===s.ownId)?.build,chaos:s.room.chaos,render3D:!!window.SPIN3D_READY,focus:document.hasFocus()};});
  assert.equal(start.core,core);assert.equal(start.render3D,false);
  const row={...start,policy:i===0?'gold-only':'cooldown-ready',actions:0,hints:{},observedMarks:[],samples:0};report.rounds.push(row);
  const marks=new Set(),deadline=Date.now()+105000;let step=0;
  while(Date.now()<deadline&&!results.some(x=>x.round===start.round)){
   const s=await p.evaluate(()=>{const s=window.SPINBREAK_3D_BRIDGE.getMeta();return {me:s.latest?.fighters?.find(f=>f.id===s.ownId),diag:window.SPINBREAK_CUES.diagnostic(),status:s.room?.status,focus:document.hasFocus()};});
   if(s.diag?.hint)row.hints[s.diag.hint]=(row.hints[s.diag.hint]||0)+1;
   for(const m of s.diag?.marks||[])marks.add(JSON.stringify(m));
   row.samples++;
   if(s.status==='playing'&&s.me?.alive){
    if(step%10===0)await p.keyboard.press('Tab');
    if(s.me.chargeCd<=.08&&(i===1||s.diag?.focusCue?.kind==='gate')){await p.keyboard.press('Space');row.actions++;}
    // Same controls and parts; only charge timing policy differs.
   }
   if(!row.capture&&s.diag?.drawn>1){row.capture=true;await p.screenshot({path:path.join(out,'round-'+(i+1)+'-cues.png'),timeout:4000}).catch(()=>{});}
   step++;await sleep(180);
  }
  row.opportunityWindows=await p.evaluate(()=>window.SPINBREAK_CUES.windowReport());row.opportunitySummary=Object.fromEntries(['prepare','gate'].map(kind=>{const w=row.opportunityWindows.windows.filter(x=>x.kind===kind);return [kind,{count:w.length,atLeast250ms:w.filter(x=>x.durationMs>=250).length,longestMs:Math.round(Math.max(0,...w.map(x=>x.durationMs))),totalMs:Math.round(w.reduce((n,x)=>n+x.durationMs,0)),durationMs:w.map(x=>Math.round(x.durationMs))}]}));row.observedMarks=[...marks].map(JSON.parse);row.events=events.filter(e=>e.round===start.round);row.result=results.find(e=>e.round===start.round)||null;
  row.acceptedCharges=row.events.filter(e=>e.kind==='charge'&&e.id===start.id).length;row.contacts=row.events.filter(e=>e.kind==='hit').map(e=>({id:e.id,otherId:e.otherId,tier:e.impactTier,at:e.at,seq:e.seq}));row.exits=row.events.filter(e=>e.kind==='ko'&&e.reason==='擊出場外');
  assert.equal(row.result?.results?.length,4,'complete four-entry result');
  await wait(p,()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='results'&&!document.getElementById('centerOverlay').classList.contains('hidden'));
  await p.screenshot({path:path.join(out,'round-'+(i+1)+'-result.png'),timeout:4000}).catch(()=>{});
  await save();
  if(i===0){await p.locator('#btnAgain').click();await wait(p,()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='lobby');await wait(p,()=>window.SPINBREAK_CUES.diagnostic()?.marks?.length===0);}
 }
 assert.equal(report.rounds[0].room,report.rounds[1].room);assert.equal(report.rounds[1].round,report.rounds[0].round+1);
 console.log('COMBAT_READABILITY_LIVE',JSON.stringify(report.rounds.map(r=>({round:r.round,core:r.core,policy:r.policy,actions:r.actions,acceptedCharges:r.acceptedCharges,hints:r.hints,windows:r.opportunitySummary,overflow:r.opportunityWindows.overflow,contacts:r.contacts.length,exits:r.exits.length,confirmedExits:r.exits.filter(e=>e.gateConfirmed).length,result:r.result?.results?.length}))));
}catch(e){report.errors.push(String(e.stack||e));}
finally{await browser?.close();server.kill();await save();}
if(report.errors.length){console.error('COMBAT_READABILITY_ERRORS',JSON.stringify(report.errors));process.exitCode=1;}