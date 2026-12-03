import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';

const out=path.resolve('captures-nextgen'),url='http://127.0.0.1:31863';
await fs.mkdir(out,{recursive:true});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const report={version:'RC1.4',method:'One foreground real match, Phoenix + 3 server AI, colosseum, arena camera, no recording. Paired same live pose; change only postprocessing, transient transparent FX, or pixel ratio. Local presentation pauses during probe; authoritative match continues.',errors:[]};
const save=()=>fs.writeFile(path.join(out,'performance.json'),JSON.stringify(report,null,2));
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31863',HOST:'127.0.0.1'},stdio:'inherit'});
const wait=(p,fn,arg,timeout=20000)=>p.waitForFunction(fn,arg,{timeout,polling:100});
let browser;
try{
 let healthy=false;for(let i=0;i<100;i++){try{const x=await fetch(url+'/health');if(x.ok&&(await x.json()).version==='11.0-rc1.4'){healthy=true;break}}catch{}await sleep(150)}assert(healthy,'server health/version');
 browser=await chromium.launch({headless:true,args:['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader','--disable-background-timer-throttling','--disable-renderer-backgrounding']});
 const ctx=await browser.newContext({viewport:{width:1000,height:680},deviceScaleFactor:1});
 await ctx.addInitScript(()=>{window.__SPINBREAK_PERF_TEST={isolate:true,gpuFences:true};localStorage.setItem('spinbreak-graphics-quality','low');});
 const p=await ctx.newPage();p.on('pageerror',e=>report.errors.push(e.message));const wire=[];
 p.on('websocket',ws=>ws.on('framereceived',frame=>{try{const m=JSON.parse(String(frame.payload));if(m.t==='event'||m.t==='result')wire.push(m);}catch{}}));
 await p.goto(url,{waitUntil:'commit'});await wait(p,()=>window.SPINBREAK_BOOT?.state.catalog==='ready'&&window.SPINBREAK_BOOT?.state.renderer==='ready'&&window.SPINBREAK_RENDER_PROBE);
 await p.bringToFront();await p.selectOption('#graphicsQuality','low');await p.selectOption('#bladeSelect','phoenix');await p.selectOption('#cameraMode','arena');
 await p.locator('#btnCreate').click();await wait(p,()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.code);
 await p.selectOption('#botCount','3');await p.selectOption('#arenaSelect','colosseum');await p.selectOption('#chaosSelect','on');
 await wait(p,()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.bots===3);
 await p.locator('#btnStart').click();await wait(p,()=>window.SPINBREAK_RENDER_DIAGNOSTICS?.serverFighters===4&&window.SPINBREAK_RENDER_DIAGNOSTICS?.models===4&&document.activeElement?.id==='stageFrame');
 report.entry=await p.evaluate(()=>({focus:document.activeElement?.id,visibility:document.visibilityState,stage:document.querySelector('#stageFrame').getBoundingClientRect().toJSON(),viewport:[innerWidth,innerHeight]}));
 assert.equal(report.entry.visibility,'visible');
 await p.evaluate(()=>window.SPINBREAK_PERF.reset());
 await p.keyboard.press('Tab');await p.keyboard.press('Space');
 // Prefer actual transient FX visible in the first live battle moments, not a showcase trigger.
 let sampled=false;
 try{await wait(p,()=>{let d=window.SPINBREAK_RENDER_DIAGNOSTICS;return d?.activeModels?.length===4&&(d.effects?.waves>0||d.effects?.shields>0);},undefined,5000);sampled=true;}catch{}
 report.fxVisibleBeforeProbe=sampled;
 report.before=await p.evaluate(()=>window.SPINBREAK_PERF.snapshot());
 report.probe=await p.evaluate(()=>Promise.race([window.SPINBREAK_RENDER_PROBE.sample(),new Promise((_,reject)=>setTimeout(()=>reject(Error('No complete live-pose probe in allotted interval')),85000))]));
 await save();
 const probe=report.probe,byMode=Object.fromEntries(probe.results.map(x=>[x.mode,x]));
 assert.equal(probe.results.length,5);assert.equal(probe.snapshot.models,4);
 const first=byMode.baseline.endToEndMs,last=byMode['baseline-repeat'].endToEndMs,baseline=(first+last)/2;
 const drift=Math.abs(first-last)/Math.max(1,baseline);
 report.comparison={baselineMs:baseline,baselineDriftFraction:drift,postprocessMs:byMode.postprocess.endToEndMs,transparentOffMs:byMode['transparent-off'].endToEndMs,resolutionMs:byMode.resolution.endToEndMs,activeModels:probe.snapshot.alive.length,visibleFX:probe.snapshot.visibleFX,usable:drift<=.25&&probe.snapshot.alive.length===4&&probe.snapshot.visibleFX>0};
 report.comparison.interpretation=report.comparison.usable?'Single paired sample, directional evidence only; compare each factor against baseline.':'Inconclusive: baseline drift, missing live models, or no visible transient FX; do not choose optimization from this sample.';
 // Return to live presentation, measure rAF and submission cadence separately without the paired draws.
 await p.evaluate(()=>window.SPINBREAK_PERF.reset());
 const until=Date.now()+8000;
 while(Date.now()<until){const state=await p.evaluate(()=>{const s=window.SPINBREAK_3D_BRIDGE.getMeta();return {status:s.room?.status,me:s.latest?.fighters?.find(x=>x.id===s.ownId)};});if(state.status!=='playing')break;if(state.me?.alive&&state.me.chargeCd<.08){await p.keyboard.press('Tab');await p.keyboard.press('Space');}await sleep(700);}
 report.after=await p.evaluate(()=>window.SPINBREAK_PERF.snapshot());report.events=wire;await save();
 if(!report.comparison.usable)report.errors.push('Paired probe is inconclusive; not a performance pass');
}catch(e){report.errors.push(String(e.stack||e));}
finally{await browser?.close();server.kill();await save();}
console.log('RC1.4 ISOLATION',JSON.stringify(report));
if(report.errors.length)process.exitCode=1;
