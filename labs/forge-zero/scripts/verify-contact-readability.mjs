import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
const mode=process.env.QA_MODE||'desktop2d',mobile=mode==='phone2d',webgl=mode==='desktop3d',out=path.resolve('captures-nextgen/contact-readability',mode),url='http://127.0.0.1:31863';
await fs.mkdir(out,{recursive:true});
const report={version:'11.0-rc1.68',mode,practice:null,rounds:[],screens:[],mediaErrors:[],errors:[]},save=()=>fs.writeFile(path.join(out,'results.json'),JSON.stringify(report,null,2)),sleep=ms=>new Promise(r=>setTimeout(r,ms));
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31863',HOST:'127.0.0.1'},stdio:'inherit'});let browser,ctx;
try{
 let healthy=false;for(let i=0;i<100;i++){try{const r=await fetch(url+'/health');if(r.ok&&(await r.json()).version===report.version){healthy=true;break;}}catch{}await sleep(150);}assert(healthy);
 browser=await chromium.launch({headless:true,args:webgl?['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']:['--disable-webgl']});
 ctx=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1280,height:800},deviceScaleFactor:1,isMobile:mobile,hasTouch:mobile,...(webgl?{}:{recordVideo:{dir:out}})});
 await ctx.addInitScript(()=>localStorage.setItem('spinbreak-graphics-quality','low'));
 const p=await ctx.newPage(),events=[],results=[],ticks=[],sent=[],draws=[],entryDraws=[],recoils=[],visualSamples=[];
 p.on('pageerror',e=>{if(webgl||!/WebGL|Error creating WebGL context/i.test(e.message))report.errors.push(e.stack||e.message);});
 p.on('websocket',ws=>{ws.on('framesent',f=>{try{sent.push(JSON.parse(String(f.payload)))}catch{}});ws.on('framereceived',f=>{try{const m=JSON.parse(String(f.payload));if(m.t==='event')events.push(m);if(m.t==='result')results.push(m);if(m.t==='tick')ticks.push({round:m.round,time:m.time,fighters:m.fighters.map(({id,x,y,vx,vy,alive,rail,charging,contactRadius,chargeImpulse,posture,bodyGrounded,groundedFall,actionBlocked,rpm,spin,q,h,reason})=>({id,x,y,vx,vy,alive,rail,charging,contactRadius,chargeImpulse,posture,bodyGrounded,groundedFall,actionBlocked,rpm,spin,q,h,reason})),practice:m.practice});}catch{}});});
 const wait=(f,a,t=25000)=>p.waitForFunction(f,a,{timeout:t,polling:50}),read=()=>p.evaluate(()=>window.SPINBREAK_3D_BRIDGE.getMeta());
 const tap=id=>mobile?p.locator(id).tap({timeout:10000}):p.locator(id).click({timeout:10000});
 // No screenshot operation on the 3D path. Never interrupt live inputs to capture pixels.
 async function capture(name){if(webgl)return;try{await p.screenshot({path:path.join(out,name+'.png'),timeout:2500});report.screens.push(name);}catch(e){report.mediaErrors.push({name,error:String(e)});}await save();}
 await p.goto(url,{waitUntil:'domcontentloaded'});await wait(()=>window.SPINBREAK_BOOT?.state.catalog==='ready'&&['ready','failed'].includes(window.SPINBREAK_BOOT?.state.renderer));
 // Validate release HTML, scripts, hello/health consistency on a fresh load and refresh.
 async function checkRelease(page){const h=await (await page.request.get(url+'/health')).json();const v=await page.evaluate(()=>({badge:document.querySelector('.version')?.textContent,scripts:[...document.querySelectorAll('script[src]')].map(s=>s.getAttribute('src')),css:document.querySelector('link[rel=stylesheet]')?.getAttribute('href')}));assert.equal(h.version,report.version);assert(v.badge.includes('RC1.68'));assert(v.scripts.filter(s=>s.startsWith('/')).every(s=>s.includes('v='+report.version)));assert(v.css.includes('v='+report.version));return v;}
 report.release={fresh:await checkRelease(p)};await p.reload({waitUntil:'domcontentloaded'});await wait(()=>window.SPINBREAK_BOOT?.state.catalog==='ready'&&['ready','failed'].includes(window.SPINBREAK_BOOT?.state.renderer));report.release.refresh=await checkRelease(p);
 await p.bringToFront();report.renderer=await p.evaluate(()=>({webgl:!!window.SPIN3D_READY,boot:window.SPINBREAK_BOOT.state.renderer,device:window.SPINBREAK_PERF?.diagnostic?.().device}));
 assert.equal(report.renderer.webgl,webgl);
 await wait(()=>!document.getElementById('practiceSide').disabled);
 if(webgl)await wait(()=>window.SPINBREAK_PERF.diagnostic().submitted>=2,undefined,30000);
 await capture('01-opening');
 // Capture evidence only after the production layer has actually drawn the event.
 await p.exposeFunction('qaVisual',d=>visualSamples.push(d));await p.exposeFunction('qaDraw',d=>draws.push(d));await p.exposeFunction('qaEntry',async d=>{entryDraws.push(d);if(d.frame===1){const file=path.join(out,'first-live-frames.jsonl');await fs.appendFile(file,JSON.stringify(d)+'\n');}});await p.exposeFunction('qaRecoil',d=>recoils.push(d));
 await p.evaluate(()=>{const layer=window.SPINBREAK_CUES,original=layer.draw.bind(layer),seen=new Set(),entryCounts=new Map(),recoilLast=new Map(),visualSeen=new Set();layer.draw=(state,...args)=>{original(state,...args);const d=layer.diagnostic();
 // Classify the painted bridge pixels before comparing any server event.
 // The geometry is used only to locate the bracket in the real overlay.
 if(state.room?.status==='playing'&&state.combatText===false&&document.getElementById('effectsVolume').value==='0'&&document.getElementById('musicVolume').value==='0'){
  const canvas=document.getElementById('combatCues'),context=canvas.getContext('2d'),sx=canvas.width/canvas.clientWidth,sy=canvas.height/canvas.clientHeight;
  const marker=d?.targetReceipt||d?.targetMark,receipt=d?.targetReceipt;
  if((receipt||d?.renderedEvents?.some(e=>e.ownHeavy))&&marker?.screen&&Number.isFinite(sx)&&Number.isFinite(sy)&&sx>0&&sy>0){
   const {x,y}=marker.screen,half=marker.half||10;
   const bridges=[-1,1].map(sign=>{let hits=0;for(let i=-3;i<=3;i++){const px=Math.round((x+i*1.5)*sx),py=Math.round((y+sign*half)*sy);if(px<0||py<0||px>=canvas.width||py>=canvas.height)continue;const [r,g,b,a]=context.getImageData(px,py,1,1).data;if(a>=125&&r>=210&&g>=185&&b>=110&&r-b>=25)hits++;}return hits;});
   const rails=[-1,1].map(sign=>{let hits=0;for(const dy of [-6,-3,0,3,6]){const px=Math.round((x+sign*marker.radius)*sx),py=Math.round((y+dy)*sy);if(px<0||py<0||px>=canvas.width||py>=canvas.height)continue;const [r,g,b,a]=context.getImageData(px,py,1,1).data;if(a>=110&&r>=135&&g>=135&&b>=110)hits++;}return hits;});const shape=bridges.every(v=>v>=5)&&rails.every(v=>v>=3)?'closed':bridges.every(v=>v<=1)&&rails.every(v=>v>=3)?'open':'ambiguous';
   const events=receipt?[{seq:receipt.hitSeq}]:d.renderedEvents.filter(e=>e.ownHeavy);
   for(const ev of events){const key=state.room.round+':'+ev.seq+':'+shape;if(shape==='ambiguous'||visualSeen.has(key)||visualSeen.size>=100)continue;visualSeen.add(key);
    let photo=null;if(!window.SPIN3D_READY){const stage=document.getElementById('stage'),img=document.createElement('canvas');img.width=480;img.height=Math.round(480*canvas.height/canvas.width);const ic=img.getContext('2d');ic.drawImage(stage,0,0,img.width,img.height);ic.drawImage(canvas,0,0,img.width,img.height);photo=img.toDataURL('image/jpeg',.68);}
    window.qaVisual({round:state.room.round,seq:ev.seq,shape,bridges,rails,markerId:marker.id,currentLock:state.targetId,screen:marker.screen,sim:state.latest?.time,receipt:receipt?{chargeSeq:receipt.chargeSeq,hitSeq:receipt.hitSeq}:null,photo,muted:true,text:false});
   }
  }
 }
 if(state.room?.status==='playing'&&state.latest?.fighters?.length===4){const round=state.room.round,count=entryCounts.get(round)||0;if(count<8){entryCounts.set(round,count+1);const r=document.getElementById('stageFrame').getBoundingClientRect();window.qaEntry({round,frame:count+1,sim:state.latest.time,wall:performance.now(),top:r.top,bottom:r.bottom,left:r.left,right:r.right,viewport:[innerWidth,innerHeight],renderer:!!window.SPIN3D_READY,arena:window.SPINBREAK_RENDER_DIAGNOSTICS?.arenaFrame||null});}if(d?.rebound){const key=round+':'+d.rebound.seq,at=d.rebound.points.at(-1).t;if(recoilLast.get(key)!==at){recoilLast.set(key,at);window.qaRecoil({round,sim:state.latest.time,...d.rebound});}}}for(const e of d?.renderedEvents||[]){const key=state.room?.round+':'+e.seq;if(seen.has(key))continue;seen.add(key);window.qaDraw({round:state.room?.round,time:state.latest?.time,wall:performance.now(),text:d.textEnabled,renderer:!!window.SPIN3D_READY,event:e});}};});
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
 await p.locator('.settings-fold summary').click();await p.locator('#combatText').check();await p.locator('#combatText').uncheck();await p.locator('#effectsVolume').fill('0');await p.locator('#musicVolume').fill('0');assert.equal(await p.locator('#effectsVolume').inputValue(),'0');assert.equal(await p.locator('#musicVolume').inputValue(),'0');await p.locator('.settings-fold summary').click();
 assert.equal(await p.locator('.event-panel').isVisible(),false);assert.equal((await read()).combatText,false);
 await capture('02-normal-opening');
 const lobby=await read(),code=lobby.room.code,host=lobby.ownId,build=lobby.build,launch=lobby.launch;
 assert.equal(lobby.room.host,host);assert.equal(lobby.room.chaos,false);assert.deepEqual(launch,{power:100,angle:-10,lane:-1});
 for(let i=0;i<3;i++){
  await tap(i===0?'#btnStart':'#dynamicOverlayBtn');
  await wait(()=>{const s=window.SPINBREAK_3D_BRIDGE.getMeta();return s.room?.status==='playing'&&s.latest?.fighters?.length===4;},undefined,35000);
  await portrait();const start=await read(),round=start.room.round;
  assert.equal(start.room.code,code);assert.equal(start.ownId,host);assert.deepEqual(start.build,build);assert.deepEqual(start.launch,launch);
  const row={round,code,host,build,launch,policy:i===1?'ready':'close-contact',layout:await checkLayout(),result:null,opportunities:[],inputs:[],choices:[],counters:[],cueChanges:[]};report.rounds.push(row);if(mobile){assert.equal(row.layout.overlap,0);assert(row.layout.stage.height>130);assert(row.layout.controls.bottom<=row.layout.viewport[1]+1);}
  await save(); // first-frame and input evidence must not depend on screenshot success
  let actions=0,step=0,deadline=Date.now()+110000,previousAngle=null,lastSwitch=0,lastAttempt=-Infinity,lastCounter=-Infinity,wasRail=false,lastCue=null;
  while(Date.now()<deadline&&!results.some(e=>e.round===round)){
   const s=await read(),me=s.latest?.fighters?.find(p=>p.id===host);
   // Both policies begin only after the owner's first real contact, not the automatic opening lock.
   const opening=events.find(e=>e.round===round&&e.kind==='hit'&&(e.id===host||e.otherId===host));
   if(s.room?.status==='playing'&&me?.alive&&opening&&s.latest.time>opening.at+.15){
    const observed=await p.evaluate(()=>{const d=window.SPINBREAK_CUES.diagnostic(),meta=window.SPINBREAK_3D_BRIDGE.getMeta(),f=meta.latest,api=window.SPINBREAK_COMBAT_READABILITY;
     // Choose a gate-side opponent based on the current visible board,
     // not the future contact or the strict gold opportunity. No mutation.
     const candidates=f.fighters.filter(q=>q.alive&&q.id!==meta.ownId&&!q.rail).map(q=>api.insideRoute({...meta,targetId:q.id},f)).filter(Boolean).sort((a,b)=>(b.alignment*100-b.distance*.38)-(a.alignment*100-a.distance*.38));
     return {route:d?.insideRoute||null,angle:d?.arenaAngle||null,owner:d?.ownerMark||null,mark:d?.targetMark||null,room:d?.room,focus:document.hasFocus(),visible:document.visibilityState==='visible',target:meta.targetId,candidates,sim:f.time,actors:f.fighters.map(({id,x,y,vx,vy,alive,rail})=>({id,x,y,vx,vy,alive,rail}))};});
    if(me.rail&&!wasRail)row.choices.push({kind:'rail-entry',sim:s.latest.time,x:me.x,y:me.y});if(wasRail&&!me.rail)row.choices.push({kind:'rail-return',sim:s.latest.time,x:me.x,y:me.y});wasRail=me.rail;
    const valid=observed.room===code+':'+round&&observed.visible&&observed.focus;
    const route=valid&&observed.route?.id===observed.target?observed.route:null,key=route?route.id+':'+route.sign:null;
    if(key!==previousAngle){row.opportunities.push({key,wall:Date.now(),sim:s.latest.time,strict:!!observed.angle});previousAngle=key;}
    const cueKey=route?route.id+':'+route.shape+':'+route.motion?.reason+':'+route.cooldownReady:null;
    if(cueKey!==lastCue){if(route)row.cueChanges.push({sim:route.sampleTime,target:route.id,shape:route.shape,ready:route.ready,cooldownReady:route.cooldownReady,reason:route.motion?.reason,motion:route.motion,policy:row.policy});lastCue=cueKey;}
    if(i!==1&&false){
     // Existing launch, manual Tab / touch target, and Space; K only for
     // an actually incoming charge. No movement assistance in gameplay.
     const candidate=observed.candidates.find(x=>x.ready&&x.distance<=150&&x.alignment>=.48);
     const threat=s.latest.fighters.find(q=>q.alive&&q.id!==host&&q.charging&&Math.hypot(q.x-me.x,q.y-me.y)<100&&(q.vx-me.vx)*(me.x-q.x)+(q.vy-me.vy)*(me.y-q.y)>0);
     if(!me.rail&&me.counterCd<=.08&&threat&&Date.now()-lastCounter>900&&!candidate){if(mobile)await tap('#touchCounter').catch(()=>{});else await p.keyboard.press('k');lastCounter=Date.now();row.counters.push({sim:s.latest.time,threat:threat.id});}
     const lastLock=row.choices.filter(x=>x.kind==='lock').at(-1);
     if(candidate&&(candidate.id!==observed.target||lastLock?.id!==candidate.id)&&Date.now()-lastSwitch>=180){
      const count=s.latest.fighters.filter(q=>q.alive&&q.id!==host&&!q.rail).length;
      let switches=0,previous=observed.target;
      for(let j=0;j<count;j++){if(mobile)await tap('#touchTarget');else await p.keyboard.press('Tab');const chosen=(await read()).targetId;if(chosen!==previous)switches++;previous=chosen;if(chosen===candidate.id)break;}
      const selected=await read();lastSwitch=Date.now();
      if(switches>0&&selected.targetId===candidate.id)row.choices.push({kind:'lock',sim:selected.latest.time,id:candidate.id,distance:candidate.distance,alignment:candidate.alignment,sign:candidate.sign,switches,openingAt:opening.at,observed:{sim:observed.sim,actors:observed.actors}});
     }else if(route?.ready&&candidate?.id===route.id&&lastLock?.id===route.id&&me.chargeCd<=.08&&!me.rail&&Date.now()-lastAttempt>=550){
      const before=sent.length;if(mobile)await tap('#touchGuard');else await p.keyboard.press('Space');actions++;lastAttempt=Date.now();
      for(let j=0;j<5&&!sent.slice(before).some(x=>x.t==='input'&&x.charge);j++)await sleep(15);
      const wire=sent.slice(before).some(x=>x.t==='input'&&x.charge===true&&x.targetId===route.id);
      row.inputs.push({at:s.latest.time,wall:lastAttempt,target:observed.target,route:true,angle:!!observed.angle,distance:route.distance,alignment:route.alignment,lockAt:lastLock.sim,wire,openingAt:opening.at,observed:{sim:observed.sim,actors:observed.actors,route}});
     }
    }else{
     if(Date.now()-lastSwitch>=350){const foes=s.latest.fighters.filter(q=>q.alive&&q.id!==host).sort((a,b)=>Math.hypot(a.x-me.x,a.y-me.y)-Math.hypot(b.x-me.x,b.y-me.y)),desired=i===1?foes.at(-1):foes[0];if(desired&&desired.id!==observed.target){for(let n=0;n<foes.length;n++){if(mobile)await tap('#touchTarget').catch(()=>{});else await p.keyboard.press('Tab');if((await read()).targetId===desired.id)break;}}lastSwitch=Date.now();}
     if(!me.rail&&!me.actionBlocked&&me.chargeCd<=.08&&me.spin>=13&&Date.now()-lastAttempt>=550&&(i===1||s.latest.fighters.some(q=>q.alive&&q.id===observed.target&&Math.hypot(q.x-me.x,q.y-me.y)<=140))){const before=await p.evaluate(()=>{const m=window.SPINBREAK_3D_BRIDGE.getMeta(),d=window.SPINBREAK_CUES.diagnostic();return {target:m.targetId,sim:m.latest.time,route:d?.insideRoute?.id===m.targetId?d.insideRoute:null};});if(mobile)await tap('#touchGuard').catch(()=>{});else await p.keyboard.press('Space');actions++;lastAttempt=Date.now();row.inputs.push({at:before.sim,wall:lastAttempt,target:before.target,route:!!before.route,angle:!!observed.angle,cue:before.route});}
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
  const linked=ownHits.filter(e=>ownCharges.some(c=>c.targetId===(e.id===host?e.otherId:e.id)&&e.at>c.at&&e.at-c.at<=.7501&&row.events.indexOf(c)<row.events.indexOf(e)));
  const linkedHeavy=linked.filter(e=>e.impactTier==='heavy');
  // Success requires ordered actual input, server acceptance, exclusive charge contact,
  // a rendered contact stamp and observed opponent movement. A win/KO is not required.
  const manualChains=[];
  for(const input of row.inputs.filter(x=>x.wire&&x.lockAt>x.openingAt&&x.at>=x.lockAt)){
   const accepted=ownCharges.find(c=>c.targetId===input.target&&c.at>=input.at-.01&&c.at-input.at<=.45&&c.at>=input.lockAt);
   if(!accepted)continue;
   for(const hit of linked.filter(h=>(h.id===host?h.otherId:h.id)===input.target&&h.at>accepted.at&&h.at-accepted.at<=.7501&&h.chargedIds?.length===1&&h.chargedIds[0]===host&&!h.counterBy)){
    const stamp=row.draws.find(d=>d.event.seq===hit.seq&&d.event.ownStamp&&d.event.ownStrike),wake=recoils.find(x=>x.round===round&&x.seq===hit.seq&&x.id===input.target&&x.ownStrike&&x.travelled>=4);
    manualChains.push({input,accepted,hit,stamp:!!stamp,wake:wake||null,pass:!!stamp&&!!wake});
   }
  }
  row.manualChains=manualChains;
  row.postureSamples=ticks.filter(t=>t.round===round).flatMap(t=>t.fighters.filter(f=>['fallen','stopped','tumbling'].includes(f.posture)).map(f=>({time:t.time,...f})));row.postureKO=row.events.filter(e=>e.kind==='ko'&&e.msg?.includes('倒地停轉'));
  row.cueAudit={closed:row.cueChanges.filter(x=>x.shape==='closed-brass').length,neutral:row.cueChanges.filter(x=>x.shape==='split-neutral').length,waitOrSwitch:row.cueChanges.filter(x=>x.shape==='split-neutral'&&x.cooldownReady&&['crossing','separating'].includes(x.reason)).length,invalid:row.cueChanges.filter(x=>(x.shape==='closed-brass')!==x.ready||x.ready&&!x.motion?.clear).length,manualPass:manualChains.some(x=>x.pass)};
  assert.equal(row.cueAudit.invalid,0,'visible cue must agree with relative motion and cooldown');
  // Preserve the complete authoritative trajectory around each accepted own charge.
  // Constant-velocity closest approach is a descriptive hypothesis, NOT simulated contact.
  row.routeTraces=ownCharges.map(c=>{
   const obs=c.routeObservation,first=ownHits.find(h=>h.at>c.at&&h.at-c.at<=.7501)||null;
   const p=obs?.actors?.find(f=>f.id===host),after=obs?.after,q=obs?.actors?.find(f=>f.id===c.targetId);
   const approaches=p&&after?obs.actors.filter(f=>f.id!==host&&!f.rail).map(f=>{const dx=f.x-p.x,dy=f.y-p.y,vx=f.vx-after.vx,vy=f.vy-after.vy,den=vx*vx+vy*vy,t=den>0?Math.max(0,Math.min(.3,-(dx*vx+dy*vy)/den)):0;return {id:f.id,t,distance:Math.hypot(dx+vx*t,dy+vy*t)};}):[];
   const input=row.inputs.filter(x=>x.target===c.targetId&&x.at<=c.at+.01&&c.at-x.at<=.45).at(-1)||null;
   const shown=input?.observed?.actors,sp=shown?.find(f=>f.id===host),sq=shown?.find(f=>f.id===c.targetId);
   const aim=sp&&sq?Math.atan2(sq.y+sq.vy*.12-sp.y,sq.x+sq.vx*.12-sp.x):null;
   const aimDelta=aim===null?null:Math.acos(Math.max(-1,Math.min(1,Math.cos(aim)*c.dx+Math.sin(aim)*c.dz)))*180/Math.PI;
   return {seq:c.seq,at:c.at,target:c.targetId,input,acceptance:obs,aimDelta,approaches,firstContact:first?{at:first.at,id:first.id===host?first.otherId:first.id,seq:first.seq,x:first.x,y:first.y,contact:first.contact,chargedIds:first.chargedIds,counterBy:first.counterBy}:null,samples:ticks.filter(t=>t.round===round&&t.time>=c.at-.35&&t.time<=c.at+.8)};
  });
  assert(row.routeTraces.every(x=>x.acceptance?.actors?.some(f=>f.id===x.target)&&x.acceptance?.after&&x.samples.length),'missing charge route observations');
  row.cueAudit.accepted=ownCharges.length;row.cueAudit.noAcceptedInput=ownCharges.length===0;row.cueAudit.misses=row.routeTraces.filter(x=>!x.firstContact||x.firstContact.id!==x.target).length;row.cueAudit.neutralAccepted=row.routeTraces.filter(x=>x.input?.cue?.shape==='split-neutral').length;
  const direction=x=>{const other=x.id===host?x.otherId:x.id,b=x.id===host?x.contact?.otherBefore:x.contact?.before,a=x.id===host?x.contact?.otherAfter:x.contact?.after;return {seq:x.seq,at:x.at,id:other,delta:a&&b?Math.hypot(a[0]-b[0],a[1]-b[1]):null,after:a||null,drawn:row.draws.some(d=>d.event.seq===x.seq)};};
  const playerKO=row.events.filter(e=>e.kind==='ko'&&e.gateConfirmed&&e.id!==host&&e.lastContact?.otherId===host);
  const associatedKO=playerKO.filter(e=>linkedHeavy.some(h=>[h.id,h.otherId].includes(e.id)&&Math.abs(h.at-e.lastContact.at)<.0002));
  row.comparison={policy:row.policy,firstChoice:row.choices.find(c=>c.kind==='lock')||null,firstAccepted:ownCharges[0]||null,railReturns:row.choices.filter(c=>c.kind==='rail-return'),counterAccepted:row.events.filter(e=>e.kind==='counter_ready'&&e.id===host).length,counterSuccess:row.events.filter(e=>e.kind==='counter_success'&&e.id===host).length,accepted:ownCharges.length,ownHeavy:ownHits.filter(e=>e.impactTier==='heavy').map(direction),ownLight:ownHits.filter(e=>e.impactTier==='light').map(direction),chargeLinkedHits:linked.map(direction),chargeLinkedHeavy:linkedHeavy.map(direction),ownRecoilEvents:[...new Set(recoils.filter(e=>e.round===round&&e.ownPair).map(e=>e.seq))],drawnLight:row.draws.filter(d=>d.event.tier==='light').length,drawnMedium:row.draws.filter(d=>d.event.tier==='medium').length,drawnHeavy:row.draws.filter(d=>d.event.tier==='heavy').length,playerLastContactKO:playerKO.map(e=>({id:e.id,at:e.at,lastContact:e.lastContact})),chargeAssociatedKO:associatedKO.map(e=>({id:e.id,at:e.at,lastContact:e.lastContact})),rank:result.results.find(x=>x.id===host)?.rank??null};row.confirmedExits=row.events.filter(e=>e.kind==='ko'&&e.gateConfirmed).length;row.againEnabled=true;row.entry=entryDraws.filter(e=>e.round===round);row.entryLayout=(await p.evaluate(()=>window.SPINBREAK_ENTRY_DIAGNOSTICS())).history.filter(e=>e.round===round&&e.reason.startsWith('entry-'));row.recoils=recoils.filter(e=>e.round===round);row.entryPass=row.entry.length>0&&row.entryLayout.some(e=>e.reason==='entry-layout-sync'&&e.full)&&row.entryLayout.filter(e=>e.reason.startsWith('entry-')).every(e=>e.full)&&row.entry.every(x=>x.top>=-1&&x.bottom<=x.viewport[1]+1&&x.left>=-1&&x.right<=x.viewport[0]+1&&(!webgl||x.arena?.allInside));for(const x of row.recoils){const hit=row.events.find(e=>e.seq===x.seq);assert(hit?.kind==='hit'&&(hit.impactTier==='heavy'||hit.impactTier==='medium'&&x.ownStrike)&&[hit.id,hit.otherId].includes(x.id),'recoil must come from actual heavy or verified own medium contact');assert(x.points.length>=2&&x.travelled>=4);assert(x.points.every(q=>q.t>=hit.at-.005&&q.t<=x.sim+.005));for(let j=1;j<x.points.length;j++){const a=x.points[j-1],b=x.points[j];assert(b.t>a.t&&b.t-a.t<=.20+1e-6&&Math.hypot(b.x-a.x,b.y-a.y)<=100);}}assert.equal(row.layout.camera,'arena');assert(row.draws.every(d=>d.text===false));for(const d of row.draws){const e=row.events.find(x=>x.seq===d.event.seq);assert(e,'drawn cue lacks server event');assert.equal(e.kind,d.event.kind);if(e.kind==='ko'){assert.equal(e.gateConfirmed,true);assert.equal(d.event.sign,Math.sign(e.y));}else if(e.kind==='charge'){assert.equal(e.id,host);assert.equal(d.event.sparks,0);assert(d.event.points.length>=2);}else if(e.kind==='rail_exit'){assert.equal(e.id,host);assert(e.railExit===true&&d.event.sparks===0);assert(Math.abs(d.event.heading.x-e.vx/Math.hypot(e.vx,e.vy))<1e-6&&Math.abs(d.event.heading.y-e.vy/Math.hypot(e.vx,e.vy))<1e-6);}else if(e.kind==='wall'){assert.equal(e.id,host);assert(e.contact?.tangent>=1.15&&d.event.sparks===0);}else if(['rail','return'].includes(e.kind)){assert.equal(e.id,host);assert.equal(d.event.sign,Math.sign(e.x));}else {assert.equal(e.impactTier,d.event.tier);if(d.event.ownHeavy){assert.equal(e.impactTier,'heavy');assert(e.chargedIds?.length===1&&e.chargedIds[0]===host&&!e.counterBy);const charge=row.events.find(c=>c.seq===d.event.chargeSeq);assert(charge?.kind==='charge'&&charge.id===host&&charge.at<=e.at&&e.at-charge.at<=.7501);const after=e.id===host?e.contact.otherAfter:e.contact.after,n=Math.hypot(...after);assert(n>0&&Math.abs(d.event.heading.x-after[0]/n)<1e-6&&Math.abs(d.event.heading.y-after[1]/n)<1e-6);assert(d.event.sparks>0||d.event.ownStamp);}else{assert(!d.event.ownStamp&&d.event.sparks<=4);}for(const actor of d.event.actors||[]){assert([e.id,e.otherId].includes(actor.id));const before=actor.id===e.id?e.contact?.before:e.contact?.otherBefore,after=actor.id===e.id?e.contact?.after:e.contact?.otherAfter;assert(before&&after);const dx=after[0]-before[0],dy=after[1]-before[1],n=Math.hypot(dx,dy);assert(n>=.65&&Math.abs(actor.direction.x-dx/n)<1e-6&&Math.abs(actor.direction.y-dy/n)<1e-6);}}}row.feedback={misses:ownCharges.filter(c=>!ownHits.some(h=>h.at>=c.at&&h.at-c.at<=.7501)&&ticks.some(t=>t.round===round&&t.time>=c.at+.75)&&row.draws.some(d=>d.event.seq===c.seq&&d.event.kind==='charge')).map(c=>({seq:c.seq,at:c.at,target:c.targetId,tail:row.draws.find(d=>d.event.seq===c.seq).event})),heavy:row.draws.filter(d=>d.event.ownHeavy).map(d=>({draw:d.event,event:row.events.find(e=>e.seq===d.event.seq)})),exit:row.draws.filter(d=>d.event.kind==='ko').map(d=>({draw:d.event,event:row.events.find(e=>e.seq===d.event.seq)})),lane:row.draws.filter(d=>d.event.outcome==='lane-return').length};row.audio=await p.evaluate(()=>window.SPINBREAK_FORGE_AUDIO?.diagnostics||null);row.targetVisuals=visualSamples.filter(v=>v.round===round).flatMap(v=>{const h=row.events.find(e=>e.seq===v.seq&&e.kind==='hit');if(!h)return [];const a=ownCharges.filter(c=>c.at<=h.at&&h.at-c.at<=.7501).at(-1);if(!a||!h.chargedIds||h.chargedIds.length!==1||h.chargedIds[0]!==host||h.counterBy||![h.id,h.otherId].includes(host))return [];const victim=h.id===host?h.otherId:h.id,requested=a.routeObservation?a.routeObservation.requested:a.targetId,matched=requested===a.targetId&&victim===a.targetId;const verified=matched?v.shape==='closed'&&v.markerId===victim&&v.receipt?.chargeSeq===a.seq:!v.receipt&&v.shape==='open'&&v.markerId!==victim&&h.impactTier==='heavy';return [{...v,matched,verified,accepted:a.seq,requested,actualTarget:a.targetId,victim,tier:h.impactTier}];});await save();await capture('04-results-'+i);
  if(i<2){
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
 assert.equal(report.rounds[1].round,report.rounds[0].round+1);assert.equal(report.rounds[2].round,report.rounds[1].round+1);assert.equal(report.sent.filter(e=>e.t==='create').length,1);assert.equal(report.sent.filter(e=>e.t==='again').length,2);assert(!report.sent.some(e=>e.t==='leave'));
 console.log('RC130_CUES',JSON.stringify(report.rounds.map(r=>({round:r.round,policy:r.policy,audit:r.cueAudit,changes:r.cueChanges,charges:r.routeTraces.map(t=>({at:t.at,target:t.target,firstContact:t.firstContact?.id||null,aimDelta:t.aimDelta,approaches:t.approaches,cue:t.input?.observed?.route||t.input?.cue||null}))}))));
 console.log('RC130_ROUTES',JSON.stringify(report.rounds.map(r=>({round:r.round,policy:r.policy,manualPass:r.manualChains.some(x=>x.pass),traces:r.routeTraces.map(({seq,at,target,aimDelta,approaches,firstContact,acceptance,input,samples})=>({seq,at,target,aimDelta,approaches,firstContact,acceptance,input,samples:samples.filter((_,i)=>i%2===0)}))}))));
 console.log('RC130_LIVE',JSON.stringify({mode,renderer:report.renderer,practice:null,rounds:report.rounds.map(({round,code,host,layout,realHits,confirmedExits,draws,againEnabled,rematch,result,entry,entryLayout,recoils,entryPass,comparison,opportunities,inputs,choices,counters,audio})=>({round,code,host,layout,comparison,opportunities,inputs,choices,counters,audio,realHits,confirmedExits,draws:draws.map(d=>d.event.kind==='ko'?'gate-ko':d.event.tier),entry,entryLayout,entryPass,recoilSamples:recoils.length,recoilEvents:[...new Set(recoils.map(x=>x.seq))],againEnabled,rematch,result:result?.results?.length})),drawnCategories:report.drawnCategories,errors:report.errors,mediaErrors:report.mediaErrors}));
 const allVisuals=report.rounds.flatMap(r=>r.targetVisuals);const verified=allVisuals.filter(v=>v.verified);console.log('RC133_TARGET_VISUAL',JSON.stringify({mode,renderer:report.renderer,matched:verified.filter(v=>v.matched).map(({photo,...v})=>v),incidental:verified.filter(v=>!v.matched).map(({photo,...v})=>v),muted:true}));for(const kind of [true,false]){const v=verified.find(v=>v.matched===kind&&v.photo);if(v){await fs.writeFile(path.join(out,kind?'matched-target.jpg':'incidental-heavy.jpg'),Buffer.from(v.photo.split(',')[1],'base64'));console.log('RC133_FRAME '+(kind?'matched':'incidental')+' '+v.photo);}}for(const r of report.rounds)r.targetVisuals=r.targetVisuals.map(({photo,...v})=>v);console.log('RC132_FEEDBACK',JSON.stringify({mode,renderer:report.renderer,rounds:report.rounds.map(r=>({round:r.round,policy:r.policy,feedback:r.feedback,audio:r.audio,rematch:r.rematch,overlap:r.layout.overlap}))}));await save();assert(report.rounds.every(r=>r.result?.results?.length===4));assert(report.rounds.every(r=>r.entryPass),'one or more opening views not fully visible');console.log('RC131_MATCH',JSON.stringify({release:report.release,rounds:report.rounds.map(r=>({round:r.round,result:r.result.results.map(x=>({id:x.id,reason:x.reason})),postureSamples:r.postureSamples.length,falls:r.postureSamples.filter(x=>x.posture==='fallen').length,stopped:r.postureSamples.filter(x=>x.posture==='stopped').length,rematch:r.rematch?.command,overlap:r.layout.overlap}))}));; // This audit reports actual feedback outcomes, not guaranteed random AI contact.
 if(!webgl){assert(report.rounds.some(r=>r.feedback.misses.length),'no clearly rendered own miss');assert(report.rounds.some(r=>r.feedback.heavy.length),'no rendered verified own heavy contact');assert(report.rounds.some(r=>r.feedback.exit.length),'no rendered real gate exit');}
}catch(e){report.errors.push(String(e.stack||e));}
finally{await ctx?.close().catch(()=>{});await browser?.close();server.kill();await save();}
if(report.errors.length){console.error('RC130_ERRORS',JSON.stringify(report.errors));process.exitCode=1;}