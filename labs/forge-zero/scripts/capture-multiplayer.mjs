import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';
import {spawn,execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';

const out=path.resolve('captures-nextgen'),url=process.env.QA_URL||'http://127.0.0.1:31863';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const recordMode=process.env.QA_MODE==='record';
const clientCount=recordMode?1:4;
const expectedVersion=process.env.QA_EXPECT_VERSION||'11.0-rc1.5';
await fs.mkdir(out,{recursive:true});
const report={mode:recordMode?'single-renderer real match with 3 server bots':'four independent browsers, NO recording',device:'Chromium touch/mobile emulation ONLY; no real iPhone',url,checks:{},clients:[],rotations:[],events:[],clips:{},errors:[]};
const server=process.env.QA_URL?null:spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31863',HOST:'127.0.0.1'},stdio:'inherit'});
const browsers=[],pages=[],contexts=[],wire=[];let entryCaptures=null;let mobileTask=null;
const tops=['phoenix','behemoth','lynx','solar'];
const key=e=>e.round+':'+e.seq;
const captureFile=path.join(out,'actual-game-with-audio.webm');
let audioWrite=Promise.resolve(),recording=false,recordingPage,phase='health';
const save=()=>fs.writeFile(path.join(out,'results.json'),JSON.stringify(report,null,2));
const wait=(p,fn,arg,timeout=20000)=>p.waitForFunction(fn,arg,{timeout,polling:100});
const rectTest=()=>{const rect=id=>{let e=document.getElementById(id),r=e.getBoundingClientRect(),s=getComputedStyle(e);return {x:r.x,y:r.y,w:r.width,h:r.height,right:r.right,bottom:r.bottom,display:s.display,visibility:s.visibility}};return {viewport:{w:innerWidth,h:innerHeight},stage:rect('stageFrame'),hud:rect('fightHud'),banner:rect('impactBanner'),dock:rect('touchController'),buttons:['touchTarget','touchCounter','touchGuard','touchBurst'].map(id=>({id,...rect(id)})),hint:!document.querySelector('#rotateHint').hidden,hintRect:rect('rotateHint'),hintButton:rect('continuePortrait'),entry:window.SPINBREAK_ENTRY_DIAGNOSTICS?.(),focus:document.activeElement?.id,scrollY:scrollY,strip:rect('impactBanner')}};
function validateRect(r){assert(r.stage.w>0&&r.stage.h>80,'arena too small');assert(r.hud.bottom<=r.stage.y+1,'HUD overlaps arena');assert(r.banner.bottom<=r.stage.y+1,'banner overlaps arena');assert(r.dock.y>=r.stage.bottom-1,'dock overlaps arena');for(const b of r.buttons){assert(b.display!=='none'&&b.visibility!=='hidden'&&b.w>=44&&b.h>=44,'hidden/small button '+b.id);assert(b.x>=-1&&b.y>=0&&b.right<=r.viewport.w+1&&b.bottom<=r.viewport.h+1,'button clipped '+b.id)}}
function eventMatch(e,kind){return e.t==='event'&&e.kind===kind}
async function snapshot(p,i,name){try{await p.screenshot({path:path.join(out,name+'-'+(i+1)+'.png'),timeout:10000});}catch(e){report.errors.push('screenshot '+name+': '+e.message)}}
async function ready(p,i){
 phase='client '+(i+1)+' boot script';await wait(p,()=>!!window.SPINBREAK_BOOT?.state,undefined,12000);
 phase='client '+(i+1)+' WebSocket handshake/hello';await wait(p,()=>window.SPINBREAK_BOOT.state.network==='ready',undefined,20000);
 phase='client '+(i+1)+' catalog DOM';await wait(p,()=>window.SPINBREAK_BOOT.state.catalog==='ready'&&document.querySelector('#bladeSelect')?.options.length===12&&document.querySelectorAll('#roster [data-top]').length===12,undefined,12000);
 phase='client '+(i+1)+' 3D renderer';await wait(p,()=>window.SPINBREAK_BOOT.state.renderer==='ready'&&window.SPIN3D_READY&&window.SPINBREAK_RENDER_DIAGNOSTICS?.visualPipeline==='FORGE_SHARED_V11',undefined,20000);
 report.clients[i].startup=await p.evaluate(()=>({...window.SPINBREAK_BOOT.state}));
}
// Real touch input, not DOM click/dispatch or force. Validate stable, enabled, visible,
// unobstructed hit target in two independent layout samples, then send touchscreen input.
async function hitSample(p,id){
 return p.evaluate(id=>{
  const el=document.getElementById(id),s=window.SPINBREAK_3D_BRIDGE?.getMeta?.(),r=el.getBoundingClientRect(),c=getComputedStyle(el);
  const x=r.x+r.width/2,y=r.y+r.height/2,hit=document.elementFromPoint(x,y);
  return {id,x,y,w:r.width,h:r.height,room:s?.room?.code,round:s?.room?.round,status:s?.room?.status,own:s?.ownId,alive:s?.latest?.fighters?.find(f=>f.id===s.ownId)?.alive,target:s?.targetId,seen:window.SPINBREAK_ENTRY_DIAGNOSTICS?.(),visible:r.width>=44&&r.height>=44&&r.x>=0&&r.y>=0&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1&&c.display!=='none'&&c.visibility==='visible'&&Number(c.opacity)>0,enabled:!el.disabled,hit:!!hit&&(hit===el||el.contains(hit)),hitId:hit?.id||hit?.tagName,animations:el.getAnimations().filter(a=>a.playState==='running').length};
 },id);
}
function sameRound(a,b){return a.room===b.room&&a.round===b.round&&a.own===b.own&&b.status==='playing';}
async function checkedTap(p,id,identity){
 const deadline=Date.now()+4500;let prev=null;
 const attempt={id,samples:[]};(report.mobileTouches??=[]).push(attempt);
 while(Date.now()<deadline){
  const now=await hitSample(p,id);attempt.samples.push(now);
  if(!sameRound(identity,now)||!now.alive)throw Error('Touch '+id+' left live round or fighter eliminated');
  if(now.visible&&now.enabled&&now.hit&&!now.animations&&prev&&prev.visible&&prev.enabled&&prev.hit&&!prev.animations&&Math.abs(now.x-prev.x)<.5&&Math.abs(now.y-prev.y)<.5&&Math.abs(now.w-prev.w)<.5&&Math.abs(now.h-prev.h)<.5){
    // Native touchscreen event; no force or synthetic click; verify actual trusted event after it.
    const before=await p.evaluate(()=>window.__qaTouches.length);
    await p.touchscreen.tap(now.x,now.y);
    const clicks=await p.evaluate(n=>window.__qaTouches.slice(n),before);
    attempt.clicks=clicks;assert(clicks.some(c=>c.id===id&&c.trusted),'no trusted click on '+id);attempt.accepted=true;return now;
  }
  prev=now;await sleep(90);
 }
 throw Error('Touch target not stable, enabled and unobstructed: '+id);
}
async function mobileFlow(p,i=3){
 const identity=await hitSample(p,'touchTarget');const initialConnections=wire[i].connections;
 assert(identity.status==='playing'&&identity.alive,'mobile initial fighter not alive');
 const state=identity.seen?.state;assert(state,'hint lifecycle missing');
 report.mobileEntry={identity,initialConnections,rect:await p.evaluate(rectTest)};validateRect(report.mobileEntry.rect);await save();
 if(state.visible){
  assert(state.decision==='offered','unexpected visible hint decision');
  await checkedTap(p,'continuePortrait',identity);
  const after=await p.evaluate(()=>window.SPINBREAK_ENTRY_DIAGNOSTICS());
  assert(after.state.seen&&!after.state.visible&&after.state.decision==='dismissed','hint did not acknowledge actual tap');
  assert(after.history.some(x=>x.reason==='dismiss-click'&&x.trusted),'no trusted dismissal');
  report.mobileEntry.hintResult='dismissed by real touch';report.mobileEntry.afterHint=after;
 }else{
  assert((state.decision==='already-acknowledged'&&state.seen)||(state.decision==='landscape-at-entry'&&state.orientation==='landscape'),'unexpected absent hint: '+JSON.stringify(state));
  report.mobileEntry.hintResult='legitimately absent: '+state.decision;
 }
 await save();
 // Run mobile controls before desktop actions/slow screenshot collection can consume the live round.
 for(const [orientation,w,h,button,action,kind] of [['portrait',390,844,'touchCounter','counter','counter_ready'],['landscape',844,390,'touchGuard','charge','charge'],['portrait',390,844,'touchBurst','burst','skill']]){
  if(p.viewportSize().width!==w||p.viewportSize().height!==h)await p.setViewportSize({width:w,height:h});
  await wait(p,([w,h])=>innerWidth===w&&innerHeight===h&&document.querySelector('#touchController').getBoundingClientRect().height>0,[w,h],4500);
  const r=await p.evaluate(rectTest);validateRect(r);assert(!r.hint,'hint reappeared after acknowledgement or landscape entry');
  const before=await hitSample(p,'touchTarget');assert(sameRound(identity,before)&&before.alive,'round changed during rotation');
  const lock=await checkedTap(p,'touchTarget',identity);
  const target=await p.evaluate(()=>window.SPINBREAK_3D_BRIDGE.getMeta().targetId);
  assert(target&&target!==lock.target,'lock did not change target');
  const sendStart=wire[i].sent.length,eventStart=wire[i].events.length;
  await checkedTap(p,button,identity);
  const deadline=Date.now()+4500;
  while(Date.now()<deadline&&!wire[i].events.slice(eventStart).some(e=>eventMatch(e,kind)&&e.id===identity.own&&e.round===identity.round))await sleep(50);
  const sent=wire[i].sent.slice(sendStart).find(m=>m.t==='input'&&m[action]===true&&m.targetId===target);
  const accepted=wire[i].events.slice(eventStart).find(e=>eventMatch(e,kind)&&e.id===identity.own&&e.round===identity.round);
  const end=await hitSample(p,'touchTarget');
  const entry={orientation,action,rect:r,target,sent,accepted,end};report.rotations.push(entry);await save();
  assert(sent,'actual touch did not send '+action+' with locked target');
  assert(accepted,'server did not accept '+action);
  assert(sameRound(identity,end),'round/identity changed after '+orientation);
  assert.equal(wire[i].connections,initialConnections,'rotation reconnected socket');
 }
 report.checks.orientationLayout=true;report.checks.mobileTouchInput=true;report.checks.mobileServerActions=true;
}
async function startAudioVideo(p){
 await fs.writeFile(captureFile,Buffer.alloc(0));
 await p.evaluate(()=>{
  const canvas=document.querySelector('#stage3d'),audio=window.__qaAudioTap;
  if(!canvas||!audio?.stream?.getAudioTracks().length)throw Error('No actual Web Audio output track');
  const stream=new MediaStream([...canvas.captureStream(24).getVideoTracks(),...audio.stream.getAudioTracks()]);
  const type=['video/webm;codecs=vp8,opus','video/webm'].find(x=>MediaRecorder.isTypeSupported(x));
  const recorder=new MediaRecorder(stream,{mimeType:type,videoBitsPerSecond:2500000,audioBitsPerSecond:96000});
  let pending=Promise.resolve();
  recorder.ondataavailable=e=>{if(e.data.size)pending=pending.then(async()=>{let a=new Uint8Array(await e.data.arrayBuffer()),s='';for(let i=0;i<a.length;i+=8192)s+=String.fromCharCode(...a.subarray(i,i+8192));await window.__qaChunk(btoa(s));});};
  window.__qaRecordStart=performance.now();window.__qaRecorder=recorder;
  window.__qaStop=()=>new Promise((resolve,reject)=>{recorder.onstop=()=>pending.then(resolve,reject);recorder.stop();});
  recorder.start(1000);
 });
 recordingPage=p;recording=true;
}
async function stopAudioVideo(){if(!recording)return;recording=false;await recordingPage.evaluate(()=>window.__qaStop());await audioWrite;}
// Sampling is independent of FFmpeg. Preserve timestamp and server event even if media conversion fails.
function clip(label,e,start){
 if(!e){report.clips[label]={status:'NOT OBSERVED'};return;}
 const offset=(e.receivedPerformance-start)/1000;
 report.clips[label]={status:Number.isFinite(offset)?'SAMPLED; conversion pending':'NO CAPTURE TIMESTAMP',event:e,offsetSeconds:Number.isFinite(offset)?offset:null};
}

try{
 let healthy=false;for(let i=0;i<(process.env.QA_URL?45:100);i++){try{const h=await fetch(url+'/health',{signal:AbortSignal.timeout(5000)});if(h.ok){const info=await h.json();report.health=info;healthy=info.version===expectedVersion;if(healthy)break;}}catch{}await sleep(process.env.QA_URL?2000:150)}assert(healthy,'server health/version failed: '+JSON.stringify(report.health));
 // Four separate Chromium processes, each with its own context, socket and storage.
 for(let i=0;i<clientCount;i++){
  const browser=await chromium.launch({headless:true,args:['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader','--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows','--autoplay-policy=no-user-gesture-required']});browsers.push(browser);
  const ctx=await browser.newContext({viewport:i===3?{width:390,height:844}:recordMode?{width:1000,height:680}:{width:850,height:560},deviceScaleFactor:1,isMobile:i===3,hasTouch:i===3});contexts.push(ctx);
  const data={events:[],ticks:new Map(),results:[],sent:[],connections:0,errors:[],requests:[]};wire.push(data);report.clients.push({client:i+1,errors:data.errors,requests:data.requests});
  if(recordMode&&i===0)await ctx.exposeBinding('__qaChunk',(_,b64)=>{audioWrite=audioWrite.then(()=>fs.appendFile(captureFile,Buffer.from(b64,'base64')));return audioWrite});
  await ctx.addInitScript(({host})=>{
    // Low quality before WebGL initialization prevents four software renderers competing during lobby startup.
    localStorage.setItem('spinbreak-graphics-quality','low');window.__qaPresented=[];window.__qaRenderSamples=[];window.__qaTouches=[];
    document.addEventListener('click',e=>{const id=e.target.closest?.('#continuePortrait,#touchTarget,#touchCounter,#touchGuard,#touchBurst')?.id;if(id)window.__qaTouches.push({id,trusted:e.isTrusted,at:performance.now(),entry:window.SPINBREAK_ENTRY_DIAGNOSTICS?.()});},true);
    setInterval(()=>{const d=window.SPINBREAK_RENDER_DIAGNOSTICS,s=window.SPINBREAK_3D_BRIDGE?.getMeta?.();if(s?.room?.status==='playing'&&d?.serverFighters===4&&window.__qaRenderSamples.length<1200){window.__qaRenderSamples.push({t:s.latest?.time,models:d.models,alive:[...d.activeModels],framed:[...(d.framedIds||[])],missing:[...d.missingModels],own:d.own});}},200);
    window.addEventListener('spinbreak-impact',e=>window.__qaPresented.push({...e.detail,receivedPerformance:performance.now()}));
    // Test-only audio tap: same actual compressor output, not replacement/synthetic QA audio.
    if(host){const C=window.AudioContext||window.webkitAudioContext;if(C){const make=C.prototype.createDynamicsCompressor;C.prototype.createDynamicsCompressor=function(){const compressor=make.call(this);const dest=this.createMediaStreamDestination();compressor.connect(dest);window.__qaAudioTap=dest;return compressor;};}}
  },{host:recordMode&&i===0});
  const p=await ctx.newPage();pages.push(p);
  p.on('pageerror',e=>data.errors.push('page: '+e.message));p.on('console',m=>{if(m.type()==='error')data.errors.push('console: '+m.text().slice(0,250));});
  p.on('requestfailed',r=>data.requests.push({url:r.url(),failure:r.failure()?.errorText}));
  p.on('response',r=>{if(r.status()>=400)data.requests.push({url:r.url(),status:r.status()});});
  p.on('websocket',ws=>{data.connections++;ws.on('framereceived',frame=>{try{let m=JSON.parse(String(frame.payload));if(m.t==='event')data.events.push(m);if(m.t==='tick')data.ticks.set(m.seq,m);if(m.t==='result')data.results.push(m);if(m.t==='hello')report.clients[i].wireHello={id:m.id,tops:m.tops?.length};}catch{}});ws.on('framesent',frame=>{try{data.sent.push(JSON.parse(String(frame.payload)))}catch{}});});
  phase='client '+(i+1)+' navigation';await p.goto(url,{waitUntil:'commit',timeout:15000});await ready(p,i);
  await p.locator('#playerName').fill('QA-'+(i+1));await p.selectOption('#bladeSelect',tops[i]);await p.selectOption('#coreSelect',['tungsten','alloy','carbon','alloy'][i]);await p.selectOption('#cameraMode','arena');
  await save();
 }
 report.checks.startup=true;
 const host=pages[0];phase='create/join';
 await host.locator('#btnCreate').click();await wait(host,()=>window.SPINBREAK_3D_BRIDGE.getState().room?.code);
 const code=await host.evaluate(()=>window.SPINBREAK_3D_BRIDGE.getState().room.code);
 for(let i=1;i<clientCount;i++){await pages[i].locator('#roomInput').fill(code);await pages[i].locator('#btnJoin').click();await wait(pages[i],c=>window.SPINBREAK_3D_BRIDGE.getState().room?.code===c,code);}
 if(recordMode){await host.selectOption('#botCount','3');await wait(host,()=>{const r=window.SPINBREAK_3D_BRIDGE.getState().room;return r?.players.length===1&&r.bots===3});}else await wait(host,()=>{let r=window.SPINBREAK_3D_BRIDGE.getState().room;return r?.players.length===4&&r.bots===0});
 await host.selectOption('#arenaSelect','colosseum');await host.selectOption('#chaosSelect','on');
 if(recordMode){await host.locator('#musicVolume').fill('0');await host.locator('#btnSound').click();await wait(host,()=>window.SPINBREAK_FORGE_AUDIO?.diagnostics?.context==='running'&&window.SPINBREAK_FORGE_AUDIO.diagnostics.decoded>0&&window.__qaAudioTap?.stream?.getAudioTracks().length);await host.locator('#stageFrame').scrollIntoViewIfNeeded();await startAudioVideo(host);}
 phase='start four-client match';await host.locator('#btnStart').scrollIntoViewIfNeeded();report.entryBefore=await host.evaluate(rectTest);await host.locator('#btnStart').click();
 // Mobile flow begins immediately on first live tick rather than waiting for all desktop renderers.
 if(!recordMode){
  const mobile=pages[3];
  mobileTask=(async()=>{try{
   await wait(mobile,()=>{const s=window.SPINBREAK_3D_BRIDGE?.getMeta?.();return s?.room?.status==='playing'&&s.latest?.fighters?.some(f=>f.id===s.ownId&&f.alive)&&document.activeElement?.id==='stageFrame'&&document.querySelectorAll('#fightHud .hud-card').length===4;},undefined,10000);
   await mobileFlow(mobile);
  }catch(e){report.errors.push('mobile entry/rotation: '+e.message);try{report.mobileFailure={rect:await mobile.evaluate(rectTest),touches:await mobile.evaluate(()=>window.__qaTouches)};await save();}catch(err){report.errors.push('mobile failure state: '+err.message);}await snapshot(mobile,3,'mobile-failure');}})();
  await Promise.all(pages.slice(0,3).map(p=>wait(p,()=>document.body.classList.contains('round-playing')&&document.activeElement?.id==='stageFrame'&&document.querySelectorAll('#fightHud .hud-card').length===4)));
  report.entry=await Promise.all(pages.slice(0,3).map(p=>p.evaluate(rectTest)));
  for(let i=0;i<3;i++){const v=report.entry[i];assert(v.stage.y>=-1&&v.stage.bottom<=v.viewport.h+1,'stage outside viewport after start client '+i+': '+JSON.stringify(v));assert(v.hud.bottom<=v.stage.y+1,'HUD overlaps arena');assert(v.banner.bottom<=v.stage.y+1,'banner overlaps arena');}
  report.checks.autoEntry=true;report.checks.stageKeyboardFocus=true;
  await mobileTask;
  if(report.mobileEntry?.rect){report.entry.push(report.mobileEntry.rect);report.checks.mobileDock=true;}
  await save();
  // No screenshots before the critical taps; capture after the orientation sequence.
  entryCaptures=Promise.all([snapshot(host,0,'desktop-after-entry'),snapshot(mobile,3,'portrait-after-rotation')]);
  await Promise.all(pages.slice(0,3).map(async p=>{await p.keyboard.press('Tab');await p.keyboard.press('Space');}));
 }
 await Promise.all(pages.map(p=>wait(p,()=>{let d=window.SPINBREAK_RENDER_DIAGNOSTICS;return d?.serverFighters===4&&d.models===4&&d.own?.present&&d.own?.model},undefined,18000)));
 for(let i=0;i<clientCount;i++){const d=await pages[i].evaluate(()=>window.SPINBREAK_RENDER_DIAGNOSTICS);assert.equal(d.missingModels.length,0);assert(d.own.meshCount>0);if(d.own.alive)assert(d.own.visible);report.clients[i].initial=d;}
 report.checks.fourRegisteredModels=true;
 phase='play to natural result';
 let wave=0;const deadline=Date.now()+140000;
 while(Date.now()<deadline&&!wire.every(w=>w.results.length)){
   await Promise.all(pages.map(async(p,i)=>{
    const s=await p.evaluate(()=>{let s=window.SPINBREAK_3D_BRIDGE.getState();return {me:s.latest?.fighters?.find(f=>f.id===s.ownId),status:s.room?.status,diag:window.SPINBREAK_RENDER_DIAGNOSTICS};});
    if(s.status!=='playing')return;
    const d=s.diag;if(d){const samples=report.clients[i].samples||(report.clients[i].samples=[]);samples.push({alive:d.activeModels,framed:d.framedIds,missing:d.missingModels,own:d.own});}
    if(!s.me?.alive)return;
    if(i===3){/* Mobile acceptance actions already sent in the same round. Let remaining battle run naturally. */}
    else{if(wave%3===0)await p.keyboard.press('Tab');if(s.me.chargeCd<.08)await p.keyboard.press('Space');if(wave%5===0&&s.me.cool<.08)await p.keyboard.press('j');if(wave%7===0&&s.me.counterCd<.08)await p.keyboard.press('k');}
   }));wave++;await sleep(750);
 }
 assert(wire.every(w=>w.results.length),'not all four clients received results');await entryCaptures;
 await Promise.all(pages.map(p=>wait(p,()=>window.SPINBREAK_3D_BRIDGE.getState().room?.status==='results'&&!document.querySelector('#centerOverlay').classList.contains('hidden'))));await sleep(900);
 report.checks.desktopKeyboardInput=wire.slice(0,3).every(w=>w.sent.some(m=>m.t==='input'));if(!recordMode){if(!report.checks.desktopKeyboardInput)report.errors.push('desktop did not send keyboard action');if(!report.checks.mobileTouchInput||!report.checks.mobileServerActions||report.rotations.length!==3)report.errors.push('mobile live rotation/actions not fully verified');}
 const ranks=wire.map(w=>JSON.stringify(w.results.at(-1).results));assert(ranks.every(x=>x===ranks[0]));assert.equal(wire[0].results.at(-1).results.length,4);report.ranks=wire[0].results.at(-1).results;report.checks.sameRanks=true;
 const common=[...wire[0].ticks.keys()].filter(seq=>wire.every(w=>w.ticks.has(seq)));assert(common.length>=10);
 for(const seq of common.filter((_,i)=>i%15===0)){const p=JSON.stringify(wire[0].ticks.get(seq));assert(wire.every(w=>JSON.stringify(w.ticks.get(seq))===p),'snapshot mismatch '+seq);}
 report.checks.commonSnapshots=common.length;
 const important=wire[0].events.filter(e=>e.kind==='ko'||(e.kind==='hit'&&e.impactTier==='heavy')||(['anomaly_warning','anomaly_start','anomaly_end'].includes(e.kind)&&e.anomaly?.kind==='blackhole'));report.events=important;
 for(let i=0;i<clientCount;i++){
  const p=pages[i],received=new Set(wire[i].events.map(key)),presented=await p.evaluate(()=>window.__qaPresented),shown=new Set(presented.map(key));const missingWire=important.filter(e=>!received.has(key(e))),missingPresented=important.filter(e=>!shown.has(key(e)));
  report.clients[i].sync={missingWire,missingPresented};if(missingWire.length||missingPresented.length)report.errors.push('Missing event on client '+i);
  const samples=await p.evaluate(()=>window.__qaRenderSamples);report.clients[i].samples=samples;report.clients[i].frameVisibility={samples:samples.length,allFourAliveAndFramed:samples.filter(s=>s.alive?.length===4&&s.framed?.length===4).length,notFramed:samples.filter(s=>s.alive?.some(id=>!s.framed?.includes(id))).length,missingModels:samples.filter(s=>s.missing?.length).length,connections:wire[i].connections};
  assert(!report.clients[i].frameVisibility.missingModels,'missing living model '+i);
  
 }
 report.checks.eventsSynchronized=report.clients.every(c=>!c.sync?.missingWire?.length&&!c.sync?.missingPresented?.length);report.checks.completeRound=true;
 report.checks.allFourVisiblePerClient=report.clients.every(c=>c.frameVisibility?.allFourAliveAndFramed>0);if(!report.checks.allFourVisiblePerClient)report.errors.push('Missing evidence of all four live framed rotors on at least one client');
 if(recordMode){const presented=await host.evaluate(()=>window.__qaPresented);const recordStart=await host.evaluate(()=>window.__qaRecordStart);
 await stopAudioVideo();report.rawRecording={file:path.basename(captureFile),recordStart,bytes:(await fs.stat(captureFile)).size};
 const glancing=presented.find(e=>e.kind==='hit'&&e.impactTier==='light'&&e.contact?.alignment<=.45&&e.contact?.tangent>0);
 const heavy=presented.find(e=>e.kind==='hit'&&e.impactTier==='heavy'&&e.critical&&e.contact?.alignment>=.8&&e.contact?.approach>=4&&e.contact?.rebound>0);
 const wall=presented.find(e=>e.kind==='wall'&&e.contact?.approach>0&&e.contact?.rebound>0);
 const ringout=presented.find(e=>e.kind==='ko'&&e.reason==='擊出場外');
 const hole=presented.find(e=>e.kind==='anomaly_start'&&e.anomaly?.kind==='blackhole');
 for(const [label,e] of [['01-light-contact',glancing],['02-charged-heavy-contact',heavy],['03-wall-rebound',wall],['04-real-ringout',ringout],['05-blackhole',hole]])clip(label,e,recordStart);
 report.checks.observed={light:!!glancing,chargedHeavy:!!heavy,wall:!!wall,ringout:!!ringout,blackhole:!!hole};
 report.checks.audioDiagnostics=await host.evaluate(()=>window.SPINBREAK_FORGE_AUDIO?.diagnostics);
 for(const [k,v] of Object.entries(report.checks.observed))if(!v)report.errors.push('Not observed in real match: '+k);
 }
 if(report.clients.some(c=>c.frameVisibility?.notFramed))report.errors.push('One or more sampled live fighter positions outside framing margin');
 if(report.clients.some(c=>c.errors.some(e=>e.startsWith('page:'))))report.errors.push('Client runtime exception');
 
}catch(e){report.errors.push(phase+': '+String(e.stack||e));console.error(phase,e);for(const i of [...pages.keys()].reverse()){const p=pages[i];try{report.clients[i].failureGeometry=await p.evaluate(rectTest);report.clients[i].failedState=await p.evaluate(()=>({boot:window.SPINBREAK_BOOT?.state,dom:document.readyState,roster:document.querySelectorAll('#roster [data-top]').length,ready:window.SPIN3D_READY,diagnostics:window.SPINBREAK_RENDER_DIAGNOSTICS,network:document.querySelector('#netState')?.textContent,detail:document.querySelector('#startupDetail')?.textContent,entry:window.SPINBREAK_ENTRY_DIAGNOSTICS?.(),room:window.SPINBREAK_3D_BRIDGE?.getMeta?.().room}));}catch{}await snapshot(p,i,'failed');}}
finally{try{await stopAudioVideo();}catch(e){report.errors.push('recording: '+e.message)}if(recordMode){try{report.rawRecording={...(report.rawRecording||{}),file:path.basename(captureFile),bytes:(await fs.stat(captureFile)).size};}catch(e){report.rawRecording={error:e.message};}report.rawServerEvents=wire[0]?.events||[];try{report.rawPresentedEvents=await recordingPage?.evaluate(()=>window.__qaPresented)||[];report.rawRecording.recordStart=await recordingPage?.evaluate(()=>window.__qaRecordStart);}catch(e){report.captureEvidenceError=e.message;}}await Promise.all(contexts.map(c=>c.close().catch(()=>{})));await Promise.all(browsers.map(b=>b.close().catch(()=>{})));server?.kill();await save();}
console.log('RC1.5 ACCEPTANCE',JSON.stringify({checks:report.checks,rotations:report.rotations.map(r=>r.orientation),clips:Object.fromEntries(Object.entries(report.clips).map(([k,v])=>[k,v.status])),errors:report.errors}));
if(report.errors.length)process.exitCode=1;
