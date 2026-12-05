import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
const out=path.resolve('captures-nextgen/render-load'),url='http://127.0.0.1:31863';
await fs.mkdir(out,{recursive:true});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const report={version:'11.0-rc1.11',method:'Same four-live pose with low/arena/colosseum; compare transparent guard removal (diagnostic only) and static opaque depth prepass separately. No recording or multiplayer long test.',errors:[]};
const save=()=>fs.writeFile(path.join(out,'results.json'),JSON.stringify(report,null,2));
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31863',HOST:'127.0.0.1'},stdio:'inherit'});
const wait=(p,fn,arg,timeout=20000)=>p.waitForFunction(fn,arg,{timeout,polling:100});
const bounded=(promise,ms,label)=>{let timer;return Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error(label+' exceeded '+ms+'ms')),ms)})]).finally(()=>clearTimeout(timer));};
let browser,ctx;
async function openMatch(ab){
 ctx=await browser.newContext({viewport:{width:1000,height:680},deviceScaleFactor:1});
 await ctx.addInitScript(ab=>{if(ab)window.__SPINBREAK_PERF_TEST={loadAB:true};localStorage.setItem('spinbreak-graphics-quality','low');},ab);
 const p=await ctx.newPage(),events=[],ticks=[];p.on('pageerror',e=>report.errors.push(e.message));let result;
 p.on('websocket',ws=>ws.on('framereceived',frame=>{try{const m=JSON.parse(String(frame.payload));if(m.t==='event')events.push(m);if(m.t==='tick')ticks.push({seq:m.seq,round:m.round,time:m.time,alive:m.fighters?.filter(x=>x.alive).length});if(m.t==='result')result=m;}catch{}}));
 await p.goto(url,{waitUntil:'commit'});await wait(p,()=>window.SPINBREAK_BOOT?.state.catalog==='ready'&&window.SPINBREAK_BOOT?.state.renderer==='ready');
 await p.bringToFront();await p.selectOption('#graphicsQuality','low');await p.selectOption('#bladeSelect','phoenix');await p.selectOption('#cameraMode','arena');
 await p.locator('#btnCreate').click();await wait(p,()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.code);
 await p.selectOption('#botCount','3');await p.selectOption('#arenaSelect','colosseum');await p.selectOption('#chaosSelect','on');
 await wait(p,()=>{const s=window.SPINBREAK_3D_BRIDGE.getMeta();return s.room?.bots===3&&s.room?.arena==='colosseum';});
 // Arm before clicking start, so the first four-live render is captured.
 if(ab)await p.evaluate(()=>{window.__qaLoadResult=null;const request=window.SPINBREAK_LOAD_AB;if(!request)throw Error('AB hook missing');request.sample().then(x=>window.__qaLoadResult={ok:true,value:x},e=>window.__qaLoadResult={ok:false,error:e.message});});
 await p.locator('#btnStart').click({timeout:20000});
 return {p,events,ticks,result:()=>result};
}
try{
 let healthy=false;for(let i=0;i<100;i++){try{const x=await fetch(url+'/health');if(x.ok&&(await x.json()).version===report.version){healthy=true;break}}catch{}await sleep(150)}assert(healthy,'server health/version');
 browser=await chromium.launch({headless:true,args:['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader','--disable-background-timer-throttling','--disable-renderer-backgrounding']});
 const ab=await openMatch(true),p=ab.p;
 await wait(p,()=>window.__qaLoadResult!==null,undefined,85000);
 const result=await p.evaluate(()=>window.__qaLoadResult);assert(result.ok,result.error);
 const {images,...probe}=result.value;report.probe=probe;
 for(const [mode,data] of Object.entries(images))await fs.writeFile(path.join(out,mode+'.png'),Buffer.from(data.split(',')[1],'base64'));
 const pixels=await p.evaluate(async images=>{async function decode(url){const img=new Image();img.src=url;await img.decode();const c=document.createElement('canvas');c.width=img.width;c.height=img.height;const x=c.getContext('2d');x.drawImage(img,0,0);return {width:c.width,height:c.height,pixels:x.getImageData(0,0,c.width,c.height).data};}const a=await decode(images.baseline),b=await decode(images['stage-depth']);if(a.width!==b.width||a.height!==b.height)throw Error('image dimensions changed');let sum=0,changed=0,max=0,nonblack=0;for(let i=0;i<a.pixels.length;i+=4){let d=0;for(let j=0;j<3;j++){const v=Math.abs(a.pixels[i+j]-b.pixels[i+j]);sum+=v;d=Math.max(d,v);max=Math.max(max,v);}if(d>8)changed++;if(a.pixels[i]+a.pixels[i+1]+a.pixels[i+2]>30)nonblack++;}return {width:a.width,height:a.height,meanRGBError:sum/(a.width*a.height*3),pixelsOver8Fraction:changed/(a.width*a.height),maxRGBError:max,nonblackFraction:nonblack/(a.width*a.height)};},images);
 const byMode=m=>probe.results.filter(x=>x.mode===m),baseline=byMode('baseline'),guards=byMode('guards-off'),depth=byMode('stage-depth');
 const avg=(rows,k)=>rows.reduce((n,x)=>n+x[k],0)/rows.length;
 const b=avg(baseline,'endToEndMs'),g=avg(guards,'endToEndMs'),d=avg(depth,'endToEndMs'),drift=(Math.max(...baseline.map(x=>x.endToEndMs))-Math.min(...baseline.map(x=>x.endToEndMs)))/Math.max(1,b);
 const usable=drift<=.25&&probe.snapshot.alive.length===4&&probe.snapshot.quality==='low'&&probe.snapshot.arena==='colosseum'&&!probe.snapshot.shadows&&!probe.snapshot.postprocess&&probe.snapshot.guards.every(x=>x.count>0&&x.visible);
 const visualParity=pixels.nonblackFraction>.1&&pixels.meanRGBError<=1&&pixels.pixelsOver8Fraction<=.01;
 report.comparison={baselineMs:b,guardsOffMs:g,stageDepthMs:d,guardImprovementFraction:(b-g)/b,depthImprovementFraction:(b-d)/b,baselineDriftFraction:drift,baselineCalls:avg(baseline,'calls'),guardsOffCalls:avg(guards,'calls'),stageDepthCalls:avg(depth,'calls'),baselineTriangles:avg(baseline,'triangles'),depthTriangles:avg(depth,'triangles'),pixels,usable,visualParity,depthCandidateWorthLiveTest:usable&&visualParity&&(b-d)/b>=.15&&depth.every(x=>x.endToEndMs<Math.min(...baseline.map(x=>x.endToEndMs)))};
 await save();console.log('RENDER_LOAD_AB',JSON.stringify(report.comparison));
 assert(probe.results.length===8&&baseline.length===4&&guards.length===2&&depth.length===2,'incomplete comparison');

 await ctx.close();ctx=null;
 // Brief independent ordinary live test: diagnostics default closed, user opens it.
 const live=await openMatch(false),q=live.p;
 await wait(q,()=>window.SPINBREAK_RENDER_DIAGNOSTICS?.models===4&&document.activeElement?.id==='stageFrame'&&document.hasFocus(),undefined,20000);
 report.panelDefault=await q.locator('#renderDiagPanel').isHidden();assert(report.panelDefault,'diagnostic panel is not default closed');
 // Opening via keyboard is not necessary for measurement; a normal trusted click triggers it.
 // Use the built-in UI before a battle in future tests; here click the actual header button.
 await q.locator('#renderDiagToggle').click({timeout:10000});
 await wait(q,()=>!document.getElementById('renderDiagPanel').hidden&&document.getElementById('renderDiagText').textContent.includes('Renderer：'),undefined,10000);
 const begin=await q.evaluate(()=>window.SPINBREAK_PERF.diagnostic());await sleep(3500);
 const finish=await q.evaluate(()=>({diagnostic:window.SPINBREAK_PERF.diagnostic(),text:document.getElementById('renderDiagText').textContent,visible:!document.getElementById('renderDiagPanel').hidden}));
 report.live={begin,end:finish.diagnostic,panelText:finish.text,visible:finish.visible,intervalSeconds:(finish.diagnostic.now-begin.now)/1000};report.live.renderFps=(report.live.end.submitted-begin.submitted)/report.live.intervalSeconds;report.live.rafHz=(report.live.end.rafCount-begin.rafCount)/report.live.intervalSeconds;
 report.live.valid=begin.scene.room==='playing'&&report.live.end.scene.room==='playing'&&begin.scene.activeModels===4&&report.live.end.scene.activeModels===4&&begin.visibleChanges===report.live.end.visibleChanges&&begin.visibility==='visible'&&report.live.end.visibility==='visible';
 await save();console.log('DIAGNOSTIC_PANEL',JSON.stringify({defaultClosed:report.panelDefault,visible:finish.visible,valid:report.live.valid,text:finish.text}));
 await q.locator('#renderDiagClose').click({timeout:10000});assert(await q.locator('#renderDiagPanel').isHidden(),'diagnostic panel close failed');

}catch(e){report.errors.push(String(e.stack||e));}
finally{await browser?.close();server.kill();await save();}
console.log('RC1.11 RENDER RESULT',JSON.stringify({comparison:report.comparison,live:report.live&&{fps:report.live.renderFps,valid:report.live.valid,completed:report.live.completed},errors:report.errors}));if(report.errors.length)process.exitCode=1;