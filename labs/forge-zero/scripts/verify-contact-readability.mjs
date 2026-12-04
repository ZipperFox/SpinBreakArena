import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
const mode=process.env.QA_MODE||'desktop2d',mobile=mode==='phone2d',webgl=mode==='desktop3d',out=path.resolve('captures-nextgen/contact-readability',mode),url='http://127.0.0.1:31863';
await fs.mkdir(out,{recursive:true});
const report={version:'11.0-rc1.26',mode,practice:null,rounds:[],screens:[],mediaErrors:[],errors:[]},save=()=>fs.writeFile(path.join(out,'results.json'),JSON.stringify(report,null,2)),sleep=ms=>new Promise(r=>setTimeout(r,ms));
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
 // Normal public room, not the lesson. Both strategies use the same
 // equipment and target cycling cadence. No seeded production AI.
 await tap('#btnCreate');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.code);
 const carried=(await read()).launch;
 await p.selectOption('#botCount','3');await p.selectOption('#chaosSelect','off');await p.selectOption('#arenaSelect','colosseum');await p.selectOption('#cameraMode','arena');
 await p.locator('.workshop-fold summary').click();await p.selectOption('#bladeSelect','phoenix');await p.selectOption('#ratchetSelect','wide7');await p.selectOption('#bitSelect','taper');await p.selectOption('#coreSelect','alloy');
 await p.locator('#launchPower').fill('100');await p.locator('#launchAngle').fill('-10');await p.selectOption('#launchLane','-1');await p.locator('.workshop-fold summary').click();
 await wait(()=>{const s=window.SPINBREAK_3D_BRIDGE.getMeta();return s.room?.bots===3&&s.room.chaos===false&&s.room.arena==='colosseum'&&s.room.players.find(p=>p.id===s.ownId)?.launch?.angle===s.launch.angle;});
 await p.locator('.settings-fold summary').click();await p.locator('#combatText').check();await p.locator('#combatText').uncheck();await p.locator('.settings-fold summary').click();
 assert.equal(await p.locator('.event-panel').isVisible(),false);assert.equal((await read()).combatText,false);
 await capture('02-normal-opening');
 const lobby=await read(),code=lobby.room.code,host=lobby.ownId,build=lobby.build,launch=lobby.launch;
 assert.equal(lobby.room.host,host);assert.equal(lobby.room.chaos,false);assert.deepEqual(launch,{power:100,angle:-10,lane:-1});
 for(let i=0;i<2;i++){
  await tap(i===0?'#btnStart':'#dynamicOverlayBtn');
  await wait(()=>{const s=window.SPINBREAK_3D_BRIDGE.getMeta();return s.room?.status==='playing'&&s.latest?.fighters?.length===4;},undefined,35000);
  await portrait();const start=await read(),round=start.room.round;
  assert.equal(start.room.code,code);assert.equal(start.ownId,host);assert.deepEqual(start.build,build);assert.deepEqual(start.launch,launch);
  const row={round,code,host,build,launch,policy:i===0?'angle':'ready',layout:await checkLayout(),result:null,opportunities:[],inputs:[]};report.rounds.push(row);if(mobile){assert.equal(row.layout.overlap,0);assert(row.layout.stage.height>130);assert(row.layout.controls.bottom<=row.layout.viewport[1]+1);}
  await save(); // first-frame and input evidence must not depend on screenshot success
  let actions=0,step=0,deadline=Date.now()+110000,previousAngle=null,lastSwitch=0,lastAttempt=-Infinity;
  while(Date.now()<deadline&&!results.some(e=>e.round===round)){
   const s=await read(),me=s.latest?.fighters?.find(p=>p.id===host);
   if(s.room?.status==='playing'&&me?.alive){
    const observed=await p.evaluate(()=>{const d=window.SPINBREAK_CUES.diagnostic(),meta=window.SPINBREAK_3D_BRIDGE.getMeta();return {angle:d?.arenaAngle||null,room:d?.room,focus:document.hasFocus(),visible:document.visibilityState==='visible',target:meta.targetId};});
    const valid=observed.room===code+':'+round&&observed.angle?.id===observed.target&&observed.visible&&observed.focus;
    const key=valid?observed.angle.id+':'+observed.angle.sign:null;
    if(key!==previousAngle){row.opportunities.push({key,wall:Date.now(),sim:s.latest?.time});previousAngle=key;}
    // Keep the same target for a short observation interval. If an actual
    // notch is on screen, do not cycle it away; the control policy has
    // the same switching cadence but does not require the notch to attack.
    if(Date.now()-lastSwitch>=750&&!key){if(mobile)await tap('#touchTarget').catch(()=>{});else await p.keyboard.press('Tab');lastSwitch=Date.now();}
    if(!me.rail&&me.chargeCd<=.08&&me.spin>=13&&Date.now()-lastAttempt>=550&&(i===1||key)){
     // One real input per decision; no input injection, fake hits, or
     // automatic change of target. Angle requires the actually drawn mark.
     if(mobile)await tap('#touchGuard').catch(()=>{});else await p.keyboard.press('Space');actions++;lastAttempt=Date.now();row.inputs.push({at:s.latest.time,wall:lastAttempt,target:observed.target,angle:!!key});
    }
   }
   // Live recording only; no screenshot in the action loop.
   step++;await sleep(webgl?180:65);
  }
  const result=results.find(e=>e.round===round);row.result=result||null;row.actions=actions;row.entry=entryDraws.filter(e=>e.round===round);row.recoils=recoils.filter(e=>e.round===round);await save();assert.equal(result?.results?.length,4);assert.equal(result.practice,null);
  await wait(()=>{const s=window.SPINBREAK_3D_BRIDGE.getMeta();return s.room?.status==='results'&&!document.getElementById('centerOverlay').classList.contains('hidden')&&document.getElementById('centerOverlay').classList.contains('match-results');});
  assert(await p.locator('#btnAgain').isEnabled(),'regression: btnAgain disabled after practice exit');
  assert(await p.locator('#dynamicOverlayBtn').isEnabled(),'result action disabled');
  row.result=result;row.actions=actions;row.events=events.filter(e=>e.round===round);row.draws=draws.filter(e=>e.round===round);row.realHits=row.events.filter(e=>e.kind==='hit').length;
  const ownCharges=row.events.filter(e=>e.kind==='charge'&&e.id===host),ownHits=row.events.filter(e=>e.kind==='hit'&&(e.id===host||e.otherId===host));
  const linked=ownHits.filter(e=>ownCharges.some(c=>c.targetId===(e.id===host?e.otherId:e.id)&&e.at>=c.at&&e.at-c.at<=.7501));
  const linkedHeavy=linked.filter(e=>e.impactTier==='heavy');
  const direction=x=>{const other=x.id===host?x.otherId:x.id,b=x.id===host?x.contact?.otherBefore:x.contact?.before,a=x.id===host?x.contact?.otherAfter:x.contact?.after;return {seq:x.seq,at:x.at,id:other,delta:a&&b?Math.hypot(a[0]-b[0],a[1]-b[1]):null,after:a||null,drawn:row.draws.some(d=>d.event.seq===x.seq)};};
  const playerKO=row.events.filter(e=>e.kind==='ko'&&e.gateConfirmed&&e.id!==host&&e.lastContact?.otherId===host);
  const associatedKO=playerKO.filter(e=>linkedHeavy.some(h=>[h.id,h.otherId].includes(e.id)&&Math.abs(h.at-e.lastContact.at)<.0002));
  row.comparison={policy:row.policy,accepted:ownCharges.length,ownHeavy:ownHits.filter(e=>e.impactTier==='heavy').map(direction),ownLight:ownHits.filter(e=>e.impactTier==='light').map(direction),chargeLinkedHeavy:linkedHeavy.map(direction),drawnLight:row.draws.filter(d=>d.event.tier==='light').length,drawnMedium:row.draws.filter(d=>d.event.tier==='medium').length,drawnHeavy:row.draws.filter(d=>d.event.tier==='heavy').length,playerLastContactKO:playerKO.map(e=>({id:e.id,at:e.at,lastContact:e.lastContact})),chargeAssociatedKO:associatedKO.map(e=>({id:e.id,at:e.at,lastContact:e.lastContact})),rank:result.results.find(x=>x.id===host)?.rank??null};row.confirmedExits=row.events.filter(e=>e.kind==='ko'&&e.gateConfirmed).length;row.againEnabled=true;row.entry=entryDraws.filter(e=>e.round===round);row.entryLayout=(await p.evaluate(()=>window.SPINBREAK_ENTRY_DIAGNOSTICS())).history.filter(e=>e.round===round&&e.reason.startsWith('entry-'));row.recoils=recoils.filter(e=>e.round===round);row.entryPass=row.entry.length>0&&row.entryLayout.some(e=>e.reason==='entry-layout-sync'&&e.full)&&row.entryLayout.filter(e=>e.reason.startsWith('entry-')).every(e=>e.full)&&row.entry.every(x=>x.top>=-1&&x.bottom<=x.viewport[1]+1&&x.left>=-1&&x.right<=x.viewport[0]+1&&(!webgl||x.arena?.allInside));for(const x of row.recoils){const hit=row.events.find(e=>e.seq===x.seq);assert(hit?.kind==='hit'&&hit.impactTier==='heavy'&&[hit.id,hit.otherId].includes(x.id),'recoil must come from actual heavy contact');assert(x.points.length>=2&&x.travelled>=4);assert(x.points.every(q=>q.t>=hit.at-.005&&q.t<=x.sim+.005));for(let j=1;j<x.points.length;j++){const a=x.points[j-1],b=x.points[j];assert(b.t>a.t&&b.t-a.t<=.20+1e-6&&Math.hypot(b.x-a.x,b.y-a.y)<=100);}}assert.equal(row.layout.camera,'arena');assert(row.draws.every(d=>d.text===false));for(const d of row.draws){const e=row.events.find(x=>x.seq===d.event.seq);assert(e,'drawn cue lacks server event');assert.equal(e.kind,d.event.kind);if(e.kind==='ko')assert.equal(e.gateConfirmed,true);else {assert.equal(e.impactTier,d.event.tier);for(const actor of d.event.actors||[]){assert([e.id,e.otherId].includes(actor.id));const before=actor.id===e.id?e.contact?.before:e.contact?.otherBefore,after=actor.id===e.id?e.contact?.after:e.contact?.otherAfter;assert(before&&after);const dx=after[0]-before[0],dy=after[1]-before[1],n=Math.hypot(dx,dy);assert(n>=.65&&Math.abs(actor.direction.x-dx/n)<1e-6&&Math.abs(actor.direction.y-dy/n)<1e-6);}}}row.audio=await p.evaluate(()=>window.SPINBREAK_FORGE_AUDIO?.diagnostics||null);await save();await capture('04-results-'+i);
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
 assert.equal(report.rounds[1].round,report.rounds[0].round+1);assert.equal(report.sent.filter(e=>e.t==='create').length,1);assert.equal(report.sent.filter(e=>e.t==='again').length,1);assert(!report.sent.some(e=>e.t==='leave'));
 console.log('RC126_LIVE',JSON.stringify({mode,renderer:report.renderer,practice:null,rounds:report.rounds.map(({round,code,host,layout,realHits,confirmedExits,draws,againEnabled,rematch,result,entry,entryLayout,recoils,entryPass,comparison,opportunities,inputs,audio})=>({round,code,host,layout,comparison,opportunities,inputs,audio,realHits,confirmedExits,draws:draws.map(d=>d.event.kind==='ko'?'gate-ko':d.event.tier),entry,entryLayout,entryPass,recoilSamples:recoils.length,recoilEvents:[...new Set(recoils.map(x=>x.seq))],againEnabled,rematch,result:result?.results?.length})),drawnCategories:report.drawnCategories,errors:report.errors,mediaErrors:report.mediaErrors}));
 await save();assert(report.rounds.every(r=>r.result?.results?.length===4));assert(report.rounds.every(r=>r.entryPass),'one or more opening views not fully visible');
}catch(e){report.errors.push(String(e.stack||e));}
finally{await ctx?.close().catch(()=>{});await browser?.close();server.kill();await save();}
if(report.errors.length){console.error('RC126_ERRORS',JSON.stringify(report.errors));process.exitCode=1;}