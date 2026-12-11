import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
const out=path.resolve('captures-nextgen/launch-practice'),url='http://127.0.0.1:31863';
await fs.mkdir(out,{recursive:true});
const sleep=ms=>new Promise(r=>setTimeout(r,ms)),report={version:'11.0-rc1.16',practice:[],normal:null,errors:[]};
const save=()=>fs.writeFile(path.join(out,'results.json'),JSON.stringify(report,null,2));
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31863',HOST:'127.0.0.1'},stdio:'inherit'});let browser;
try{
 let healthy=false;for(let i=0;i<100;i++){try{const r=await fetch(url+'/health');if(r.ok&&(await r.json()).version===report.version){healthy=true;break;}}catch{}await sleep(150);}assert(healthy);
 browser=await chromium.launch({headless:true,args:['--disable-webgl']});
 const ctx=await browser.newContext({viewport:{width:1100,height:800},deviceScaleFactor:1});
 const p=await ctx.newPage(),events=[],results=[],ticks=[];
 p.on('pageerror',e=>{if(!/WebGL|Error creating WebGL context/i.test(e.message))report.errors.push(e.message);});
 p.on('websocket',ws=>ws.on('framereceived',f=>{try{const m=JSON.parse(String(f.payload));if(m.t==='event')events.push(m);if(m.t==='result')results.push(m);if(m.t==='tick')ticks.push({round:m.round,time:m.time,practice:m.practice,own:m.fighters.find(x=>!x.id.startsWith('bot'))});}catch{}}));
 const wait=(f,a,t=25000)=>p.waitForFunction(f,a,{timeout:t,polling:50});
 const read=()=>p.evaluate(()=>window.SPINBREAK_3D_BRIDGE.getMeta());
 await p.goto(url,{waitUntil:'domcontentloaded'});await wait(()=>window.SPINBREAK_BOOT?.state.catalog==='ready'&&window.SPINBREAK_BOOT?.state.renderer==='failed');
 await p.bringToFront();await wait(()=>!document.getElementById('practiceCentral').disabled);
 assert(!(await read()).room,'practice must be optional and not auto start');
 await p.locator('#practiceCentral').click();
 await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='playing'&&window.SPINBREAK_3D_BRIDGE.getMeta().latest?.fighters?.length===4);
 const central=await read(),code=central.room.code;
 assert.equal(central.room.practice.mode,'central');assert.equal(central.room.chaos,false);assert.equal(central.launch.lane,0);
 await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='results',undefined,22000);
 let m=await read();report.practice.push({mode:'central',round:m.room.round,launch:m.launch,build:m.build,progress:m.room.practice.progress,events:events.filter(e=>e.round===m.room.round)});
 await p.locator('#practiceSide').click();
 async function sideTrial(){
  await wait(()=>{const s=window.SPINBREAK_3D_BRIDGE.getMeta();return s.room?.status==='playing'&&s.room.practice?.mode==='side'&&s.latest?.practice;});
  const start=await read(),round=start.room.round;assert.equal(start.room.code,code);assert.notEqual(start.launch.lane,0);
  await wait(()=>{const s=window.SPINBREAK_3D_BRIDGE.getMeta();return s.latest?.practice?.progress?.railExit!==null&&s.latest?.practice?.progress?.railExit!==undefined&&s.latest.fighters.find(x=>x.id===s.ownId)?.alive;},undefined,18000);
  // Real keyboard input after observing actual rail release, never synthetic hit.
  await p.keyboard.press('Tab');await sleep(180);await p.keyboard.press('Space');
  await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().latest?.practice?.progress?.complete,undefined,3500);
  const completed=await read();await p.screenshot({path:path.join(out,'side-'+round+'-completed.png')});
  const progress=completed.latest.practice.progress;assert(progress.railEntry!==null&&progress.railExit>=progress.railEntry&&progress.charge.at>=progress.selected.at);
  report.practice.push({mode:'side',round,launch:start.launch,build:start.build,progress,events:events.filter(e=>e.round===round)});await save();return round;
 }
 const first=await sideTrial();await p.locator('#practiceRetry').click();await wait(old=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.round>old,first);const second=await sideTrial();
 assert.equal(second,first+1);assert.deepEqual(report.practice[1].build,report.practice[2].build);
 assert.equal(report.practice[1].progress.railEntry,report.practice[2].progress.railEntry);assert.equal(report.practice[1].progress.railExit,report.practice[2].progress.railExit);
 await p.locator('#practiceExit').click();await wait(()=>{const s=window.SPINBREAK_3D_BRIDGE.getMeta();return s.room?.status==='lobby'&&!s.room.practice&&s.room.bots===3;});
 m=await read();assert.equal(m.room.code,code);assert.equal(m.room.chaos,false);assert.deepEqual(m.build,report.practice[2].build);
 assert(await p.locator('#practicePanel').isHidden());assert(await p.locator('#launchAngle').isEnabled());
 await p.locator('#btnStart').click();await wait(()=>{const s=window.SPINBREAK_3D_BRIDGE.getMeta();return s.room?.status==='playing'&&s.latest?.fighters?.length===4&&!s.room.practice;});
 const normal=await read(),round=normal.room.round;assert(normal.latest.fighters.filter(x=>x.bot).length===3);let actions=0,i=0,deadline=Date.now()+105000;
 while(Date.now()<deadline&&!results.some(r=>r.round===round)){
  const st=await read(),me=st.latest?.fighters?.find(x=>x.id===st.ownId);
  if(st.room?.status==='playing'&&me?.alive){if(i%10===0)await p.keyboard.press('Tab');if(!me.rail&&me.chargeCd<=.08){await p.keyboard.press('Space');actions++;}}
  i++;await sleep(180);
 }
 const result=results.find(r=>r.round===round),ev=events.filter(e=>e.round===round);
 report.normal={round,code,build:normal.build,launch:normal.launch,chaos:normal.room.chaos,actions,acceptedCharges:ev.filter(e=>e.kind==='charge'&&e.id===normal.ownId).length,realHits:ev.filter(e=>e.kind==='hit').length,result:result||null,practice:result?.practice};
 assert.equal(result?.results?.length,4,'full normal match');assert.equal(result.practice,null);
 await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='results');await sleep(1200);await p.screenshot({path:path.join(out,'normal-result.png')});
 await save();console.log('LAUNCH_PRACTICE_LIVE',JSON.stringify({practice:report.practice.map(({mode,round,launch,progress})=>({mode,round,launch,progress})),normal:report.normal}));
}catch(e){report.errors.push(String(e.stack||e));}
finally{await browser?.close();server.kill();await save();}
if(report.errors.length){console.error('LAUNCH_PRACTICE_ERRORS',JSON.stringify(report.errors));process.exitCode=1;}
