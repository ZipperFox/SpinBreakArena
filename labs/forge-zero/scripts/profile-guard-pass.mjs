import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
const out=path.resolve('captures-nextgen/guard-pass'),url='http://127.0.0.1:31863';
await fs.mkdir(out,{recursive:true});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const report={version:'11.0-rc1.12',method:'Three ABBA cycles comparing only guard forceSinglePass in the same four-live low/arena/colosseum pose. Real UI cadence comparison in the same foreground lobby; no recording or multiplayer long test.',errors:[]};
const save=()=>fs.writeFile(path.join(out,'results.json'),JSON.stringify(report,null,2));
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31863',HOST:'127.0.0.1'},stdio:'inherit'});
const wait=(p,fn,arg,timeout=20000)=>p.waitForFunction(fn,arg,{timeout,polling:100});
const bounded=(promise,ms,label)=>{let timer;return Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error(label+' exceeded '+ms+'ms')),ms)})]).finally(()=>clearTimeout(timer));};
let browser,ctx;
async function openMatch(ab){
 ctx=await browser.newContext({viewport:{width:1000,height:680},deviceScaleFactor:1});
 await ctx.addInitScript(ab=>{if(ab)window.__SPINBREAK_PERF_TEST={guardAB:true};localStorage.setItem('spinbreak-graphics-quality','low');},ab);
 const p=await ctx.newPage(),events=[],ticks=[];p.on('pageerror',e=>report.errors.push(e.message));let result;
 p.on('websocket',ws=>ws.on('framereceived',frame=>{try{const m=JSON.parse(String(frame.payload));if(m.t==='event')events.push(m);if(m.t==='tick')ticks.push({seq:m.seq,round:m.round,time:m.time,alive:m.fighters?.filter(x=>x.alive).length});if(m.t==='result')result=m;}catch{}}));
 await p.goto(url,{waitUntil:'commit'});await wait(p,()=>window.SPINBREAK_BOOT?.state.catalog==='ready'&&window.SPINBREAK_BOOT?.state.renderer==='ready');
 await p.bringToFront();await p.selectOption('#graphicsQuality','low');await p.selectOption('#bladeSelect','phoenix');await p.selectOption('#cameraMode','arena');
 await p.locator('#btnCreate').click();await wait(p,()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.code);
 await p.selectOption('#botCount','3');await p.selectOption('#arenaSelect','colosseum');await p.selectOption('#chaosSelect','on');
 await wait(p,()=>{const s=window.SPINBREAK_3D_BRIDGE.getMeta();return s.room?.bots===3&&s.room?.arena==='colosseum';});
 // Arm before clicking start, so the first four-live render is captured.
 if(ab)await p.evaluate(()=>{window.__qaGuardResult=null;const request=window.SPINBREAK_GUARD_AB;if(!request)throw Error('AB hook missing');request.sample().then(x=>window.__qaGuardResult={ok:true,value:x},e=>window.__qaGuardResult={ok:false,error:e.message});});
 await p.locator('#btnStart').click({timeout:20000});
 return {p,events,ticks,result:()=>result};
}
try{
 let healthy=false;for(let i=0;i<100;i++){try{const x=await fetch(url+'/health');if(x.ok&&(await x.json()).version===report.version){healthy=true;break}}catch{}await sleep(150)}assert(healthy,'server health/version');
 browser=await chromium.launch({headless:true,args:['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader','--disable-background-timer-throttling','--disable-renderer-backgrounding']});
 const ab=await openMatch(true),p=ab.p;
 await wait(p,()=>window.__qaGuardResult!==null,undefined,85000);
 const result=await p.evaluate(()=>window.__qaGuardResult);assert(result.ok,result.error);
 const {images,...probe}=result.value;report.probe=probe;
 for(const [mode,data] of Object.entries(images))await fs.writeFile(path.join(out,mode+'.png'),Buffer.from(data.split(',')[1],'base64'));
 const pixels=await p.evaluate(async images=>{async function decode(url){const img=new Image();img.src=url;await img.decode();const c=document.createElement('canvas');c.width=img.width;c.height=img.height;const x=c.getContext('2d');x.drawImage(img,0,0);return {width:c.width,height:c.height,pixels:x.getImageData(0,0,c.width,c.height).data};}const a=await decode(images.baseline),b=await decode(images['single-pass']);if(a.width!==b.width||a.height!==b.height)throw Error('image dimensions changed');let sum=0,changed=0,max=0,nonblack=0;for(let i=0;i<a.pixels.length;i+=4){let d=0;for(let j=0;j<3;j++){const v=Math.abs(a.pixels[i+j]-b.pixels[i+j]);sum+=v;d=Math.max(d,v);max=Math.max(max,v);}if(d>8)changed++;if(a.pixels[i]+a.pixels[i+1]+a.pixels[i+2]>30)nonblack++;}return {width:a.width,height:a.height,meanRGBError:sum/(a.width*a.height*3),pixelsOver8Fraction:changed/(a.width*a.height),maxRGBError:max,nonblackFraction:nonblack/(a.width*a.height)};},images);
 const byMode=m=>probe.results.filter(x=>x.mode===m),baseline=byMode('baseline'),single=byMode('single-pass');
 const avg=(rows,k)=>rows.reduce((n,x)=>n+x[k],0)/rows.length;
 const b=avg(baseline,'endToEndMs'),o=avg(single,'endToEndMs'),drift=(Math.max(...baseline.map(x=>x.endToEndMs))-Math.min(...baseline.map(x=>x.endToEndMs)))/Math.max(1,b);
 const cycles=[1,2,3].map(cycle=>{const a=baseline.filter(x=>x.cycle===cycle),z=single.filter(x=>x.cycle===cycle);const am=avg(a,'endToEndMs'),zm=avg(z,'endToEndMs');return {cycle,baselineMs:am,singleMs:zm,improvementFraction:(am-zm)/am,baselineRange:[Math.min(...a.map(x=>x.endToEndMs)),Math.max(...a.map(x=>x.endToEndMs))],singleRange:[Math.min(...z.map(x=>x.endToEndMs)),Math.max(...z.map(x=>x.endToEndMs))]};});
 const usable=drift<=.25&&probe.snapshot.alive.length===4&&probe.snapshot.quality==='low'&&probe.snapshot.arena==='colosseum'&&!probe.snapshot.shadows&&!probe.snapshot.postprocess&&probe.snapshot.guards.every(x=>x.count>0&&x.visible);
 const visualParity=pixels.nonblackFraction>.1&&pixels.meanRGBError<=1&&pixels.pixelsOver8Fraction<=.01;
 report.comparison={baselineMs:b,singlePassMs:o,improvementFraction:(b-o)/b,baselineDriftFraction:drift,baselineCalls:avg(baseline,'calls'),singlePassCalls:avg(single,'calls'),baselineTriangles:avg(baseline,'triangles'),singlePassTriangles:avg(single,'triangles'),cycles,pixels,usable,visualParity,adoptCandidate:usable&&visualParity&&(b-o)/b>=.08&&cycles.every(x=>x.improvementFraction>=.05)&&avg(single,'calls')<avg(baseline,'calls')};
 await save();console.log('GUARD_ABBA',JSON.stringify(report.comparison));
 assert(probe.results.length===12&&baseline.length===6&&single.length===6,'incomplete ABBA');

 await ctx.close();ctx=null;
 // Same actual foreground browser page: verify panel, cancellation, two complete phases.
 ctx=await browser.newContext({viewport:{width:1000,height:680},deviceScaleFactor:1});await ctx.addInitScript(()=>localStorage.setItem('spinbreak-graphics-quality','low'));
 const q=await ctx.newPage();q.on('pageerror',e=>report.errors.push(e.message));
 await q.goto(url,{waitUntil:'commit'});await wait(q,()=>window.SPINBREAK_BOOT?.state.renderer==='ready'&&window.SPINBREAK_BOOT?.state.catalog==='ready');await q.bringToFront();
 await q.selectOption('#graphicsQuality','low');await q.selectOption('#cameraMode','arena');
 await wait(q,()=>window.SPINBREAK_PERF.diagnostic().submitted>0&&document.hasFocus());
 assert(await q.locator('#renderDiagPanel').isHidden(),'diagnostic panel not default closed');
 await q.locator('#renderDiagToggle').click();await wait(q,()=>!document.getElementById('cadenceRun').disabled);
 await q.locator('#cadenceRun').click();await wait(q,()=>window.SPINBREAK_CADENCE_CONTROL.paused===true,undefined,18000);
 const beforeCancel=await q.evaluate(()=>window.SPINBREAK_PERF.diagnostic());await q.locator('#cadenceStop').click();
 await wait(q,n=>!window.SPINBREAK_CADENCE_CONTROL.paused&&window.SPINBREAK_PERF.diagnostic().submitted>n,beforeCancel.submitted,15000);
 report.cancellation=await q.evaluate(()=>window.SPINBREAK_CADENCE_RESULT);assert(!report.cancellation.completed,'cancelled probe treated as complete');await save();
 await q.locator('#cadenceRun').click();await wait(q,()=>window.SPINBREAK_CADENCE_RESULT!==null,undefined,40000);
 report.cadence=await q.evaluate(()=>({result:window.SPINBREAK_CADENCE_RESULT,paused:window.SPINBREAK_CADENCE_CONTROL.paused,text:document.getElementById('cadenceResult').textContent,device:window.SPINBREAK_PERF.diagnostic().device}));await save();console.log('FOREGROUND_CADENCE',JSON.stringify(report.cadence));assert(report.cadence.result.completed&&!report.cadence.paused,'cadence comparison incomplete');
 assert(report.cadence.result.rows[0].draws>0&&report.cadence.result.rows[1].draws===0&&report.cadence.result.rows[1].garageDraws===0,'invalid normal/no-scene separation');
 const resumed=await q.evaluate(()=>window.SPINBREAK_PERF.diagnostic().submitted);await wait(q,n=>window.SPINBREAK_PERF.diagnostic().submitted>n,resumed,12000);
 await q.screenshot({path:path.join(out,'cadence-panel.png'),timeout:5000}).catch(e=>{report.panelScreenshotError=e.message;});
 await q.locator('#renderDiagClose').click();assert(await q.locator('#renderDiagPanel').isHidden(),'panel close failed');
 report.cadence.restored=true;

}catch(e){report.errors.push(String(e.stack||e));}
finally{await browser?.close();server.kill();await save();}
console.log('RC1.12 RENDER RESULT',JSON.stringify({comparison:report.comparison,cadence:report.cadence&&{completed:report.cadence.result.completed,restored:report.cadence.restored},errors:report.errors}));if(report.errors.length)process.exitCode=1;