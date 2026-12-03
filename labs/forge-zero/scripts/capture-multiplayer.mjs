import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import {appendFileSync} from 'node:fs';
import path from 'node:path';
import {spawn,execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {readEntryPage,observeEntryBrowser,directEntryBrowser,entryRecorder,summarizeEntry} from './entry-gate.mjs';

const out=path.resolve(process.env.QA_OUT||'captures-nextgen'),url=process.env.QA_URL||'http://127.0.0.1:31863';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const recordMode=process.env.QA_MODE==='record',startOnly=process.env.QA_MODE==='start',solo=process.env.QA_MODE==='solo';
const clientCount=recordMode||solo?1:4;
const expectedVersion=process.env.QA_EXPECT_VERSION||'11.0-rc1.7';
await fs.mkdir(out,{recursive:true});
const report={mode:recordMode?'single-renderer real match with 3 server bots':startOnly?'four public 3D browsers: short start gate only':solo?'single desktop foreground, NO recording':'four independent browsers, NO recording',device:'Chromium touch/mobile emulation ONLY; no real iPhone',url,checks:{},clients:[],rotations:[],events:[],clips:{},errors:[]};
const server=process.env.QA_URL?null:spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31863',HOST:'127.0.0.1'},stdio:'inherit'});
const browsers=[],pages=[],contexts=[],wire=[],touchSessions=[];let entryCaptures=null;const entryLog=entryRecorder(out,report);let gateCode=null,gateRound=null;
const inputQA=!recordMode&&!solo&&!startOnly;
const tops=inputQA?['phoenix','behemoth','glacier','solar']:['phoenix','behemoth','lynx','solar'];
const auditFile=path.join(out,'input-events.ndjson');
function audit(i,row){const record={client:i+1,receivedAt:Date.now(),...row};(report.clients[i].audit??=[]).push(record);appendFileSync(auditFile,JSON.stringify(record)+'\n');return record;}
const key=e=>e.round+':'+e.seq;
const captureFile=path.join(out,'actual-game-with-audio.webm');
let audioWrite=Promise.resolve(),recording=false,recordingPage,phase='health';
let saveChain=Promise.resolve();const save=()=>{const data=JSON.stringify(report,null,2);saveChain=saveChain.then(()=>fs.writeFile(path.join(out,'results.json'),data));return saveChain;};
const bounded=(promise,ms,label)=>{let timer;return Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error(label+' exceeded '+ms+'ms')),ms)})]).finally(()=>clearTimeout(timer));};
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
 return bounded(p.evaluate(id=>{
  const el=document.getElementById(id),s=window.SPINBREAK_3D_BRIDGE?.getMeta?.(),r=el.getBoundingClientRect(),c=getComputedStyle(el);
  const x=r.x+r.width/2,y=r.y+r.height/2,hit=document.elementFromPoint(x,y);
  return {id,x,y,w:r.width,h:r.height,room:s?.room?.code,round:s?.room?.round,status:s?.room?.status,own:s?.ownId,alive:s?.latest?.fighters?.find(f=>f.id===s.ownId)?.alive,target:s?.targetId,visibility:document.visibilityState,hasFocus:document.hasFocus(),seen:window.SPINBREAK_ENTRY_DIAGNOSTICS?.(),visible:r.width>=44&&r.height>=44&&r.x>=0&&r.y>=0&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1&&c.display!=='none'&&c.visibility==='visible'&&Number(c.opacity)>0,enabled:!el.disabled,hit:!!hit&&(hit===el||el.contains(hit)),hitId:hit?.id||hit?.tagName,animations:el.getAnimations().filter(a=>a.playState==='running').length};
 },id),2500,'hit geometry '+id);
}
function sameRound(a,b){return a.room===b.room&&a.round===b.round&&a.own===b.own&&b.status==='playing';}
async function checkedTap(p,id,identity){
 const deadline=Date.now()+4500;let prev=null;
 const attempt={id,samples:[],commands:[],startedAt:Date.now()};(report.mobileTouches??=[]).push(attempt);
 while(Date.now()<deadline){
  const now=await hitSample(p,id);attempt.samples.push(now);
  if(!sameRound(identity,now)||!now.alive||now.visibility!=='visible'||!now.hasFocus)throw Error('Touch '+id+' left live round or fighter eliminated');
  if(now.visible&&now.enabled&&now.hit&&!now.animations&&prev&&prev.visible&&prev.enabled&&prev.hit&&!prev.animations&&Math.abs(now.x-prev.x)<.5&&Math.abs(now.y-prev.y)<.5&&Math.abs(now.w-prev.w)<.5&&Math.abs(now.h-prev.h)<.5){
    // Native touchscreen event; no force or synthetic click; verify actual trusted event after it.
    // CDP uses Chromium's actual touch input pipeline, not DOM dispatch or force.
    // Log each command before invoking it, and its eventual acknowledgement separately.
    const i=pages.indexOf(p),session=touchSessions[i],rows=report.clients[i].audit;
    const startIndex=rows.length;attempt.sentAt=Date.now();attempt.point={x:now.x,y:now.y};attempt.auditStart=startIndex;await save();
    const command=async(type,touchPoints)=>{
      const item={type,requestedAt:Date.now(),touchPoints};attempt.commands.push(item);audit(i,{kind:'cdp-request',id,...item});
      const pending=session.send('Input.dispatchTouchEvent',{type,touchPoints}).then(()=>{item.ackAt=Date.now();audit(i,{kind:'cdp-ack',id,type,ackAt:item.ackAt});},e=>{item.error=e.message;audit(i,{kind:'cdp-error',id,type,error:e.message});throw e;});
      await bounded(pending,Math.max(1,deadline-Date.now()),type+' '+id);
    };
    try{
      await command('touchStart',[{x:now.x,y:now.y,id:1,radiusX:1,radiusY:1}]);
      await command('touchEnd',[]);
      while(Date.now()<deadline&&!rows.slice(startIndex).some(x=>x.kind==='dom-input'&&x.type==='click'&&x.id===id&&x.trusted))await sleep(40);
      attempt.domEvents=rows.slice(startIndex).filter(x=>x.kind==='dom-input');
      assert(attempt.domEvents.some(x=>x.type==='click'&&x.id===id&&x.trusted),'native touch acknowledged but no trusted click on '+id);
      attempt.accepted=true;return now;
    }catch(e){attempt.error=e.message;attempt.domEvents=rows.slice(startIndex).filter(x=>x.kind==='dom-input');await save();throw e;}
    finally{attempt.finishedAt=Date.now();await save();}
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
  const r=await bounded(p.evaluate(rectTest),2500,'rotation layout');const rotationAttempt={orientation,action,rect:r};(report.rotationAttempts??=[]).push(rotationAttempt);await save();validateRect(r);assert(!r.hint,'hint reappeared after acknowledgement or landscape entry');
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
  const entry={orientation,action,rect:r,target,sent,accepted,end};Object.assign(rotationAttempt,entry);report.rotations.push(entry);await save();
  assert(sent,'actual touch did not send '+action+' with locked target');
  assert(accepted,'server did not accept '+action);
  assert(sameRound(identity,end),'round/identity changed after '+orientation);
  assert.equal(wire[i].connections,initialConnections,'rotation reconnected socket');
 }
 report.checks.orientationLayout=true;report.checks.mobileTouchInput=true;report.checks.mobileServerActions=true;
}
async function foregroundDesktop(i){
 const p=pages[i],w=wire[i];if(!inputQA)await bounded(p.bringToFront(),2500,'desktop foreground');const before=await bounded(p.evaluate(readEntryPage),2500,'desktop live checkpoint');
 const proof={client:i+1,before};(report.desktopForeground??=[]).push(proof);await save();
 assert(before.status==='playing'&&before.visibility==='visible'&&before.hasFocus&&before.hudVisible&&before.arenaVisible,'foreground desktop is not visible/focused');
 // Do not inject element focus or click the canvas to hide an entry regression.
 assert(before.activeElement==='stageFrame','desktop stage does not retain entry focus');
 assert(before.actor?.alive,'desktop fighter eliminated before foreground verification');
 const sendStart=w.sent.length,eventStart=w.events.length;
 await bounded(p.keyboard.press('Tab'),2500,'desktop lock key');await bounded(p.keyboard.press('Space'),2500,'desktop charge key');
 const deadline=Date.now()+4500;
 while(Date.now()<deadline&&!w.events.slice(eventStart).some(e=>e.kind==='charge'&&e.id===before.playerId&&e.round===before.round))await sleep(50);
 proof.sent=w.sent.slice(sendStart).find(x=>x.t==='input'&&x.charge===true);
 proof.server=w.events.slice(eventStart).find(e=>e.kind==='charge'&&e.id===before.playerId&&e.round===before.round);
 proof.after=await bounded(p.evaluate(readEntryPage),2500,'desktop post-action state');proof.accepted=!!(proof.sent&&proof.server&&proof.after.room===before.room&&proof.after.round===before.round&&proof.after.hasFocus);
 await save();assert(proof.accepted,'keyboard charge not accepted in focused desktop');
}
async function measureCadence(p){
 const begin=await p.evaluate(()=>({at:performance.now(),perf:window.SPINBREAK_PERF.snapshot(),status:window.SPINBREAK_3D_BRIDGE.getMeta().room.status,hud:document.querySelector('#graphicsFps').textContent,visibility:document.visibilityState,hasFocus:document.hasFocus()}));
 // Existing production counters, no GPU fences, no screen recording, no quality change.
 await sleep(5000);
 const end=await p.evaluate(()=>({at:performance.now(),perf:window.SPINBREAK_PERF.snapshot(),status:window.SPINBREAK_3D_BRIDGE.getMeta().room.status,hud:document.querySelector('#graphicsFps').textContent,visibility:document.visibilityState,hasFocus:document.hasFocus()}));
 const elapsed=(end.perf.foregroundMs-begin.perf.foregroundMs)/1000,render=end.perf.renderCount-begin.perf.renderCount,raf=(end.perf.groups.rafInterval?.count||0)-(begin.perf.groups.rafInterval?.count||0);
 report.cadence={begin,end,foregroundSeconds:elapsed,renderSubmissions:render,rafIntervals:raf,renderFps:elapsed>0?render/elapsed:null,rafHz:elapsed>0?raf/elapsed:null,valid:begin.status==='playing'&&end.status==='playing'&&begin.hasFocus&&end.hasFocus&&begin.visibility==='visible'&&end.visibility==='visible'&&begin.perf.visibleChanges===end.perf.visibleChanges&&elapsed>0};
 await save();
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
  const data={events:[],ticks:new Map(),results:[],sent:[],connections:0,errors:[],requests:[]};wire.push(data);report.clients.push({client:i+1,errors:data.errors,requests:data.requests,entryWire:[],entryBrowser:[],audit:[]});
  if(inputQA)await ctx.exposeBinding('__qaAudit',(_,row)=>audit(i,row));
  if(!recordMode){await ctx.exposeBinding('__qaEntryTrace',(_,row)=>entryLog.browser(i,row));await ctx.addInitScript({content:'('+observeEntryBrowser.toString()+')('+readEntryPage.toString()+');'});if(!solo&&!startOnly)await ctx.addInitScript({content:'('+directEntryBrowser.toString()+')('+readEntryPage.toString()+');'});}
  if(recordMode&&i===0)await ctx.exposeBinding('__qaChunk',(_,b64)=>{audioWrite=audioWrite.then(()=>fs.appendFile(captureFile,Buffer.from(b64,'base64')));return audioWrite});
  await ctx.addInitScript(({host})=>{
    // Low quality before WebGL initialization prevents four software renderers competing during lobby startup.
    localStorage.setItem('spinbreak-graphics-quality','low');window.__qaPresented=[];window.__qaRenderSamples=[];window.__qaTouches=[];
    const emit=row=>{if(window.__qaAudit)Promise.resolve(window.__qaAudit({browserAt:Date.now(),browserMs:performance.now(),visibility:document.visibilityState,hasFocus:document.hasFocus(),...row})).catch(()=>{});};
    const controls='#continuePortrait,#touchTarget,#touchCounter,#touchGuard,#touchBurst';
    for(const type of ['touchstart','touchend','touchcancel','pointerdown','pointerup','pointercancel','click','keydown','keyup'])document.addEventListener(type,e=>{
      const id=e.target.closest?.(controls)?.id??null;
      if(type==='click'&&id)window.__qaTouches.push({id,trusted:e.isTrusted,at:performance.now(),entry:window.SPINBREAK_ENTRY_DIAGNOSTICS?.()});
      const state=window.SPINBREAK_3D_BRIDGE?.getMeta?.();if(state?.room?.status!=='playing')return;
      if(type.startsWith('key')&&![' ','Tab','j','k'].includes(e.key))return;
      const p=e.changedTouches?.[0]??e;
      emit({kind:'dom-input',type,id,target:e.target.id||e.target.tagName,trusted:e.isTrusted,x:p.clientX,y:p.clientY,key:e.key,pointerType:e.pointerType,room:state.room.code,round:state.room.round,playerId:state.ownId,entry:window.SPINBREAK_ENTRY_DIAGNOSTICS?.()});
    },{capture:true,passive:true});
    // Observe native WebSocket delivery before application handling. No mutation, delay, or replay of messages.
    if(window.__qaAudit){const Native=window.WebSocket;window.WebSocket=new Proxy(Native,{construct(target,args,newTarget){const socket=Reflect.construct(target,args,newTarget);socket.addEventListener('message',e=>{try{const m=JSON.parse(e.data);if(m.t==='event'||m.t==='result')emit({kind:'browser-wire',message:m});}catch{}});return socket;}});}

    setInterval(()=>{const d=window.SPINBREAK_RENDER_DIAGNOSTICS,s=window.SPINBREAK_3D_BRIDGE?.getMeta?.();if(s?.room?.status==='playing'&&d?.serverFighters===4&&window.__qaRenderSamples.length<1200){window.__qaRenderSamples.push({t:s.latest?.time,seq:s.latest?.seq,renderCount:window.SPINBREAK_PERF?.snapshot?.().renderCount,models:d.models,alive:[...d.activeModels],framed:[...(d.framedIds||[])],missing:[...d.missingModels],own:d.own});}},200);
    window.addEventListener('spinbreak-impact',e=>{const m={...e.detail,receivedPerformance:performance.now()};window.__qaPresented.push(m);emit({kind:'presented',message:m});});
    // Test-only audio tap: same actual compressor output, not replacement/synthetic QA audio.
    if(host){const C=window.AudioContext||window.webkitAudioContext;if(C){const make=C.prototype.createDynamicsCompressor;C.prototype.createDynamicsCompressor=function(){const compressor=make.call(this);const dest=this.createMediaStreamDestination();compressor.connect(dest);window.__qaAudioTap=dest;return compressor;};}}
  },{host:recordMode&&i===0});
  const p=await ctx.newPage();pages.push(p);if(inputQA&&i===3)touchSessions[i]=await ctx.newCDPSession(p);
  p.on('pageerror',e=>data.errors.push('page: '+e.message));p.on('console',m=>{if(m.type()==='error')data.errors.push('console: '+m.text().slice(0,250));});
  p.on('requestfailed',r=>data.requests.push({url:r.url(),failure:r.failure()?.errorText}));
  p.on('response',r=>{if(r.status()>=400)data.requests.push({url:r.url(),status:r.status()});});
  p.on('websocket',ws=>{data.connections++;ws.on('framereceived',frame=>{try{let m=JSON.parse(String(frame.payload));entryLog.wire(i,'received',m);if(m.t==='event'){data.events.push(m);if(inputQA)audit(i,{kind:'wire-received',message:m});}if(m.t==='tick')data.ticks.set(m.seq,m);if(m.t==='result')data.results.push(m);if(m.t==='hello')report.clients[i].wireHello={id:m.id,tops:m.tops?.length};}catch{}});ws.on('framesent',frame=>{try{const m=JSON.parse(String(frame.payload));data.sent.push(m);if(inputQA&&m.t==='input')audit(i,{kind:'wire-sent',message:m});entryLog.wire(i,'sent',m)}catch{}});});
  phase='client '+(i+1)+' navigation';await p.goto(url,{waitUntil:'commit',timeout:15000});await ready(p,i);
  await p.locator('#playerName').fill('QA-'+(i+1));await p.selectOption('#bladeSelect',tops[i]);await p.selectOption('#coreSelect',inputQA?'tungsten':['tungsten','alloy','carbon','alloy'][i]);if(inputQA){await p.selectOption('#ratchetSelect','wide7');await p.selectOption('#bitSelect','needle');await p.locator('#launchPower').fill('55');await p.locator('#launchAngle').fill('0');await p.selectOption('#launchLane','0');}await p.selectOption('#cameraMode','arena');
  await save();
 }
 report.checks.startup=true;
 const host=pages[0];phase='create/join';
 await host.locator('#btnCreate').click();await wait(host,()=>window.SPINBREAK_3D_BRIDGE.getState().room?.code);
 const code=await host.evaluate(()=>window.SPINBREAK_3D_BRIDGE.getState().room.code);
 for(let i=1;i<clientCount;i++){await pages[i].locator('#roomInput').fill(code);await pages[i].locator('#btnJoin').click();await wait(pages[i],c=>window.SPINBREAK_3D_BRIDGE.getState().room?.code===c,code);}
 if(recordMode||solo){await host.selectOption('#botCount','3');await wait(host,()=>{const r=window.SPINBREAK_3D_BRIDGE.getState().room;return r?.players.length===1&&r.bots===3});}else await wait(host,()=>{let r=window.SPINBREAK_3D_BRIDGE.getState().room;return r?.players.length===4&&r.bots===0});
 await host.selectOption('#arenaSelect',inputQA?'vortex':'colosseum');await host.selectOption('#chaosSelect',inputQA?'off':'on');
 if(inputQA){report.testConfig={arena:'vortex',chaos:false,launch:{power:55,angle:0,lane:0},ratchet:'wide7',bit:'needle',core:'tungsten',tops,reason:'existing low-drive stable equipment and four bumpers; no guarantee against KO'};report.preStartForeground=[];for(let i=0;i<clientCount;i++){await bounded(pages[i].bringToFront(),2500,'pre-start foreground '+(i+1));report.preStartForeground.push({client:i+1,...await bounded(pages[i].evaluate(()=>({visible:document.visibilityState,hasFocus:document.hasFocus(),own:window.SPINBREAK_3D_BRIDGE.getMeta().ownId})),2500,'pre-start focus '+(i+1))});}await save();assert(report.preStartForeground.every(x=>x.visible==='visible'&&x.hasFocus),'separate browser not focused before start');}
 if(recordMode){await host.locator('#musicVolume').fill('0');await host.locator('#btnSound').click();await wait(host,()=>window.SPINBREAK_FORGE_AUDIO?.diagnostics?.context==='running'&&window.SPINBREAK_FORGE_AUDIO.diagnostics.decoded>0&&window.__qaAudioTap?.stream?.getAudioTracks().length);await host.locator('#stageFrame').scrollIntoViewIfNeeded();await startAudioVideo(host);}
 phase='start four-client match';await host.locator('#btnStart').scrollIntoViewIfNeeded();report.entryBefore=await host.evaluate(rectTest);
 if(!recordMode){
  phase='four clients pre-start readiness';
  const before=await Promise.all(pages.map(p=>p.evaluate(()=>{const s=window.SPINBREAK_3D_BRIDGE.getMeta();return {own:s.ownId,room:s.room,visibility:document.visibilityState,focus:document.activeElement?.id,boot:window.SPINBREAK_BOOT?.state,entry:window.SPINBREAK_ENTRY_DIAGNOSTICS?.()};})));
  report.preStart=before;gateCode=code;gateRound=before[0].room.round+1;report.expectedStart={room:gateCode,round:gateRound,at:Date.now()};await save();
  const ids=before.map(x=>x.own);assert.equal(new Set(ids).size,clientCount,'duplicate client identities');
  const lobbyReady=x=>x.room?.code===code&&x.room?.round===gateRound-1&&x.room?.status==='lobby'&&x.room?.bots===(solo?3:0)&&x.room?.players.length===clientCount&&x.room?.players.every(p=>p.ready===true&&p.connected===true)&&ids.every(id=>x.room.players.some(p=>p.id===id))&&x.visibility==='visible'&&x.boot?.renderer==='ready';
  // Record the initial state even if a late lobby update is still in flight.
  if(!before.every(lobbyReady)){
   const deadline=Date.now()+10000;while(Date.now()<deadline&&!report.clients.every(c=>c.entryBrowser.some(x=>x.stage==='lobby-ready'&&x.room===code&&x.round===gateRound-1))){await sleep(100);}
   report.preStartFinal=await Promise.all(pages.map(p=>p.evaluate(()=>{const s=window.SPINBREAK_3D_BRIDGE.getMeta();return {own:s.ownId,room:s.room,visibility:document.visibilityState,focus:document.activeElement?.id,boot:window.SPINBREAK_BOOT?.state,entry:window.SPINBREAK_ENTRY_DIAGNOSTICS?.()};})));await save();
  }
  assert((report.preStartFinal||before).every(lobbyReady),'four clients not all ready in same lobby');if(inputQA){const actual=(report.preStartFinal||before).map(x=>x.room);assert(actual.every(room=>room.arena==='vortex'&&room.chaos===false&&room.players.every(p=>p.build.core==='tungsten'&&p.build.bit==='needle'&&p.build.ratchet==='wide7'&&p.launch.power===55&&p.launch.angle===0&&p.launch.lane===0)),'server did not confirm test configuration');}report.checks.preStartReady=true;
 }
 phase='start four-client match';await host.locator('#btnStart').click({timeout:20000});
 // A bounded, standalone start gate driven by independently captured evidence.
 // No mobile task or screenshot is allowed to run while this gate is pending.
 if(!recordMode){
  phase='four-client start gate';const sent=report.clients[0].entryWire.find(x=>x.stage==='start'&&x.direction==='sent');
  report.startSent=sent||null;await save();assert(sent,'host click did not send start');
  const deadline=sent.receivedAt+20000;
  const full=!solo&&!startOnly;
  // Each independent browser starts input on its own current live checkpoint. Join every task before cleanup.
  const actionTasks=full?pages.map(async(p,i)=>{try{
    let direct;while(Date.now()<deadline){direct=report.clients[i].entryBrowser.find(x=>x.event==='direct-live-checkpoint'&&x.room===gateCode&&x.round===gateRound&&x.receivedAt<=deadline);if(direct)break;await sleep(50);}
    assert(direct,'no timely direct live checkpoint');assert(direct.detail.inputReady,'fighter or controls not ready at checkpoint');
    if(i===3){report.mobileForeground=await bounded(p.evaluate(readEntryPage),2500,'mobile live foreground');assert(report.mobileForeground.room===gateCode&&report.mobileForeground.round===gateRound&&report.mobileForeground.status==='playing'&&report.mobileForeground.visibility==='visible'&&report.mobileForeground.hasFocus&&report.mobileForeground.hudVisible&&report.mobileForeground.arenaVisible,'mobile foreground not live and visible');await mobileFlow(p);report.checks.mobileDock=true;}
    else await foregroundDesktop(i);
  }catch(err){(report.actionFailures??=[]).push({client:i+1,error:err.message,last:report.clients[i].entryBrowser.filter(x=>x.event.startsWith('direct-')).at(-1)});report.errors.push('client '+(i+1)+' live input: '+err.message);if(i===3){try{report.mobileFailure={rect:await bounded(p.evaluate(rectTest),2500,'mobile failure geometry'),touches:await bounded(p.evaluate(()=>window.__qaTouches),2500,'mobile failure clicks')};}catch(e){report.mobileFailureReadError=e.message;}}await save();}}):[];
  let gate=summarizeEntry(report,gateCode,gateRound);
  while(!gate.passed&&Date.now()<deadline){await sleep(100);gate=summarizeEntry(report,gateCode,gateRound);}
  // A delayed observation must not be accepted merely because it arrived before serialization.
  for(const c of gate.clients){const late=[c.room,c.tick,c.start,c.direct,...Object.entries(c.browser).filter(([k])=>!['entryRAF','stageFocused'].includes(k)).map(([,v])=>v)].filter(x=>x&&x.receivedAt>deadline);if(late.length){c.ready=false;c.late=late.map(x=>x.event||x.stage);}}
  gate.passed=gate.clients.length===clientCount&&gate.clients.every(c=>c.ready);
  report.startGate={...gate,deadline,checkedAt:Date.now(),limitMs:20000};report.checks.startGate=gate.passed;await save();
  // Direct read even on failure; bound diagnostic overhead without moving acceptance deadline.
  report.directCheckpoint=full?gate.clients.map(c=>c.direct?{client:c.client,receivedAt:c.direct.receivedAt,...c.direct.detail}:{client:c.client,error:'no live checkpoint before deadline',last:c.lastDirect?.detail}):await Promise.all(pages.map(async(p,i)=>{try{return {client:i+1,...await bounded(p.evaluate(readEntryPage),2500,'direct read')};}catch(e){return {client:i+1,error:e.message};}}));await save();
  console.log('START_GATE',JSON.stringify({passed:gate.passed,room:gateCode,round:gateRound,clients:gate.clients.map(c=>({client:c.client,ready:c.ready,missing:c.missing,late:c.late,wireRoomMs:c.room?.receivedAt-sent.receivedAt,wireTickMs:c.tick?.receivedAt-sent.receivedAt,hudMs:c.browser.hudVisible?.receivedAt-sent.receivedAt,focusMs:c.browser.stageFocused?.receivedAt-sent.receivedAt,modelMs:c.browser.fourModels?.receivedAt-sent.receivedAt}))}));
  if(!gate.passed){const message='four-client start gate failed: '+JSON.stringify(gate.clients.map(c=>({client:c.client,missing:c.missing,late:c.late,lastDirect:c.lastDirect?.detail})));if(!full)throw Error(message);report.errors.push(message);}
  report.entry=gate.clients.map(c=>c.browser.entryReady);
  report.checks.autoEntry=gate.passed;report.checks.fourRegisteredModels=gate.passed;
  const directOK=report.directCheckpoint.length===clientCount&&report.directCheckpoint.every(x=>x.room===gateCode&&x.round===gateRound&&x.status==='playing'&&x.hudVisible&&x.arenaVisible&&x.ownModel?.present&&x.models===4&&x.missingModels?.length===0);
  report.checks.directLiveCheckpoint=directOK;
  if(!directOK){if(!full)throw Error('direct checkpoint did not confirm live visible HUD and arena on each client');report.errors.push('direct live checkpoint not confirmed for every client');}
  if(solo){phase='solo foreground input and cadence';await foregroundDesktop(0);await measureCadence(host);report.checks.soloForeground=true;await save();}
  if(full){phase='join all live input tasks';await Promise.allSettled(actionTasks);await save();}

 }
 if(!startOnly&&!solo){
 if(recordMode){await Promise.all(pages.map(p=>wait(p,()=>{let d=window.SPINBREAK_RENDER_DIAGNOSTICS;return d?.serverFighters===4&&d.models===4&&d.own?.present&&d.own?.model},undefined,18000)));for(let i=0;i<clientCount;i++){const d=await pages[i].evaluate(()=>window.SPINBREAK_RENDER_DIAGNOSTICS);assert.equal(d.missingModels.length,0);assert(d.own.meshCount>0);if(d.own.alive)assert(d.own.visible);report.clients[i].initial=d;}report.checks.fourRegisteredModels=true;}else for(let i=0;i<clientCount;i++)report.clients[i].initial=report.startGate?.clients[i]?.browser.fourModels?.detail;
 phase='play to natural result';
 let wave=0;const deadline=Date.now()+140000;
 while(Date.now()<deadline&&!wire.every(w=>w.results.length)){
   await Promise.allSettled(pages.map(async(p,i)=>{
    const s=await bounded(p.evaluate(()=>{let s=window.SPINBREAK_3D_BRIDGE.getMeta();return {me:s.latest?.fighters?.find(f=>f.id===s.ownId),status:s.room?.status,diag:window.SPINBREAK_RENDER_DIAGNOSTICS};}),2500,'live play sample');
    if(s.status!=='playing')return;
    const d=s.diag;if(d){const samples=report.clients[i].samples||(report.clients[i].samples=[]);samples.push({alive:d.activeModels,framed:d.framedIds,missing:d.missingModels,own:d.own});}
    if(!s.me?.alive)return;
    if(i===3){/* Mobile acceptance actions already sent in the same round. Let remaining battle run naturally. */}
    else{if(wave%3===0)await bounded(p.keyboard.press('Tab'),2500,'play lock');if(s.me.chargeCd<.08)await bounded(p.keyboard.press('Space'),2500,'play charge');if(wave%5===0&&s.me.cool<.08)await bounded(p.keyboard.press('j'),2500,'play burst');if(wave%7===0&&s.me.counterCd<.08)await bounded(p.keyboard.press('k'),2500,'play counter');}
   }));wave++;await sleep(750);
 }
 report.wireResults=wire.map((w,i)=>({client:i+1,results:w.results.at(-1)||null}));await save();assert(wire.every(w=>w.results.length),'not all four clients received results');await entryCaptures;
 const ranks=wire.map(w=>JSON.stringify(w.results.at(-1).results));report.ranks=wire[0].results.at(-1).results;report.checks.sameRanks=ranks.every(x=>x===ranks[0])&&report.ranks.length===4;if(!report.checks.sameRanks)report.errors.push('four-client rank mismatch');await save();
 const resultUI=await Promise.allSettled(pages.map(p=>wait(p,()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='results'&&!document.querySelector('#centerOverlay').classList.contains('hidden'))));report.resultUI=resultUI.map((x,i)=>({client:i+1,status:x.status,error:x.reason?.message}));if(resultUI.some(x=>x.status!=='fulfilled'))report.errors.push('result UI missing on one or more clients');await sleep(900);
 report.checks.desktopKeyboardInput=recordMode?wire[0].sent.some(m=>m.t==='input'):report.desktopForeground?.length===3&&report.desktopForeground.every(x=>x.accepted);if(!recordMode){if(!report.checks.desktopKeyboardInput)report.errors.push('desktop did not send keyboard action');if(!report.checks.mobileTouchInput||!report.checks.mobileServerActions||report.rotations.length!==3)report.errors.push('mobile live rotation/actions not fully verified');}
 
 const common=[...wire[0].ticks.keys()].filter(seq=>wire.every(w=>w.ticks.has(seq)));assert(common.length>=10);
 for(const seq of common.filter((_,i)=>i%15===0)){const p=JSON.stringify(wire[0].ticks.get(seq));assert(wire.every(w=>JSON.stringify(w.ticks.get(seq))===p),'snapshot mismatch '+seq);}
 report.checks.commonSnapshots=common.length;
 const allEvents=[...new Map(wire.flatMap(w=>w.events).filter(e=>recordMode||e.round===gateRound).map(e=>[key(e),e])).values()];const important=allEvents.filter(e=>e.kind==='ko'||(e.kind==='hit'&&e.impactTier==='heavy')||(['anomaly_warning','anomaly_start','anomaly_end'].includes(e.kind)&&e.anomaly?.kind==='blackhole'));report.events=important;
 for(let i=0;i<clientCount;i++){
  const p=pages[i],client=report.clients[i],received=new Set(wire[i].events.map(key)),browserMessages=client.audit.filter(x=>x.kind==='browser-wire'&&x.message.t==='event').map(x=>x.message),browserReceived=new Set(browserMessages.map(key));
  let presented;try{presented=await bounded(p.evaluate(()=>window.__qaPresented),2500,'read presented events client '+(i+1));}catch(e){client.presentationReadError=e.message;presented=client.audit.filter(x=>x.kind==='presented').map(x=>x.message);report.errors.push('Client '+(i+1)+' final presentation read failed: '+e.message);}
  const shown=new Set(presented.map(key));
  const missingWire=important.filter(e=>!received.has(key(e))),missingBrowser=inputQA?important.filter(e=>!browserReceived.has(key(e))):[],missingPresented=important.filter(e=>!shown.has(key(e)));
  const payloadMismatch=important.filter(e=>[...wire[i].events,...browserMessages].some(x=>key(x)===key(e)&&JSON.stringify(x)!==JSON.stringify(e)));
  client.rawWireEvents=wire[i].events;client.rawPresentedEvents=presented;
  client.sync={playerId:client.wireHello?.id,missingWire,missingBrowser,missingPresented,payloadMismatch};
  if(missingWire.length||missingBrowser.length||missingPresented.length||payloadMismatch.length)report.errors.push('Client '+(i+1)+' ('+client.wireHello?.id+') event mismatch: '+JSON.stringify({wire:missingWire.map(key),browser:missingBrowser.map(key),presented:missingPresented.map(key),payload:payloadMismatch.map(key)}));
  let samples;try{samples=await bounded(p.evaluate(()=>window.__qaRenderSamples),2500,'render samples client '+(i+1));}catch(e){client.renderSampleReadError=e.message;samples=[];report.errors.push('Client '+(i+1)+' render sample read failed: '+e.message);}report.clients[i].samples=samples;report.clients[i].frameVisibility={samples:samples.length,allFourAliveAndFramed:samples.filter(s=>s.alive?.length===4&&s.framed?.length===4).length,notFramed:samples.filter(s=>s.alive?.some(id=>!s.framed?.includes(id))).length,missingModels:samples.filter(s=>s.missing?.length).length,connections:wire[i].connections,distinctRenderSubmissions:new Set(samples.map(s=>s.renderCount).filter(Number.isFinite)).size,distinctAllFourFramedSubmissions:new Set(samples.filter(s=>s.alive?.length===4&&s.framed?.length===4).map(s=>s.renderCount).filter(Number.isFinite)).size};
  assert(!report.clients[i].frameVisibility.missingModels,'missing living model '+i);
  
 }
 report.checks.eventsSynchronized=report.clients.every(c=>c.sync&&!c.sync.missingWire.length&&!c.sync.missingBrowser.length&&!c.sync.missingPresented.length&&!c.sync.payloadMismatch.length);report.checks.completeRound=true;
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
 
 } // full match only
}catch(e){report.errors.push(phase+': '+String(e.stack||e));console.error(phase,e);if(gateCode&&gateRound&&!report.startGate)report.startGate=summarizeEntry(report,gateCode,gateRound);await save();
 // Evidence already flushed to NDJSON; take at most ONE failure screenshot, bounded to 3s.
 const failIndex=report.startGate?.clients?.findIndex(c=>!c.ready);const i=failIndex>=0?failIndex:Math.min(3,pages.length-1);const p=pages[i];if(p){try{await p.screenshot({path:path.join(out,'failure-client-'+(i+1)+'.png'),timeout:3000});report.failureScreenshot={client:i+1,captured:true};}catch(err){report.failureScreenshot={client:i+1,captured:false,error:err.message};}}
}
finally{try{await stopAudioVideo();}catch(e){report.errors.push('recording: '+e.message)}if(recordMode){try{report.rawRecording={...(report.rawRecording||{}),file:path.basename(captureFile),bytes:(await fs.stat(captureFile)).size};}catch(e){report.rawRecording={error:e.message};}report.rawServerEvents=wire[0]?.events||[];try{report.rawPresentedEvents=await recordingPage?.evaluate(()=>window.__qaPresented)||[];report.rawRecording.recordStart=await recordingPage?.evaluate(()=>window.__qaRecordStart);}catch(e){report.captureEvidenceError=e.message;}}await Promise.all(contexts.map(c=>c.close().catch(()=>{})));await Promise.all(browsers.map(b=>b.close().catch(()=>{})));server?.kill();await save();}
console.log('RC1.9 QA ACCEPTANCE',JSON.stringify({checks:report.checks,rotations:report.rotations.map(r=>r.orientation),clips:Object.fromEntries(Object.entries(report.clips).map(([k,v])=>[k,v.status])),errors:report.errors}));
if(report.errors.length)process.exitCode=1;
