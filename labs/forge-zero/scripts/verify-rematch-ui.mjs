import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import physics from '../../../physics3d.js';
const mode=process.env.QA_MODE||'desktop2d',railChoice=process.env.QA_POLICY==='rail-choice',centralChoice=process.env.QA_POLICY==='central-choice',openingChoice=process.env.QA_POLICY==='opening-choice',arenaChoice=['arena-choice','pillar-witness'].includes(process.env.QA_POLICY),pillarWitness=process.env.QA_POLICY==='pillar-witness',vortexMeeting=process.env.QA_POLICY==='vortex-meeting',vortexAim=process.env.QA_POLICY==='vortex-aim',vortexRoutes=['vortex-routes','vortex-meeting','vortex-aim'].includes(process.env.QA_POLICY),mobile=mode==='phone2d',webgl=mode==='desktop3d',out=path.resolve('captures-nextgen/rematch-ui',mode),url='http://127.0.0.1:31863';
await fs.mkdir(out,{recursive:true});
if(vortexAim)await (await import('../../../scripts/test-opening-pace.cjs')).default();
 // Same recorded RC1.66 acceptance states (desktop NV7R3, phone MHFGD),
 // not another simulation or an optimum-frame search. Units converted from
 // world units to metres for the same production function.
 if(vortexAim){
  const oldCases=[{source:'NV7R3 / 216426',v:[-213.1683349609375,145.04520416259766],aim:2,budget:390.864},{source:'MHFGD / 2ded27',v:[-181.8701171875,122.14004516601562],aim:2,budget:390.864}];
  for(const c of oldCases){const [x,z]=c.v.map(n=>n/40),v=physics.limitedCompassTurn(x,z,c.aim,c.budget/40),old=[c.v[0],c.v[1]+c.budget];assert(Math.abs(Math.hypot(v.x,v.z)-Math.hypot(x,z))<1e-8);assert(Math.abs(v.turn)<=Math.PI/3+1e-9);assert(v.delta<=c.budget/40+1e-9);console.log('RC166_SAME_STATE '+JSON.stringify({source:c.source,before:c.v,oldAfter:old,newAfter:[v.x*40,v.z*40],turnDeg:v.turn*180/Math.PI,deltaV:v.delta*40,budget:c.budget}));}
  const pos=[-98.26852798461914,47.80682563781738],v=physics.limitedCompassTurn(-195.57994842529297/40,131.51745796203613/40,2,390.864/40),speed=Math.hypot(v.x,v.z)*40,rad=15.2+23.6;
  const envelope=x=>{const lateral=Math.abs(pos[0]-x),along=94-pos[1],t=lateral<rad?(along-Math.sqrt(rad*rad-lateral*lateral))/speed:null;return {x,z:94,clearance:lateral-rad,firstEnvelopeSeconds:t};};
  const old=envelope(-112),next=envelope(-144);assert(old.firstEnvelopeSeconds>0&&next.firstEnvelopeSeconds===null&&next.clearance>0);console.log('RC166_CLEARANCE '+JSON.stringify({source:'RC1.65 NH3A2/H6UPF accepted manual charge',pos,velocity:[v.x*40,v.z*40],rotorEnvelope:23.6,pillarRadius:15.2,old,next,method:'straight planar envelope only; actual collisions in normal matches'}));
  for(const c of [[15,0,4,.1],[15,0,4,10],[0,0,2,10],[0,-6,2,10],[0,6,2,10]]){const [x,z,aim,budget]=c,v=physics.limitedCompassTurn(x,z,aim,budget);assert(Math.abs(Math.hypot(x,z)-Math.hypot(v.x,v.z))<1e-8);assert(Math.abs(v.turn)<=Math.PI/3+1e-9);assert(v.delta<=budget+1e-9);}
 }
const report={version:'11.0-rc1.67',mode,practice:null,rounds:[],screens:[],errors:[]},save=()=>fs.writeFile(path.join(out,'results.json'),JSON.stringify(report,null,2)),sleep=ms=>new Promise(r=>setTimeout(r,ms));
let serverFile='server.js';if(vortexMeeting||vortexAim){const original=await fs.readFile('server.js','utf8'),anchor=" if(rivalDuel(r)){if(r.duelRival)";assert.equal(original.split(anchor).length,2);serverFile='.rc166-qa-server.cjs';await fs.writeFile(serverFile,original.replace(anchor," if(rivalDuel(r)&&!r.duelRival)members[1].top='unicorn';\n"+anchor));}
const server=spawn(process.execPath,[serverFile],{env:{...process.env,PORT:'31863',HOST:'127.0.0.1'},stdio:'inherit'});let browser,ctx;
try{
 let healthy=false;for(let i=0;i<100;i++){try{const r=await fetch(url+'/health');if(r.ok&&(await r.json()).version===report.version){healthy=true;break;}}catch{}await sleep(150);}assert(healthy);
 browser=await chromium.launch({headless:true,args:webgl?['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']:['--disable-webgl']});
 ctx=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1280,height:800},deviceScaleFactor:1,isMobile:mobile,hasTouch:mobile,recordVideo:{dir:out}});
 await ctx.addInitScript(()=>localStorage.setItem('spinbreak-graphics-quality','low'));
 const p=await ctx.newPage(),events=[],results=[],ticks=[],sent=[],draws=[],recoils=[],acks=[],prepDraws=[],visibleSamples=[];
 p.on('pageerror',e=>{if(webgl||!/WebGL|Error creating WebGL context/i.test(e.message))report.errors.push(e.stack||e.message);});
 p.on('websocket',ws=>{ws.on('framesent',f=>{try{sent.push(JSON.parse(String(f.payload)))}catch{}});ws.on('framereceived',f=>{try{const m=JSON.parse(String(f.payload));if(m.t==='event')events.push(m);if(m.t==='result')results.push(m);if(m.t==='charge_ack')acks.push(m);if(m.t==='tick')ticks.push({round:m.round,time:m.time,fighters:m.fighters.map(({id,x,y,vx,vy,rail,alive,chargeAvailable,railPrepAvailable,railPrep,actionBlocked,charging,posture,contactRadius,chargeImpulse,spin,build,rpm})=>({id,x,y,vx,vy,rail,alive,chargeAvailable,railPrepAvailable,railPrep,actionBlocked,charging,posture,contactRadius,chargeImpulse,spin,build,rpm}))});}catch{}});});
 const wait=(f,a,t=25000)=>p.waitForFunction(f,a,{timeout:t,polling:50}),read=()=>p.evaluate(()=>window.SPINBREAK_3D_BRIDGE.getMeta());
 const tap=id=>mobile?p.locator(id).tap({timeout:10000}):p.locator(id).click({timeout:10000});
 async function capture(name){await p.screenshot({path:path.join(out,name+'.png'),timeout:12000});report.screens.push(name);await save();}
 await p.goto(url,{waitUntil:'domcontentloaded'});await wait(()=>window.SPINBREAK_BOOT?.state.catalog==='ready'&&['ready','failed'].includes(window.SPINBREAK_BOOT?.state.renderer));
 await p.bringToFront();report.renderer=await p.evaluate(()=>({webgl:!!window.SPIN3D_READY,boot:window.SPINBREAK_BOOT.state.renderer,device:window.SPINBREAK_PERF?.diagnostic?.().device}));
 assert.equal(report.renderer.webgl,webgl);
 await wait(()=>!document.getElementById('btnCreate').disabled);
 if(webgl)await wait(()=>window.SPINBREAK_PERF.diagnostic().submitted>=2,undefined,30000);
 await capture('01-opening');
 // Capture evidence only after the production layer has actually drawn the event.
 await p.exposeFunction('qaDraw',d=>draws.push(d));await p.exposeFunction('qaRecoil',d=>recoils.push(d));await p.exposeFunction('qaPrep',d=>prepDraws.push(d));await p.exposeFunction('qaPose',d=>visibleSamples.push(d));
 await p.evaluate(()=>{const layer=window.SPINBREAK_CUES,original=layer.draw.bind(layer),seen=new Set();layer.draw=(state,...args)=>{original(state,...args);const d=layer.diagnostic();if(d?.railPrep){const k='prep:'+state.room?.round+':'+d.railPrep.requestId;if(!seen.has(k)){seen.add(k);window.qaPrep({round:state.room?.round,time:state.latest?.time,...d.railPrep});}}if(state.room?.status==='playing'&&state.latest&&Math.floor(state.latest.time*30)!==window.qaPoseTick){window.qaPoseTick=Math.floor(state.latest.time*30);window.qaPose({round:state.room.round,time:state.latest.time,fighters:state.latest.fighters.map(({id,x,y,rail,alive})=>({id,x,y,rail,alive}))});}if(d?.rebound&&d.rebound.points?.length>1){const k='recoil:'+state.room?.round+':'+d.rebound.seq+':'+state.latest?.time;if(!seen.has(k)){seen.add(k);window.qaRecoil({round:state.room?.round,at:state.latest?.time,...d.rebound});}}for(const e of d?.renderedEvents||[]){const k=state.room?.round+':'+e.seq+':'+e.kind;if(seen.has(k))continue;seen.add(k);window.qaDraw({round:state.room?.round,time:state.latest?.time,renderer:!!window.SPIN3D_READY,event:e});}};});
 const checkLayout=()=>p.evaluate(()=>{const r=id=>{const a=document.getElementById(id).getBoundingClientRect();return {left:a.left,right:a.right,top:a.top,bottom:a.bottom,width:a.width,height:a.height};};const stage=r('stageFrame'),controls=r('touchController');return {stage,controls,overlap:Math.max(0,Math.min(stage.bottom,controls.bottom)-Math.max(stage.top,controls.top))*Math.max(0,Math.min(stage.right,controls.right)-Math.max(stage.left,controls.left)),viewport:[innerWidth,innerHeight],visible:document.visibilityState,focus:document.hasFocus(),camera:document.getElementById('cameraMode').value};});
 async function portrait(){if(mobile&&await p.locator('#continuePortrait').isVisible())await tap('#continuePortrait');}
 await tap('#btnCreate');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.code);
 await p.selectOption('#botCount','1');await p.selectOption('#chaosSelect','off');await p.selectOption('#arenaSelect',vortexRoutes||arenaChoice&&(mobile||webgl||pillarWitness)?'vortex':'colosseum');await p.selectOption('#cameraMode','arena');
 await p.locator('.settings-fold summary').click();await p.locator('#combatText').uncheck();await p.locator('.settings-fold summary').click();
 await p.locator('.workshop-fold summary').click();await p.selectOption('#bladeSelect','phoenix');await p.selectOption('#ratchetSelect','wide7');await p.selectOption('#bitSelect','taper');await p.selectOption('#coreSelect','alloy');await p.locator('.workshop-fold summary').click();
 if(vortexRoutes){
  if(vortexAim){await p.locator('#openingPace').selectOption('original');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.openingPace==='original');await p.locator('#openingPace').selectOption('read');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.openingPace==='read');}
  await tap('#duelOpeningChoices button[data-route="bank"]');
  await wait(()=>{const s=window.SPINBREAK_3D_BRIDGE.getMeta(),l=s.room?.players[0]?.launch;return s.room?.bots===1&&s.room.chaos===false&&l?.power===100&&l.angle===-35&&l.lane===0;});
  assert(await p.locator('#duelOpeningChoices button[data-route="gap"] svg').isVisible());
 }else if(arenaChoice){
  await p.locator('.workshop-fold summary').click();await p.locator('#launchPower').fill('100');await p.locator('#launchAngle').fill('-35');await p.selectOption('#launchLane','0');await p.locator('.workshop-fold summary').click();
  await wait(()=>{const s=window.SPINBREAK_3D_BRIDGE.getMeta(),l=s.room?.players[0]?.launch;return s.room?.bots===1&&s.room.chaos===false&&l?.power===100&&l.angle===-35&&l.lane===0;});
 }else{await tap(railChoice?'#duelOpeningChoices button[data-route="side"]':'#duelOpeningChoices button[data-route="central"]');await wait(angle=>{const s=window.SPINBREAK_3D_BRIDGE.getMeta();return s.room?.bots===1&&s.room.chaos===false&&s.room.players[0].launch?.angle===angle;},railChoice?-30:35);}
 await capture('02-duel-lobby');
 const lobby=await read(),code=lobby.room.code,host=lobby.ownId,build=lobby.build,plans=[{power:100,angle:35,lane:0},{power:100,angle:-30,lane:1}];let rival=null;
 for(let i=0;i<(vortexRoutes?2:arenaChoice?(mobile||webgl||pillarWitness?1:3):centralChoice||openingChoice?2:mobile?1:3);i++){
  const count=railChoice||centralChoice||openingChoice?2:i===2?4:2;
  if(arenaChoice||i===0||(!railChoice&&!centralChoice&&i===2))await tap('#btnStart');
  await wait(n=>{const s=window.SPINBREAK_3D_BRIDGE.getMeta();return s.room?.status==='playing'&&s.latest?.fighters?.length===n;},count,35000);
  await portrait();const start=await read(),round=start.room.round;
  assert.equal(start.room.code,code);assert.equal(start.ownId,host);assert.deepEqual(start.build,build);assert.equal(start.room.practice,null);assert.equal(start.combatText,false);if(vortexAim){assert.equal(start.room.openingPace,'read');assert.equal(await p.locator('#openingPacePanel').isVisible(),false);}
  if(vortexRoutes)assert.deepEqual(start.latest.fighters.find(f=>f.id===host).launch,{power:100,angle:vortexAim||i===0?-35:0,lane:0});else if(arenaChoice)assert.deepEqual(start.latest.fighters.find(f=>f.id===host).launch,{power:100,angle:-35,lane:0});else if(railChoice||i<2)assert.deepEqual(start.latest.fighters.find(f=>f.id===host).launch,plans[railChoice?1:centralChoice||openingChoice?0:i]);
  if(railChoice||i<2){const q=start.latest.fighters.find(f=>f.id==='bot0'),v={top:q.top,build:q.build,launch:q.launch};if(rival)assert.deepEqual(v,rival);else rival=v;}
  const row={round,code,host,build,rival,geometry:start.latest.geometry,arena:start.room.arena,launch:start.launch,layout:await checkLayout(),roster:start.latest.fighters.map(f=>({id:f.id,top:f.top,launch:f.launch})),result:null};report.rounds.push(row);
  assert.equal(row.layout.camera,'arena');if(mobile){assert.equal(row.layout.overlap,0);assert(row.layout.stage.height>130);assert(row.layout.controls.bottom<=row.layout.viewport[1]+1);}
  if(!openingChoice&&!arenaChoice&&!vortexRoutes)await capture('03-battle-'+i);if(railChoice||centralChoice)await p.locator('#stage').click({position:{x:4,y:4}});
  if(pillarWitness){
   // No inputs, just the first natural launch with the same fixed angle.
   await wait(()=>window.SPINBREAK_3D_BRIDGE.getState().latest?.time>=1.25,undefined,30000);
   const bank=events.find(e=>e.round===round&&e.id===host&&e.surface==='pillar'&&e.witness==='collider-start');
   const drawn=bank&&draws.find(d=>d.round===round&&d.event.seq===bank.seq&&d.event.surface==='pillar'&&d.event.sparks>0);
   row.witness={bank:bank||null,drawn:drawn||null,initial:ticks.find(t=>t.round===round),ticks:ticks.filter(t=>t.round===round),draws:draws.filter(d=>d.round===round)};
   await capture('03-pillar-witness');
   console.log('RC166_WITNESS '+JSON.stringify({mode,bank:bank||null,drawn:drawn||null,initial:row.witness.initial,errors:report.errors}));
   assert(bank,'no physical pillar collider start');assert(drawn,'physical contact not rendered');assert.equal(report.errors.length,0);break;
  }
  let meetingChoice=null,prevMeeting=null,approachSeen=null,meetingNotes=[],actions=0,lastAttempt=-10,deadline=Date.now()+105000,sideAction=null,centralAction=null,holdStart=null,blockedAt=null,flankStart=null,flankAim=null,centralNotes=[];const keys=[['ArrowRight'],['ArrowRight','ArrowDown'],['ArrowDown'],['ArrowDown','ArrowLeft'],['ArrowLeft'],['ArrowLeft','ArrowUp'],['ArrowUp'],['ArrowUp','ArrowRight']];
  while(Date.now()<deadline&&!results.some(e=>e.round===round)){
   const s=await read(),me=s.latest?.fighters?.find(f=>f.id===host);
   if(vortexMeeting||vortexAim){
    const v=await p.evaluate(()=>window.SPINBREAK_3D_BRIDGE.getState().latest),self=v?.fighters?.find(f=>f.id===host),q=v?.fighters?.find(f=>f.id==='bot0');
    if(s.room?.status==='playing'&&self?.alive&&q?.alive&&Number.isFinite(v.time)&&(!prevMeeting||v.time-prevMeeting.t>=.09)){
      const dist=Math.hypot(self.x-q.x,self.y-q.y),r=Math.hypot(self.x,self.y),qr=Math.hypot(q.x,q.y),closing=prevMeeting?(prevMeeting.dist-dist)/(v.time-prevMeeting.t):0;
      const obs={t:v.time,a:[self.x,self.y],b:[q.x,q.y],dist,r,qr,closing};meetingNotes.push(obs);
      // Two ordinary visual choices. No event-based trigger, extrapolation,
      // server trajectory search, or optimal-frame retries. Early cut on a
      // visibly converging bank route; gap hold until rival enters inner half.
      const eligible=vortexAim||i===0?v.time>.4&&r<155&&dist>65&&dist<165&&closing>40:v.time>1.5&&qr<115&&dist>55&&dist<155&&closing>35&&prevMeeting&&qr<prevMeeting.qr;
      if(eligible&&!approachSeen)approachSeen=obs;else if(!eligible)approachSeen=null;
      if(!meetingChoice&&!self.rail&&eligible&&approachSeen&&v.time-approachSeen.t>=.12&&v.time<4.5){
        meetingChoice={...obs,policy:vortexAim?(i===0?'direct':'manual-south-side'):i===0?'cut-on-visible-approach':'hold-for-inner-return',since:approachSeen.t,rivalDelta:prevMeeting?[q.x-prevMeeting.b[0],q.y-prevMeeting.b[1]]:null};
        // Player-visible landmark: rival is in south half and moving south,
        // cut toward the south side instead of the rival's present centre.
        // Same observation window; no best-frame search or automatic aim.
        const manual=vortexAim&&i===1;
        if(manual&&!(q.y>0&&prevMeeting&&q.y>prevMeeting.b[1])){meetingChoice.skipped='rival not moving toward south';}
        else if(mobile){const g=await p.locator('#touchGuard').boundingBox();if(g&&await p.locator('#touchGuard').isEnabled()){const x=g.x+g.width/2,y=g.y+g.height/2;if(manual){const session=await ctx.newCDPSession(p);await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});await session.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y+24}]});await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await session.detach();}else await p.touchscreen.tap(x,y);actions++;}}
        else{if(manual)await p.keyboard.down('ArrowDown');await p.keyboard.press('Space');if(manual)await p.keyboard.up('ArrowDown');actions++;}
      }
      prevMeeting=obs;
    }
    await sleep(95);continue;
   }
   if(vortexRoutes){await sleep(90);continue;}
   if(arenaChoice){
    // Fixed preselected angle aimed across the north-east quadrant;
    // no input before 2.2s so the first bumper encounter is unassisted.
    // Same ordinary Space policy in both arenas, no optimized frame.
    if(s.room?.status==='playing'&&me?.alive&&me.chargeAvailable&&!me.rail&&!me.actionBlocked&&s.latest.time>=2.2&&s.latest.time-lastAttempt>.5){lastAttempt=s.latest.time;if(mobile)await tap('#touchGuard').catch(()=>{});else await p.keyboard.press('Space');actions++;}
    await sleep(65);continue;
   }
   if(openingChoice){
    const raw=s.latest;
    if(!centralAction&&s.room?.status==='playing'&&me?.alive&&!me.rail&&!me.actionBlocked&&raw.time<5){
     const v=await p.evaluate(()=>window.SPINBREAK_3D_BRIDGE.getState().latest),a=v?.fighters?.find(f=>f.id===host),b=v?.fighters?.find(f=>f.id==='bot0'&&f.alive);
     if(a&&b&&!a.rail&&!b.rail&&[a.x,a.y,b.x,b.y,a.vx,a.vy,b.vx,b.vy].every(Number.isFinite)){
      const dx=b.x-a.x,dy=b.y-a.y,dist=Math.hypot(dx,dy),closing=dist>0?-(dx*(b.vx-a.vx)+dy*(b.vy-a.vy))/dist:0;
      const note={seenAt:v.time,rawAt:raw.time,a:[a.x,a.y,a.vx,a.vy],b:[b.x,b.y,b.vx,b.vy],dist,closing};
      if(!centralNotes.length||v.time-centralNotes.at(-1).seenAt>=.07)centralNotes.push(note);
      // Plain human-readable policies: early at long range; wait for a
      // sustained visible approach into short range. Neither predicts a hit.
      if(dist<=105&&dist>=47&&closing>35){if(holdStart===null)holdStart=v.time;}else holdStart=null;
      const early=i===0&&raw.time>=.55&&me.chargeAvailable;
      const late=i===1&&raw.time>=.95&&me.chargeAvailable&&holdStart!==null&&v.time-holdStart>=.16;
      if(early||late){centralAction={policy:early?'early-space':'wait-near-space',...note,holdStart,pressAt:raw.time,aim:null};await p.keyboard.press('Space');lastAttempt=raw.time;actions++;}
     }
    }
    // Do not replace a missed first opportunity with a later success.
    if(s.room?.status==='playing'&&me?.alive&&!me.rail&&me.chargeAvailable&&!me.actionBlocked&&raw.time-lastAttempt>.5&&raw.time>5){lastAttempt=raw.time;await p.keyboard.press('Space');actions++;}
    await sleep(30);continue;
   }
   if(centralChoice){
    const raw=s.latest;
    if(!centralAction&&s.room?.status==='playing'&&me?.alive&&me.chargeAvailable&&!me.rail&&!me.actionBlocked&&raw.time<6){
     const v=await p.evaluate(()=>window.SPINBREAK_3D_BRIDGE.getState().latest),a=v?.fighters?.find(f=>f.id===host),b=v?.fighters?.find(f=>f.id==='bot0'&&f.alive);
     if(a&&b&&!a.rail&&!b.rail&&[a.x,a.y,b.x,b.y,a.vx,a.vy,b.vx,b.vy].every(Number.isFinite)){
      const pillars=v.geometry?.pillars||raw.geometry?.pillars||[],dist=Math.hypot(b.x-a.x,b.y-a.y),speed=me.chargeImpulse||390.864,ar=me.contactRadius||20,br=raw.fighters.find(f=>f.id==='bot0')?.contactRadius||20;
      // Short straight-line estimate from the visible positions/velocities.
      // A human must make the same rough choice; no future samples are read.
      const inspect=(dx,dy)=>{const z=Math.hypot(dx,dy);if(z<.1)return null;dx/=z;dy/=z;
       const vx=a.vx+dx*speed,vy=a.vy+dy*speed,rx=b.x-a.x,ry=b.y-a.y,dvx=b.vx-vx,dvy=b.vy-vy,den=dvx*dvx+dvy*dvy;
       const t=Math.max(0,Math.min(.55,den>1?-((rx*dvx+ry*dvy)/den):0)),miss=Math.hypot(rx+dvx*t,ry+dvy*t),obstacles=pillars.map(p=>{const d=vx*vx+vy*vy,T=Math.max(0,Math.min(Math.max(.14,t),d>1?((p.x-a.x)*vx+(p.y-a.y)*vy)/d:0));return {x:p.x,y:p.y,t:T,clearance:Math.hypot(a.x+vx*T-p.x,a.y+vy*T-p.y)-(p.r+ar)};}).sort((u,w)=>u.clearance-w.clearance);
       return {dx,dy,t,miss,obstacle:obstacles[0]||null,clear:!obstacles.some(o=>o.clearance<2)};};
      const direct=inspect(b.x+b.vx*.12-a.x,b.y+b.vy*.12-a.y);
      const alternatives=keys.map((_,aim)=>({...inspect(Math.cos(aim*Math.PI/4),Math.sin(aim*Math.PI/4)),aim})).filter(c=>c.clear&&c.t>=.12&&c.t<=.52&&c.miss<ar+br-3&&Math.abs(c.dx*direct.dy-c.dy*direct.dx)>.24).sort((x,y)=>x.miss-y.miss);
      const best=alternatives[0]||null,blocked=!!direct&&!direct.clear,poor=blocked||direct?.miss>ar+br+12;
      const note={seenAt:v.time,rawAt:raw.time,a:[a.x,a.y,a.vx,a.vy],b:[b.x,b.y,b.vx,b.vy],dist,direct,best,blocked,poor};
      if(centralNotes.length===0||v.time-centralNotes.at(-1).seenAt>=.09)centralNotes.push(note);
      if(raw.time>=.65&&dist<220&&poor){if(holdStart===null)holdStart=v.time;if(blocked&&blockedAt===null)blockedAt=v.time;}else holdStart=null;
      const early=i===0&&raw.time>=1.1&&dist<220&&((poor&&holdStart!==null&&v.time-holdStart>=.10)||raw.time>=1.55);
      const flank=i===1&&blockedAt!==null&&best&&dist>=55&&dist<=190&&v.time>blockedAt+.20;
      if(flank){if(flankAim!==best.aim){flankAim=best.aim;flankStart=v.time;}}else{flankAim=null;flankStart=null;}
      const waitCut=flank&&flankStart!==null&&v.time-flankStart>=.17;
      if(early||waitCut){const aim=early?null:best.aim;centralAction={policy:early?'early-direct':'wait-flank',...note,blockedAt,flankStart,aim,pressAt:raw.time};
       if(aim!==null)for(const k of keys[aim])await p.keyboard.down(k);await p.keyboard.press('Space');if(aim!==null)for(const k of keys[aim])await p.keyboard.up(k);lastAttempt=raw.time;actions++;
      }
     }
    }
    // Preserve the decision sample; subsequent attacks only finish the match.
    // No fake cut if the opening never offers one.
    if(s.room?.status==='playing'&&me?.alive&&!me.rail&&me.chargeAvailable&&!me.actionBlocked&&raw.time-lastAttempt>.4&&(centralAction?raw.time>centralAction.pressAt+2:raw.time>6)){lastAttempt=raw.time;await p.keyboard.press('Space');actions++;}
    await sleep(35);continue;
   }
   if(railChoice){
    // Only the first natural guided entry per round. No seed, replay, AI
    // modification, future contact oracle, or fixed-time fallback to queue.
    const entry=events.find(e=>e.round===round&&e.kind==='rail'&&e.id===host&&Math.abs(e.x)>=180&&Math.abs(e.y)<=85);
    if(!sideAction&&entry&&me?.alive&&me.rail&&me.railPrepAvailable&&!me.actionBlocked){
     const v=await p.evaluate(()=>window.SPINBREAK_3D_BRIDGE.getState().latest),self=v?.fighters?.find(f=>f.id===host),q=v?.fighters?.find(f=>f.id==='bot0'&&f.alive);
     if(self?.rail&&q){const sign=Math.sign(entry.x),lip={x:sign*202,y:0},gap=Math.hypot(q.x-lip.x,q.y-lip.y),interior=sign*(q.x-lip.x)<-15,nearMouth=gap<55;
      // Aim into the arena from the fixed lip toward the opponent's visible
      // current position. Wrong-angle sample intentionally points outward.
      const aim=i===2?(sign>0?0:4):(Math.round(Math.atan2(q.y-lip.y,q.x-lip.x)/(Math.PI/4))+8)%8;
      const choose=i===2||(i===0&&interior&&!nearMouth);
      // For the hold sample, record the same decision moment, never press.
      // If the prepared sample has a blocked mouth, decline rather than force it.
      sideAction={policy:['prepare','hold','wrong'][i],entry:entry.at,seenAt:v.time,pressAt:choose?s.latest.time:null,aim:choose?aim:null,self:[self.x,self.y],rival:[q.x,q.y],lip:[lip.x,lip.y],gap,interior,nearMouth,rawAvailable:me.railPrepAvailable,exitSide:sign,choice:choose?'queue':'hold'};
      if(choose){for(const k of keys[aim])await p.keyboard.down(k);await p.keyboard.press('Space');for(const k of keys[aim])await p.keyboard.up(k);actions++;}
     }
    }
    // No further attacks in the decision window. Later normal direct play
    // is allowed only to finish the round, and excluded from the comparison.
    const exit=events.find(e=>e.round===round&&e.kind==='rail_exit'&&e.id===host&&(!entry||e.enteredAt>=entry.at-.05));
    if(me?.alive&&!me.rail&&me.chargeAvailable&&!me.actionBlocked&&s.room?.status==='playing'&&s.latest.time-lastAttempt>.4&&(exit?s.latest.time>exit.at+2:s.latest.time>12)){lastAttempt=s.latest.time;await p.keyboard.press('Space');actions++;}
    await sleep(35);continue;
   }
   if(s.room?.status==='playing'&&me?.alive&&me.chargeAvailable&&!me.rail&&s.latest.time>=1.5&&s.latest.time-lastAttempt>.4){
    const exit=events.filter(e=>e.round===round&&e.kind==='rail_exit'&&e.id===host).at(-1);
    if(i===1&&!sideAction&&exit&&s.latest.time>=exit.at&&s.latest.time-exit.at<=1.4){
     // Human UI input after an observed release; choose a compass cut from
     // current displayed centres (no future targeting or collision oracle).
     const v=await p.evaluate(()=>window.SPINBREAK_3D_BRIDGE.getState().latest),self=v?.fighters?.find(f=>f.id===host),q=v?.fighters?.find(f=>f.id==='bot0'&&f.alive);
     if(self&&q&&!self.rail){const aim=(Math.round(Math.atan2(q.y-self.y,q.x-self.x)/(Math.PI/4))+8)%8;sideAction={exit:exit.at,seenAt:v.time,pressAt:s.latest.time,aim,self:[self.x,self.y],rival:[q.x,q.y],rawAvailable:me.chargeAvailable,exitSide:exit.side};await p.locator('#stage').click({position:{x:4,y:4}}).catch(()=>{});for(const k of keys[aim])await p.keyboard.down(k);await p.keyboard.press('Space');for(const k of keys[aim])await p.keyboard.up(k);lastAttempt=s.latest.time;actions++;}
    }else if(i!==1||sideAction||s.latest.time>12){lastAttempt=s.latest.time;if(mobile)await tap('#touchGuard').catch(()=>{});else{await p.locator('#stage').click({position:{x:4,y:4}}).catch(()=>{});await p.keyboard.press('Space');}actions++;}
   }await sleep(i===1?50:100);
  }
  const result=results.find(e=>e.round===round);assert.equal(result?.results?.length,count);assert.equal(result.practice,null);
  await wait(()=>{const s=window.SPINBREAK_3D_BRIDGE.getMeta();return s.room?.status==='results'&&!document.getElementById('centerOverlay').classList.contains('hidden')&&document.getElementById('centerOverlay').classList.contains('match-results');});
  assert(await p.locator('#dynamicOverlayBtn').isEnabled());row.result=result;row.actions=actions;row.events=events.filter(e=>e.round===round);row.draws=draws.filter(e=>e.round===round);
  row.accepted=row.events.filter(e=>e.kind==='charge'&&e.id===host).length;row.realHits=row.events.filter(e=>e.kind==='hit').length;row.ownHits=row.events.filter(e=>e.kind==='hit'&&[e.id,e.otherId].includes(host)&&e.chargedIds?.length===1&&e.chargedIds[0]===host&&!e.counterBy).map(e=>({seq:e.seq,at:e.at,point:[e.x,e.y],tier:e.impactTier,contact:e.contact,drawn:row.draws.some(d=>d.event.seq===e.seq&&d.event.sparks>0)}));row.paintedHits=row.draws.filter(d=>d.event.kind==='hit'&&d.event.sparks>0).length;
  row.sideAction=sideAction;row.centralAction=centralAction;row.centralNotes=centralNotes;row.prepDraws=prepDraws.filter(r=>r.round===round);row.visibleSamples=visibleSamples.filter(r=>r.round===round);row.recoils=recoils.filter(r=>r.round===round);row.ticks=ticks.filter(r=>r.round===round);row.acks=acks.filter(r=>r.round===round);
  row.chains=row.events.filter(e=>e.kind==='charge'&&e.id===host).map(e=>{const hits=row.events.filter(h=>h.kind==='hit'&&[h.id,h.otherId].includes(host)&&h.at>=e.at&&h.at-e.at<=.7501),owned=hits.filter(h=>h.chargedIds?.length===1&&h.chargedIds[0]===host&&!h.counterBy);return {seq:e.seq,at:e.at,mode:e.routeObservation?.mode,aim:e.routeObservation?.aim,heading:[e.dx,e.dz],wake:row.draws.some(d=>d.event.seq===e.seq&&d.event.kind==='charge'&&d.event.sparks===0),hits:hits.map(h=>({seq:h.seq,at:h.at,tier:h.impactTier,chargedIds:h.chargedIds,own:owned.includes(h),point:[h.x,h.y],recoil:row.recoils.filter(r=>r.seq===h.seq).at(-1)||null,drawn:row.draws.find(d=>d.event.seq===h.seq&&d.event.kind==='hit')?.event||null}))};});
  row.exits=row.events.filter(e=>e.id===host&&e.kind==='rail_exit').map(e=>({at:e.at,side:e.side,point:[e.x,e.y],velocity:[e.vx,e.vy],drawn:row.draws.some(d=>d.event.seq===e.seq&&d.event.kind==='rail_exit')}));row.gates=row.events.filter(e=>e.kind==='ko'&&e.gateConfirmed).map(e=>({at:e.at,id:e.id,lastContact:e.lastContact,point:[e.x,e.y],drawn:row.draws.find(d=>d.event.seq===e.seq&&d.event.kind==='ko')?.event||null}));
  if(vortexMeeting||vortexAim){
   const bank=row.events.find(e=>e.surface==='pillar'&&e.id===host),charge=row.events.find(e=>e.kind==='charge'&&e.id===host),hits=row.events.filter(e=>e.kind==='hit'&&[e.id,e.otherId].includes(host)),linked=charge?hits.filter(e=>e.at>=charge.at&&e.at-charge.at<=.7501):[];
   const firstHit=hits[0],afterWalls=charge?row.events.filter(e=>e.kind==='wall'&&e.id===host&&e.at>=charge.at&&e.at<=charge.at+1):[],opening=row.ticks.filter(t=>t.time<=4.5).filter((_,j)=>j%3===0).map(t=>({t:t.time,p:t.fighters.find(f=>f.id===host),q:t.fighters.find(f=>f.id==='bot0')}));
   row.meeting={policy:vortexAim?(i===0?'direct':'manual-south-side'):i===0?'cut-on-visible-approach':'hold-for-inner-return',bank:bank||null,charge:charge||null,choice:meetingChoice,firstHit:firstHit||null,linked,afterWalls,observations:meetingNotes.filter(x=>x.t<=4.5),opening,inputs:sent.filter(e=>e.t==='input'&&e.charge).slice(i,i+1),drawn:linked.map(e=>row.draws.find(d=>d.event.seq===e.seq)||null)};
   console.log('RC166_MEETING '+JSON.stringify({...row.meeting,geometry:row.geometry,rival,opening:opening.map(t=>({t:t.t,p:[t.p?.x,t.p?.y],v:[t.p?.vx,t.p?.vy],q:[t.q?.x,t.q?.y]})),resultCount:result.results.length}));
   assert(row.accepted<=1);assert(row.geometry?.pillars?.some(p=>p.x===112&&p.y===-86));assert(row.geometry?.pillars?.some(p=>p.x===-144&&p.y===94&&p.r===15.2));if(vortexAim&&charge){assert.equal(charge.routeObservation?.mode,i===0?'direct':'cut');assert.equal(charge.routeObservation?.aim,i===0?null:2);assert.equal(row.meeting.inputs[0]?.chargeAim,i===0?null:2);const obs=charge.routeObservation,before=obs.actors.find(f=>f.id===host),after=obs.after;if(i===0){assert.equal(obs.turn,undefined);assert(Math.abs(Math.hypot(after.vx-before.vx,after.vy-before.vy)-obs.impulse)<.01);}else{assert(obs.turn&&Math.abs(obs.turn.appliedDeg)<=60+1e-6);assert(Math.hypot(after.vx-before.vx,after.vy-before.vy)<=obs.impulse+.01);assert(Math.abs(Math.hypot(after.vx,after.vy)-Math.hypot(before.vx,before.vy))<.01);}}
  }else if(vortexRoutes){
   const firstHit=row.events.find(e=>e.kind==='hit'&&[e.id,e.otherId].includes(host)),banks=row.events.filter(e=>e.surface==='pillar'&&e.id===host),firstBank=banks[0]||null,opening=row.ticks.filter(t=>t.time<=Math.min(2.5,firstHit?.at??2.5)).map(t=>({t:t.time,p:t.fighters.find(f=>f.id===host),q:t.fighters.find(f=>f.id==='bot0')}));
   row.routeEvidence={angle:i===0?-35:0,firstHit:firstHit||null,firstBank,banks:banks.slice(0,4),drawn:firstBank?row.draws.find(d=>d.event.seq===firstBank.seq)||null:null,opening,initial:row.ticks[0],rival,chargeCount:row.accepted};
   console.log('RC166_ROUTE '+JSON.stringify({...row.routeEvidence,opening:opening.filter((_,j)=>j%3===0).map(t=>({t:t.t,p:t.p&&[t.p.x,t.p.y],v:t.p&&[t.p.vx,t.p.vy],q:t.q&&[t.q.x,t.q.y],ready:t.p?.chargeAvailable,spin:t.p?.spin})),resultCount:result.results.length}));
   assert.equal(row.accepted,0);
  }
  if(arenaChoice){
   const bank=row.events.find(e=>e.kind==='wall'&&e.surface==='pillar'&&e.id===host&&e.at<=2.2),firstCharge=row.events.find(e=>e.kind==='charge'&&e.id===host),drawn=bank&&row.draws.find(d=>d.event.seq===bank.seq&&d.event.kind==='wall');
   const opening=row.ticks.filter(t=>t.time<=3).filter((_,j)=>j%3===0).map(t=>({t:t.time,p:t.fighters.find(f=>f.id===host),q:t.fighters.find(f=>f.id==='bot0')}));
   row.arenaDecision={arena:row.arena,bank:bank||null,drawn:drawn||null,firstCharge:firstCharge||null,opening,initial:row.ticks[0]?.fighters,firstHit:row.events.find(e=>e.kind==='hit')||null,contacts:row.events.filter(e=>e.kind==='wall'&&e.surface==='pillar'&&e.id===host).slice(0,4)};
   console.log('RC166_ARENA '+JSON.stringify({...row.arenaDecision,opening:opening.map(t=>({t:t.t,p:t.p&&[t.p.x,t.p.y],v:t.p&&[t.p.vx,t.p.vy],spin:t.p?.spin,q:t.q&&[t.q.x,t.q.y]})),resultCount:result.results.length}));
  }
  if(openingChoice){
   const e=centralAction&&row.events.find(x=>x.id===host&&x.kind==='charge'&&x.at>=centralAction.pressAt-.04&&x.at<=centralAction.pressAt+.45);
   const hits=row.events.filter(h=>h.kind==='hit'&&[h.id,h.otherId].includes(host)&&h.at<=5),linked=e?hits.filter(h=>h.at>=e.at&&h.at<=e.at+.7501):[];
   const first=row.ticks[0],opening=row.ticks.filter(t=>t.time<=5).filter((_,j)=>j%3===0).map(t=>({t:t.time,me:t.fighters.find(f=>f.id===host),q:t.fighters.find(f=>f.id==='bot0')}));
   row.openingDecision={policy:i===0?'early-space':'wait-near-space',choice:centralAction,initial:first?.fighters,charge:e||null,hits,linked,opening,observations:centralNotes,drawn:linked.map(h=>({seq:h.seq,drawn:row.draws.find(d=>d.event.seq===h.seq)?.event||null,recoil:row.recoils.filter(r=>r.seq===h.seq).at(-1)||null})),firstRail:row.events.find(h=>h.kind==='rail'&&h.at<=5)||null};
   console.log('RC166_OPENING '+JSON.stringify({...row.openingDecision,opening:opening.map(t=>({t:t.t,p:t.me&&[t.me.x,t.me.y],v:t.me&&[t.me.vx,t.me.vy],q:t.q&&[t.q.x,t.q.y],qv:t.q&&[t.q.vx,t.q.vy]})),observations:centralNotes.filter((_,j)=>j%3===0),resultCount:result.results.length}));
  }
  if(centralChoice){
   const e=centralAction&&row.events.find(x=>x.id===host&&x.kind==='charge'&&x.at>=centralAction.pressAt-.04&&x.at<=centralAction.pressAt+.45&&x.routeObservation?.aim===centralAction.aim);
   const hits=e?row.events.filter(x=>x.kind==='hit'&&[x.id,x.otherId].includes(host)&&x.at>=e.at&&x.at<=e.at+.7501):[];
   const samples=e?row.ticks.filter(t=>t.time>=e.at-.14&&t.time<=e.at+.83).map(t=>({t:t.time,me:t.fighters.find(f=>f.id===host),q:t.fighters.find(f=>f.id==='bot0')})):row.ticks.filter(t=>t.time<=6).filter((_,j)=>j%5===0).map(t=>({t:t.time,me:t.fighters.find(f=>f.id===host),q:t.fighters.find(f=>f.id==='bot0')}));
   const actual=samples.map(t=>({t:t.t,p:t.me&&[t.me.x,t.me.y],v:t.me&&[t.me.vx,t.me.vy],q:t.q&&[t.q.x,t.q.y],qv:t.q&&[t.q.vx,t.q.vy]}));
   const contacts=hits.map(h=>({at:h.at,seq:h.seq,point:[h.x,h.y],tier:h.impactTier,chargedIds:h.chargedIds,counterBy:h.counterBy,contact:h.contact,drawn:row.draws.find(d=>d.event.seq===h.seq&&d.event.kind==='hit')?.event||null,recoil:row.recoils.filter(r=>r.seq===h.seq).at(-1)||null}));
   const firstHit=row.events.find(x=>x.kind==='hit'&&[x.id,x.otherId].includes(host));
   const observed=centralNotes.filter(n=>n.blocked||n.best).map(n=>({at:n.seenAt,blocked:n.blocked,best:n.best?.aim??null,dist:Math.round(n.dist)}));
   row.centralDecision={policy:i===0?'early-direct':'wait-flank',choice:centralAction,charge:e||null,firstHit:firstHit||null,contacts,actual,observed,blockedAt,wake:!!e&&row.draws.some(d=>d.event.seq===e.seq&&d.event.kind==='charge'&&d.event.sparks===0)};
   console.log('RC152_CENTRAL '+JSON.stringify({...row.centralDecision,resultCount:result.results.length}));
  }
  if(railChoice){
   const e=row.events.find(x=>x.kind==='rail_exit'&&x.id===host),acks=row.acks.filter(x=>x.prepared||x.reason==='rail-executed'||x.cancelled),release=acks.find(x=>x.reason==='rail-executed'),c=release&&row.events.find(x=>x.kind==='charge'&&x.id===host&&Math.abs(x.at-release.at)<.0002),before=c?.routeObservation?.actors?.find(x=>x.id===host),after=c?.routeObservation?.after,cut=sideAction?.aim,angle=(v)=>v&&Math.atan2(v.vy,v.vx)*180/Math.PI,delta=before&&after?[after.vx-before.vx,after.vy-before.vy]:null;
   const actual=e?row.ticks.filter(t=>t.time>=e.at-.04&&t.time<=e.at+.55).map(t=>({t:t.time,me:t.fighters.find(f=>f.id===host),q:t.fighters.find(f=>f.id==='bot0')})):[];
   const trail=e?row.visibleSamples.filter(t=>t.time>=e.at-.04&&t.time<=e.at+.55).map(t=>({t:t.time,me:t.fighters.find(f=>f.id===host),q:t.fighters.find(f=>f.id==='bot0')})):[];
   const contacts=e?row.events.filter(x=>x.kind==='hit'&&[x.id,x.otherId].includes(host)&&x.at>=e.at-.25&&x.at<=e.at+.55):[];
   const walls=e?row.events.filter(x=>x.kind==='wall'&&x.id===host&&x.at>=e.at-.05&&x.at<=e.at+.55):[];
   row.railDecision={policy:['prepare','hold','wrong'][i],choice:sideAction,acks,prepDraws:row.prepDraws,entry:row.events.find(x=>x.kind==='rail'&&x.id===host&&Math.abs(x.x)>=180&&Math.abs(x.y)<=85)||null,exit:e||null,charge:c||null,before,after,delta,angleBefore:angle(before),angleAfter:angle(after),contacts,walls,actual,trail};
   const end=actual.at(-1),begin=actual[0];console.log('RC151_DECISION '+JSON.stringify({...row.railDecision,actual:actual.map(t=>({t:t.t,p:t.me&&[t.me.x,t.me.y],v:t.me&&[t.me.vx,t.me.vy],q:t.q&&[t.q.x,t.q.y]})),trail:trail.filter((_,j)=>j%3===0).map(t=>({t:t.t,p:t.me&&[t.me.x,t.me.y],q:t.q&&[t.q.x,t.q.y]})),resultCount:result.results.length}));
  }
  console.log('RC166_ROUND '+JSON.stringify({round,code,count,actions,accepted:row.accepted,realHits:row.realHits,paintedHits:row.paintedHits,ownHits:row.ownHits,sideAction:row.sideAction,exits:row.exits,gates:row.gates,chains:row.chains,layout:row.layout,launch:row.launch,resultCount:result.results.length}));
  await capture('04-result-'+i);
  if(vortexAim&&mobile&&i===1){const before=sent.length;await tap('#duelAlternate');await wait(n=>{const s=window.SPINBREAK_3D_BRIDGE.getMeta();return s.room?.status==='playing'&&s.room.round===n&&s.latest?.fighters?.length===2;},round+1,35000);await portrait();const next=await read();assert.equal(next.room.code,code);assert.deepEqual(next.latest.fighters.find(f=>f.id===host).launch,{power:100,angle:0,lane:0});const q=next.latest.fighters.find(f=>f.id==='bot0');assert.deepEqual({top:q.top,build:q.build,launch:q.launch},rival);assert.equal(sent.slice(before).filter(x=>x.t==='again'&&x.immediate===true&&x.route==='gap').length,1);await wait(n=>{const s=window.SPINBREAK_3D_BRIDGE.getMeta();return s.room?.round===n&&(s.latest?.time>=2.5||s.room.status==='results');},round+1,35000);const nextTicks=ticks.filter(t=>t.round===round+1&&t.time<=2.6),nextEvents=events.filter(e=>e.round===round+1);row.gapWitness={room:code,round:round+1,launch:next.launch,layout:await checkLayout(),opening:nextTicks.filter((_,j)=>j%5===0).map(t=>({t:t.time,p:t.fighters.find(f=>f.id===host)})),contacts:nextEvents.filter(e=>e.id===host&&(e.kind==='wall'||e.kind==='hit')),charges:nextEvents.filter(e=>e.id===host&&e.kind==='charge').length};assert.equal(row.gapWitness.charges,0);assert.equal(row.gapWitness.layout.overlap,0);console.log('RC166_GAP '+JSON.stringify(row.gapWitness));}
  if(vortexRoutes&&i===0){const before=sent.length;await tap(vortexAim?'#dynamicOverlayBtn':'#duelAlternate');await wait(n=>{const s=window.SPINBREAK_3D_BRIDGE.getMeta();return s.room?.status==='playing'&&s.room.round===n&&s.latest?.fighters?.length===2;},round+1,35000);const next=await read();assert.equal(next.room.code,code);assert.equal(sent.slice(before).filter(x=>x.t==='again'&&x.immediate===true&&(vortexAim?x.route===null:x.route==='gap')).length,1);assert(!sent.slice(before).some(x=>['leave','create','start','set'].includes(x.t)));row.rematch={code,round:next.room.round,launch:next.launch,oneClick:true};}
  if(arenaChoice&&!mobile&&!webgl&&i<2){await tap('#btnAgain');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='lobby');if(i===0){await p.selectOption('#arenaSelect','vortex');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.arena==='vortex');await capture('02-vortex-lobby');}else{await p.selectOption('#botCount','3');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.bots===3);}assert.equal((await read()).room.code,code);}
  if((railChoice&&i<2)||((centralChoice||openingChoice)&&i===0)){const before=sent.length;await tap('#dynamicOverlayBtn');await wait(n=>{const s=window.SPINBREAK_3D_BRIDGE.getMeta();return s.room?.status==='playing'&&s.room.round===n&&s.latest?.fighters?.length===2;},round+1,35000);assert.equal((await read()).room.code,code);assert.equal(sent.slice(before).filter(x=>x.t==='again'&&x.immediate===true).length,1);row.rematch={code,round:round+1,oneClick:true};}
  if(!vortexRoutes&&!arenaChoice&&!railChoice&&!centralChoice&&!openingChoice&&!mobile&&i===0){const before=sent.length;await tap('#duelAlternate');await wait(n=>{const s=window.SPINBREAK_3D_BRIDGE.getMeta();return s.room?.status==='playing'&&s.room.round===n&&s.latest?.fighters?.length===2;},round+1,35000);const next=await read();assert.equal(next.room.code,code);assert.equal(sent.slice(before).filter(x=>x.t==='again'&&x.immediate===true&&x.route==='side').length,1);assert(!sent.slice(before).some(x=>['leave','create','start'].includes(x.t)));row.rematch={code,round:next.room.round,launch:next.launch,oneClick:true};console.log('RC166_REMATCH '+JSON.stringify(row.rematch));}
  if(!vortexRoutes&&!arenaChoice&&!railChoice&&!centralChoice&&!openingChoice&&!mobile&&i===1){await tap('#btnAgain');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='lobby');await p.selectOption('#botCount','3');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.bots===3);}
  await save();
 }
 report.sent=sent.filter(e=>['create','leave','again','start','practice_start','practice_exit'].includes(e.t));report.draws=draws;
 if(vortexMeeting||vortexAim){assert.equal(report.rounds.length,2);assert(report.rounds.every(r=>r.result?.results?.length===2&&r.accepted<=1));assert(report.rounds[0].rematch?.oneClick);}else if(vortexRoutes){assert.equal(report.rounds.length,2);assert(report.rounds.every(r=>r.result?.results?.length===2&&r.accepted===0));assert(report.rounds[0].rematch?.oneClick);assert(!sent.some(x=>x.t==='input'&&(x.charge||x.burst||x.counter)));}else if(pillarWitness){assert.equal(report.rounds.length,1);assert(report.rounds[0].witness?.bank&&report.rounds[0].witness?.drawn);}else if(arenaChoice){assert.deepEqual(report.rounds.map(r=>r.result.results.length),mobile||webgl?[2]:[2,2,4]);assert.equal(report.rounds.at(-1).arena,'vortex');}else if(centralChoice||openingChoice){assert.equal(report.rounds.length,2);assert(report.rounds.every(r=>r.result?.results?.length===2));assert(report.rounds[0].rematch?.oneClick);}else if(railChoice){assert.equal(report.rounds.length,3);assert(report.rounds.every(r=>r.result?.results?.length===2));assert(report.rounds.slice(0,2).every(r=>r.rematch?.oneClick));}else assert(report.rounds.every(r=>r.result?.results?.length===r.roster.length&&r.accepted>0&&r.realHits>0&&r.paintedHits>0));assert.equal(report.errors.length,0);if(!mobile&&!arenaChoice)assert(report.rounds[0].rematch?.oneClick);
 if(!pillarWitness)console.log('RC166_PLAYABLE '+JSON.stringify({mode,code,rounds:report.rounds.map(r=>({round:r.round,count:r.roster.length,accepted:r.accepted,realHits:r.realHits,paintedHits:r.paintedHits,ownHits:r.ownHits.length,resultCount:r.result.results.length,rematch:r.rematch||null})),errors:report.errors}));
}catch(e){report.errors.push(String(e.stack||e));}
finally{await ctx?.close().catch(()=>{});await browser?.close();server.kill();await save();}
if(report.errors.length){console.error('RC166_ERRORS',JSON.stringify(report.errors));process.exitCode=1;}