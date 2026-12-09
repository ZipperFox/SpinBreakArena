import {chromium} from 'playwright';
import fs from 'node:fs/promises';import {spawn} from 'node:child_process';import assert from 'node:assert/strict';
const out='captures-nextgen/rc1140-timing',url='http://127.0.0.1:31996',sleep=ms=>new Promise(r=>setTimeout(r,ms));
await fs.mkdir(out,{recursive:true});
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31996',HOST:'127.0.0.1'},stdio:'inherit'});
let browser,ctx;const report={rounds:[],errors:[],rule:'Single normal A round, existing QA recorder on/off in alternating 3s blocks, identical minimal probe throughout; one ordinary keyboard J from rendered geometry only; video remains enabled'};
try{
 let healthy=false;for(let i=0;i<120;i++){try{healthy=(await(await fetch(url+'/health')).json()).version==='11.0-rc1.140';if(healthy)break;}catch{}await sleep(100);}assert(healthy);
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 ctx=await browser.newContext({viewport:{width:1280,height:800},recordVideo:{dir:out,size:{width:1280,height:800}}});
 await ctx.addInitScript(()=>{localStorage.setItem('spinbreak-portrait-hint-v2','1');});
 const p=await ctx.newPage(),wire=[],sent=[],wireWall=[];
 p.on('pageerror',e=>{if(!/WebGL|Error creating WebGL context/i.test(e.message))report.errors.push(e.message);});
 p.on('websocket',ws=>{ws.on('framesent',f=>{try{sent.push(JSON.parse(String(f.payload)));}catch{}});ws.on('framereceived',f=>{try{const m=JSON.parse(String(f.payload));wire.push(m);if(m.t==='event'&&m.kind==='skill')wireWall.push({seq:m.seq,wall:Date.now(),at:m.at});}catch{}});});
 const wait=(f,a,t=20000)=>p.waitForFunction(f,a,{timeout:t,polling:40}),tap=id=>p.locator(id).click({timeout:15000}),read=()=>p.evaluate(()=>window.SPINBREAK_3D_BRIDGE.getMeta());
 await p.goto(url);await wait(()=>window.SPINBREAK_BOOT?.state.catalog==='ready'&&!document.getElementById('btnCreate').disabled);await wait(()=>window.SPIN3D_READY===true&&window.SPINBREAK_CADENCE_CONTROL?.config?.quality!==undefined,null,90000);await tap('#overlayPlay');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.code);
 await p.selectOption('#botCount','1');await p.selectOption('#chaosSelect','off');await p.selectOption('#arenaSelect','colosseum');await p.selectOption('#cameraMode','arena');
 await p.locator('.settings-fold summary').click();await p.locator('#graphicsQuality').selectOption({label:'流暢'});await wait(()=>document.getElementById('graphicsQuality').value==='low'&&window.SPINBREAK_CADENCE_CONTROL.config.quality==='low'&&window.SPINBREAK_CADENCE_CONTROL.config.tier==='low');await p.locator('#combatText').uncheck();await tap('#btnSound');await wait(()=>window.SPINBREAK_FORGE_AUDIO?.diagnostics.context==='running');await p.locator('.settings-fold summary').click();
 await p.locator('.workshop-fold summary').click();await p.selectOption('#bladeSelect','phoenix');await p.selectOption('#ratchetSelect','wide7');await p.selectOption('#bitSelect','taper');await p.selectOption('#coreSelect','alloy');await p.locator('.workshop-fold summary').click();
 await p.locator('#duelExchange').setChecked(false);await p.locator('#launchObserve').setChecked(false);
 report.defaultOff=!await p.locator('#shortScoreMode').isChecked();
 await p.locator('#shortScoreMode').check();await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.shortMode);report.trialDefaultOff=!await p.locator('#phoenixExhaustTrial').isChecked();assert(report.trialDefaultOff);
 await p.evaluate(()=>{
  const c=window.SPINBREAK_CUES,draw=c.draw.bind(c);window.__rc1140OriginalDraw=draw;window.__jqa={frames:[],last:null,sounds:[],shots:{}};
  const a=window.SPINBREAK_FORGE_AUDIO,play=a.play.bind(a);a.play=(kind,d)=>{const ok=play(kind,d);window.__jqa.sounds.push({kind,d,ok});return ok;};
  c.draw=(s,project,w,h)=>{const ret=draw(s,project,w,h),d=window.SPINBREAK_SPIN_DIAGNOSTICS;if(!s.latest||s.room?.status!=='playing'||d?.renderer!=='2d')return ret;
   const me=s.latest.fighters.find(f=>f.id===s.ownId),bot=s.latest.fighters.find(f=>f.id!==s.ownId);if(!me||!bot)return ret;
   const A=project(me),B=project(bot),left=project({x:me.x-22,y:me.y}),right=project({x:me.x+22,y:me.y}),button=document.getElementById('touchBurst'),center=project({x:0,y:0}),rim=project({x:0,y:230});
   const visible={round:s.room.round,time:s.latest.time,A,B,center,rim,diameter:Math.hypot(right.x-left.x,right.y-left.y),alive:me.alive&&bot.alive,button:button.textContent,disabled:button.disabled||button.classList.contains('cooling')};
   window.__jqa.last=visible;
   window.__jqa.frames.push({...visible,time:s.latest.time,rendered:d.actors.map(a=>({id:a.id,alive:a.alive,posture:a.posture})),heat:d.blastHeat||null,trace:d.blastTrace||[],fortressHit:d.fortressHit||null,shield:!!d.actors.find(a=>a.id===s.ownId)?.fortressLatch,armed:me.fortressArmed,used:me.fortressUsed,exhaust:!!d.actors.find(a=>a.id===s.ownId)?.phoenixExhaust,quality:document.getElementById('graphicsQuality').value,jKey:document.getElementById('burstKeyText')?.textContent,renderer:d.renderer,text:s.combatText});
   const frame=window.__jqa.frames.at(-1),stage=document.getElementById('stage');for(const [name,on] of [['latch',frame.shield],['break',!!frame.fortressHit]]){const key=s.room.round+'-'+name;if(on&&stage?.toDataURL&&!window.__jqa.shots[key])window.__jqa.shots[key]=stage.toDataURL('image/png');}
   return ret;
  };
 });

 await p.evaluate(()=>{
  const c=window.SPINBREAK_CUES,full=c.draw.bind(c);
  // Full wrapper above is the existing recorder. Its original draw is saved
  // by the audit setup below; the canvas frame itself is not changed.
  const qa=window.__jqa,raw=window.__rc1140OriginalDraw;
  if(typeof raw!=='function')throw Error('original draw not saved');
  const proto=window.SPINBREAK_SYNC.Timeline.prototype,receive=proto.receive,sample=proto.sample;
  const a=window.__timing={frames:[],receives:[],keys:[],sends:[],samples:[],last:null,lastSample:null,full:false};
  proto.receive=function(s,now){const ret=receive.call(this,s,now);if(ret){a.receives.push({wall:Date.now(),mono:performance.now(),round:s.round,seq:s.seq,time:s.time,serverNow:s.serverNow});}return ret;};
  proto.sample=function(now){const wall=now??Date.now(),before=this.cursor,last=this.lastSampleWall,oldest=this.frames[0],newest=this.frames.at(-1),out=sample.call(this,now);
   if(out){a.lastSample={wall,mono:performance.now(),rawDt:last===null?null:wall-last,cursorBefore:before,cursor:this.cursor,desired:wall+(this.offset??0)-this.targetDelay,offset:this.offset,targetDelay:this.targetDelay,oldest:oldest?.time,newest:newest?.time,oldestStamp:oldest?.serverNow,newestStamp:newest?.serverNow,visual:out.time,visualStamp:out.serverNow,low:this.lowLatency,jitter:this.jitter,arrivalAge:wall-this.lastArrival};}
   return out;
  };
  c.draw=(s,project,w,h)=>{
   const d=window.SPINBREAK_SPIN_DIAGNOSTICS;
   if(!s.latest||s.room?.status!=='playing'||!s.room.shortMode||d?.renderer!=='2d')return raw(s,project,w,h);
   const me=s.latest.fighters.find(f=>f.id===s.ownId),bot=s.latest.fighters.find(f=>f.id!==s.ownId);if(!me||!bot)return raw(s,project,w,h);
   const received=window.SPINBREAK_3D_BRIDGE.getMeta().latest,wall=Date.now(),mono=performance.now();
   // Switch by real normal-round sim age; not by selected visual outcomes.
   const block=Math.floor(received.time/3),mode=block%2?'full':'minimal';
   const ret=(mode==='full'?full:raw)(s,project,w,h),end=performance.now();
   const A=project(me),B=project(bot),L=project({x:me.x-22,y:me.y}),R=project({x:me.x+22,y:me.y});
   const button=document.getElementById('touchBurst'),f={wall,mono,end,mode,round:s.room.round,painted:d.time,visual:s.latest.time,received:received.time,receivedSeq:received.seq,A,B,diameter:Math.hypot(R.x-L.x,R.y-L.y),alive:me.alive&&bot.alive,disabled:button.disabled||button.classList.contains('cooling'),sample:a.lastSample,qaLast:qa.last?{time:qa.last.time,round:qa.last.round}:null,quality:document.getElementById('graphicsQuality').value,text:s.combatText,stageVisible:getComputedStyle(document.getElementById('stage')).visibility};
   a.last=f;a.frames.push(f);return ret;
  };
  // Independent browser-clock key and send observations, not decision inputs.
  window.addEventListener('keydown',e=>{if(e.key.toLowerCase()==='j')a.keys.push({wall:Date.now(),mono:performance.now(),trusted:e.isTrusted,frame:a.last,received:window.SPINBREAK_3D_BRIDGE.getMeta().latest?.time});},true);
  const send=WebSocket.prototype.send;WebSocket.prototype.send=function(data){let m;try{m=JSON.parse(data);}catch{}if(m?.t==='input'&&m.burst)a.sends.push({wall:Date.now(),mono:performance.now(),msg:m,frame:a.last,received:window.SPINBREAK_3D_BRIDGE.getMeta().latest?.time});return send.call(this,data);};
 });
 await tap('#dynamicOverlayBtn');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='playing');
 const meta=await read(),round=meta.room.round,own=meta.ownId;let decision=null,prev=null;const observations=[];
 for(let i=0;i<420&&!wire.some(x=>x.t==='result'&&x.round===round);i++){
  const f=await p.evaluate(()=>window.__timing.last);
  if(f?.round===round&&f.diameter>0&&f.alive){
   const gap=Math.hypot(f.A.x-f.B.x,f.A.y-f.B.y)/f.diameter*1.1,previousGap=prev?Math.hypot(prev.A.x-prev.B.x,prev.A.y-prev.B.y)/prev.diameter*1.1:null;
   const approaching=prev&&gap>=3.65&&gap<=4.6&&previousGap-gap>=.06;
   observations.push({mono:f.mono,wall:Date.now(),visual:f.visual,gap,mode:f.mode});
   if(!decision&&approaching&&!f.disabled){decision={...f,gap,previousGap,authorityAt:wire.filter(x=>x.t==='tick'&&x.round===round).at(-1)?.time};await p.keyboard.press('j');}
   prev=f;
  }else prev=null;
  await sleep(100);
 }
 const result=wire.find(x=>x.t==='result'&&x.round===round);assert(result);
 const data=await p.evaluate(()=>window.__timing),events=wire.filter(x=>x.t==='event'&&x.round===round);
 report.rounds.push({round,code:meta.room.code,own,decision,observations,data,events,ticks:wire.filter(x=>x.t==='tick'&&x.round===round),result});
 const quant=(a,p)=>{const x=a.filter(Number.isFinite).sort((a,b)=>a-b);return x.length?x[Math.floor((x.length-1)*p)]:null;};
 const summary=Object.fromEntries(['minimal','full'].map(mode=>{const frames=data.frames.filter(x=>x.mode===mode&&x.received>=.5),gaps=frames.map(x=>(x.received-x.visual)*1000),intervals=frames.map(x=>x.sample?.rawDt),cursorDeficit=frames.map(x=>x.sample?.desired-x.sample?.cursor);
  return [mode,{count:frames.length,lagMedian:quant(gaps,.5),lagP95:quant(gaps,.95),rawDtMedian:quant(intervals,.5),rawDtP95:quant(intervals,.95),cursorDeficitMedian:quant(cursorDeficit,.5),atOldest:frames.filter(x=>Math.abs(x.visual-x.sample?.oldest)<.001).length,qaDrawMedian:quant(frames.map(x=>x.end-x.mono),.5),targetMedian:quant(frames.map(x=>x.sample?.targetDelay),.5),rxAgeMedian:quant(frames.map(x=>x.sample?.arrivalAge),.5),paintMismatch:frames.filter(x=>x.painted!==x.visual).length}];
 }));
 report.summary=summary;const skill=events.find(e=>e.kind==='skill'&&e.id===own);report.keyAlignment={decision,keys:data.keys,sends:data.sends,skill,receipt:wireWall.find(x=>x.seq===skill?.seq)};
 console.log('RC1140_TIMING '+JSON.stringify({summary,key:report.keyAlignment,receiveCount:data.receives.length,frames:data.frames.length,errors:report.errors}));
 const v=p.video();await ctx.close();ctx=null;if(v)await v.saveAs(out+'/uncut.webm');
 assert(summary.minimal.count>5&&summary.full.count>5&&summary.minimal.paintMismatch===0&&summary.full.paintMismatch===0&&report.errors.length===0);assert(data.keys.length===1&&data.sends.length===1&&skill);
 console.log('RC1140_TIMING_CAPTURE_PASS');
}finally{await fs.writeFile(out+'/results.json',JSON.stringify(report,null,2));await ctx?.close();await browser?.close();server.kill();}
