import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';

const out=path.resolve('captures-nextgen'),url='http://127.0.0.1:31863';
await fs.mkdir(out,{recursive:true});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const report={version:'RC1.3',method:'Instrumented legacy strategies versus candidate; identical installed assets, local server, colosseum, arena camera, Phoenix + three server AI; one foreground Chromium, no recording. Separate matches are not identical physics trajectories.',cases:{},errors:[]};
const save=()=>fs.writeFile(path.join(out,'performance.json'),JSON.stringify(report,null,2));
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31863',HOST:'127.0.0.1'},stdio:'inherit'});
const wait=(p,fn,arg,timeout=20000)=>p.waitForFunction(fn,arg,{timeout,polling:100});
const measure=async(p,ms)=>{await p.evaluate(()=>window.SPINBREAK_PERF.reset());await sleep(ms);return p.evaluate(()=>window.SPINBREAK_PERF.snapshot());};
async function run(legacy,quality){
 const id=(legacy?'legacy':'candidate')+'-'+quality,entry=report.cases[id]={legacy,quality,phases:{},errors:[]};
 let browser;
 try{
  browser=await chromium.launch({headless:true,args:['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader','--disable-background-timer-throttling','--disable-renderer-backgrounding']});
  const ctx=await browser.newContext({viewport:{width:1000,height:680},deviceScaleFactor:1});
  await ctx.addInitScript(({legacy,quality})=>{window.__SPINBREAK_PERF_TEST={legacy,gpuFences:true};localStorage.setItem('spinbreak-graphics-quality',quality);},{legacy,quality});
  const p=await ctx.newPage();p.on('pageerror',e=>entry.errors.push(e.message));
  await p.goto(url,{waitUntil:'commit'});await wait(p,()=>window.SPINBREAK_BOOT?.state.catalog==='ready'&&window.SPINBREAK_BOOT?.state.renderer==='ready'&&window.SPINBREAK_RENDER_DIAGNOSTICS?.visualPipeline==='FORGE_SHARED_V11');
  await p.bringToFront();await p.selectOption('#graphicsQuality',quality);await p.selectOption('#bladeSelect','phoenix');await p.selectOption('#cameraMode','arena');
  // Profile the garage while actually visible. Candidate skips unchanged frames.
  await p.locator('#garage3d').scrollIntoViewIfNeeded();await sleep(1700);entry.phases.garageVisible=await measure(p,3500);
  await p.locator('#stageFrame').scrollIntoViewIfNeeded();await sleep(1000);entry.phases.arenaLobby=await measure(p,2500);
  await p.locator('#btnCreate').click();await wait(p,()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.code);
  await p.selectOption('#botCount','3');await p.selectOption('#arenaSelect','colosseum');await p.selectOption('#chaosSelect','on');
  await wait(p,()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.bots===3);
  await p.locator('#btnStart').click();await wait(p,()=>window.SPINBREAK_RENDER_DIAGNOSTICS?.serverFighters===4&&window.SPINBREAK_RENDER_DIAGNOSTICS?.models===4);
  await p.evaluate(()=>{document.activeElement?.blur();document.querySelector('#stageFrame').scrollIntoView({block:'center'});});
  const before=await p.evaluate(()=>({diag:window.SPINBREAK_RENDER_DIAGNOSTICS,visible:!document.hidden}));
  entry.initial=before;assert(before.visible,'background tab');
  await p.evaluate(()=>window.SPINBREAK_PERF.reset());
  const until=Date.now()+14000;let actions=0;
  while(Date.now()<until){
   const state=await p.evaluate(()=>{const s=window.SPINBREAK_3D_BRIDGE.getMeta();return {status:s.room?.status,me:s.latest?.fighters?.find(f=>f.id===s.ownId),t:s.latest?.time,quality:document.querySelector('#graphicsQuality').value};});
   if(state.status!=='playing'){entry.endedEarly=true;break;}
   if(state.me?.alive){await p.keyboard.press('Tab');if(state.me.chargeCd<.08){await p.keyboard.press('Space');actions++;}}
   await sleep(800);
  }
  entry.phases.battle=await p.evaluate(()=>window.SPINBREAK_PERF.snapshot());entry.actions=actions;
  entry.final=await p.evaluate(()=>({diag:window.SPINBREAK_RENDER_DIAGNOSTICS,visibility:document.visibilityState,hud:document.querySelector('#graphicsFps').textContent,title:document.querySelector('#graphicsFps').title,room:window.SPINBREAK_3D_BRIDGE.getMeta().room?.status}));
  assert(entry.phases.battle.renderCount>0,'no actual arena submissions');assert(!entry.phases.battle.groups.garageRender?.count,'garage still rendering during play');assert(entry.final.diag.missingModels.length===0,'missing live model');
 }catch(e){entry.errors.push(String(e.stack||e));report.errors.push(id+': '+e.message);}
 finally{await browser?.close();await save();}
}
try{
 let healthy=false;for(let i=0;i<100;i++){try{healthy=(await fetch(url+'/health')).ok;if(healthy)break}catch{}await sleep(150)}assert(healthy,'server health');
 for(const quality of ['low','auto'])for(const legacy of [true,false])await run(legacy,quality);
 for(const quality of ['low','auto']){const a=report.cases['legacy-'+quality]?.phases.battle,b=report.cases['candidate-'+quality]?.phases.battle;if(a&&b){report.comparisons??={};report.comparisons[quality]={legacyFps:a.fps,candidateFps:b.fps,legacyMs:a.groups.canvasFrameInterval?.p50Ms,candidateMs:b.groups.canvasFrameInterval?.p50Ms,legacyDrawCalls:a.scene.drawCalls,candidateDrawCalls:b.scene.drawCalls,legacyCanvas:a.scene.canvas,candidateCanvas:b.scene.canvas,legacyTier:a.scene.tier,candidateTier:b.scene.tier};}}
}catch(e){report.errors.push(e.message);}
finally{server.kill();await save();}
console.log('RC1.3 PERF',JSON.stringify({comparisons:report.comparisons,cases:Object.fromEntries(Object.entries(report.cases).map(([k,v])=>[k,{phases:v.phases,errors:v.errors,endedEarly:v.endedEarly}])),errors:report.errors}));
if(report.errors.length)process.exitCode=1;
