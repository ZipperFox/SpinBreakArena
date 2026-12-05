import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
const out=path.resolve('captures-nextgen/rotor-batch'),url='http://127.0.0.1:31863';
await fs.mkdir(out,{recursive:true});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const report={version:'11.0-rc1.10',method:'Single actual authoritative four-rotor match; fixed low/arena/colosseum; warm ABBA identical-pose baseline and optimized draws, no recording, no quality change. Separate unpaused live round afterwards.',errors:[]};
const save=()=>fs.writeFile(path.join(out,'results.json'),JSON.stringify(report,null,2));
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31863',HOST:'127.0.0.1'},stdio:'inherit'});
const wait=(p,fn,arg,timeout=20000)=>p.waitForFunction(fn,arg,{timeout,polling:100});
const bounded=(promise,ms,label)=>{let timer;return Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error(label+' exceeded '+ms+'ms')),ms)})]).finally(()=>clearTimeout(timer));};
let browser,ctx;
async function openMatch(ab){
 ctx=await browser.newContext({viewport:{width:1000,height:680},deviceScaleFactor:1});
 await ctx.addInitScript(ab=>{if(ab)window.__SPINBREAK_PERF_TEST={rotorBatchAB:true};localStorage.setItem('spinbreak-graphics-quality','low');},ab);
 const p=await ctx.newPage(),events=[],ticks=[];p.on('pageerror',e=>report.errors.push(e.message));let result;
 p.on('websocket',ws=>ws.on('framereceived',frame=>{try{const m=JSON.parse(String(frame.payload));if(m.t==='event')events.push(m);if(m.t==='tick')ticks.push({seq:m.seq,round:m.round,time:m.time,alive:m.fighters?.filter(x=>x.alive).length});if(m.t==='result')result=m;}catch{}}));
 await p.goto(url,{waitUntil:'commit'});await wait(p,()=>window.SPINBREAK_BOOT?.state.catalog==='ready'&&window.SPINBREAK_BOOT?.state.renderer==='ready');
 await p.bringToFront();await p.selectOption('#graphicsQuality','low');await p.selectOption('#bladeSelect','phoenix');await p.selectOption('#cameraMode','arena');
 await p.locator('#btnCreate').click();await wait(p,()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.code);
 await p.selectOption('#botCount','3');await p.selectOption('#arenaSelect','colosseum');await p.selectOption('#chaosSelect','on');
 await wait(p,()=>{const s=window.SPINBREAK_3D_BRIDGE.getMeta();return s.room?.bots===3&&s.room?.arena==='colosseum';});
 // Arm before clicking start, so the first four-live render is captured.
 if(ab)await p.evaluate(()=>{window.__qaBatchResult=null;const request=window.SPINBREAK_ROTOR_BATCH_AB;if(!request)throw Error('AB hook missing');request.sample().then(x=>window.__qaBatchResult={ok:true,value:x},e=>window.__qaBatchResult={ok:false,error:e.message});});
 await p.locator('#btnStart').click({timeout:20000});
 return {p,events,ticks,result:()=>result};
}
try{
 let healthy=false;for(let i=0;i<100;i++){try{const x=await fetch(url+'/health');if(x.ok&&(await x.json()).version===report.version){healthy=true;break}}catch{}await sleep(150)}assert(healthy,'server health/version');
 browser=await chromium.launch({headless:true,args:['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader','--disable-background-timer-throttling','--disable-renderer-backgrounding']});
 const ab=await openMatch(true),p=ab.p;
 await wait(p,()=>window.__qaBatchResult!==null,undefined,85000);
 const result=await p.evaluate(()=>window.__qaBatchResult);assert(result.ok,result.error);
 const {images,...probe}=result.value;report.probe=probe;
 for(const [mode,data] of Object.entries(images))await fs.writeFile(path.join(out,mode+'.png'),Buffer.from(data.split(',')[1],'base64'));
 const pixels=await p.evaluate(async images=>{async function decode(url){const img=new Image();img.src=url;await img.decode();const c=document.createElement('canvas');c.width=img.width;c.height=img.height;const x=c.getContext('2d');x.drawImage(img,0,0);return {width:c.width,height:c.height,pixels:x.getImageData(0,0,c.width,c.height).data};}const a=await decode(images.baseline),b=await decode(images.optimized);if(a.width!==b.width||a.height!==b.height)throw Error('image dimensions changed');let sum=0,changed=0,max=0,nonblack=0;for(let i=0;i<a.pixels.length;i+=4){let d=0;for(let j=0;j<3;j++){const v=Math.abs(a.pixels[i+j]-b.pixels[i+j]);sum+=v;d=Math.max(d,v);max=Math.max(max,v);}if(d>8)changed++;if(a.pixels[i]+a.pixels[i+1]+a.pixels[i+2]>30)nonblack++;}return {width:a.width,height:a.height,meanRGBError:sum/(a.width*a.height*3),pixelsOver8Fraction:changed/(a.width*a.height),maxRGBError:max,nonblackFraction:nonblack/(a.width*a.height)};},images);
 const baseline=probe.results.filter(x=>x.mode==='baseline'),optimized=probe.results.filter(x=>x.mode==='optimized');
 const avg=(rows,k)=>rows.reduce((n,x)=>n+x[k],0)/rows.length;
 const b=avg(baseline,'endToEndMs'),o=avg(optimized,'endToEndMs'),drift=Math.abs(baseline[0].endToEndMs-baseline[1].endToEndMs)/Math.max(1,b);
 report.comparison={baselineMs:b,optimizedMs:o,baselineSubmitMs:avg(baseline,'submitMs'),optimizedSubmitMs:avg(optimized,'submitMs'),improvementFraction:(b-o)/b,baselineDriftFraction:drift,baselineCalls:avg(baseline,'calls'),optimizedCalls:avg(optimized,'calls'),baselineTriangles:avg(baseline,'triangles'),optimizedTriangles:avg(optimized,'triangles'),pixels,usable:drift<=.25&&probe.snapshot.alive.length===4&&probe.snapshot.quality==='low'&&probe.snapshot.arena==='colosseum',geometryParity:baseline.every(x=>optimized.every(y=>x.triangles===y.triangles)),visualParity:pixels.nonblackFraction>.1&&pixels.meanRGBError<=1&&pixels.pixelsOver8Fraction<=.01};
 await save();console.log('ROTOR_BATCH_AB',JSON.stringify(report.comparison));
 assert(report.comparison.geometryParity,'triangle count changed');assert(report.comparison.visualParity,'same-pose image parity failed');assert(report.comparison.optimizedCalls<report.comparison.baselineCalls,'no draw reduction');
 await ctx.close();ctx=null;
 // One unpaused, ordinary low-quality match (no reversible originals, no test GPU fences).
 const live=await openMatch(false),q=live.p;
 await wait(q,()=>{const d=window.SPINBREAK_RENDER_DIAGNOSTICS;return d?.models===4&&d.activeModels?.length===4&&document.activeElement?.id==='stageFrame'&&document.hasFocus();},undefined,20000);
 const begin=await q.evaluate(()=>({perf:window.SPINBREAK_PERF.snapshot(),state:window.SPINBREAK_3D_BRIDGE.getMeta().latest?.time,alive:window.SPINBREAK_RENDER_DIAGNOSTICS.activeModels,focus:document.hasFocus(),visibility:document.visibilityState}));
 const until=Date.now()+5000;let earlyActions=0;
 while(Date.now()<until){const me=await bounded(q.evaluate(()=>{const s=window.SPINBREAK_3D_BRIDGE.getMeta();return s.latest?.fighters?.find(f=>f.id===s.ownId)}),2500,'live player read');if(me?.alive&&me.chargeCd<.08){await q.keyboard.press('Tab');await q.keyboard.press('Space');earlyActions++;}await sleep(250);}
 const end=await q.evaluate(()=>({perf:window.SPINBREAK_PERF.snapshot(),state:window.SPINBREAK_3D_BRIDGE.getMeta().latest?.time,alive:window.SPINBREAK_RENDER_DIAGNOSTICS.activeModels,focus:document.hasFocus(),visibility:document.visibilityState}));
 const elapsed=(end.perf.foregroundMs-begin.perf.foregroundMs)/1000;
 report.live={begin,end,renderFps:(end.perf.renderCount-begin.perf.renderCount)/elapsed,rafHz:((end.perf.groups.rafInterval?.count||0)-(begin.perf.groups.rafInterval?.count||0))/elapsed,valid:begin.alive.length===4&&end.alive.length===4&&begin.focus&&end.focus&&begin.visibility==='visible'&&end.visibility==='visible'&&begin.perf.visibleChanges===end.perf.visibleChanges&&begin.perf.scene.room==='playing'&&end.perf.scene.room==='playing'&&begin.perf.scene.quality==='low'&&end.perf.scene.quality==='low',earlyActions};await save();console.log('LIVE_CADENCE',JSON.stringify({fps:report.live.renderFps,rafHz:report.live.rafHz,valid:report.live.valid,gpu:end.perf.scene.gpu}));
 const finish=Date.now()+110000;let wave=0;
 while(Date.now()<finish&&!live.result()){
  try{const s=await bounded(q.evaluate(()=>{const s=window.SPINBREAK_3D_BRIDGE.getMeta();return {status:s.room?.status,me:s.latest?.fighters?.find(f=>f.id===s.ownId)}}),2500,'live state');if(s.status==='playing'&&s.me?.alive){if(wave%3===0)await bounded(q.keyboard.press('Tab'),2500,'target');if(s.me.chargeCd<.08)await bounded(q.keyboard.press('Space'),2500,'charge');if(s.me.counterCd<.08)await bounded(q.keyboard.press('k'),2500,'counter');if(s.me.cool<.08)await bounded(q.keyboard.press('j'),2500,'skill');}}catch(e){(report.live.actionErrors??=[]).push(e.message);}wave++;await sleep(500);
 }
 report.live.result=live.result()||null;report.live.events=live.events;report.live.ticks=live.ticks.length;await save();
 assert(report.live.result?.results?.length===4,'ordinary match did not reach four-entry result');
 await wait(q,()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='results'&&!document.querySelector('#centerOverlay').classList.contains('hidden'),undefined,20000);
 report.live.completed=true;try{await q.screenshot({path:path.join(out,'result.png'),timeout:5000});}catch(e){report.live.screenshotError=e.message;}await save();
}catch(e){report.errors.push(String(e.stack||e));}
finally{await browser?.close();server.kill();await save();}
console.log('RC1.10 RENDER RESULT',JSON.stringify({comparison:report.comparison,live:report.live&&{fps:report.live.renderFps,valid:report.live.valid,completed:report.live.completed},errors:report.errors}));if(report.errors.length)process.exitCode=1;