import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
const mobile=process.env.QA_MODE==='phone2d',out=path.resolve('captures-nextgen/opening-pace-ui',mobile?'phone2d':'desktop2d'),url='http://127.0.0.1:31868';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));await fs.mkdir(out,{recursive:true});
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31868',HOST:'127.0.0.1'},stdio:'inherit'});
let browser,ctx;const report={rounds:[],errors:[]};
try{
 let healthy=false;for(let i=0;i<150;i++){try{if((await(await fetch(url+'/health')).json()).version==='11.0-rc1.70'){healthy=true;break;}}catch{}await sleep(150);}assert(healthy);
 browser=await chromium.launch({headless:true,args:['--disable-webgl']});
 ctx=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1280,height:800},deviceScaleFactor:1,isMobile:mobile,hasTouch:mobile,recordVideo:{dir:out}});
 await ctx.addInitScript(()=>localStorage.setItem('spinbreak-graphics-quality','low'));
 const p=await ctx.newPage(),events=[],sent=[],results=[],ticks=[];
 p.on('pageerror',e=>{if(!/WebGL|Error creating WebGL context/i.test(e.message))report.errors.push(String(e));});
 p.on('websocket',ws=>{ws.on('framesent',f=>{try{sent.push(JSON.parse(String(f.payload)));}catch{}});ws.on('framereceived',f=>{try{const m=JSON.parse(String(f.payload));if(m.t==='event')events.push(m);if(m.t==='result')results.push(m);if(m.t==='tick')ticks.push(m);}catch{}});});
 const read=()=>p.evaluate(()=>window.SPINBREAK_3D_BRIDGE.getMeta()),wait=(f,a,t=35000)=>p.waitForFunction(f,a,{timeout:t,polling:50}),tap=id=>mobile?p.locator(id).tap({timeout:10000}):p.locator(id).click({timeout:10000});
 await p.goto(url);await wait(()=>window.SPINBREAK_BOOT?.state.catalog==='ready'&&!document.getElementById('btnCreate').disabled);
 await tap('#btnCreate');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.code);
 await p.selectOption('#botCount','1');await p.selectOption('#chaosSelect','off');await p.selectOption('#arenaSelect','vortex');await p.selectOption('#cameraMode','arena');
 await p.locator('.settings-fold summary').click();await p.locator('#combatText').uncheck();await p.locator('.settings-fold summary').click();
 await p.locator('.workshop-fold summary').click();await p.selectOption('#bladeSelect','phoenix');await p.selectOption('#ratchetSelect','wide7');await p.selectOption('#bitSelect','taper');await p.selectOption('#coreSelect','alloy');await p.locator('.workshop-fold summary').click();
 await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.arena==='vortex'&&window.SPINBREAK_3D_BRIDGE.getMeta().room?.chaos===false);
 const first=await read(),code=first.room.code,host=first.ownId,build=first.build;let rival=null,geometry=null;
 for(const mode of ['original','read']){
  await p.selectOption('#openingPace',mode);await wait(m=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.openingPace===m,mode);
  await tap('#duelOpeningChoices button[data-route="gap"]');
  await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.players[0]?.launch?.angle===0);
  await p.screenshot({path:path.join(out,mode+'-lobby.png')});
  await tap('#btnStart');await wait(()=>{const s=window.SPINBREAK_3D_BRIDGE.getMeta();return s.room?.status==='playing'&&s.latest?.fighters?.length===2;});
  if(mobile&&await p.locator('#continuePortrait').isVisible())await tap('#continuePortrait');
  const s=await read(),round=s.room.round,q=s.latest.fighters.find(f=>f.id==='bot0'),load={top:q.top,build:q.build,launch:q.launch};
  assert.equal(s.room.code,code);assert.equal(s.ownId,host);assert.deepEqual(s.build,build);assert.equal(s.room.openingPace,mode);assert.equal(s.combatText,false);assert.equal(s.room.practice,null);
  assert.deepEqual(s.latest.fighters.find(f=>f.id===host).launch,{power:100,angle:0,lane:0});
  assert.equal(await p.locator('#openingPacePanel').isVisible(),false);
  if(rival){assert.deepEqual(load,rival);assert.deepEqual(s.latest.geometry,geometry);}else{rival=load;geometry=s.latest.geometry;}
  assert.equal(mode==='read',ticks.find(t=>t.round===round)?.openingPace!=null);
  const layout=await p.evaluate(()=>{const a=document.getElementById('stageFrame').getBoundingClientRect(),b=document.getElementById('touchController').getBoundingClientRect();return {camera:document.getElementById('cameraMode').value,overlap:Math.max(0,Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top))*Math.max(0,Math.min(a.right,b.right)-Math.max(a.left,b.left)),bottom:b.bottom,height:innerHeight};});
  assert.equal(layout.camera,'arena');if(mobile){assert.equal(layout.overlap,0);assert(layout.bottom<=layout.height+1);}
  await wait(()=>{const s=window.SPINBREAK_3D_BRIDGE.getMeta();const f=s.latest?.fighters?.find(f=>f.id===s.ownId);return f?.alive&&f.chargeAvailable&&s.latest.time>=.25;});
  const offset=sent.length;
  if(mode==='read'){if(mobile){const g=await p.locator('#touchGuard').boundingBox();assert(g);const x=g.x+g.width/2,y=g.y+g.height/2,cdp=await ctx.newCDPSession(p);await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y+24}]});await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await cdp.detach();}else{await p.keyboard.down('ArrowDown');await p.keyboard.press('Space');await p.keyboard.up('ArrowDown');}}
  else{if(mobile)await tap('#touchGuard');else await p.keyboard.press('Space');}
  for(let i=0;i<50&&!events.some(e=>e.round===round&&e.id===host&&e.kind==='charge');i++)await sleep(60);
  const charge=events.find(e=>e.round===round&&e.id===host&&e.kind==='charge');assert(charge,'ordinary UI input not accepted');assert.equal(charge.routeObservation?.mode,mode==='read'?'cut':'direct');assert(sent.slice(offset).some(e=>e.t==='input'&&e.charge));
  await p.screenshot({path:path.join(out,mode+'-battle.png')});
  for(let i=0;i<1100&&!results.some(e=>e.round===round);i++)await sleep(100);
  const result=results.find(e=>e.round===round);assert.equal(result?.results?.length,2);assert.equal(result.practice,null);
  await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='results'&&!document.getElementById('btnAgain').disabled);
  await p.screenshot({path:path.join(out,mode+'-result.png')});
  report.rounds.push({mode,round,code,host,rival,build,layout,charge,result:result.results});console.log('RC168_UI '+JSON.stringify(report.rounds.at(-1)));
  await tap('#btnAgain');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='lobby'&&!document.getElementById('btnStart').disabled);
  assert.equal((await read()).room.code,code);assert(await p.locator('#openingPace').isVisible());
 }
 assert.equal(report.errors.length,0);assert.equal(report.rounds.length,2);assert.equal(report.rounds[1].round,report.rounds[0].round+1);assert.equal(sent.filter(e=>e.t==='create').length,1);assert.equal(sent.filter(e=>e.t==='leave').length,0);
 console.log('RC168_UI_DONE '+JSON.stringify({code,rounds:report.rounds.map(r=>({mode:r.mode,round:r.round,accepted:r.charge.routeObservation.mode,results:r.result.length})),sameRival:true,errors:report.errors}));
}finally{await fs.writeFile(path.join(out,'results.json'),JSON.stringify(report,null,2));await ctx?.close();await browser?.close();server.kill();}
