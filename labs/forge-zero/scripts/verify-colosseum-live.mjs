import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';
import {spawn,execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
const mode=process.env.QA_RENDERER||'2d',webgl=mode==='3d',out=path.resolve('captures-nextgen/colosseum-live',mode),url='http://127.0.0.1:31863',base='57d3e94dc2f869a21e2559cb9a423279538974b8';
const report={version:'11.0-rc1.15',mode,source:'normal game entry, real authoritative room, no synthetic impact',comparison:[],rounds:[],errors:[]};
await fs.mkdir(out,{recursive:true});
const save=()=>fs.writeFile(path.join(out,'results.json'),JSON.stringify(report,null,2)),sleep=ms=>new Promise(r=>setTimeout(r,ms));
const wait=(p,f,arg,timeout=20000)=>p.waitForFunction(f,arg,{timeout,polling:100});
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31863',HOST:'127.0.0.1'},stdio:'inherit'});
let browser,ctx;
const originalFiles={'/':'public/index.html','/index.html':'public/index.html','/client.js':'public/client.js','/arena3d.js':'public/arena3d.js','/combat-readability.js':'public/combat-readability.js','/forge/art.mjs':'labs/forge-zero/src/art.mjs'};
const originals=Object.fromEntries(Object.entries(originalFiles).map(([u,f])=>[u,execFileSync('git',['show',base+':'+f],{encoding:'utf8',maxBuffer:5*1024*1024})]));
async function open(before=false,record=false){
 ctx=await browser.newContext({viewport:{width:1100,height:800},deviceScaleFactor:1,...(record?{recordVideo:{dir:out,size:{width:1100,height:800}}}:{})});
 await ctx.addInitScript(()=>localStorage.setItem('spinbreak-graphics-quality','low'));
 if(before)await ctx.route('**/*',async route=>{const u=new URL(route.request().url()),data=originals[u.pathname];if(u.origin===url&&data!==undefined)await route.fulfill({status:200,contentType:u.pathname==='/'||u.pathname.endsWith('.html')?'text/html; charset=utf-8':'text/javascript; charset=utf-8',body:data});else await route.continue();});
 const p=await ctx.newPage(),events=[],ticks=[],results=[],presented=[],errors=[];
 p.on('pageerror',e=>{if(webgl||!/WebGL|Error creating WebGL context/i.test(e.message))errors.push(e.message);});
 // Observe existing real event dispatch and wire messages without inserting events.
 await p.exposeFunction('qaPresented',m=>presented.push(m));
 await p.addInitScript(()=>window.addEventListener('spinbreak-impact',e=>window.qaPresented({event:e.detail,wall:performance.now(),visible:document.visibilityState,focus:document.hasFocus()})));
 p.on('websocket',ws=>ws.on('framereceived',f=>{try{const m=JSON.parse(String(f.payload));if(m.t==='event')events.push({...m,receivedWall:Date.now()});if(m.t==='result')results.push(m);if(m.t==='tick')ticks.push({time:m.time,round:m.round,seq:m.seq,fighters:m.fighters?.map(({id,x,y,vx,vy,alive,build})=>({id,x,y,vx,vy,alive,build}))});}catch{}}));
 await p.goto(url,{waitUntil:'domcontentloaded'});
 await wait(p,()=>window.SPINBREAK_BOOT?.state.catalog==='ready'&&['ready','failed'].includes(window.SPINBREAK_BOOT?.state.renderer));
 await p.bringToFront();
 const renderer=await p.evaluate(()=>({webgl:!!window.SPIN3D_READY,boot:window.SPINBREAK_BOOT.state.renderer,device:window.SPINBREAK_PERF?.diagnostic?.().device}));assert.equal(renderer.webgl,webgl,'requested rendering path not available');
 await p.selectOption('#graphicsQuality','low');await p.selectOption('#cameraMode','arena');await p.selectOption('#bladeSelect','phoenix');
 await p.locator('#btnCreate').click();await wait(p,()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.code);
 await p.selectOption('#botCount','3');await p.selectOption('#arenaSelect','colosseum');await p.selectOption('#chaosSelect','off');
 await p.selectOption('#ratchetSelect','wide7');await p.selectOption('#bitSelect','taper');await p.selectOption('#coreSelect','alloy');
 await wait(p,()=>{const s=window.SPINBREAK_3D_BRIDGE.getMeta(),b=s.room?.players.find(x=>x.id===s.ownId)?.build;return s.room?.bots===3&&s.room.chaos===false&&b?.ratchet==='wide7'&&b?.bit==='taper'&&b?.core==='alloy';});
 // Normal lobby composition, same camera and viewport. Remove only the
 // waiting overlay for the comparison photo; no stage, camera or FX changes.
 await p.addStyleTag({content:'#centerOverlay{visibility:hidden!important}'});
 if(webgl)await wait(p,()=>window.SPINBREAK_PERF.diagnostic().submitted>=2,undefined,25000);
 await sleep(webgl?1800:500);
 const scene=await p.evaluate(()=>({camera:document.getElementById('cameraMode').value,pose:window.SPINBREAK_CADENCE_CONTROL?.config.camera||null,quality:document.getElementById('graphicsQuality').value,stageRect:{w:document.getElementById('stageFrame').clientWidth,h:document.getElementById('stageFrame').clientHeight},renderer:!!window.SPIN3D_READY}));
 const name=before?'before-rc114.png':'after-rc115.png';
 await p.locator('#stageFrame').screenshot({path:path.join(out,name),timeout:20000});
 report.comparison.push({name,source:before?'RC1.14 original client served from git objects on unchanged simulation':'RC1.15 normal candidate client',renderer,...scene});await save();
 await p.addStyleTag({content:'#centerOverlay{visibility:visible!important}'});
 return {p,events,ticks,results,presented,errors,renderer};
}
function chains(events){
 return events.filter(e=>e.kind==='ko'&&e.gateConfirmed===true&&e.reason==='擊出場外'&&e.lastContact).map(ko=>{
  const c=ko.lastContact,hit=events.find(e=>e.kind==='hit'&&e.impactTier==='heavy'&&e.round===ko.round&&Math.abs(e.at-c.at)<.001&&((e.id===ko.id&&e.otherId===c.otherId)||(e.otherId===ko.id&&e.id===c.otherId))&&Math.hypot(e.x-c.x,e.y-c.y)<.1);
  return {ko,hit:hit||null};
 }).filter(c=>c.hit);
}
try{
 let healthy=false;for(let i=0;i<100;i++){try{const res=await fetch(url+'/health');if(res.ok&&(await res.json()).version===report.version){healthy=true;break}}catch{}await sleep(150)}assert(healthy,'server health');
 browser=await chromium.launch({headless:true,args:webgl?['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader','--disable-background-timer-throttling','--disable-renderer-backgrounding']:['--disable-webgl','--disable-background-timer-throttling','--disable-renderer-backgrounding']});
 const old=await open(true,false);report.beforeErrors=old.errors;await ctx.close();ctx=null;
 const live=await open(false,true),p=live.p,video=p.video();
 await p.locator('#btnStart').click();await wait(p,()=>{const s=window.SPINBREAK_3D_BRIDGE.getMeta();return s.room?.status==='playing'&&s.latest?.fighters?.length===4;},undefined,30000);
 const start=await p.evaluate(()=>{const s=window.SPINBREAK_3D_BRIDGE.getMeta();return {id:s.ownId,code:s.room.code,round:s.room.round,build:s.latest.fighters.find(x=>x.id===s.ownId)?.build,focus:document.hasFocus()};});
 const row={...start,events:[],rendered:[],result:null,chains:[],actions:0};report.rounds.push(row);
 const deadline=Date.now()+115000,seen=new Set();let i=0;
 while(Date.now()<deadline&&!live.results.some(e=>e.round===start.round)){
  const st=await p.evaluate(()=>{const s=window.SPINBREAK_3D_BRIDGE.getMeta();return {own:s.latest?.fighters?.find(x=>x.id===s.ownId),room:s.room?.status,visual:window.SPINBREAK_CUES.diagnostic(),renderer:!!window.SPIN3D_READY,focus:document.hasFocus(),raf:window.SPINBREAK_PERF?.diagnostic?.().rafCount};});
  if(st.renderer!==webgl)throw Error('render path changed during match');
  for(const m of st.visual?.marks||[])if(!seen.has(m.seq)){seen.add(m.seq);row.rendered.push(m);}
  if(st.room==='playing'&&st.own?.alive){if(i%10===0)await p.keyboard.press('Tab');if(st.own.chargeCd<=.08){await p.keyboard.press('Space');row.actions++;}}
  i++;await sleep(webgl?350:140);
 }
 await sleep(webgl?1800:450);
 row.events=live.events.filter(e=>e.round===start.round);row.result=live.results.find(e=>e.round===start.round)||null;
 row.chains=chains(row.events).map(c=>({...c,poses:live.ticks.filter(t=>t.round===start.round&&t.time>=c.hit.at-.09&&t.time<=c.ko.at+.09).map(t=>({time:t.time,victim:t.fighters.find(f=>f.id===c.ko.id)})),presentedHit:live.presented.find(p=>p.event.seq===c.hit.seq)||null,presentedKO:live.presented.find(p=>p.event.seq===c.ko.seq)||null}));
 row.presented=live.presented.filter(x=>x.event.round===start.round);row.heavy=row.events.filter(e=>e.kind==='hit'&&e.impactTier==='heavy').length;row.exits=row.events.filter(e=>e.kind==='ko'&&e.gateConfirmed).length;row.rendered=Array.from(seen);
 row.acceptedCharges=row.events.filter(e=>e.kind==='charge'&&e.id===start.id).length;
 report.pageErrors=live.errors;
 await save();await ctx.close();ctx=null;if(video){await video.saveAs(path.join(out,'actual-normal-match.webm'));const raw=await video.path();if(raw!==path.join(out,'actual-normal-match.webm'))await fs.unlink(raw).catch(()=>{});}
 assert(row.result?.results?.length===4,'complete normal match not observed');
 console.log('COLOSSEUM_LIVE',JSON.stringify({mode,comparison:report.comparison,round:row.round,heavy:row.heavy,confirmedExits:row.exits,chains:row.chains.map(c=>({hit:c.hit.seq,ko:c.ko.seq,poses:c.poses.length,hitPresented:!!c.presentedHit,koPresented:!!c.presentedKO})),acceptedCharges:row.acceptedCharges,result:row.result?.results?.length,errors:live.errors}));
}catch(e){report.errors.push(String(e.stack||e));}
finally{await ctx?.close().catch(()=>{});await browser?.close();server.kill();await save();}
if(report.errors.length){console.error('COLOSSEUM_ERRORS',JSON.stringify(report.errors));process.exitCode=1;}
