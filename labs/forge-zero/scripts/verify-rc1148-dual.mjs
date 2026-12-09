import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
const out='captures-nextgen/rc1148',url='http://127.0.0.1:31996',sleep=ms=>new Promise(r=>setTimeout(r,ms));
await fs.mkdir(out,{recursive:true});
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31996',HOST:'127.0.0.1'},stdio:'inherit'});
let browser,ctx;const report={purpose:'Normal-entry three-round technical flow only; fixed ordinary inputs, not subjective gameplay acceptance',rounds:[]};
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
 await p.locator('#duelExchange').setChecked(false);await p.locator('#launchObserve').setChecked(false);await p.locator('#shortScoreMode').check();await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.shortMode);assert.equal(await p.locator('#shortOpponent').inputValue(),'pursuit');
 const initial=await read(),code=initial.room.code,own=initial.ownId;
 for(const mode of ['sentinel','dual','dual']){
  await p.selectOption('#shortOpponent',mode);await wait(mode=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.shortOpponent===mode,mode);
  await tap('#dynamicOverlayBtn');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='playing');
  const meta=await read(),round=meta.room.round;
  await wait(round=>window.SPINBREAK_3D_BRIDGE.getMeta().latest?.round===round,round);
  const first=await read(),fighters=first.latest.fighters;assert.equal(meta.room.code,code);assert.equal(fighters.length,mode==='dual'?3:2);assert.equal(fighters.find(f=>f.id===own).top,'phoenix');
  const bots=fighters.filter(f=>f.bot);assert(bots.some(f=>f.name==='堡壘機神'&&f.sentinelAI));
  if(mode==='dual'){assert(bots.some(f=>f.name==='烈焰機神'&&!f.sentinelAI));assert.notEqual(bots[0].top,bots[1].top);assert.notEqual(bots[0].build.paint,bots[1].build.paint);}
  const row={mode,round,code,actors:fighters.map(f=>({id:f.id,name:f.name,top:f.top,paint:f.build?.paint,patrol:!!f.sentinelAI})),events:[]};report.rounds.push(row);
  await p.keyboard.down('ArrowRight');await sleep(550);await p.keyboard.up('ArrowRight');
  await p.keyboard.press('j');await sleep(600);
  await p.screenshot({path:out+'/round-'+round+'.png'});
  await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='results',null,30000);
  await wait(()=>!document.getElementById('centerOverlay').classList.contains('hidden')&&document.querySelectorAll('#centerOverlay .result-row').length>0,null,10000);
  const end=await read();row.results=end.room.results;row.time=end.latest?.time;
  row.events=wire.filter(m=>m.t==='event'&&m.round===round&&['skill','hit','ko'].includes(m.kind));console.log('RC1148_ROUND '+JSON.stringify({mode,round,time:row.time,actors:row.actors,results:row.results,playerSkill:row.events.filter(e=>e.kind==='skill'&&e.id===own),playerHits:row.events.filter(e=>e.kind==='hit'&&(e.id===own||e.otherId===own)).length,aiHits:row.events.filter(e=>e.kind==='hit'&&e.id!==own&&e.otherId!==own).length}));
  assert.equal(row.results.length,mode==='dual'?3:2);assert(row.time<=20.1);
  if(mode==='dual'){assert.equal(end.room.shortScore,null);assert.deepEqual(row.results.map(x=>x.rank),[1,2,3]);}
  await p.screenshot({path:out+'/result-'+round+'.png'});
  if(report.rounds.length<3){await tap('#btnAgain');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='lobby');}
 }
 assert.equal(report.rounds.length,3);report.errors=errors;assert.deepEqual(errors.filter(e=>!/WebGL|Error creating WebGL context/i.test(e)),[]);console.log('RC1148_FLOW_PASS');
}finally{await fs.writeFile(out+'/results.json',JSON.stringify(report,null,2));await ctx?.close();await browser?.close();server.kill();}
