import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
const out='captures-nextgen/rc1179',url='http://127.0.0.1:31996',sleep=ms=>new Promise(r=>setTimeout(r,ms));
await fs.mkdir(out,{recursive:true});
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31996',HOST:'127.0.0.1'},stdio:'inherit'});
let browser,ctx;const report={rule:'ordinary real-speed four-way private AI room, no reposition, no timing changes, one near and one far round; no retry for a prettier outcome',rounds:[],errors:[]};
try{
 let healthy=false;for(let i=0;i<120;i++){try{healthy=(await(await fetch(url+'/health')).json()).version==='11.0-rc1.138';if(healthy)break;}catch{}await sleep(100);}assert(healthy);
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--disable-webgl']});
 ctx=await browser.newContext({viewport:{width:1348,height:936},recordVideo:{dir:out,size:{width:1348,height:936}}});
 const p=await ctx.newPage(),wire=[],sent=[];p.on('pageerror',e=>report.errors.push(e.message));p.on('websocket',ws=>{ws.on('framereceived',f=>{try{wire.push(JSON.parse(String(f.payload)));}catch{}});ws.on('framesent',f=>{try{sent.push(JSON.parse(String(f.payload)));}catch{}});});
 const wait=(f,a,t=30000)=>p.waitForFunction(f,a,{timeout:t,polling:50}),tap=id=>p.locator(id).click({timeout:20000}),read=()=>p.evaluate(()=>window.SPINBREAK_3D_BRIDGE.getMeta());
 await p.goto(url);await wait(()=>window.SPINBREAK_BOOT?.state.catalog==='ready'&&!document.getElementById('btnCreate').disabled);
 await wait(()=>!window.SPIN3D_READY&&window.SPINBREAK_BOOT?.state.renderer==='failed',null,90000);
 await tap('#overlayPlay');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.code);
 await p.selectOption('#botCount','3');await p.selectOption('#chaosSelect','off');await p.selectOption('#arenaSelect','colosseum');
 await p.locator('.settings-fold summary').click();await p.locator('#graphicsQuality').selectOption({label:'流暢'});await p.locator('#combatText').uncheck();assert(!await p.locator('#phoenixDashTrial').isChecked());await p.locator('#castSteelTrial').check();await p.locator('#phoenixDashTrial').check();await p.locator('.settings-fold summary').click();
 await p.locator('.workshop-fold summary').click();await p.selectOption('#bladeSelect','phoenix');await p.selectOption('#ratchetSelect','wide7');await p.selectOption('#bitSelect','taper');await p.selectOption('#coreSelect','alloy');await p.locator('.workshop-fold summary').click();
 const initial=await read(),own=initial.ownId,code=initial.room.code;assert.equal(initial.room.bots,3);assert(!initial.room.shortMode);assert.equal(initial.room.chaos,false);await p.selectOption('#cameraMode','arena');
 await p.evaluate(()=>{window.__dashPaint=[];let last=null;function sample(t){const d=window.SPINBREAK_SPIN_DIAGNOSTICS;if(d?.phoenixDash){const m=d.phoenixDash,key=d.round+':'+d.time;if(key!==last){last=key;window.__dashPaint.push({round:d.round,time:d.time,wall:t,...m});}}requestAnimationFrame(sample);}requestAnimationFrame(sample);});
 for(const kind of ['near','far']){
  await tap('#dynamicOverlayBtn');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='playing');const round=(await read()).room.round;
  let press=null;
  // A broad human-scale decision: nearest visible enemy within 1.3–3.5m,
  // or a visibly distant enemy >4.4m. No velocity prediction or aim correction.
  for(let i=0;i<1000;i++){
   const m=await read();if(m.room.status!=='playing')break;const me=m.latest?.fighters?.find(f=>f.id===own),others=m.latest?.fighters?.filter(f=>f.id!==own&&f.alive&&!f.actionBlocked)||[];
   if(!press&&me?.alive&&!me.actionBlocked&&!me.rail&&me.cool<=.08&&me.spin>=12&&others.length===3&&m.latest.time>=.5){
    const list=others.map(f=>({f,distance:Math.hypot(f.x-me.x,f.y-me.y)/40})).sort((a,b)=>a.distance-b.distance),q=kind==='near'?list[0]:list.at(-1);
    if(kind==='near'?q.distance>=1.3&&q.distance<=3.5:q.distance>=4.4){
     // Normal canvas pointer lock and real keyboard action, not a bridge setter.
     const pos=await p.evaluate(({x,y})=>{const d=window.SPINBREAK_SPIN_DIAGNOSTICS,r=document.getElementById('stage').getBoundingClientRect();return {x:r.x+(d.world.width/2+x)*r.width/d.world.width,y:r.y+(d.world.height/2+y)*r.height/d.world.height};},{x:q.f.x,y:q.f.y});
     await p.mouse.click(pos.x,pos.y);const lock=await read();press={at:m.latest.time,distance:q.distance,target:q.f.id,lock:lock.targetId,actor:{x:me.x,y:me.y,posture:me.posture},roster:m.latest.fighters.map(f=>({id:f.id,x:f.x,y:f.y,top:f.top,alive:f.alive}))};
     await p.keyboard.press('j');
     await sleep(200);await p.screenshot({path:out+'/'+kind+'-during.png'});
     await sleep(180);await p.screenshot({path:out+'/'+kind+'-after.png'});
    }
   }
   await sleep(55);
  }
  await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='results',null,110000);
  await wait(()=>!document.getElementById('centerOverlay').classList.contains('hidden'),null,15000);
  const ev=wire.filter(e=>e.t==='event'&&e.round===round),ticks=wire.filter(e=>e.t==='tick'&&e.round===round),dash=ev.find(e=>e.kind==='phoenix_dash'&&e.id===own),end=ev.find(e=>e.kind==='phoenix_dash_end'&&e.id===own&&e.dashId===dash?.dash?.id),paint=(await p.evaluate(()=>window.__dashPaint)).filter(e=>e.round===round);
  const summary={kind,round,press,dash,end,paint,normalHits:ev.filter(e=>e.kind==='hit'&&(e.id===own||e.otherId===own)),result:(await read()).room.results,frames:ticks};
  report.rounds.push(summary);console.log('RC1179_ROUND '+JSON.stringify({...summary,paint:undefined,frames:undefined,normalHits:undefined,paintSummary:{frames:paint.length,trail:paint.some(e=>e.trail),burst:paint.some(e=>e.burst),burstTargets:[...new Set(paint.filter(e=>e.burst).map(e=>e.otherId))]}}));
  if(kind==='near'){await tap('#dynamicOverlayBtn');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='lobby');assert.equal((await read()).room.code,code);}
 }
 const [near,far]=report.rounds;
 report.gate={twoAccepted:report.rounds.every(r=>r.press&&r.dash&&r.end&&r.press.target===r.press.lock&&r.dash.dash.targetId===r.press.target),realMovement:report.rounds.every(r=>r.dash&&r.end&&Math.hypot(r.end.x-r.dash.dash.x,r.end.y-r.dash.dash.y)>=12&&r.paint.some(e=>e.trail)),nearTrueContact:near.end?.reason==='contact'&&!!near.end.contact&&near.paint.some(e=>e.burst&&e.otherId===near.end.otherId),farNoBurst:!!far.end&&far.end.reason!=='contact'&&!far.paint.some(e=>e.burst),noErrors:report.errors.filter(e=>!/WebGL|Error creating WebGL context/i.test(e)).length===0};
 console.log('RC1179_GATE '+JSON.stringify(report.gate));assert(Object.values(report.gate).every(Boolean),JSON.stringify(report.gate));
}finally{await fs.writeFile(out+'/results.json',JSON.stringify(report,null,2));await ctx?.close();await browser?.close();server.kill();}
