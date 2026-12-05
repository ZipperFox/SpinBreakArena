import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
const mode=process.env.QA_MODE||'desktop2d',mobile=mode==='phone2d',webgl=mode==='desktop3d',out=path.resolve('captures-nextgen/rematch-ui',mode),url='http://127.0.0.1:31863';
await fs.mkdir(out,{recursive:true});
const report={version:'11.0-rc1.17',mode,practice:null,rounds:[],screens:[],errors:[]},save=()=>fs.writeFile(path.join(out,'results.json'),JSON.stringify(report,null,2)),sleep=ms=>new Promise(r=>setTimeout(r,ms));
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31863',HOST:'127.0.0.1'},stdio:'inherit'});let browser,ctx;
try{
 let healthy=false;for(let i=0;i<100;i++){try{const r=await fetch(url+'/health');if(r.ok&&(await r.json()).version===report.version){healthy=true;break;}}catch{}await sleep(150);}assert(healthy);
 browser=await chromium.launch({headless:true,args:webgl?['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']:['--disable-webgl']});
 ctx=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1280,height:800},deviceScaleFactor:1,isMobile:mobile,hasTouch:mobile,recordVideo:{dir:out}});
 await ctx.addInitScript(()=>localStorage.setItem('spinbreak-graphics-quality','low'));
 const p=await ctx.newPage(),events=[],results=[],ticks=[],sent=[],draws=[];
 p.on('pageerror',e=>{if(webgl||!/WebGL|Error creating WebGL context/i.test(e.message))report.errors.push(e.message);});
 p.on('websocket',ws=>{ws.on('framesent',f=>{try{sent.push(JSON.parse(String(f.payload)))}catch{}});ws.on('framereceived',f=>{try{const m=JSON.parse(String(f.payload));if(m.t==='event')events.push(m);if(m.t==='result')results.push(m);if(m.t==='tick')ticks.push({round:m.round,time:m.time,own:m.fighters.find(x=>!x.id.startsWith('bot')),practice:m.practice});}catch{}});});
 const wait=(f,a,t=25000)=>p.waitForFunction(f,a,{timeout:t,polling:50}),read=()=>p.evaluate(()=>window.SPINBREAK_3D_BRIDGE.getMeta());
 const tap=id=>mobile?p.locator(id).tap({timeout:10000}):p.locator(id).click({timeout:10000});
 async function capture(name){await p.screenshot({path:path.join(out,name+'.png'),timeout:12000});report.screens.push(name);await save();}
 await p.goto(url,{waitUntil:'domcontentloaded'});await wait(()=>window.SPINBREAK_BOOT?.state.catalog==='ready'&&['ready','failed'].includes(window.SPINBREAK_BOOT?.state.renderer));
 await p.bringToFront();report.renderer=await p.evaluate(()=>({webgl:!!window.SPIN3D_READY,boot:window.SPINBREAK_BOOT.state.renderer,device:window.SPINBREAK_PERF?.diagnostic?.().device}));
 assert.equal(report.renderer.webgl,webgl);
 await wait(()=>!document.getElementById('practiceSide').disabled);
 if(webgl)await wait(()=>window.SPINBREAK_PERF.diagnostic().submitted>=2,undefined,30000);
 await capture('01-opening');
 // Capture evidence only after the production layer has actually drawn the event.
 await p.exposeFunction('qaDraw',d=>draws.push(d));
 await p.evaluate(()=>{const layer=window.SPINBREAK_CUES,original=layer.draw.bind(layer),seen=new Set();layer.draw=(state,...args)=>{original(state,...args);const d=layer.diagnostic();for(const e of d?.renderedEvents||[]){if(seen.has(e.seq))continue;seen.add(e.seq);window.qaDraw({round:state.room?.round,time:state.latest?.time,renderer:!!window.SPIN3D_READY,event:e});}};});
 const checkLayout=()=>p.evaluate(()=>{const r=id=>{const a=document.getElementById(id).getBoundingClientRect();return {left:a.left,right:a.right,top:a.top,bottom:a.bottom,width:a.width,height:a.height};};const stage=r('stageFrame'),controls=r('touchController');return {stage,controls,overlap:Math.max(0,Math.min(stage.bottom,controls.bottom)-Math.max(stage.top,controls.top))*Math.max(0,Math.min(stage.right,controls.right)-Math.max(stage.left,controls.left)),viewport:[innerWidth,innerHeight],visible:document.visibilityState,focus:document.hasFocus(),camera:document.getElementById('cameraMode').value};});
 async function portrait(){if(mobile&&await p.locator('#continuePortrait').isVisible())await tap('#continuePortrait');}
 if(!webgl){
  await tap('#practiceSide');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='playing'&&window.SPINBREAK_3D_BRIDGE.getMeta().latest?.practice);
  await portrait();const practice=await read();assert.equal(practice.room.practice.mode,'side');
  await wait(()=>{const s=window.SPINBREAK_3D_BRIDGE.getMeta();return s.latest?.practice?.progress?.railExit!=null;},undefined,18000);
  if(mobile){await tap('#touchTarget');await tap('#touchGuard');}else{await p.keyboard.press('Tab');await p.keyboard.press('Space');}
  await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().latest?.practice?.progress?.complete,undefined,5000);
  const done=await read();report.practice={code:done.room.code,round:done.room.round,progress:done.latest.practice.progress,build:done.build,launch:done.launch};await capture('02-practice');
  await tap('#practiceExit');await wait(()=>{const s=window.SPINBREAK_3D_BRIDGE.getMeta();return s.room?.status==='lobby'&&!s.room.practice&&s.room.bots===3;});
 }else{
  await tap('#btnCreate');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.code);
  await p.selectOption('#botCount','3');await p.selectOption('#chaosSelect','off');
  await p.locator('.workshop-fold summary').click();await p.selectOption('#bladeSelect','phoenix');await p.selectOption('#ratchetSelect','wide7');await p.selectOption('#bitSelect','taper');await p.selectOption('#coreSelect','alloy');await p.locator('.workshop-fold summary').click();
  await wait(()=>{const s=window.SPINBREAK_3D_BRIDGE.getMeta();return s.room?.bots===3&&s.room.chaos===false;});
 }
 const lobby=await read(),code=lobby.room.code,host=lobby.ownId,build=lobby.build,launch=lobby.launch;
 assert.equal(lobby.room.host,host);assert.equal(lobby.room.chaos,false);if(!webgl)assert.deepEqual(launch,{power:100,angle:-40,lane:1});
 for(let i=0;i<(webgl?1:2);i++){
  await tap(i===0?'#btnStart':'#dynamicOverlayBtn');
  await wait(()=>{const s=window.SPINBREAK_3D_BRIDGE.getMeta();return s.room?.status==='playing'&&s.latest?.fighters?.length===4;},undefined,35000);
  await portrait();const start=await read(),round=start.room.round;
  assert.equal(start.room.code,code);assert.equal(start.ownId,host);assert.deepEqual(start.build,build);assert.deepEqual(start.launch,launch);
  const row={round,code,host,build,launch,layout:await checkLayout(),result:null};report.rounds.push(row);if(mobile){assert.equal(row.layout.overlap,0);assert(row.layout.stage.height>130);assert(row.layout.controls.bottom<=row.layout.viewport[1]+1);}
  await capture('03-battle-'+i);
  let actions=0,step=0,deadline=Date.now()+110000;
  while(Date.now()<deadline&&!results.some(e=>e.round===round)){
   const s=await read(),me=s.latest?.fighters?.find(p=>p.id===host);if(s.room?.status==='playing'&&me?.alive){
    if(step%10===0){if(mobile)await tap('#touchTarget').catch(()=>{});else await p.keyboard.press('Tab');}
    if(!me.rail&&me.chargeCd<=.08){if(mobile)await tap('#touchGuard').catch(()=>{});else await p.keyboard.press('Space');actions++;}
   }
   step++;await sleep(webgl?280:150);
  }
  const result=results.find(e=>e.round===round);assert.equal(result?.results?.length,4);assert.equal(result.practice,null);
  await wait(()=>{const s=window.SPINBREAK_3D_BRIDGE.getMeta();return s.room?.status==='results'&&!document.getElementById('centerOverlay').classList.contains('hidden')&&document.getElementById('centerOverlay').classList.contains('match-results');});
  assert(await p.locator('#btnAgain').isEnabled(),'regression: btnAgain disabled after practice exit');
  assert(await p.locator('#dynamicOverlayBtn').isEnabled(),'result action disabled');
  row.result=result;row.actions=actions;row.events=events.filter(e=>e.round===round);row.draws=draws.filter(e=>e.round===round);row.realHits=row.events.filter(e=>e.kind==='hit').length;row.confirmedExits=row.events.filter(e=>e.kind==='ko'&&e.gateConfirmed).length;row.againEnabled=true;await capture('04-result-'+i);
  if(!webgl&&i===0){
   // Test both public affordances in separate browser-size runs. No sleep-based
   // enabling: wait only for the actual authoritative lobby response.
   const before=sent.length;await tap(mobile?'#btnAgain':'#dynamicOverlayBtn');
   await wait(()=>{const s=window.SPINBREAK_3D_BRIDGE.getMeta();return s.room?.status==='lobby'&&!s.room.practice&&!document.getElementById('btnStart').disabled;});
   const again=await read();assert.equal(again.room.code,code);assert.equal(again.room.host,host);assert.deepEqual(again.build,build);assert.deepEqual(again.launch,launch);assert.equal(sent.slice(before).filter(x=>x.t==='again').length,1);assert(!sent.slice(before).some(x=>x.t==='leave'||x.t==='create'));
   row.rematch={code:again.room.code,host:again.room.host,status:again.room.status,build:again.build,launch:again.launch,command:'again'};await capture('05-rematch-lobby');
  }
  await save();
 }
 report.sent=sent.filter(e=>['create','leave','again','start','practice_start','practice_exit'].includes(e.t));report.drawnCategories=[...new Set(draws.map(d=>d.event.kind==='ko'?'gate-ko':d.event.tier))];report.draws=draws;
 if(!webgl){assert.equal(report.rounds[1].round,report.rounds[0].round+1);assert(!report.sent.some(e=>e.t==='leave'||e.t==='create'));}
 console.log('RC117_LIVE',JSON.stringify({mode,renderer:report.renderer,practice:report.practice,rounds:report.rounds.map(({round,code,host,layout,realHits,confirmedExits,draws,againEnabled,rematch,result})=>({round,code,host,layout,realHits,confirmedExits,draws:draws.map(d=>d.event.kind==='ko'?'gate-ko':d.event.tier),againEnabled,rematch,result:result?.results?.length})),drawnCategories:report.drawnCategories,errors:report.errors}));
}catch(e){report.errors.push(String(e.stack||e));}
finally{await ctx?.close().catch(()=>{});await browser?.close();server.kill();await save();}
if(report.errors.length){console.error('RC117_ERRORS',JSON.stringify(report.errors));process.exitCode=1;}