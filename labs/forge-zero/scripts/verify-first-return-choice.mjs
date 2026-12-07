import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
const out=path.resolve('captures-nextgen/return-choice'),url='http://127.0.0.1:31883',sleep=ms=>new Promise(r=>setTimeout(r,ms));await fs.mkdir(out,{recursive:true});
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31883',HOST:'127.0.0.1'},stdio:'inherit'});
let browser,ctx;const report={rounds:[],errors:[],rules:{firstReturnWindow:1.4,minDecisionInterval:.35,corridor:'observed release heading; rival actual entry from outside rotor-width strip, ahead and within 3.5m',noRetry:true}};
const norm=(x,y)=>{const l=Math.hypot(x,y);return l>.001?[x/l,y/l]:null;},aim=(x,y)=>(Math.round(Math.atan2(y,x)/(Math.PI/4))+8)%8;
const keys=[['ArrowRight'],['ArrowRight','ArrowDown'],['ArrowDown'],['ArrowLeft','ArrowDown'],['ArrowLeft'],['ArrowLeft','ArrowUp'],['ArrowUp'],['ArrowRight','ArrowUp']];
const actor=(s,id)=>s?.fighters?.find(x=>x.id===id),brief=a=>a&&({id:a.id,x:a.x,y:a.y,vx:a.vx,vy:a.vy,alive:a.alive,rail:a.rail,blocked:a.actionBlocked,ready:a.chargeAvailable,spin:a.spin,rpm:a.rpm,charging:a.charging,contactRadius:a.contactRadius,posture:a.posture});
try{
 let healthy=false;for(let i=0;i<150;i++){try{if((await(await fetch(url+'/health')).json()).version==='11.0-rc1.82'){healthy=true;break;}}catch{}await sleep(150);}assert(healthy);
 browser=await chromium.launch({headless:true,args:['--disable-webgl']});
 ctx=await browser.newContext({viewport:{width:1280,height:800},recordVideo:{dir:out,size:{width:1280,height:800}}});
 await ctx.addInitScript(()=>{localStorage.setItem('spinbreak-graphics-quality','low');localStorage.setItem('spinbreak-portrait-hint-v2','1');window.__returnPaint=[];function frame(){const d=window.SPINBREAK_CUES?.diagnostic?.(),r=window.SPINBREAK_3D_BRIDGE?.getMeta()?.room?.round;for(const e of d?.renderedEvents||[])if(!window.__returnPaint.some(x=>x.round===r&&x.seq===e.seq&&x.kind===e.kind))window.__returnPaint.push({round:r,...e});requestAnimationFrame(frame);}requestAnimationFrame(frame);});
 const p=await ctx.newPage(),events=[],results=[],sent=[],ticks=[],acks=[];
 p.on('pageerror',e=>{if(!/WebGL|Error creating WebGL context/i.test(e.message))report.errors.push(String(e));});
 p.on('websocket',ws=>{ws.on('framesent',f=>{try{sent.push(JSON.parse(String(f.payload)));}catch{}});ws.on('framereceived',f=>{try{const m=JSON.parse(String(f.payload));if(m.t==='event')events.push(m);if(m.t==='result')results.push(m);if(m.t==='tick')ticks.push(m);if(m.t==='charge_ack')acks.push(m);}catch{}});});
 const read=()=>p.evaluate(()=>window.SPINBREAK_3D_BRIDGE.getMeta()),visual=()=>p.evaluate(()=>window.SPINBREAK_3D_BRIDGE.getState()),wait=(f,a,t=35000)=>p.waitForFunction(f,a,{timeout:t,polling:25}),tap=id=>p.locator(id).click({timeout:10000});
 await p.goto(url);await wait(()=>window.SPINBREAK_BOOT?.state.catalog==='ready'&&!document.getElementById('btnCreate').disabled);
 await tap('#overlayPlay');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.code);
 await p.selectOption('#botCount','1');await p.selectOption('#chaosSelect','off');await p.selectOption('#arenaSelect','colosseum');await p.selectOption('#cameraMode','arena');
 await p.locator('.settings-fold summary').click();await p.locator('#combatText').uncheck();await p.locator('.settings-fold summary').click();
 await p.locator('.workshop-fold summary').click();await p.selectOption('#bladeSelect','phoenix');await p.selectOption('#ratchetSelect','wide7');await p.selectOption('#bitSelect','taper');await p.selectOption('#coreSelect','alloy');await p.locator('.workshop-fold summary').click();
 await p.locator('#duelExchange').setChecked(false);await p.locator('#launchObserve').setChecked(false);await tap('#duelRouteDock button[data-route="side"]');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.players[0]?.launch?.angle===-30);
 const first=await read(),code=first.room.code,host=first.ownId,build=first.build;let rival=null;
 for(const mode of ['chase','cut']){
  const sentAtStart=sent.length;
  await tap('#dynamicOverlayBtn');await wait(()=>{const s=window.SPINBREAK_3D_BRIDGE.getMeta();return s.room?.status==='playing'&&s.latest?.fighters?.length===2;});
  const s=await read(),round=s.room.round,q=actor(s.latest,'bot0'),load={top:q.top,build:q.build,launch:q.launch};assert.equal(s.room.code,code);assert.equal(s.ownId,host);assert.deepEqual(s.build,build);assert.equal(s.combatText,false);assert.equal(s.room.chaos,false);assert.equal(s.room.duelExchange,false);assert.equal(s.room.launchObserve,false);assert.equal(s.room.players[0].launch.angle,-30);if(rival)assert.deepEqual(load,rival);else rival=load;
  let release=null,returnView=null,direction=null,prev=null,decision=null,firstCross=null,expired=false,reason=null,last=-1,contactShot=false,gateShot=false;const samples=[];
  // A single attempt after the first actual return. Sample presentation frames,
  // not authoritative future poses. Never wait for an event-derived hit outcome.
  for(let i=0;i<4600&&!results.some(e=>e.round===round);i++){
   const st=await visual(),f=st.latest,t=f?.time,a=actor(f,host),b=actor(f,'bot0');
   if(!a||!b||!Number.isFinite(t)||t===last){await sleep(20);continue;}last=t;
   const row={t,me:brief(a),bot:brief(b)};
   if(!release)release=events.find(e=>e.round===round&&e.kind==='rail_exit'&&e.id===host&&e.railExit===true)||null;
   if(release&&!returnView&&t>=release.at&&!a.rail&&a.alive&&b.alive){
    returnView=row;direction=norm(a.vx,a.vy);
    if(!direction)reason='no readable return heading';
   }
   if(returnView&&direction){
    const [nx,ny]=direction,dx=b.x-a.x,dy=b.y-a.y,forward=dx*nx+dy*ny,lateral=-dx*ny+dy*nx;
    const width=(a.contactRadius||24)+(b.contactRadius||22),botLateral=(b.x-returnView.me.x)*-ny+(b.y-returnView.me.y)*nx;
    const inStrip=Math.abs(botLateral)<=width,inside=inStrip&&forward>width&&forward<=140;
    Object.assign(row,{forward,lateral,botLateral,width,inStrip,inside});
    if(prev&&prev.inStrip===false&&inStrip&&inside&&!firstCross)firstCross={previous:prev,current:row,delta:t-returnView.t};
    if(!decision&&!expired){
     if(t-returnView.t>1.4||!a.alive||!b.alive||a.rail){expired=true;reason=reason||'first return decision window ended';}
     else if(a.chargeAvailable===true&&!a.actionBlocked&&((mode==='chase')||(firstCross&&inside))){
      const heading=aim(dx,dy);decision={mode,visual:row,returnView,direction,firstCross,aim:heading,keys:keys[heading],elapsed:t-returnView.t};
      for(const k of keys[heading])await p.keyboard.down(k);
      await p.keyboard.press('Space');
      for(const k of keys[heading])await p.keyboard.up(k);
      await p.screenshot({path:path.join(out,mode+'-decision.png')});
     }
    }
    if(!decision&&samples.length===0&&mode==='cut')await p.screenshot({path:path.join(out,'cut-return.png')});
    if(t-returnView.t<=2.5)samples.push(row);
    prev=row;
   }
   const charge=events.find(e=>e.round===round&&e.kind==='charge'&&e.id===host);
   const contact=charge&&events.find(e=>e.round===round&&e.kind==='hit'&&[e.id,e.otherId].includes(host)&&e.at>=charge.at&&e.at<=charge.at+.7501);
   if(contact&&!contactShot&&t>=contact.at){contactShot=true;await p.screenshot({path:path.join(out,mode+'-contact.png')});}
   const gate=events.find(e=>e.round===round&&e.kind==='ko'&&e.gateConfirmed===true);
   if(gate&&!gateShot&&t>=gate.at){gateShot=true;await p.screenshot({path:path.join(out,mode+'-gate.png')});}
   await sleep(20);
  }
  const result=results.find(e=>e.round===round);assert.equal(result?.results?.length,2);
  await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='results',undefined,15000);await p.locator('#dynamicOverlayBtn').waitFor({state:'visible',timeout:12000});
  const all=events.filter(e=>e.round===round),frames=ticks.filter(e=>e.round===round),inputs=sent.slice(sentAtStart).filter(e=>e.t==='input'&&e.charge===true),ack=acks.filter(e=>e.round===round),charge=all.find(e=>e.kind==='charge'&&e.id===host);
  const linked=charge?all.filter(e=>e.kind==='hit'&&[e.id,e.otherId].includes(host)&&e.at>=charge.at&&e.at<=charge.at+.7501):[];
  const genuine=linked.filter(e=>e.chargedIds?.includes(host)),paint=await p.evaluate(r=>window.__returnPaint.filter(e=>e.round===r),round);
  const gate=all.filter(e=>e.kind==='ko'&&e.gateConfirmed===true);
  const row={mode,round,code,host,rival,initial:frames[0]?.fighters?.map(brief),release,returnView,direction,firstCross,decision,reason:decision?null:reason||(!release?'no actual return':!returnView?'return not seen in presentation':'no observed opponent entry'),inputs,ack,charge,linked,genuine,gate,paint,events:all,frames,samples,result:result.results};report.rounds.push(row);
  console.log('RC183_ROUND '+JSON.stringify({...row,frames:undefined,events:undefined,samples:undefined,paint:paint.filter(x=>x.kind==='hit'||x.kind==='ko'||x.kind==='rail_exit').slice(0,16)}));
  await p.screenshot({path:path.join(out,mode+'-result.png')});
  if(mode==='chase'){await p.locator('#btnAgain').scrollIntoViewIfNeeded();await tap('#btnAgain');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='lobby');await tap('#duelRouteDock button[data-route="side"]');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.players[0]?.launch?.angle===-30);}
 }
 const [A,B]=report.rounds;assert.equal(report.errors.length,0);assert.equal(sent.filter(e=>e.t==='create').length,1);assert.equal(B.round,A.round+1);assert(A.inputs.length<=1&&B.inputs.length<=1,'multiple attacks');
 const accepted=r=>r.ack.some(a=>a.accepted&&a.aim===r.decision?.aim&&a.requestId===r.inputs[0]?.requestId)&&r.charge?.routeObservation?.aim===r.decision?.aim;
 const same=JSON.stringify(A.initial)===JSON.stringify(B.initial),sameReturn=!!A.release&&!!B.release&&Math.abs(A.release.at-B.release.at)<.12&&Math.hypot(A.release.x-B.release.x,A.release.y-B.release.y)<12;
 const enough=!!B.firstCross&&B.firstCross.delta>=.35&&!!B.decision&&B.decision.elapsed>=.35;
 const genuineCut=B.genuine.some(e=>e.chargedIds?.length===1&&!e.counterBy);
 const difference=genuineCut&&(!A.genuine.length||B.genuine.some(b=>A.genuine.some(a=>Math.abs((b.contact?.alignment||0)-(a.contact?.alignment||0))>=.30)));
 report.gate={same,sameReturn,acceptedChase:!!accepted(A),acceptedCut:!!accepted(B),enough,genuineCut,difference,pass:same&&sameReturn&&!!accepted(A)&&!!accepted(B)&&enough&&difference,notes:'Automated visible-state proxy, requires normal-speed video review before any product change; never win/loss proof.'};
 console.log('RC183_GATE '+JSON.stringify(report.gate));
}finally{await fs.writeFile(path.join(out,'results.json'),JSON.stringify(report,null,2));await ctx?.close();await browser?.close();server.kill();}
