import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import vm from 'node:vm';
const require=createRequire(import.meta.url),GATE=require('../../../short-forge-gate.cjs'),PHYSICS=require('../../../physics3d.js'),SHORT=require('../../../short-score.cjs'),{TOPS,PARTS,validBuild,validLaunch}=require('../../../server.js');
const out='captures-nextgen/rc1159',url='http://127.0.0.1:31996',sleep=ms=>new Promise(r=>setTimeout(r,ms));
await fs.mkdir(out,{recursive:true});
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31996',HOST:'127.0.0.1'},stdio:'inherit'});
let browser,ctx;const report={rule:'Three ordinary rounds in one room: off/no J, on/early J, immediate same-top rematch/no J. No rerolls, fixed opponent or position injection.',rounds:[]};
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
 assert(!await p.locator('#forgeGateTrial').isChecked());
 assert(!await p.locator('#reserveHitTrial').isChecked());
 const start=await read(),code=start.room.code,own=start.ownId;
 // Read actual paint diagnostics at normal speed, no inputs from diagnostic state.
 await p.evaluate(()=>{window.__reservePaint=[];function sample(){const d=window.SPINBREAK_SPIN_DIAGNOSTICS;if(d?.renderer==='2d'){const own=window.SPINBREAK_3D_BRIDGE.getMeta().ownId;const actor=d.actors?.find(a=>a.id===own);if(actor)window.__reservePaint.push({round:d.round,time:d.time,metal:!!actor.reserveMetal});}requestAnimationFrame(sample);}requestAnimationFrame(sample);});
 const tapJ=()=>p.keyboard.press('j');
 const cases=[{on:false,press:false},{on:true,press:true},{on:true,press:false}];
 let load=null;
 for(const [index,spec] of cases.entries()){
  if(index<2){await p.locator('#reserveHitTrial').setChecked(spec.on);await wait(on=>!!window.SPINBREAK_3D_BRIDGE.getMeta().room?.reserveHitTrial===on,spec.on);await tap('#dynamicOverlayBtn');}
  await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='playing');const m=await read(),round=m.room.round;assert.equal(m.room.code,code);
  await wait(r=>window.SPINBREAK_3D_BRIDGE.getMeta().latest?.round===r,round);
  const getTicks=()=>wire.filter(e=>e.t==='tick'&&e.round===round),getEvents=()=>wire.filter(e=>e.t==='event'&&e.round===round);
  const first=getTicks()[0],firstLoad=first.fighters.map(p=>({id:p.id,top:p.top,build:p.build,launch:p.launch}));if(!load)load=firstLoad;else assert.deepEqual(firstLoad,load);
  const firstActor=first.fighters.find(p=>p.id===own);assert.equal(firstActor.reserveHitState,spec.on?'ready':undefined);assert(first.shortScore.awards.length===0);
  // Predeclared early press, not a collision-timed input. Keep ordinary inertia.
  if(spec.press){await wait(()=>{const m=window.SPINBREAK_3D_BRIDGE.getMeta();return m.room?.status==='results'||m.latest?.time>=1.4;},null,10000);if((await read()).room.status==='playing'){await tapJ();await sleep(200);await tapJ();}}
  await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='results'||window.SPINBREAK_3D_BRIDGE.getMeta().latest?.fighters?.some(a=>a.reserveHitState==='spent'),null,30000);
  if(spec.press&&(await read()).room.status==='playing'){await tapJ();await sleep(150);await tapJ();}
  await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='results',null,30000);
  await wait(()=>!document.getElementById('centerOverlay').classList.contains('hidden')&&document.getElementById('centerOverlay').classList.contains('short-rematch'),null,12000);
  const frames=getTicks(),events=getEvents(),end=await read(),arms=events.filter(e=>e.kind==='reserve_arm'),hits=events.filter(e=>e.reserveHit),paint=await p.evaluate(r=>window.__reservePaint.filter(x=>x.round===r),round);
  const row={...spec,round,code,firstLoad,frames,events,arms,hits,paint,outcome:end.room.shortScore?.outcome,results:end.room.results};report.rounds.push(row);
  if(!spec.press){assert.equal(arms.length,0);assert.equal(hits.length,0);assert(!paint.some(p=>p.metal));}
  else{
   assert.equal(arms.length,1);assert(hits.length<=1);const arm=arms[0],hit=hits[0];
   if(hit){
    const h=hit.reserveHit,delta=(a,b)=>a.map((x,i)=>x-b[i]),dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0),da=delta(h.afterOwner,h.beforeOwner),db=delta(h.afterVictim,h.beforeVictim);
    const momentum=da.map((x,i)=>x*h.masses[0]+db[i]*h.masses[1]);
    row.receipt={delay:hit.at-arm.at,ownerDelta:dot(da,h.normal),victimDelta:dot(db,h.normal),momentum:Math.hypot(...momentum),beforeFrames:frames.filter(f=>f.time>=arm.at&&f.time<hit.at&&f.fighters.find(p=>p.id===own)?.reserveHitState==='armed').length};
    assert.equal(hit.kind,'hit');assert.equal(h.owner,own);assert.equal(h.armedAt,arm.at);assert(h.approach>=1.5&&h.alignment>=.5&&h.impulse>0&&hit.force>=38);assert(row.receipt.ownerDelta<-1&&row.receipt.victimDelta>1&&row.receipt.momentum<.01);
    assert(!events.some(e=>e.kind!=='hit'&&e.reserveHit));
   }
   assert(arms.every(e=>e.kind==='reserve_arm'));assert(paint.some(p=>p.metal)||!hit,'real armed presentation');
  }
  console.log('RC1159_ROUND '+JSON.stringify({round,on:spec.on,press:spec.press,arms,hits,receipt:row.receipt,outcome:row.outcome,results:row.results,armedPaint:paint.filter(p=>p.metal).length}));
  await p.screenshot({path:out+'/result-'+round+'.png'});
  if(index===0){await tap('#btnAgain');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='lobby');}
  if(index===1){await tap('#dynamicOverlayBtn');await wait(r=>{const m=window.SPINBREAK_3D_BRIDGE.getMeta();return m.room?.round===r+1&&m.room.status==='playing';},round);}
 }
 const row=report.rounds[1],receipt=row.receipt;const gate={threeRounds:report.rounds.length===3,realDelayedHit:!!receipt&&receipt.delay>1.05&&receipt.beforeFrames>0,armOnce:row.arms.length===1,hitOnce:row.hits.length===1,controls:report.rounds.filter(r=>!r.press).every(r=>!r.arms.length&&!r.hits.length),reset:report.rounds[2].frames[0].fighters.find(p=>p.id===own)?.reserveHitState==='ready'};
 report.gate=gate;report.errors=errors;console.log('RC1159_GATE '+JSON.stringify(gate));assert.deepEqual(errors.filter(e=>!/WebGL|Error creating WebGL context/i.test(e)),[]);assert(Object.values(gate).every(Boolean),'Natural delayed contact not demonstrated; no reroll or deploy');console.log('RC1159_TECH_PASS actual single delayed contact and reset; not human gameplay acceptance');
}finally{await fs.writeFile(out+'/results.json',JSON.stringify(report,null,2));await ctx?.close();await browser?.close();server.kill();}
