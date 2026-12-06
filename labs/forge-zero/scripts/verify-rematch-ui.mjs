import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
const mode=process.env.QA_MODE||'desktop2d',railChoice=process.env.QA_POLICY==='rail-choice',centralChoice=process.env.QA_POLICY==='central-choice',offsetChoice=process.env.QA_POLICY==='offset-choice',mobile=mode==='phone2d',webgl=mode==='desktop3d',out=path.resolve('captures-nextgen/rematch-ui',mode),url='http://127.0.0.1:31863';
await fs.mkdir(out,{recursive:true});
const report={version:'11.0-rc1.53',mode,practice:null,rounds:[],screens:[],errors:[]},save=()=>fs.writeFile(path.join(out,'results.json'),JSON.stringify(report,null,2)),sleep=ms=>new Promise(r=>setTimeout(r,ms));
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31863',HOST:'127.0.0.1'},stdio:'inherit'});let browser,ctx;
try{
 let healthy=false;for(let i=0;i<100;i++){try{const r=await fetch(url+'/health');if(r.ok&&(await r.json()).version===report.version){healthy=true;break;}}catch{}await sleep(150);}assert(healthy);
 browser=await chromium.launch({headless:true,args:webgl?['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']:['--disable-webgl']});
 ctx=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1280,height:800},deviceScaleFactor:1,isMobile:mobile,hasTouch:mobile,recordVideo:{dir:out}});
 await ctx.addInitScript(()=>localStorage.setItem('spinbreak-graphics-quality','low'));
 const p=await ctx.newPage(),events=[],results=[],ticks=[],sent=[],draws=[],recoils=[],acks=[],prepDraws=[],visibleSamples=[];
 p.on('pageerror',e=>{if(webgl||!/WebGL|Error creating WebGL context/i.test(e.message))report.errors.push(e.stack||e.message);});
 p.on('websocket',ws=>{ws.on('framesent',f=>{try{sent.push(JSON.parse(String(f.payload)))}catch{}});ws.on('framereceived',f=>{try{const m=JSON.parse(String(f.payload));if(m.t==='event')events.push(m);if(m.t==='result')results.push(m);if(m.t==='charge_ack')acks.push(m);if(m.t==='tick')ticks.push({round:m.round,time:m.time,fighters:m.fighters.map(({id,x,y,vx,vy,rail,alive,chargeAvailable,railPrepAvailable,railPrep,actionBlocked,charging,posture,contactRadius,chargeImpulse,offsetAvailable,offsetCd,chargeCd})=>({id,x,y,vx,vy,rail,alive,chargeAvailable,railPrepAvailable,railPrep,actionBlocked,charging,posture,contactRadius,chargeImpulse,offsetAvailable,offsetCd,chargeCd}))});}catch{}});});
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
 await p.selectOption('#botCount','1');await p.selectOption('#chaosSelect','off');await p.selectOption('#arenaSelect','colosseum');await p.selectOption('#cameraMode','arena');
 await p.locator('.settings-fold summary').click();await p.locator('#combatText').uncheck();await p.locator('.settings-fold summary').click();
 await p.locator('.workshop-fold summary').click();await p.selectOption('#bladeSelect','phoenix');await p.selectOption('#ratchetSelect','wide7');await p.selectOption('#bitSelect','taper');await p.selectOption('#coreSelect','alloy');await p.locator('.workshop-fold summary').click();
 await tap(railChoice?'#duelOpeningChoices button[data-route="side"]':'#duelOpeningChoices button[data-route="central"]');await wait(angle=>{const s=window.SPINBREAK_3D_BRIDGE.getMeta();return s.room?.bots===1&&s.room.chaos===false&&s.room.players[0].launch?.angle===angle;},railChoice?-30:35);
 await capture('02-duel-lobby');
 const lobby=await read(),code=lobby.room.code,host=lobby.ownId,build=lobby.build,plans=[{power:100,angle:35,lane:0},{power:100,angle:-30,lane:1}];let rival=null;
 for(let i=0;i<(centralChoice?2:mobile?1:3);i++){
  const count=railChoice||centralChoice?2:i===2?4:2;
  if(i===0||(!railChoice&&!centralChoice&&i===2))await tap('#btnStart');
  await wait(n=>{const s=window.SPINBREAK_3D_BRIDGE.getMeta();return s.room?.status==='playing'&&s.latest?.fighters?.length===n;},count,35000);
  await portrait();const start=await read(),round=start.room.round;
  assert.equal(start.room.code,code);assert.equal(start.ownId,host);assert.deepEqual(start.build,build);assert.equal(start.room.practice,null);assert.equal(start.combatText,false);
  if(railChoice||i<2)assert.deepEqual(start.latest.fighters.find(f=>f.id===host).launch,plans[railChoice?1:centralChoice||offsetChoice?0:i]);
  if(railChoice||i<2){const q=start.latest.fighters.find(f=>f.id==='bot0'),v={top:q.top,build:q.build,launch:q.launch};if(rival)assert.deepEqual(v,rival);else rival=v;}
  const row={round,code,host,build,launch:start.launch,layout:await checkLayout(),roster:start.latest.fighters.map(f=>({id:f.id,top:f.top,launch:f.launch})),result:null};report.rounds.push(row);
  assert.equal(row.layout.camera,'arena');if(mobile){assert.equal(row.layout.overlap,0);assert(row.layout.stage.height>130);assert(row.layout.controls.bottom<=row.layout.viewport[1]+1);}
  await capture('03-battle-'+i);if(railChoice||centralChoice||offsetChoice)await p.locator('#stage').click({position:{x:4,y:4}});
  let actions=0,lastAttempt=-10,deadline=Date.now()+105000,sideAction=null,centralAction=null,holdStart=null,blockedAt=null,flankStart=null,flankAim=null,centralNotes=[],offsetAction=null,offsetAttack=null,fourChecked=false;const keys=[['ArrowRight'],['ArrowRight','ArrowDown'],['ArrowDown'],['ArrowDown','ArrowLeft'],['ArrowLeft'],['ArrowLeft','ArrowUp'],['ArrowUp'],['ArrowUp','ArrowRight']];
  while(Date.now()<deadline&&!results.some(e=>e.round===round)){
   const s=await read(),me=s.latest?.fighters?.find(f=>f.id===host);
   if(offsetChoice){
    const raw=s.latest;
    if(i===2&&!fourChecked&&raw?.fighters?.length===4&&me?.alive&&raw.time>=.5){assert.equal(s.room.duelOffset,false);assert(raw.fighters.every(f=>!f.offsetAvailable));await p.keyboard.press('ArrowRight');fourChecked=true;}
    if(i<2&&raw&&me?.alive&&!me.rail&&!me.actionBlocked&&!offsetAttack){
     const v=await p.evaluate(()=>window.SPINBREAK_3D_BRIDGE.getState().latest),a=v?.fighters?.find(f=>f.id===host),b=v?.fighters?.find(f=>f.id==='bot0'&&f.alive);
     if(a&&b&&!a.rail&&!b.rail&&[a.x,a.y,a.vx,a.vy,b.x,b.y,b.vx,b.vy].every(Number.isFinite)){
      const dist=Math.hypot(b.x-a.x,b.y-a.y),pillars=v.geometry?.pillars||raw.geometry?.pillars||[],speed=me.chargeImpulse||390.864,ar=me.contactRadius||20;
      const inspect=(dx,dy,vx0=a.vx,vy0=a.vy,x=a.x,y=a.y)=>{const h=Math.hypot(dx,dy)||1,vx=vx0+dx/h*speed,vy=vy0+dy/h*speed,rx=b.x-x,ry=b.y-y,dvx=b.vx-vx,dvy=b.vy-vy,den=dvx*dvx+dvy*dvy,t=Math.max(0,Math.min(.55,den>1?-(rx*dvx+ry*dvy)/den:0)),miss=Math.hypot(rx+dvx*t,ry+dvy*t),obs=pillars.map(p=>{const d=vx*vx+vy*vy,T=Math.max(0,Math.min(Math.max(.15,t),d>1?((p.x-x)*vx+(p.y-y)*vy)/d:0));return {x:p.x,y:p.y,clearance:Math.hypot(x+vx*T-p.x,y+vy*T-p.y)-(p.r+ar)};}).sort((m,n)=>m.clearance-n.clearance);return {t,miss,clearance:obs[0]?.clearance??999,obstacle:obs[0]};};
      const direct=inspect(b.x+b.vx*.12-a.x,b.y+b.vy*.12-a.y),note={seenAt:v.time,rawAt:raw.time,a:[a.x,a.y,a.vx,a.vy],b:[b.x,b.y,b.vx,b.vy],direct,dist};
      if(!centralNotes.length||v.time-centralNotes.at(-1).seenAt>.08)centralNotes.push(note);
      // Offset once on the first clear geometric reason to avoid a blocked
      // direct attack. Choose the side from current positions and projected
      // short glide only; no future samples, no retry.
      if(i===1&&!offsetAction&&raw.time>=.65&&raw.time<1.6&&me.offsetAvailable&&direct.clearance<5&&dist<220){
       const h=Math.atan2(a.vy,a.vx),mag=Math.hypot(a.vx,a.vy);
       const opts=[-1,1].map(sign=>{const turn=h+sign*24*Math.PI/180,vx=Math.cos(turn)*mag,vy=Math.sin(turn)*mag,dt=.40,x=a.x+vx*dt,y=a.y+vy*dt,dx=b.x+b.vx*(dt+.12)-x,dy=b.y+b.vy*(dt+.12)-y;return {sign,aim:(Math.round((h+sign*Math.PI/2)/(Math.PI/4))+8)%8,...inspect(dx,dy,vx,vy,x,y)};}).sort((m,n)=>n.clearance-m.clearance);
       const choice=opts[0];offsetAction={...note,aim:choice.aim,estimated:opts,pressAt:raw.time};
       for(const k of keys[choice.aim])await p.keyboard.down(k);await sleep(65);for(const k of keys[choice.aim])await p.keyboard.up(k);
      }
      const ev=events.find(e=>e.round===round&&e.kind==='offset'&&e.id===host);
      const early=i===0&&raw.time>=1.1&&dist<220&&(direct.clearance<5||raw.time>=1.55);
      const after=i===1&&ev&&raw.time>=ev.at+.38&&raw.time<5&&me.chargeAvailable&&dist<220&&direct.clearance>=6;
      if(me.chargeAvailable&&(early||after)){offsetAttack={...note,policy:i===0?'direct-no-offset':'after-offset',pressAt:raw.time,aim:null};await p.keyboard.press('Space');actions++;lastAttempt=raw.time;}
     }
    }
    if(s.room?.status==='playing'&&me?.alive&&!me.rail&&me.chargeAvailable&&!me.actionBlocked&&raw.time-lastAttempt>.4&&(i===2?raw.time>1.5:offsetAttack?raw.time>offsetAttack.pressAt+2:raw.time>6)){
     lastAttempt=raw.time;
     // One real directional chord later, for the no-double-fee regression.
     if(i===1&&actions===1){await p.keyboard.down('ArrowRight');await p.keyboard.press('Space');await p.keyboard.up('ArrowRight');}else await p.keyboard.press('Space');actions++;
    }
    await sleep(35);continue;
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
  row.offsetAction=offsetAction;row.offsetAttack=offsetAttack;row.fourChecked=fourChecked;row.sideAction=sideAction;row.centralAction=centralAction;row.centralNotes=centralNotes;row.prepDraws=prepDraws.filter(r=>r.round===round);row.visibleSamples=visibleSamples.filter(r=>r.round===round);row.recoils=recoils.filter(r=>r.round===round);row.ticks=ticks.filter(r=>r.round===round);row.acks=acks.filter(r=>r.round===round);
  row.chains=row.events.filter(e=>e.kind==='charge'&&e.id===host).map(e=>{const hits=row.events.filter(h=>h.kind==='hit'&&[h.id,h.otherId].includes(host)&&h.at>=e.at&&h.at-e.at<=.7501),owned=hits.filter(h=>h.chargedIds?.length===1&&h.chargedIds[0]===host&&!h.counterBy);return {seq:e.seq,at:e.at,mode:e.routeObservation?.mode,aim:e.routeObservation?.aim,heading:[e.dx,e.dz],wake:row.draws.some(d=>d.event.seq===e.seq&&d.event.kind==='charge'&&d.event.sparks===0),hits:hits.map(h=>({seq:h.seq,at:h.at,tier:h.impactTier,chargedIds:h.chargedIds,own:owned.includes(h),point:[h.x,h.y],recoil:row.recoils.filter(r=>r.seq===h.seq).at(-1)||null,drawn:row.draws.find(d=>d.event.seq===h.seq&&d.event.kind==='hit')?.event||null}))};});
  row.exits=row.events.filter(e=>e.id===host&&e.kind==='rail_exit').map(e=>({at:e.at,side:e.side,point:[e.x,e.y],velocity:[e.vx,e.vy],drawn:row.draws.some(d=>d.event.seq===e.seq&&d.event.kind==='rail_exit')}));row.gates=row.events.filter(e=>e.kind==='ko'&&e.gateConfirmed).map(e=>({at:e.at,id:e.id,lastContact:e.lastContact,point:[e.x,e.y],drawn:row.draws.find(d=>d.event.seq===e.seq&&d.event.kind==='ko')?.event||null}));
  if(offsetChoice){
   const shifts=row.events.filter(e=>e.kind==='offset'),own=shifts.filter(e=>e.id===host),e=offsetAttack&&row.events.find(e=>e.kind==='charge'&&e.id===host&&Math.abs(e.at-offsetAttack.pressAt)<.4),hit=e?row.events.filter(h=>h.kind==='hit'&&[h.id,h.otherId].includes(host)&&h.at>=e.at&&h.at<=e.at+.7501):[];
   const anchor=own[0]?.at??e?.at??1.1;
   const samples=row.ticks.filter(t=>t.time>=anchor-.20&&t.time<=Math.max(anchor+1.4,(e?.at||anchor)+.83)).filter((_,j)=>j%2===0).map(t=>({t:t.time,me:t.fighters.find(f=>f.id===host),q:t.fighters.find(f=>f.id==='bot0')}));
   row.offsetDecision={policy:['baseline','offset','four'][i],offsetAction,offsetAttack,shifts,own,charge:e||null,hit,samples,firstHit:row.events.find(h=>h.kind==='hit'&&[h.id,h.otherId].includes(host))||null,fourChecked};
   console.log('RC153_OFFSET '+JSON.stringify({...row.offsetDecision,samples:samples.map(t=>({t:t.t,p:t.me&&[t.me.x,t.me.y],v:t.me&&[t.me.vx,t.me.vy],ready:t.me?.chargeAvailable,chargeCd:t.me?.chargeCd,q:t.q&&[t.q.x,t.q.y]})),resultCount:result.results.length}));
   if(i===2){assert(fourChecked);assert.equal(shifts.length,0);}
   for(const d of shifts){assert(Math.abs(Math.hypot(...d.before)-Math.hypot(...d.after))<.001);assert(Math.abs(d.turn)<=24.0001);assert(Math.abs(d.spinBefore-d.spinAfter-1.4)<.001);}
   if(i===0)assert.equal(own.length,0);
   if(i===1){assert(own.length<=1);const chord=row.events.find(e=>e.kind==='charge'&&e.id===host&&e.routeObservation?.aim===0);if(chord)assert(!own.some(o=>Math.abs(o.at-chord.at)<.3));}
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
  console.log('RC153_ROUND '+JSON.stringify({round,code,count,actions,accepted:row.accepted,realHits:row.realHits,paintedHits:row.paintedHits,ownHits:row.ownHits,sideAction:row.sideAction,exits:row.exits,gates:row.gates,chains:row.chains,layout:row.layout,launch:row.launch,resultCount:result.results.length}));
  await capture('04-result-'+i);
  if((railChoice&&i<2)||((centralChoice||offsetChoice)&&i===0)){const before=sent.length;await tap('#dynamicOverlayBtn');await wait(n=>{const s=window.SPINBREAK_3D_BRIDGE.getMeta();return s.room?.status==='playing'&&s.room.round===n&&s.latest?.fighters?.length===2;},round+1,35000);assert.equal((await read()).room.code,code);assert.equal(sent.slice(before).filter(x=>x.t==='again'&&x.immediate===true).length,1);row.rematch={code,round:round+1,oneClick:true};}
  if(!railChoice&&!centralChoice&&!offsetChoice&&!mobile&&i===0){const before=sent.length;await tap('#duelAlternate');await wait(n=>{const s=window.SPINBREAK_3D_BRIDGE.getMeta();return s.room?.status==='playing'&&s.room.round===n&&s.latest?.fighters?.length===2;},round+1,35000);const next=await read();assert.equal(next.room.code,code);assert.equal(sent.slice(before).filter(x=>x.t==='again'&&x.immediate===true&&x.route==='side').length,1);assert(!sent.slice(before).some(x=>['leave','create','start'].includes(x.t)));row.rematch={code,round:next.room.round,launch:next.launch,oneClick:true};console.log('RC153_REMATCH '+JSON.stringify(row.rematch));}
  if(!railChoice&&!centralChoice&&!mobile&&i===1){await tap('#btnAgain');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='lobby');await p.selectOption('#botCount','3');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.bots===3);}
  await save();
 }
 report.sent=sent.filter(e=>['create','leave','again','start','practice_start','practice_exit'].includes(e.t));report.draws=draws;
 if(offsetChoice){assert.equal(report.rounds.length,3);assert(report.rounds.every((r,i)=>r.result?.results?.length===(i===2?4:2)));assert(report.rounds[0].rematch?.oneClick);}else if(centralChoice){assert.equal(report.rounds.length,2);assert(report.rounds.every(r=>r.result?.results?.length===2));assert(report.rounds[0].rematch?.oneClick);}else if(railChoice){assert.equal(report.rounds.length,3);assert(report.rounds.every(r=>r.result?.results?.length===2));assert(report.rounds.slice(0,2).every(r=>r.rematch?.oneClick));}else assert(report.rounds.every(r=>r.result?.results?.length===r.roster.length&&r.accepted>0&&r.realHits>0&&r.paintedHits>0));assert.equal(report.errors.length,0);if(!mobile)assert(report.rounds[0].rematch?.oneClick);
 console.log('RC153_PLAYABLE '+JSON.stringify({mode,code,rounds:report.rounds.map(r=>({round:r.round,count:r.roster.length,accepted:r.accepted,realHits:r.realHits,paintedHits:r.paintedHits,ownHits:r.ownHits.length,resultCount:r.result.results.length,rematch:r.rematch||null})),errors:report.errors}));
}catch(e){report.errors.push(String(e.stack||e));}
finally{await ctx?.close().catch(()=>{});await browser?.close();server.kill();await save();}
if(report.errors.length){console.error('RC153_ERRORS',JSON.stringify(report.errors));process.exitCode=1;}