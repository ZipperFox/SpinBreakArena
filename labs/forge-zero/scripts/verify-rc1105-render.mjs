import {chromium} from 'playwright';
import fs from 'node:fs/promises';import path from 'node:path';import {spawn} from 'node:child_process';import assert from 'node:assert/strict';
const out=path.resolve('captures-nextgen/rc1105-smash'),sleep=ms=>new Promise(r=>setTimeout(r,ms));await fs.mkdir(out,{recursive:true});
const roots=process.argv.slice(2),rows=[],errors=[];let devices=[];try{devices=await fs.readdir('/dev/dri');}catch{}
const hw=devices.some(d=>d.startsWith('renderD'));
const args=hw?[]:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'];
const browser=await chromium.launch({headless:true,args});
try{
 for(let i=0;i<roots.length;i++){
  const label=['before-smash-rc1103','after-smash-rc1104','preview-rc1105'][i],port=31993+i,url='http://127.0.0.1:'+port,server=spawn(process.execPath,['server.js'],{cwd:roots[i],env:{...process.env,PORT:String(port),HOST:'127.0.0.1'},stdio:'inherit'});let ctx;
  try{
   let ready=false;for(let n=0;n<100;n++){try{if((await(await fetch(url+'/health')).json()).ok){ready=true;break;}}catch{}await sleep(150);}assert(ready);
   // Same browser/backend, viewport, DPR, graphics profile, camera. NO recordVideo/MediaRecorder.
   ctx=await browser.newContext({viewport:{width:1280,height:800},deviceScaleFactor:1});
   await ctx.addInitScript(()=>{localStorage.setItem('spinbreak-graphics-quality','low');localStorage.setItem('spinbreak-portrait-hint-v2','1');});
   const p=await ctx.newPage(),wait=(f,a,t=40000)=>p.waitForFunction(f,a,{timeout:t,polling:50}),tap=id=>p.locator(id).click({timeout:20000});
   await p.goto(url);await wait(()=>window.SPINBREAK_BOOT?.state.catalog==='ready'&&!document.getElementById('btnCreate').disabled);await tap('#overlayPlay');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.code);
   await p.selectOption('#botCount','1');await p.selectOption('#chaosSelect','off');await p.selectOption('#arenaSelect','colosseum');await p.selectOption('#cameraMode','arena');
   await p.locator('#duelExchange').setChecked(false);await p.locator('#launchObserve').setChecked(false);
   await wait(()=>window.SPIN3D_READY&&window.SPINBREAK_PERF?.diagnostic().submitted>0);
   const diag=()=>p.evaluate(()=>{const d=window.SPINBREAK_PERF.diagnostic(),m=window.SPINBREAK_3D_BRIDGE.getMeta(),a=document.getElementById('stage'),b=document.getElementById('stage3d');return {now:d.now,submitted:d.submitted,device:d.device,scene:d.scene,round:m.room?.round,status:m.room?.status,short:m.room?.shortMode,sim:m.latest?.time,actors:m.latest?.fighters?.map(f=>({id:f.id,top:f.top,alive:f.alive})),preview:window.SPINBREAK_PREVIEW_2D===true,stage:getComputedStyle(a).visibility,gl:getComputedStyle(b).visibility,renderer:window.SPINBREAK_SPIN_DIAGNOSTICS?.renderer,viewport:[innerWidth,innerHeight],camera:document.getElementById('cameraMode').value};});
   const off=await diag();await p.locator('#shortScoreMode').check();await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.shortMode);await tap('#dynamicOverlayBtn');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='playing');
   await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().latest?.time>=.3);
   // Count actual completed render submissions in the playing interval.
   const samples=[];for(let n=0;n<25;n++){const f=await diag();if(f.status!=='playing')break;samples.push(f);await sleep(200);}
   const a=samples[0],b=samples.at(-1),fps=a&&b&&b.now>a.now?(b.submitted-a.submitted)*1000/(b.now-a.now):null;
   let isolation=null;
   if(i===2){const on=await diag();await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='results',undefined,45000);await tap('#btnAgain');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='lobby');await p.locator('#shortScoreMode').uncheck();await wait(()=>!window.SPINBREAK_3D_BRIDGE.getMeta().room?.shortMode);const start=await diag();await wait(s=>window.SPINBREAK_PERF.diagnostic().submitted>s,start.submitted);const restored=await diag();isolation={off,on,restored,pass:!off.short&&off.gl==='visible'&&samples.length>=2&&samples.every(s=>s.preview&&s.stage==='visible'&&s.gl==='hidden'&&s.renderer==='2d')&&b.submitted===a.submitted&&!restored.preview&&restored.gl==='visible'&&restored.stage==='hidden'&&restored.submitted>start.submitted};}
   const row={label,recording:false,device:off.device,fps,frames:a&&b?b.submitted-a.submitted:null,seconds:a&&b?(b.now-a.now)/1000:null,samples,isolation};rows.push(row);
   console.log('RC1105_RENDER '+JSON.stringify({label,recording:false,device:row.device,fps:row.fps,frames:row.frames,seconds:row.seconds,first:a&&{scene:a.scene,actors:a.actors,camera:a.camera,viewport:a.viewport},isolation:isolation&&{pass:isolation.pass,off:isolation.off.gl,on:isolation.on.gl,restored:isolation.restored.gl}}));
  }catch(e){errors.push(label+': '+String(e));console.log('RC1105_RENDER_ERROR '+label+' '+String(e));}finally{await ctx?.close();server.kill();}
 }
}finally{await browser.close();const isolation=rows.find(r=>r.label==='preview-rc1105')?.isolation?.pass===true,hardware=rows.some(r=>r.device.kind==='hardware'),gate={isolation,hardware,devices,compared:rows.length===3&&rows.slice(0,2).every(r=>Number.isFinite(r.fps)&&r.seconds>=1),errors};await fs.writeFile(path.join(out,'render-comparison.json'),JSON.stringify({rows,gate},null,2));console.log('RC1105_RENDER_GATE '+JSON.stringify(gate));if(!isolation||!gate.compared||errors.length)process.exitCode=1;}
