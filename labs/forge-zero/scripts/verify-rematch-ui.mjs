import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
const mode=process.env.QA_MODE||'desktop2d',mobile=mode==='phone2d',webgl=mode==='desktop3d',out=path.resolve('captures-nextgen/rematch-ui',mode),url='http://127.0.0.1:31863';
await fs.mkdir(out,{recursive:true});
const report={version:'11.0-rc1.50',mode,practice:null,rounds:[],screens:[],errors:[]},save=()=>fs.writeFile(path.join(out,'results.json'),JSON.stringify(report,null,2)),sleep=ms=>new Promise(r=>setTimeout(r,ms));
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31863',HOST:'127.0.0.1'},stdio:'inherit'});let browser,ctx;
try{
 let healthy=false;for(let i=0;i<100;i++){try{const r=await fetch(url+'/health');if(r.ok&&(await r.json()).version===report.version){healthy=true;break;}}catch{}await sleep(150);}assert(healthy);
 browser=await chromium.launch({headless:true,args:webgl?['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']:['--disable-webgl']});
 ctx=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1280,height:800},deviceScaleFactor:1,isMobile:mobile,hasTouch:mobile,recordVideo:{dir:out}});
 await ctx.addInitScript(()=>localStorage.setItem('spinbreak-graphics-quality','low'));
 const p=await ctx.newPage(),events=[],results=[],ticks=[],sent=[],draws=[],recoils=[],acks=[];
 p.on('pageerror',e=>{if(webgl||!/WebGL|Error creating WebGL context/i.test(e.message))report.errors.push(e.stack||e.message);});
 p.on('websocket',ws=>{ws.on('framesent',f=>{try{sent.push(JSON.parse(String(f.payload)))}catch{}});ws.on('framereceived',f=>{try{const m=JSON.parse(String(f.payload));if(m.t==='event')events.push(m);if(m.t==='result')results.push(m);if(m.t==='charge_ack')acks.push(m);if(m.t==='tick')ticks.push({round:m.round,time:m.time,fighters:m.fighters.map(({id,x,y,vx,vy,rail,alive,chargeAvailable,actionBlocked,charging,posture})=>({id,x,y,vx,vy,rail,alive,chargeAvailable,actionBlocked,charging,posture}))});}catch{}});});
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
 await p.exposeFunction('qaDraw',d=>draws.push(d));await p.exposeFunction('qaRecoil',d=>recoils.push(d));
 await p.evaluate(()=>{const layer=window.SPINBREAK_CUES,original=layer.draw.bind(layer),seen=new Set();layer.draw=(state,...args)=>{original(state,...args);const d=layer.diagnostic();if(d?.rebound&&d.rebound.points?.length>1){const k='recoil:'+state.room?.round+':'+d.rebound.seq+':'+state.latest?.time;if(!seen.has(k)){seen.add(k);window.qaRecoil({round:state.room?.round,at:state.latest?.time,...d.rebound});}}for(const e of d?.renderedEvents||[]){const k=state.room?.round+':'+e.seq+':'+e.kind;if(seen.has(k))continue;seen.add(k);window.qaDraw({round:state.room?.round,time:state.latest?.time,renderer:!!window.SPIN3D_READY,event:e});}};});
 const checkLayout=()=>p.evaluate(()=>{const r=id=>{const a=document.getElementById(id).getBoundingClientRect();return {left:a.left,right:a.right,top:a.top,bottom:a.bottom,width:a.width,height:a.height};};const stage=r('stageFrame'),controls=r('touchController');return {stage,controls,overlap:Math.max(0,Math.min(stage.bottom,controls.bottom)-Math.max(stage.top,controls.top))*Math.max(0,Math.min(stage.right,controls.right)-Math.max(stage.left,controls.left)),viewport:[innerWidth,innerHeight],visible:document.visibilityState,focus:document.hasFocus(),camera:document.getElementById('cameraMode').value};});
 async function portrait(){if(mobile&&await p.locator('#continuePortrait').isVisible())await tap('#continuePortrait');}
 await tap('#btnCreate');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.code);
 await p.selectOption('#botCount','1');await p.selectOption('#chaosSelect','off');await p.selectOption('#arenaSelect','colosseum');await p.selectOption('#cameraMode','arena');
 await p.locator('.settings-fold summary').click();await p.locator('#combatText').uncheck();await p.locator('.settings-fold summary').click();
 await p.locator('.workshop-fold summary').click();await p.selectOption('#bladeSelect','phoenix');await p.selectOption('#ratchetSelect','wide7');await p.selectOption('#bitSelect','taper');await p.selectOption('#coreSelect','alloy');await p.locator('.workshop-fold summary').click();
 await tap('#duelOpeningChoices button[data-route="central"]');await wait(()=>{const s=window.SPINBREAK_3D_BRIDGE.getMeta();return s.room?.bots===1&&s.room.chaos===false&&s.room.players[0].launch?.angle===35;});
 await capture('02-duel-lobby');
 const lobby=await read(),code=lobby.room.code,host=lobby.ownId,build=lobby.build,plans=[{power:100,angle:35,lane:0},{power:100,angle:-30,lane:1}];let rival=null;
 for(let i=0;i<(mobile?1:3);i++){
  const count=i===2?4:2;
  if(i===0||i===2)await tap('#btnStart');
  await wait(n=>{const s=window.SPINBREAK_3D_BRIDGE.getMeta();return s.room?.status==='playing'&&s.latest?.fighters?.length===n;},count,35000);
  await portrait();const start=await read(),round=start.room.round;
  assert.equal(start.room.code,code);assert.equal(start.ownId,host);assert.deepEqual(start.build,build);assert.equal(start.room.practice,null);assert.equal(start.combatText,false);
  if(i<2)assert.deepEqual(start.latest.fighters.find(f=>f.id===host).launch,plans[i]);
  if(i<2){const q=start.latest.fighters.find(f=>f.id==='bot0'),v={top:q.top,build:q.build,launch:q.launch};if(rival)assert.deepEqual(v,rival);else rival=v;}
  const row={round,code,host,build,launch:start.launch,layout:await checkLayout(),roster:start.latest.fighters.map(f=>({id:f.id,top:f.top,launch:f.launch})),result:null};report.rounds.push(row);
  assert.equal(row.layout.camera,'arena');if(mobile){assert.equal(row.layout.overlap,0);assert(row.layout.stage.height>130);assert(row.layout.controls.bottom<=row.layout.viewport[1]+1);}
  await capture('03-battle-'+i);
  let actions=0,lastAttempt=-10,deadline=Date.now()+105000,sideAction=null;const keys=[['ArrowRight'],['ArrowRight','ArrowDown'],['ArrowDown'],['ArrowDown','ArrowLeft'],['ArrowLeft'],['ArrowLeft','ArrowUp'],['ArrowUp'],['ArrowUp','ArrowRight']];
  while(Date.now()<deadline&&!results.some(e=>e.round===round)){
   const s=await read(),me=s.latest?.fighters?.find(f=>f.id===host);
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
  row.sideAction=sideAction;row.recoils=recoils.filter(r=>r.round===round);row.ticks=ticks.filter(r=>r.round===round);row.acks=acks.filter(r=>r.round===round);
  row.chains=row.events.filter(e=>e.kind==='charge'&&e.id===host).map(e=>{const hits=row.events.filter(h=>h.kind==='hit'&&[h.id,h.otherId].includes(host)&&h.at>=e.at&&h.at-e.at<=.7501),owned=hits.filter(h=>h.chargedIds?.length===1&&h.chargedIds[0]===host&&!h.counterBy);return {seq:e.seq,at:e.at,mode:e.routeObservation?.mode,aim:e.routeObservation?.aim,heading:[e.dx,e.dz],wake:row.draws.some(d=>d.event.seq===e.seq&&d.event.kind==='charge'&&d.event.sparks===0),hits:hits.map(h=>({seq:h.seq,at:h.at,tier:h.impactTier,chargedIds:h.chargedIds,own:owned.includes(h),point:[h.x,h.y],recoil:row.recoils.filter(r=>r.seq===h.seq).at(-1)||null,drawn:row.draws.find(d=>d.event.seq===h.seq&&d.event.kind==='hit')?.event||null}))};});
  row.exits=row.events.filter(e=>e.id===host&&e.kind==='rail_exit').map(e=>({at:e.at,side:e.side,point:[e.x,e.y],velocity:[e.vx,e.vy],drawn:row.draws.some(d=>d.event.seq===e.seq&&d.event.kind==='rail_exit')}));row.gates=row.events.filter(e=>e.kind==='ko'&&e.gateConfirmed).map(e=>({at:e.at,id:e.id,lastContact:e.lastContact,point:[e.x,e.y],drawn:row.draws.find(d=>d.event.seq===e.seq&&d.event.kind==='ko')?.event||null}));
  console.log('RC150_ROUND '+JSON.stringify({round,code,count,actions,accepted:row.accepted,realHits:row.realHits,paintedHits:row.paintedHits,ownHits:row.ownHits,sideAction:row.sideAction,exits:row.exits,gates:row.gates,chains:row.chains,layout:row.layout,launch:row.launch,resultCount:result.results.length}));
  await capture('04-result-'+i);
  if(!mobile&&i===0){const before=sent.length;await tap('#duelAlternate');await wait(n=>{const s=window.SPINBREAK_3D_BRIDGE.getMeta();return s.room?.status==='playing'&&s.room.round===n&&s.latest?.fighters?.length===2;},round+1,35000);const next=await read();assert.equal(next.room.code,code);assert.equal(sent.slice(before).filter(x=>x.t==='again'&&x.immediate===true&&x.route==='side').length,1);assert(!sent.slice(before).some(x=>['leave','create','start'].includes(x.t)));row.rematch={code,round:next.room.round,launch:next.launch,oneClick:true};console.log('RC150_REMATCH '+JSON.stringify(row.rematch));}
  if(!mobile&&i===1){await tap('#btnAgain');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='lobby');await p.selectOption('#botCount','3');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.bots===3);}
  await save();
 }
 report.sent=sent.filter(e=>['create','leave','again','start','practice_start','practice_exit'].includes(e.t));report.draws=draws;
 assert(report.rounds.every(r=>r.result?.results?.length===r.roster.length&&r.accepted>0&&r.realHits>0&&r.paintedHits>0));assert.equal(report.errors.length,0);if(!mobile)assert(report.rounds[0].rematch?.oneClick);
 console.log('RC150_PLAYABLE '+JSON.stringify({mode,code,rounds:report.rounds.map(r=>({round:r.round,count:r.roster.length,accepted:r.accepted,realHits:r.realHits,paintedHits:r.paintedHits,ownHits:r.ownHits.length,resultCount:r.result.results.length,rematch:r.rematch||null})),errors:report.errors}));
}catch(e){report.errors.push(String(e.stack||e));}
finally{await ctx?.close().catch(()=>{});await browser?.close();server.kill();await save();}
if(report.errors.length){console.error('RC150_ERRORS',JSON.stringify(report.errors));process.exitCode=1;}