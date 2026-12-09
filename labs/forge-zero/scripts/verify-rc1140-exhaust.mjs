import {chromium} from 'playwright';
import fs from 'node:fs/promises';import {spawn} from 'node:child_process';import assert from 'node:assert/strict';
const out='captures-nextgen/rc1140',url='http://127.0.0.1:31996',sleep=ms=>new Promise(r=>setTimeout(r,ms));
await fs.mkdir(out,{recursive:true});
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31996',HOST:'127.0.0.1'},stdio:'inherit'});
let browser,ctx;const report={rounds:[],errors:[],rule:'Five predeclared normal same-room rounds A early, B early, A early, B early, B far. Real keyboard input, ordinary physics, no seeds or forced states. Automated technical natural comparison, not human cue recognition.'};
try{
 let healthy=false;for(let i=0;i<120;i++){try{healthy=(await(await fetch(url+'/health')).json()).version==='11.0-rc1.140';if(healthy)break;}catch{}await sleep(100);}assert(healthy);
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 ctx=await browser.newContext({viewport:{width:1280,height:800},recordVideo:{dir:out,size:{width:1280,height:800}}});
 await ctx.addInitScript(()=>{localStorage.setItem('spinbreak-portrait-hint-v2','1');});
 const p=await ctx.newPage(),wire=[],sent=[];
 p.on('pageerror',e=>{if(!/WebGL|Error creating WebGL context/i.test(e.message))report.errors.push(e.message);});
 p.on('websocket',ws=>{ws.on('framesent',f=>{try{sent.push(JSON.parse(String(f.payload)));}catch{}});ws.on('framereceived',f=>{try{wire.push(JSON.parse(String(f.payload)));}catch{}});});
 const wait=(f,a,t=20000)=>p.waitForFunction(f,a,{timeout:t,polling:40}),tap=id=>p.locator(id).click({timeout:15000}),read=()=>p.evaluate(()=>window.SPINBREAK_3D_BRIDGE.getMeta());
 await p.goto(url);await wait(()=>window.SPINBREAK_BOOT?.state.catalog==='ready'&&!document.getElementById('btnCreate').disabled);await wait(()=>window.SPIN3D_READY===true&&window.SPINBREAK_CADENCE_CONTROL?.config?.quality!==undefined,null,90000);await tap('#overlayPlay');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.code);
 await p.selectOption('#botCount','1');await p.selectOption('#chaosSelect','off');await p.selectOption('#arenaSelect','colosseum');await p.selectOption('#cameraMode','arena');
 await p.locator('.settings-fold summary').click();await p.locator('#graphicsQuality').selectOption({label:'流暢'});await wait(()=>document.getElementById('graphicsQuality').value==='low'&&window.SPINBREAK_CADENCE_CONTROL.config.quality==='low'&&window.SPINBREAK_CADENCE_CONTROL.config.tier==='low');await p.locator('#combatText').uncheck();await tap('#btnSound');await wait(()=>window.SPINBREAK_FORGE_AUDIO?.diagnostics.context==='running');await p.locator('.settings-fold summary').click();
 await p.locator('.workshop-fold summary').click();await p.selectOption('#bladeSelect','phoenix');await p.selectOption('#ratchetSelect','wide7');await p.selectOption('#bitSelect','taper');await p.selectOption('#coreSelect','alloy');await p.locator('.workshop-fold summary').click();
 await p.locator('#duelExchange').setChecked(false);await p.locator('#launchObserve').setChecked(false);
 report.defaultOff=!await p.locator('#shortScoreMode').isChecked();
 await p.locator('#shortScoreMode').check();await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.shortMode);report.trialDefaultOff=!await p.locator('#phoenixExhaustTrial').isChecked();assert(report.trialDefaultOff);
 await p.evaluate(()=>{
  const c=window.SPINBREAK_CUES,draw=c.draw.bind(c);window.__jqa={frames:[],last:null,sounds:[],shots:{},keys:[],sends:[]};
  window.addEventListener('keydown',e=>{if(e.key.toLowerCase()==='j')window.__jqa.keys.push({wall:Date.now(),mono:performance.now(),trusted:e.isTrusted,frame:window.__jqa.last,received:window.SPINBREAK_3D_BRIDGE.getMeta().latest?.time});},true);
  const send=WebSocket.prototype.send;WebSocket.prototype.send=function(data){let m;try{m=JSON.parse(data);}catch{}if(m?.t==='input'&&m.burst)window.__jqa.sends.push({wall:Date.now(),mono:performance.now(),frame:window.__jqa.last,received:window.SPINBREAK_3D_BRIDGE.getMeta().latest?.time});return send.call(this,data);};
  const a=window.SPINBREAK_FORGE_AUDIO,play=a.play.bind(a);a.play=(kind,d)=>{const ok=play(kind,d);window.__jqa.sounds.push({kind,d,ok});return ok;};
  c.draw=(s,project,w,h)=>{const ret=draw(s,project,w,h),d=window.SPINBREAK_SPIN_DIAGNOSTICS;if(!s.latest||s.room?.status!=='playing'||d?.renderer!=='2d')return ret;
   const me=s.latest.fighters.find(f=>f.id===s.ownId),bot=s.latest.fighters.find(f=>f.id!==s.ownId);if(!me||!bot)return ret;
   const A=project(me),B=project(bot),left=project({x:me.x-22,y:me.y}),right=project({x:me.x+22,y:me.y}),button=document.getElementById('touchBurst'),center=project({x:0,y:0}),rim=project({x:0,y:230});
   const received=window.SPINBREAK_3D_BRIDGE.getMeta().latest;
   const visible={round:s.room.round,time:s.latest.time,paintTime:d.time,receivedTime:received?.time,receivedSeq:received?.seq,wall:Date.now(),mono:performance.now(),A,B,center,rim,diameter:Math.hypot(right.x-left.x,right.y-left.y),alive:me.alive&&bot.alive,button:button.textContent,disabled:button.disabled||button.classList.contains('cooling')};
   window.__jqa.last=visible;
   window.__jqa.frames.push({...visible,time:s.latest.time,rendered:d.actors.map(a=>({id:a.id,alive:a.alive,posture:a.posture})),heat:d.blastHeat||null,trace:d.blastTrace||[],fortressHit:d.fortressHit||null,shield:!!d.actors.find(a=>a.id===s.ownId)?.fortressLatch,armed:me.fortressArmed,used:me.fortressUsed,exhaust:!!d.actors.find(a=>a.id===s.ownId)?.phoenixExhaust,quality:document.getElementById('graphicsQuality').value,jKey:document.getElementById('burstKeyText')?.textContent,renderer:d.renderer,text:s.combatText});
   const frame=window.__jqa.frames.at(-1),stage=document.getElementById('stage');for(const [name,on] of [['latch',frame.shield],['break',!!frame.fortressHit]]){const key=s.room.round+'-'+name;if(on&&stage?.toDataURL&&!window.__jqa.shots[key])window.__jqa.shots[key]=stage.toDataURL('image/png');}
   return ret;
  };
 });
 await tap('#dynamicOverlayBtn');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='playing');
 const code=(await read()).room.code;let firstLoad;
 for(const [index,kind] of ['A','B','A','B','far'].entries()){
  const meta=await read(),round=meta.room.round,own=meta.ownId;assert.equal(meta.room.code,code);assert.equal(meta.room.phoenixExhaustTrial,kind!=='A');
  const startSent=sent.length;let decision=null,prev=null;const samples=[];
  // Only painted centres and apparent rotor diameter (not world coordinates,
  // timers, velocities, hidden skill range or server state) enter the decision.
  for(let i=0;i<420&&!wire.some(x=>x.t==='result'&&x.round===round);i++){
   const f=await p.evaluate(()=>window.__jqa.last);
   if(f?.round===round&&f.diameter>0&&f.alive){
    // Normal live centres only, converted via nominal diameter. No future
    // prediction, forced launch, direct server input or hidden state.
    const gap=Math.hypot(f.A.x-f.B.x,f.A.y-f.B.y)/f.diameter*1.1,previousGap=prev?Math.hypot(prev.A.x-prev.B.x,prev.A.y-prev.B.y)/prev.diameter*1.1:null;
    const approaching=prev&&gap>=3.65&&gap<=4.6&&previousGap-gap>=.06;
    const far=prev&&gap>=5.0&&gap>=previousGap;
    samples.push({visibleTime:f.time,gap,previousGap,approaching:!!approaching,far:!!far,ready:!f.disabled});
    if(!decision&&(kind==='far'?far:approaching)&&!f.disabled){
     decision={...f,gap,previousGap,authorityAt:wire.filter(x=>x.t==='tick'&&x.round===round).at(-1)?.time??null};
     await p.keyboard.press('j');
    }
    prev=f;
   }else prev=null;
   await sleep(100);
  }
  const result=wire.find(x=>x.t==='result'&&x.round===round);assert(result,'round settles');
  await wait(()=>document.getElementById('centerOverlay').classList.contains('match-results')&&!document.getElementById('centerOverlay').classList.contains('hidden'));
  const ticks=wire.filter(x=>x.t==='tick'&&x.round===round),events=wire.filter(x=>x.t==='event'&&x.round===round),load=ticks[0]?.fighters.map(f=>({id:f.id,top:f.top,build:f.build,launch:f.launch}));
  if(!firstLoad)firstLoad=load;else assert.deepEqual(load,firstLoad,'same room rival and build');
  const skill=events.find(e=>e.kind==='skill'&&e.id===own),inputs=sent.slice(startSent).filter(x=>x.t==='input'),view=await p.evaluate(round=>({frames:window.__jqa.frames.filter(x=>x.round===round),sounds:window.__jqa.sounds.filter(x=>x.d?.round===round)}),round);
  const shots=await p.evaluate(r=>Object.entries(window.__jqa.shots).filter(([k])=>k.startsWith(r+'-')),round);for(const [key,shot] of shots)await fs.writeFile(out+'/'+key+'.png',Buffer.from(shot.split(',')[1],'base64'));const align=await p.evaluate(round=>({keys:window.__jqa.keys.filter(k=>k.frame?.round===round),sends:window.__jqa.sends.filter(k=>k.frame?.round===round)}),round);const row={kind,round,code,own,load,decision,samples,inputs,skill,events,ticks,view,result,align};report.rounds.push(row);
  console.log('RC1140_ROOM '+JSON.stringify({kind,round,load,decision,inputs,skill,outcome:result.shortScore?.outcome||result.results,heatFrames:view.frames.filter(x=>x.heat).length,ordinaryHits:events.filter(e=>e.kind==='hit').length}));
  if(index<4){await tap('#btnAgain');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='lobby');const next=index%2===0||index===3;await p.locator('#phoenixExhaustTrial').setChecked(next);await wait(v=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.phoenixExhaustTrial===v,next);await tap('#dynamicOverlayBtn');await wait(r=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.round>r&&window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='playing',round);}
 }
 const checks=report.rounds.map(r=>{
 const cast=r.skill,hit=r.events.find(e=>e.id===r.own&&e.blastHeat?.pushed?.length),tick=r.ticks.filter(t=>cast&&t.time<=cast.at).at(-1),me=tick?.fighters.find(f=>f.id===r.own),foe=tick?.fighters.find(f=>f.id!==r.own),gap=me&&foe?Math.hypot(me.x-foe.x,me.y-foe.y)/40:null;
 const after=r.ticks.filter(t=>cast&&t.time>cast.at&&t.time<=cast.at+.8001),min=after.length?Math.min(...after.map(t=>{const a=t.fighters.find(f=>f.id===r.own),b=t.fighters.find(f=>f.id!==r.own);return Math.hypot(a.x-b.x,a.y-b.y)/40;})):null;
 const frames=r.view.frames,trace=frames.flatMap(f=>f.trace),arm=frames.filter(f=>f.exhaust),heat=frames.filter(f=>f.heat);
 const lags=frames.filter(f=>Number.isFinite(f.receivedTime)).map(f=>1000*(f.receivedTime-f.time)).sort((a,b)=>a-b),key=r.align.keys[0],send=r.align.sends[0];
 return {kind:r.kind,round:r.round,code:r.code,decision:r.decision,cast,gap,min,alignment:{frameCount:lags.length,lagMedian:lags[Math.floor(lags.length/2)],lagP95:lags[Math.floor(lags.length*.95)],paintExact:frames.every(f=>f.paintTime===f.time),decisionLag:r.decision?1000*(r.decision.receivedTime-r.decision.time):null,keyLag:key?1000*(key.received-key.frame.time):null,keyToSend:key&&send?send.mono-key.mono:null,acceptedAfterSendTick:cast&&send?1000*(cast.at-send.received):null},hit:hit||null,delay:hit&&cast?hit.at-cast.at:null,armFrames:arm.length,heatFrames:heat.length,traceFrames:trace.length,traceValid:trace.every(f=>hit?.seq===f.seq),heatValid:r.kind==='A'||heat.every(f=>hit?.seq===f.heat.seq),inputs:r.inputs,quality:frames.every(f=>f.quality==='low'&&f.renderer==='2d'&&!f.text),end:r.result.shortScore?.outcome};
 });
 report.checks=checks;console.log('RC1140_NORMAL '+JSON.stringify({checks,errors:report.errors,defaultOff:report.defaultOff,trialDefaultOff:report.trialDefaultOff}));
 assert(report.rounds.length===5&&report.errors.length===0&&report.defaultOff&&report.trialDefaultOff&&checks.every(x=>x.traceValid&&x.heatValid&&x.quality&&x.alignment.paintExact&&x.alignment.lagP95<=240&&x.alignment.keyLag!==null&&x.alignment.keyLag<=320&&x.inputs.filter(i=>i.burst).length===1&&!x.inputs.some(i=>i.counter||i.charge)));
 const earlyA=checks.find(x=>x.kind==='A'&&x.cast&&!x.hit&&x.gap>3.4&&x.min<3.4);
 const earlyB=checks.find(x=>x.kind==='B'&&x.hit?.kind==='phoenix_exhaust_hit'&&x.cast?.exhaust?.castDistance>3.4&&x.delay>0&&x.delay<=.8001&&x.armFrames>0&&x.traceFrames>0);
 const far=checks.find(x=>x.kind==='far'&&x.cast&&!x.hit&&x.cast.exhaust?.castDistance>3.4&&x.min>=3.4&&x.armFrames>0&&!x.traceFrames&&!x.heatFrames);
 console.log('RC1140_NATURAL_GATE '+JSON.stringify({earlyA:earlyA?.round||null,earlyB:earlyB?.round||null,far:far?.round||null}));
 const naturalPass=!!(earlyA&&earlyB&&far);
 const v=p.video();await ctx.close();ctx=null;if(v)await v.saveAs(out+'/uncut.webm');assert(naturalPass,'natural A early miss, B actual delayed push, and B outside miss all required');console.log('RC1140_NORMAL_PASS');
}finally{await fs.writeFile(out+'/results.json',JSON.stringify(report,null,2));await ctx?.close();await browser?.close();server.kill();}
