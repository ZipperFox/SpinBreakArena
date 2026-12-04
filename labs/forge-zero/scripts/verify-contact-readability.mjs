import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
const mode=process.env.QA_MODE||'desktop2d',mobile=mode==='phone2d',webgl=mode==='desktop3d',out=path.resolve('captures-nextgen/contact-readability',mode),url='http://127.0.0.1:31863';
await fs.mkdir(out,{recursive:true});
const report={version:'11.0-rc1.25',mode,practice:null,rounds:[],screens:[],mediaErrors:[],errors:[]},save=()=>fs.writeFile(path.join(out,'results.json'),JSON.stringify(report,null,2)),sleep=ms=>new Promise(r=>setTimeout(r,ms));
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31863',HOST:'127.0.0.1'},stdio:'inherit'});let browser,ctx;
try{
 let healthy=false;for(let i=0;i<100;i++){try{const r=await fetch(url+'/health');if(r.ok&&(await r.json()).version===report.version){healthy=true;break;}}catch{}await sleep(150);}assert(healthy);
 browser=await chromium.launch({headless:true,args:webgl?['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']:['--disable-webgl']});
 ctx=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1280,height:800},deviceScaleFactor:1,isMobile:mobile,hasTouch:mobile,...(webgl?{}:{recordVideo:{dir:out}})});
 await ctx.addInitScript(()=>localStorage.setItem('spinbreak-graphics-quality','low'));
 const p=await ctx.newPage(),events=[],results=[],ticks=[],sent=[],draws=[],entryDraws=[],recoils=[];
 p.on('pageerror',e=>{if(webgl||!/WebGL|Error creating WebGL context/i.test(e.message))report.errors.push(e.message);});
 p.on('websocket',ws=>{ws.on('framesent',f=>{try{sent.push(JSON.parse(String(f.payload)))}catch{}});ws.on('framereceived',f=>{try{const m=JSON.parse(String(f.payload));if(m.t==='event')events.push(m);if(m.t==='result')results.push(m);if(m.t==='tick')ticks.push({round:m.round,time:m.time,own:m.fighters.find(x=>!x.id.startsWith('bot')),practice:m.practice});}catch{}});});
 const wait=(f,a,t=25000)=>p.waitForFunction(f,a,{timeout:t,polling:50}),read=()=>p.evaluate(()=>window.SPINBREAK_3D_BRIDGE.getMeta());
 const tap=id=>mobile?p.locator(id).tap({timeout:10000}):p.locator(id).click({timeout:10000});
 // No screenshot operation on the 3D path. Never interrupt live inputs to capture pixels.
 async function capture(name){if(webgl)return;try{await p.screenshot({path:path.join(out,name+'.png'),timeout:2500});report.screens.push(name);}catch(e){report.mediaErrors.push({name,error:String(e)});}await save();}
 await p.goto(url,{waitUntil:'domcontentloaded'});await wait(()=>window.SPINBREAK_BOOT?.state.catalog==='ready'&&['ready','failed'].includes(window.SPINBREAK_BOOT?.state.renderer));
 await p.bringToFront();report.renderer=await p.evaluate(()=>({webgl:!!window.SPIN3D_READY,boot:window.SPINBREAK_BOOT.state.renderer,device:window.SPINBREAK_PERF?.diagnostic?.().device}));
 assert.equal(report.renderer.webgl,webgl);
 await wait(()=>!document.getElementById('practiceSide').disabled);
 if(webgl)await wait(()=>window.SPINBREAK_PERF.diagnostic().submitted>=2,undefined,30000);
 await capture('01-opening');
 // Capture evidence only after the production layer has actually drawn the event.
 await p.exposeFunction('qaDraw',d=>draws.push(d));await p.exposeFunction('qaEntry',async d=>{entryDraws.push(d);if(d.frame===1){const file=path.join(out,'first-live-frames.jsonl');await fs.appendFile(file,JSON.stringify(d)+'\n');}});await p.exposeFunction('qaRecoil',d=>recoils.push(d));
 await p.evaluate(()=>{const layer=window.SPINBREAK_CUES,original=layer.draw.bind(layer),seen=new Set(),entryCounts=new Map(),recoilLast=new Map();layer.draw=(state,...args)=>{original(state,...args);const d=layer.diagnostic();if(state.room?.status==='playing'&&state.latest?.fighters?.length===4){const round=state.room.round,count=entryCounts.get(round)||0;if(count<8){entryCounts.set(round,count+1);const r=document.getElementById('stageFrame').getBoundingClientRect();window.qaEntry({round,frame:count+1,sim:state.latest.time,wall:performance.now(),top:r.top,bottom:r.bottom,left:r.left,right:r.right,viewport:[innerWidth,innerHeight],renderer:!!window.SPIN3D_READY,arena:window.SPINBREAK_RENDER_DIAGNOSTICS?.arenaFrame||null});}if(d?.rebound){const key=round+':'+d.rebound.seq,at=d.rebound.points.at(-1).t;if(recoilLast.get(key)!==at){recoilLast.set(key,at);window.qaRecoil({round,sim:state.latest.time,...d.rebound});}}}for(const e of d?.renderedEvents||[]){const key=state.room?.round+':'+e.seq;if(seen.has(key))continue;seen.add(key);window.qaDraw({round:state.room?.round,time:state.latest?.time,wall:performance.now(),text:d.textEnabled,renderer:!!window.SPIN3D_READY,event:e});}};});
 const checkLayout=()=>p.evaluate(()=>{const r=id=>{const a=document.getElementById(id).getBoundingClientRect();return {left:a.left,right:a.right,top:a.top,bottom:a.bottom,width:a.width,height:a.height};};const stage=r('stageFrame'),controls=r('touchController');return {stage,controls,overlap:Math.max(0,Math.min(stage.bottom,controls.bottom)-Math.max(stage.top,controls.top))*Math.max(0,Math.min(stage.right,controls.right)-Math.max(stage.left,controls.left)),viewport:[innerWidth,innerHeight],visible:document.visibilityState,focus:document.hasFocus(),camera:document.getElementById('cameraMode').value};});
 async function portrait(){if(mobile&&await p.locator('#continuePortrait').isVisible())await tap('#continuePortrait');}
 // A visual-only input policy: one Tab to lock A, then one Space on the
 // first gold bracket actually drawn on the normal battle canvas.
 // No positions, classifier, simulation time, or calibrated window in the
 // input decision. Internal events are read AFTER the round for evidence.
 if(!webgl){
  const trials=[];let practiceCode=null;
  const readPixels=()=>p.evaluate(()=>{
   const canvas=document.getElementById('combatCues'),ctx=canvas.getContext('2d'),data=ctx.getImageData(0,0,canvas.width,canvas.height).data;
   let gold=0,cyan=0;
   for(let i=0;i<data.length;i+=4){if(data[i+3]<200)continue;
    const r=data[i],g=data[i+1],b=data[i+2];
    if(r>=249&&g>=216&&g<=226&&b>=49&&b<=59)gold++;
    if(r>=62&&r<=72&&g>=212&&g<=222&&b>=232&&b<=242)cyan++;
   }
   return {gold,cyan,phase:gold>=90?'strike':cyan>=65?'prepare':'wait',focus:document.hasFocus(),visible:document.visibilityState==='visible'};
  });
  for(let trial=0;trial<3;trial++){
   const passive=trial===0,delay=trial===1?280:350;
   await tap(trial===0?'#practiceSide':'#practiceRetry');
   await wait(()=>{const s=window.SPINBREAK_3D_BRIDGE.getMeta();return s.room?.status==='playing'&&s.latest?.practice&&s.latest.round===s.room.round;});
   const begin=await read(),round=begin.room.round;practiceCode??=begin.room.code;assert.equal(begin.room.code,practiceCode);
   const initial=begin.latest.practice.progress.initial,target=begin.latest.practice.progress.goalTarget;
   assert(target&&initial&&initial.length===2);let attempts=0,firstGoldWall=null,spaceWall=null,phase='wait',reset=false,prepBeforeGold=false,deadline=Date.now()+26000;
   const observed=[];
   if(!passive)await p.keyboard.press('Tab');
   while(Date.now()<deadline&&!results.some(e=>e.round===round)){
    const pixels=await readPixels();
    if(pixels.phase!==phase){phase=pixels.phase;observed.push({phase,wall:Date.now(),gold:pixels.gold,cyan:pixels.cyan,visible:pixels.visible,focus:pixels.focus});}
    if(phase==='prepare'&&!attempts)prepBeforeGold=true;
    if(!passive&&!attempts&&phase==='strike'&&pixels.focus&&pixels.visible){
     firstGoldWall??=Date.now();if(Date.now()-firstGoldWall>=delay){await p.keyboard.press('Space');spaceWall=Date.now();attempts++;}
    }else if(!attempts&&firstGoldWall!==null&&phase!=='strike'){observed.push({phase:'missed-before-input',wall:Date.now()});firstGoldWall=null;}
    if(attempts&&phase==='wait')reset=true;
    await sleep(35);
   }
   const result=results.find(e=>e.round===round);assert(result?.practice,'drill did not finish');
   await wait(expected=>{const s=window.SPINBREAK_3D_BRIDGE.getMeta();return s.room?.round===expected&&s.room.status==='results';},round);
   trials.push({round,owner:begin.ownId,initial,target,passive,delay:passive?null:delay,firstGoldWall,spaceWall,attempts,prepBeforeGold,reset,observed,progress:result.practice,events:events.filter(e=>e.round===round)});report.practice={trials};await save();
  }
  report.practice.initialEqual=trials.every(t=>JSON.stringify(t.initial)===JSON.stringify(trials[0].initial));
  const baseline=trials[0];report.practice.passivePass=!baseline.progress.complete&&baseline.progress.charges.length===0&&!baseline.events.some(e=>e.kind==='ko');
  report.practice.contactPass=trials.slice(1).every(t=>{const c=t.progress.charges.find(c=>c.afterReturn&&c.explicit&&c.id===t.target&&c.contact);return t.progress.complete&&!!c&&t.attempts===1&&t.prepBeforeGold&&t.reset&&t.firstGoldWall!==null&&t.spaceWall-t.firstGoldWall>=t.delay&&t.events.some(e=>e.kind==='charge'&&e.id===t.owner&&e.targetId===t.target&&e.at===c.at)&&t.events.some(e=>e.kind==='hit'&&[e.id,e.otherId].includes(t.target)&&[e.id,e.otherId].includes(t.owner)&&e.at===t.progress.charge?.contactAt&&e.at>=c.at&&e.at-c.at<=.7501);});
  await save();await tap('#practiceExit');await wait(()=>{const s=window.SPINBREAK_3D_BRIDGE.getMeta();return s.room?.status==='lobby'&&!s.room.practice;});
 }else{await tap('#btnCreate');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.code);}
 const carried=(await read()).launch;
 await p.selectOption('#botCount','3');await p.selectOption('#chaosSelect','off');await p.selectOption('#arenaSelect','colosseum');await p.selectOption('#cameraMode','arena');
 await p.locator('.workshop-fold summary').click();await p.selectOption('#bladeSelect','phoenix');await p.selectOption('#ratchetSelect','wide7');await p.selectOption('#bitSelect','taper');await p.selectOption('#coreSelect','alloy');
 await p.locator('#launchPower').fill(String(webgl?100:carried.power));await p.locator('#launchAngle').fill(String(webgl?-40:carried.angle));await p.selectOption('#launchLane',String(webgl?1:carried.lane));await p.locator('.workshop-fold summary').click();
 await wait(()=>{const s=window.SPINBREAK_3D_BRIDGE.getMeta();return s.room?.bots===3&&s.room.chaos===false&&s.room.arena==='colosseum'&&s.room.players.find(p=>p.id===s.ownId)?.launch?.angle===s.launch.angle;});
 await p.locator('.settings-fold summary').click();await p.locator('#combatText').check();await p.locator('#combatText').uncheck();await p.locator('.settings-fold summary').click();
 assert.equal(await p.locator('.event-panel').isVisible(),false);assert.equal((await read()).combatText,false);
 await capture('02-normal-opening');
 const lobby=await read(),code=lobby.room.code,host=lobby.ownId,build=lobby.build,launch=lobby.launch;
 assert.equal(lobby.room.host,host);assert.equal(lobby.room.chaos,false);if(!webgl)assert.deepEqual(launch,carried);
 for(let i=0;i<2;i++){
  await tap(i===0?'#btnStart':'#dynamicOverlayBtn');
  await wait(()=>{const s=window.SPINBREAK_3D_BRIDGE.getMeta();return s.room?.status==='playing'&&s.latest?.fighters?.length===4;},undefined,35000);
  await portrait();const start=await read(),round=start.room.round;
  assert.equal(start.room.code,code);assert.equal(start.ownId,host);assert.deepEqual(start.build,build);assert.deepEqual(start.launch,launch);
  const row={round,code,host,build,launch,layout:await checkLayout(),result:null};report.rounds.push(row);if(mobile){assert.equal(row.layout.overlap,0);assert(row.layout.stage.height>130);assert(row.layout.controls.bottom<=row.layout.viewport[1]+1);}
  await save(); // first-frame and input evidence must not depend on screenshot success
  let actions=0,step=0,deadline=Date.now()+110000;
  while(Date.now()<deadline&&!results.some(e=>e.round===round)){
   const s=await read(),me=s.latest?.fighters?.find(p=>p.id===host);if(s.room?.status==='playing'&&me?.alive){
    if(step%10===0){if(mobile)await tap('#touchTarget').catch(()=>{});else await p.keyboard.press('Tab');}
    if(!me.rail&&me.chargeCd<=.08){if(mobile)await tap('#touchGuard').catch(()=>{});else await p.keyboard.press('Space');actions++;}
   }
   // Live recording only; no screenshot in the action loop.
   step++;await sleep(webgl?280:150);
  }
  const result=results.find(e=>e.round===round);row.result=result||null;row.actions=actions;row.entry=entryDraws.filter(e=>e.round===round);row.recoils=recoils.filter(e=>e.round===round);await save();assert.equal(result?.results?.length,4);assert.equal(result.practice,null);
  await wait(()=>{const s=window.SPINBREAK_3D_BRIDGE.getMeta();return s.room?.status==='results'&&!document.getElementById('centerOverlay').classList.contains('hidden')&&document.getElementById('centerOverlay').classList.contains('match-results');});
  assert(await p.locator('#btnAgain').isEnabled(),'regression: btnAgain disabled after practice exit');
  assert(await p.locator('#dynamicOverlayBtn').isEnabled(),'result action disabled');
  row.result=result;row.actions=actions;row.events=events.filter(e=>e.round===round);row.draws=draws.filter(e=>e.round===round);row.realHits=row.events.filter(e=>e.kind==='hit').length;row.confirmedExits=row.events.filter(e=>e.kind==='ko'&&e.gateConfirmed).length;row.againEnabled=true;row.entry=entryDraws.filter(e=>e.round===round);row.entryLayout=(await p.evaluate(()=>window.SPINBREAK_ENTRY_DIAGNOSTICS())).history.filter(e=>e.round===round&&e.reason.startsWith('entry-'));row.recoils=recoils.filter(e=>e.round===round);row.entryPass=row.entry.length>0&&row.entryLayout.some(e=>e.reason==='entry-layout-sync'&&e.full)&&row.entryLayout.filter(e=>e.reason.startsWith('entry-')).every(e=>e.full)&&row.entry.every(x=>x.top>=-1&&x.bottom<=x.viewport[1]+1&&x.left>=-1&&x.right<=x.viewport[0]+1&&(!webgl||x.arena?.allInside));for(const x of row.recoils){const hit=row.events.find(e=>e.seq===x.seq);assert(hit?.kind==='hit'&&hit.impactTier==='heavy'&&[hit.id,hit.otherId].includes(x.id),'recoil must come from actual heavy contact');assert(x.points.length>=2&&x.travelled>=4);assert(x.points.every(q=>q.t>=hit.at-.005&&q.t<=x.sim+.005));for(let j=1;j<x.points.length;j++){const a=x.points[j-1],b=x.points[j];assert(b.t>a.t&&b.t-a.t<=.20+1e-6&&Math.hypot(b.x-a.x,b.y-a.y)<=100);}}assert.equal(row.layout.camera,'arena');assert(row.draws.every(d=>d.text===false));for(const d of row.draws){const e=row.events.find(x=>x.seq===d.event.seq);assert(e,'drawn cue lacks server event');assert.equal(e.kind,d.event.kind);if(e.kind==='ko')assert.equal(e.gateConfirmed,true);else {assert.equal(e.impactTier,d.event.tier);for(const actor of d.event.actors||[]){assert([e.id,e.otherId].includes(actor.id));const before=actor.id===e.id?e.contact?.before:e.contact?.otherBefore,after=actor.id===e.id?e.contact?.after:e.contact?.otherAfter;assert(before&&after);const dx=after[0]-before[0],dy=after[1]-before[1],n=Math.hypot(dx,dy);assert(n>=.65&&Math.abs(actor.direction.x-dx/n)<1e-6&&Math.abs(actor.direction.y-dy/n)<1e-6);}}}await save();
  if(i===0){
   // Test both public affordances in separate browser-size runs. No sleep-based
   // enabling: wait only for the actual authoritative lobby response.
   const before=sent.length;await tap(mobile?'#btnAgain':'#dynamicOverlayBtn');
   await wait(()=>{const s=window.SPINBREAK_3D_BRIDGE.getMeta();return s.room?.status==='lobby'&&!s.room.practice&&!document.getElementById('btnStart').disabled;});
   const again=await read();assert.equal(again.room.code,code);assert.equal(again.room.host,host);assert.deepEqual(again.build,build);assert.deepEqual(again.launch,launch);assert.equal(sent.slice(before).filter(x=>x.t==='again').length,1);assert(!sent.slice(before).some(x=>x.t==='leave'||x.t==='create'));
   row.rematch={code:again.room.code,host:again.room.host,status:again.room.status,build:again.build,launch:again.launch,command:'again'};await save();
  }
  await save();
 }
 report.sent=sent.filter(e=>['create','leave','again','start','practice_start','practice_exit'].includes(e.t));report.drawnCategories=[...new Set(draws.map(d=>d.event.kind==='ko'?'gate-ko':d.event.tier))];report.draws=draws;
 assert.equal(report.rounds[1].round,report.rounds[0].round+1);assert.equal(report.sent.filter(e=>e.t==='create').length,webgl?1:0);assert.equal(report.sent.filter(e=>e.t==='again').length,1);assert(!report.sent.some(e=>e.t==='leave'));
 console.log('RC125_LIVE',JSON.stringify({mode,renderer:report.renderer,practice:report.practice?{initialEqual:report.practice.initialEqual,contactPass:report.practice.contactPass,passivePass:report.practice.passivePass,trials:report.practice.trials.map(t=>({target:t.target,round:t.round,passive:t.passive,delay:t.delay,firstGoldWall:t.firstGoldWall,spaceWall:t.spaceWall,prepBeforeGold:t.prepBeforeGold,reset:t.reset,observed:t.observed,attempts:t.attempts,complete:t.progress.complete,charges:t.progress.charges,chargeGateExits:t.progress.chargeGateExits||0}))}:null,rounds:report.rounds.map(({round,code,host,layout,realHits,confirmedExits,draws,againEnabled,rematch,result,entry,entryLayout,recoils,entryPass})=>({round,code,host,layout,realHits,confirmedExits,draws:draws.map(d=>d.event.kind==='ko'?'gate-ko':d.event.tier),entry,entryLayout,entryPass,recoilSamples:recoils.length,recoilEvents:[...new Set(recoils.map(x=>x.seq))],againEnabled,rematch,result:result?.results?.length})),drawnCategories:report.drawnCategories,errors:report.errors,mediaErrors:report.mediaErrors}));
 await save();if(!webgl){assert(report.practice.initialEqual,'drill initial state changed');assert(report.practice.passivePass,'uncontrolled baseline falsely completed or lost target');assert(report.practice.contactPass,'visual cue did not lead to paired contact with single Space');}assert(report.rounds.every(r=>r.entryPass),'one or more opening views not fully visible');
}catch(e){report.errors.push(String(e.stack||e));}
finally{await ctx?.close().catch(()=>{});await browser?.close();server.kill();await save();}
if(report.errors.length){console.error('RC125_ERRORS',JSON.stringify(report.errors));process.exitCode=1;}