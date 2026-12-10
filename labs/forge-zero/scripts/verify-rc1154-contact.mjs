import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
const out='captures-nextgen/rc1154',url='http://127.0.0.1:31996',sleep=ms=>new Promise(r=>setTimeout(r,ms));
await fs.mkdir(out,{recursive:true});
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31996',HOST:'127.0.0.1'},stdio:'inherit'});
let browser,ctx;const report={rule:'Two normal-entry same-room A/B rounds; same build and opponent, ordinary input, original camera, full real-time video. No seed/retry or physics changes.',rounds:[]};
try{
 let healthy=false;for(let i=0;i<120;i++){try{healthy=(await(await fetch(url+'/health')).json()).version==='11.0-rc1.138';if(healthy)break;}catch{}await sleep(100);}assert(healthy);
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 ctx=await browser.newContext({viewport:{width:1348,height:936},recordVideo:{dir:out,size:{width:1348,height:936}}});
 const p=await ctx.newPage(),wire=[],errors=[];p.on('pageerror',e=>errors.push(e.message));
 p.on('websocket',ws=>ws.on('framereceived',f=>{try{wire.push(JSON.parse(String(f.payload)));}catch{}}));
 const wait=(f,a,t=30000)=>p.waitForFunction(f,a,{timeout:t,polling:50}),tap=id=>p.locator(id).click({timeout:20000}),read=()=>p.evaluate(()=>window.SPINBREAK_3D_BRIDGE.getMeta());
 await p.goto(url);await wait(()=>window.SPINBREAK_BOOT?.state.catalog==='ready'&&!document.getElementById('btnCreate').disabled);
 await wait(()=>window.SPIN3D_READY===true&&window.SPINBREAK_CADENCE_CONTROL?.config?.quality!==undefined,null,90000);
 await tap('#overlayPlay');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.code);
 await p.selectOption('#botCount','1');await p.selectOption('#chaosSelect','off');await p.selectOption('#arenaSelect','colosseum');await p.selectOption('#cameraMode','arena');
 await p.locator('.settings-fold summary').click();await p.locator('#graphicsQuality').selectOption({label:'流暢'});await p.locator('#combatText').uncheck();await p.locator('.settings-fold summary').click();
 await p.locator('.workshop-fold summary').click();await p.selectOption('#bladeSelect','phoenix');await p.selectOption('#ratchetSelect','wide7');await p.selectOption('#bitSelect','taper');await p.selectOption('#coreSelect','alloy');await p.locator('.workshop-fold summary').click();
 await p.locator('#duelExchange').setChecked(false);await p.locator('#launchObserve').setChecked(false);await p.locator('#shortScoreMode').check();await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.shortMode);
 assert.equal(await p.locator('#shortOpponent').inputValue(),'pursuit');assert(!await p.locator('#centerTrial').isVisible());
 assert(!await p.locator('#contactTrial').isChecked());
 await p.evaluate(()=>{window.__contactPaint=[];function watch(){const d=window.SPINBREAK_SPIN_DIAGNOSTICS;if(d?.renderer==='2d'&&d.contactTraces?.length)window.__contactPaint.push({round:d.round,time:d.time,marks:d.contactTraces});requestAnimationFrame(watch);}requestAnimationFrame(watch);});
 const initial=await read(),code=initial.room.code,own=initial.ownId;
 for(const spec of [{on:false,dir:'ArrowRight'},{on:true,dir:'ArrowRight'}]){
  await p.locator('#contactTrial').setChecked(spec.on);
  await tap('#dynamicOverlayBtn');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='playing');
  const meta=await read(),round=meta.room.round;await wait(round=>window.SPINBREAK_3D_BRIDGE.getMeta().latest?.round===round,round);
  assert.equal(meta.room.code,code);assert.equal((await read()).latest.fighters.length,2);
  await p.keyboard.down(spec.dir);await sleep(550);await p.keyboard.up(spec.dir);
  await p.screenshot({path:out+'/early-'+round+'.png'});
  await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='results',null,30000);
  await wait(()=>!document.getElementById('centerOverlay').classList.contains('hidden')&&document.querySelectorAll('#centerOverlay .result-row').length===2,null,10000);
  const end=await read(),frames=wire.filter(e=>e.t==='tick'&&e.round===round),events=wire.filter(e=>e.t==='event'&&e.round===round),row={...spec,round,code,time:end.latest?.time,results:end.room.results,frames,events};
  report.rounds.push(row);assert.equal(row.results.length,2);assert(row.time<=20.1);
  const paint=await p.evaluate(round=>window.__contactPaint.filter(x=>x.round===round),round),hits=events.filter(e=>e.kind==='hit');row.paint=paint;
  const light=hits.filter(e=>e.impactTier==='light'||e.impactTier==='medium'),heavy=hits.filter(e=>e.impactTier==='heavy');
  if(!spec.on)assert.equal(paint.length,0);
  for(const p of paint)for(const m of p.marks){const e=heavy.find(e=>e.seq===m.seq);assert(e&&[e.id,e.otherId].includes(m.id));assert(m.age>=0&&m.age<.28);assert(m.points.every(p=>Math.hypot(p.x,p.y)<210));}
  row.light=light;row.heavy=heavy;console.log('RC1154_ROUND '+JSON.stringify({on:spec.on,round,time:row.time,light:light.map(e=>({seq:e.seq,at:e.at})),heavy:heavy.map(e=>({seq:e.seq,at:e.at})),marks:paint.map(p=>({time:p.time,ids:p.marks.map(m=>m.id),seq:p.marks.map(m=>m.seq)})).slice(0,60),ko:events.filter(e=>e.kind==='ko')}));
  await p.screenshot({path:out+'/result-'+round+'.png'});
  if(report.rounds.length<2){await tap('#btnAgain');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='lobby');}
 }
 const [off,on]=report.rounds;const gate={offLight:off.light.length>0,offHeavy:off.heavy.length>0,onLight:on.light.length>0,onHeavy:on.paint.length>0};
 report.gate=gate;report.errors=errors;console.log('RC1154_GATE '+JSON.stringify(gate));
 assert.deepEqual(errors.filter(e=>!/WebGL|Error creating WebGL context/i.test(e)),[]);
 assert(Object.values(gate).every(Boolean),'Natural light/heavy comparison unavailable; do not deploy or reroll');console.log('RC1154_TECH_PASS not human play or visual acceptance');
}finally{await fs.writeFile(out+'/results.json',JSON.stringify(report,null,2));await ctx?.close();await browser?.close();server.kill();}
