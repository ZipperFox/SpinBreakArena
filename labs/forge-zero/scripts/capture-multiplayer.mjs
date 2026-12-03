import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {spawn,execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';

const root=process.cwd(),out=path.resolve('captures-nextgen'),url='http://127.0.0.1:31863';
const baseline='2bff90135c8ecf6f8a919fc7bf87df46a901dbae';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
await fs.mkdir(out,{recursive:true});
const report={baseline,device:'Chromium mobile emulation; NOT a real phone',runs:{},errors:[]};
const tops=['phoenix','behemoth','lynx','solar'];
const relevant=e=>e.kind==='ko'||(e.kind==='hit'&&(e.impactTier==='heavy'||e.amount>=160))||(['anomaly_warning','anomaly_start','anomaly_end'].includes(e.kind)&&e.anomaly?.kind==='blackhole');
const key=e=>e.round+':'+e.seq;
function run(cmd,args,cwd=root){return execFileSync(cmd,args,{cwd,stdio:'inherit',timeout:120000});}
async function match(cwd,label,complete){
 const result=report.runs[label]={clients:[],errors:[],events:[],checks:{},video:null};
 const server=spawn(process.execPath,['server.js'],{cwd,env:{...process.env,PORT:'31863',HOST:'127.0.0.1'},stdio:'inherit'});
 let browser,contexts=[],video,startedAt=0,recordAt=0;
 try{
  let healthy=false;for(let i=0;i<100;i++){try{healthy=(await fetch(url+'/health')).ok;if(healthy)break}catch{}await sleep(150)}
  assert(healthy,'Server failed to start');
  browser=await chromium.launch({headless:true,args:['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader','--disable-background-timer-throttling','--disable-renderer-backgrounding']});
  const pages=[],wire=[],errors=[];
  for(let i=0;i<4;i++){
   const viewport=i===3?{width:390,height:844}:{width:1152,height:768};
   const ctx=await browser.newContext({viewport,deviceScaleFactor:1,isMobile:i===3,hasTouch:i===3,...(i===0?{recordVideo:{dir:path.join(out,label+'-raw'),size:{width:1152,height:768}}}:{})});contexts.push(ctx);
   await ctx.addInitScript(()=>{window.__qaPresented=[];window.addEventListener('spinbreak-impact',e=>window.__qaPresented.push({...e.detail,receivedPerformance:performance.now()}));});
   const p=await ctx.newPage();pages.push(p);const data={events:[],ticks:new Map(),results:[],errors:[]};wire.push(data);
   p.on('pageerror',e=>errors.push('client '+i+': '+e.message));
   p.on('websocket',ws=>ws.on('framereceived',frame=>{try{const m=JSON.parse(String(frame.payload));if(m.t==='event')data.events.push(m);if(m.t==='tick')data.ticks.set(m.seq,m);if(m.t==='result')data.results.push(m);}catch{}}));
   if(i===0){recordAt=Date.now();video=p.video();}
   await p.goto(url);await p.waitForFunction(()=>window.SPINBREAK_3D_BRIDGE?.getState().tops?.length===12,undefined,{timeout:60000});
   await p.selectOption('#graphicsQuality',i===0?'medium':'low');
   await p.waitForFunction(()=>window.SPIN3D_READY&&window.SPINBREAK_RENDER_DIAGNOSTICS?.visualPipeline==='FORGE_SHARED_V11',undefined,{timeout:60000});
   await p.locator('#playerName').fill('QA-'+(i+1));await p.selectOption('#bladeSelect',tops[i]);
   await p.selectOption('#coreSelect',['tungsten','alloy','carbon','alloy'][i]);await p.selectOption('#cameraMode','arena');
  }
  const host=pages[0];
  await host.locator('#btnCreate').click();await host.waitForFunction(()=>window.SPINBREAK_3D_BRIDGE.getState().room?.code);
  const code=await host.evaluate(()=>window.SPINBREAK_3D_BRIDGE.getState().room.code);
  for(let i=1;i<4;i++){const p=pages[i];await p.locator('#roomInput').fill(code);await p.locator('#btnJoin').click();await p.waitForFunction(()=>window.SPINBREAK_3D_BRIDGE.getState().room?.code);}
  await host.waitForFunction(()=>window.SPINBREAK_3D_BRIDGE.getState().room?.players.length===4);
  await host.selectOption('#arenaSelect','colosseum');await host.selectOption('#chaosSelect','on');
  // Real DOM entry, four human-controlled connections; no bots or injected server state.
  await Promise.all(pages.map(p=>p.locator('#btnSound').click()));
  await host.locator('#btnStart').click();startedAt=Date.now();
  await Promise.all(pages.map(p=>p.locator('#stageFrame').scrollIntoViewIfNeeded()));
  await Promise.all(pages.map(p=>p.waitForFunction(()=>{let d=window.SPINBREAK_RENDER_DIAGNOSTICS;return d?.serverFighters===4&&d.models===4&&d.own?.present&&d.own?.model},undefined,{timeout:30000})));
  for(let i=0;i<4;i++){
   const p=pages[i],d=await p.evaluate(()=>window.SPINBREAK_RENDER_DIAGNOSTICS);
   assert.equal(d.missingModels.length,0);assert(d.own.model&&d.own.present);if(d.own.alive)assert(d.own.visible&&d.own.meshCount>0);
   result.clients.push({client:i+1,viewport:p.viewportSize(),initial:d});
   await p.locator('#stageFrame').screenshot({path:path.join(out,label+'-arena-'+(i+1)+'.png')});
  }
  result.checks.roster=true;
  const mobile=pages[3];
  const mobileLayout=await mobile.evaluate(()=>{const stage=document.querySelector('#stageFrame').getBoundingClientRect(),dock=document.querySelector('#touchController').getBoundingClientRect();return {stageBottom:stage.bottom,dockTop:dock.top,buttons:[...document.querySelectorAll('.touch-actions button')].map(b=>{let r=b.getBoundingClientRect();return {width:r.width,height:r.height,left:r.left,right:r.right,top:r.top}}),width:innerWidth}});
  result.mobileLayout=mobileLayout;assert(mobileLayout.dockTop>=mobileLayout.stageBottom-1,'mobile controls overlap stage');assert(mobileLayout.buttons.every(b=>b.width>=44&&b.height>=44&&b.left>=0&&b.right<=mobileLayout.width+1),'mobile touch target clipping');
  result.checks.mobileDock=true;
  await mobile.locator('#touchController').screenshot({path:path.join(out,label+'-mobile-dock.png')});
  const deadline=Date.now()+(complete?170000:16000);
  let wave=0;
  while(Date.now()<deadline&&!wire.every(w=>w.results.length)){
   await Promise.all(pages.map(async(p,i)=>{
    const state=await p.evaluate(()=>{const s=window.SPINBREAK_3D_BRIDGE.getState();return {me:s.latest?.fighters?.find(x=>x.id===s.ownId),room:s.room?.status,diag:window.SPINBREAK_RENDER_DIAGNOSTICS}});
    if(state.room!=='playing'||!state.me?.alive)return;
    if(complete&&state.diag?.framedIds)result.clients[i].frameSamples=(result.clients[i].frameSamples||[]).concat([{time:state.me.spin,alive:state.diag.activeModels,framed:state.diag.framedIds}]);
    if(i===3){if(wave%2===0)await p.locator('#touchTarget').tap();if(state.me.chargeCd<.08)await p.locator('#touchGuard').tap();if(wave%4===2&&state.me.cool<.08)await p.locator('#touchBurst').tap();}
    else{await p.keyboard.press('Tab');if(state.me.chargeCd<.08)await p.keyboard.press('Space');if(wave%4===2&&state.me.cool<.08)await p.keyboard.press('j');if(wave%5===3&&state.me.counterCd<.08)await p.keyboard.press('k');}
   }));
   wave++;await sleep(850);
  }
  if(!complete){result.checks.baselineCapture=true;return;}
  assert(wire.every(w=>w.results.length),'not every client received round results');
  await Promise.all(pages.map(p=>p.waitForFunction(()=>document.querySelector('#centerOverlay')&&!document.querySelector('#centerOverlay').classList.contains('hidden'),undefined,{timeout:12000})));
  await sleep(1500);
  const resultSets=wire.map(w=>JSON.stringify(w.results.at(-1).results));
  assert(resultSets.every(x=>x===resultSets[0]),'server results differ');assert.equal(wire[0].results.at(-1).results.length,4);result.checks.fullRound=true;
  const common=[...wire[0].ticks.keys()].filter(seq=>wire.every(w=>w.ticks.has(seq)));assert(common.length>=10,'insufficient shared frames');
  for(const seq of common.filter((_,i)=>i%15===0)){const payload=JSON.stringify(wire[0].ticks.get(seq));assert(wire.every(w=>JSON.stringify(w.ticks.get(seq))===payload),'authoritative frame mismatch '+seq);}
  result.checks.sameSnapshots=common.length;
  const important=wire[0].events.filter(relevant);result.events=important;
  assert(important.some(e=>e.kind==='hit'),'no heavy impact was observed');
  assert(important.some(e=>e.kind==='anomaly_start'&&e.anomaly.kind==='blackhole'),'no live black hole observed');
  assert(important.some(e=>e.kind==='ko'),'no physical KO observed');
  for(let i=0;i<4;i++){
   const p=pages[i],received=new Set(wire[i].events.map(key));
   const presented=await p.evaluate(()=>window.__qaPresented);
   const shown=new Set(presented.map(e=>e.round+':'+e.seq));
   assert(important.every(e=>received.has(key(e))),'client '+i+' missing wire event');
   assert(important.every(e=>shown.has(key(e))),'client '+i+' missing presented event');
   result.clients[i].presented=presented.filter(relevant);result.clients[i].received=wire[i].events.length;
   result.clients[i].final=await p.evaluate(()=>({diagnostics:window.SPINBREAK_RENDER_DIAGNOSTICS,audio:window.SPINBREAK_FORGE_AUDIO?.diagnostics,room:window.SPINBREAK_3D_BRIDGE.getState().room}));
   await p.locator('#stageFrame').screenshot({path:path.join(out,label+'-result-'+(i+1)+'.png')});
  }
  result.checks.eventsSynchronized=true;result.ranks=wire[0].results.at(-1).results;assert.equal(errors.length,0,errors.join('\n'));result.checks.noPageErrors=true;
 }catch(e){result.errors.push(String(e.stack||e));report.errors.push(label+': '+String(e));}
 finally{
  await Promise.all(contexts.map(c=>c.close().catch(()=>{})));
  if(video&&startedAt){try{const source=await video.path();const offset=Math.max(0,(startedAt-recordAt)/1000);const file=path.join(out,label+'-same-camera.mp4');run('ffmpeg',['-y','-ss',offset.toFixed(2),'-i',source,'-t','12','-an','-vf','scale=1152:768','-c:v','libx264','-pix_fmt','yuv420p',file]);result.video=path.basename(file);}catch(e){result.errors.push('clip: '+String(e));report.errors.push(label+' clip unavailable');}}
  await browser?.close();server.kill();await new Promise(resolve=>{if(server.exitCode!==null||server.signalCode!==null)resolve();else{server.once('exit',resolve);setTimeout(resolve,2000);}});
  await fs.writeFile(path.join(out,'results.json'),JSON.stringify(report,null,2));
 }
}
await match(root,'after-rc1',true);
// Rebuild the exact pre-change multiplayer entry in a detached worktree, not the old demo.
let worktree;
try{
 worktree=await fs.mkdtemp(path.join(os.tmpdir(),'forge-baseline-'));
 try{execFileSync('git',['cat-file','-e',baseline+'^{commit}'],{cwd:root});}catch{run('git',['fetch','--no-tags','origin',baseline]);}
 run('git',['worktree','add','--detach',worktree,baseline]);
 await fs.symlink(path.join(root,'node_modules'),path.join(worktree,'node_modules'),'dir');
 run(process.execPath,['scripts/copy-three.js'],worktree);
 await match(worktree,'before-unified',false);
}catch(e){report.errors.push('baseline: '+String(e.stack||e));}
finally{if(worktree){try{run('git',['worktree','remove','--force',worktree]);}catch{}await fs.rm(worktree,{recursive:true,force:true});}}
await fs.writeFile(path.join(out,'results.json'),JSON.stringify(report,null,2));
if(report.errors.length){console.error(report.errors.join('\n'));process.exitCode=1;}else console.log('RC1_BROWSER_FULL_ROUND_PASS',JSON.stringify(report.runs['after-rc1'].checks));
