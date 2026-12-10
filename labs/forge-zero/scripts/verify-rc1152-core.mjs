import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
const out='captures-nextgen/rc1152',url='http://127.0.0.1:31996',sleep=ms=>new Promise(r=>setTimeout(r,ms));
await fs.mkdir(out,{recursive:true});
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31996',HOST:'127.0.0.1'},stdio:'inherit'});
let browser,ctx;const report={rule:'Three predeclared normal-entry rounds: original, immediate inward charge, hold then inward charge. Ordinary input, no seed/reroll or target assist. Technical evidence only.',rounds:[]};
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
 await p.selectOption('#shortOpponent','dual');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.shortOpponent==='dual');assert(!await p.locator('#centerTrial').isChecked());
 assert(!await p.locator('#coreTrial').isChecked());const initial=await read(),code=initial.room.code,own=initial.ownId;
 for(const spec of [{on:false,delay:0},{on:true,delay:0},{on:true,delay:2400}]){
  await p.locator('#coreTrial').setChecked(spec.on);await wait(on=>!!window.SPINBREAK_3D_BRIDGE.getMeta().room?.coreTrial===on,spec.on);
  await tap('#dynamicOverlayBtn');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='playing');
  const meta=await read(),round=meta.room.round;await wait(round=>window.SPINBREAK_3D_BRIDGE.getMeta().latest?.round===round,round);
  assert.equal(meta.room.code,code);assert.equal((await read()).latest.fighters.length,3);
  if(spec.delay){await p.keyboard.down('ArrowDown');await sleep(450);await p.keyboard.press('Space');await p.keyboard.up('ArrowDown');await sleep(4100);}else{await sleep(150);}
  await p.keyboard.down('ArrowUp');await p.keyboard.press('Space');await sleep(550);await p.keyboard.up('ArrowUp');
  await p.screenshot({path:out+'/early-'+round+'.png'});
  await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='results',null,30000);
  await wait(()=>!document.getElementById('centerOverlay').classList.contains('hidden')&&document.querySelectorAll('#centerOverlay .result-row').length===3,null,10000);
  const end=await read(),frames=wire.filter(e=>e.t==='tick'&&e.round===round),events=wire.filter(e=>e.t==='event'&&e.round===round),row={...spec,round,code,time:end.latest?.time,results:end.room.results,frames,events};
  report.rounds.push(row);assert.equal(row.results.length,3);assert(row.time<=20.1);
  const breaks=events.filter(e=>e.kind==='forge_break'),touches=events.filter(e=>e.kind==='forge_touch'),charges=events.filter(e=>e.kind==='charge'&&e.id===own);
  row.breaks=breaks;row.touches=touches;row.charges=charges.map(e=>({at:e.at,requestId:e.spinSmash?.requestId}));
  if(!spec.on){assert(frames.every(f=>!f.forgeCore));assert.equal(breaks.length,0);assert.equal(touches.length,0);}
  else{
   assert(frames.every(f=>f.forgeCore&&!f.centerControl));assert(row.results.every(x=>x.controlTicks===undefined));assert(breaks.length<=1);
   let broken=false;for(const f of frames){if(f.forgeCore.broken)broken=true;else assert(!broken,'core respawn');}
   for(const e of breaks){const b=e.forgeBreak;assert.equal(e.id,own);assert(b.approach>=.85&&b.force>=.2);assert(charges.some(c=>c.at===b.chargeAt&&c.spinSmash?.requestId===b.requestId));assert(e.at-b.chargeAt<=.751);assert(frames.some(f=>f.forgeCore.broken?.at===b.at));assert(b.pushed.every(q=>q.id!==own&&Math.hypot(q.x,q.y)<112&&Math.hypot(...q.dv)>.01&&Math.hypot(...q.dv)<=4.51));}
  }
  console.log('RC1152_ROUND '+JSON.stringify({on:spec.on,delay:spec.delay,round,time:row.time,results:row.results,charges:row.charges,breaks,touches}));
  await p.screenshot({path:out+'/result-'+round+'.png'});
  if(report.rounds.length<3){await tap('#btnAgain');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='lobby');}
 }
 const [,early,held]=report.rounds;
 const miss=held.charges.some(c=>c.at<2&&!held.breaks.some(e=>e.forgeBreak.chargeAt===c.at));
 const gate={earlyBreak:early.breaks.length===1,ordinaryTouch:[early,held].some(r=>r.touches.some(e=>!e.coreTouch.charged)),emptyCharge:miss,heldBreak:held.breaks.some(e=>e.at>=4&&e.forgeBreak.pushed.length>0)};
 report.gate=gate;report.errors=errors;console.log('RC1152_GATE '+JSON.stringify(gate));
 assert.deepEqual(errors.filter(e=>!/WebGL|Error creating WebGL context/i.test(e)),[]);
 assert(Object.values(gate).every(Boolean),'Natural core choice not demonstrated; do not deploy or reroll');console.log('RC1152_TECH_PASS not human play or visual acceptance');
}finally{await fs.writeFile(out+'/results.json',JSON.stringify(report,null,2));await ctx?.close();await browser?.close();server.kill();}
