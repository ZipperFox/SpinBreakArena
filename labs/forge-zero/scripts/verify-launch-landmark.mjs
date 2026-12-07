import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
const out=path.resolve('captures-nextgen/launch-landmark'),url='http://127.0.0.1:31879',sleep=ms=>new Promise(r=>setTimeout(r,ms));await fs.mkdir(out,{recursive:true});
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31879',HOST:'127.0.0.1'},stdio:'inherit'});let browser,ctx;const report={rounds:[],errors:[]};
const len=Math.hypot,actor=(f,id)=>f?.fighters?.find(a=>a.id===id);
const brief=a=>a&&({id:a.id,x:a.x,y:a.y,vx:a.vx,vy:a.vy,rpm:a.rpm,spin:a.spin,pending:!!a.launchPending,ready:a.chargeAvailable});
try{
 let healthy=false;for(let i=0;i<150;i++){try{if((await(await fetch(url+'/health')).json()).version==='11.0-rc1.79'){healthy=true;break;}}catch{}await sleep(150);}assert(healthy);
 browser=await chromium.launch({headless:true,args:['--disable-webgl']});ctx=await browser.newContext({viewport:{width:1280,height:800},recordVideo:{dir:out,size:{width:1280,height:800}}});await ctx.addInitScript(()=>{localStorage.setItem('spinbreak-graphics-quality','low');localStorage.setItem('spinbreak-portrait-hint-v2','1');});
 const p=await ctx.newPage(),events=[],results=[],sent=[],ticks=[];
 p.on('pageerror',e=>{if(!/WebGL|Error creating WebGL context/i.test(e.message))report.errors.push(String(e));});
 p.on('websocket',ws=>{ws.on('framesent',f=>{try{sent.push(JSON.parse(String(f.payload)));}catch{}});ws.on('framereceived',f=>{try{const m=JSON.parse(String(f.payload));if(m.t==='event')events.push(m);if(m.t==='result')results.push(m);if(m.t==='tick')ticks.push(m);}catch{}});});
 const read=()=>p.evaluate(()=>window.SPINBREAK_3D_BRIDGE.getMeta()),visual=()=>p.evaluate(()=>window.SPINBREAK_3D_BRIDGE.getState()),wait=(f,a,t=35000)=>p.waitForFunction(f,a,{timeout:t,polling:25}),tap=id=>p.locator(id).click({timeout:10000});
 await p.goto(url);await wait(()=>window.SPINBREAK_BOOT?.state.catalog==='ready'&&!document.getElementById('btnCreate').disabled);
 await tap('#overlayPlay');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.code);
 await p.selectOption('#botCount','1');await p.selectOption('#chaosSelect','off');await p.selectOption('#arenaSelect','colosseum');await p.selectOption('#cameraMode','arena');
 await p.locator('.settings-fold summary').click();await p.locator('#combatText').uncheck();await p.locator('.settings-fold summary').click();
 await p.locator('.workshop-fold summary').click();await p.selectOption('#bladeSelect','phoenix');await p.selectOption('#ratchetSelect','wide7');await p.selectOption('#bitSelect','taper');await p.selectOption('#coreSelect','alloy');await p.locator('.workshop-fold summary').click();
 await p.locator('#duelExchange').setChecked(false);await tap('#duelRouteDock button[data-route="central"]');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.players[0]?.launch?.angle===35);
 const first=await read(),code=first.room.code,host=first.ownId,build=first.build;let rival=null;
 for(const mode of ['immediate','observe']){
  await p.locator('#launchObserve').setChecked(mode==='observe');await wait(enabled=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.launchObserve===enabled,mode==='observe');
  await p.screenshot({path:path.join(out,mode+'-lobby.png')});await tap('#dynamicOverlayBtn');
  await wait(()=>{const s=window.SPINBREAK_3D_BRIDGE.getMeta();return s.room?.status==='playing'&&s.latest?.fighters?.length===2;});
  const s=await read(),round=s.room.round,q=actor(s.latest,'bot0'),load={top:q.top,build:q.build,launch:q.launch};assert.equal(s.room.code,code);assert.equal(s.ownId,host);assert.deepEqual(s.build,build);assert.equal(s.combatText,false);assert.equal(s.room.duelExchange,false);assert.equal(s.room.players[0].launch.angle,35);if(rival)assert.deepEqual(load,rival);else rival=load;
  let decision=null,previous=null,firstShot=false,last=-1;const samples=[];
  for(let i=0;i<4200&&!results.some(e=>e.round===round);i++){
   const st=await visual(),f=st.latest,t=f?.time,a=actor(f,host),b=actor(f,'bot0');if(!a||!b||!Number.isFinite(t)||t===last){await sleep(25);continue;}last=t;
   const r=len(b.x,b.y),row={t,me:brief(a),bot:brief(b),r};if(samples.length<2000)samples.push(row);
   // Respond only to a receipt from an actually drawn crossing glint.
   // The receipt is an automated proxy for the visual cue, not a hidden
   // timing or geometric threshold used to choose a shot.
   const witness=await p.evaluate(()=>window.SPINBREAK_CUES?.diagnostic?.()?.launchLandmark||null);
   if(mode==='observe'&&!decision&&a.launchPending&&witness?.kind==='east-inner-crossing'&&witness.segments>0){
    decision={t,previous,row,witness};await p.keyboard.press('Space');await p.screenshot({path:path.join(out,'observe-landmark.png')});
   }
   previous=row;
   const hit=events.find(e=>e.round===round&&e.kind==='hit'&&[e.id,e.otherId].includes(host));
   if(hit&&!firstShot){firstShot=true;await p.screenshot({path:path.join(out,mode+'-first-contact.png')});}
   await sleep(25);
  }
  const result=results.find(e=>e.round===round);assert.equal(result?.results?.length,2);await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='results',undefined,15000);await p.locator('#dynamicOverlayBtn').waitFor({state:'visible',timeout:12000});
  const all=events.filter(e=>e.round===round),frames=ticks.filter(e=>e.round===round),initial=frames.find(f=>f.time===0)||frames[0],release=all.find(e=>e.kind==='launch_release'&&e.id===host),firstContact=all.find(e=>e.kind==='hit'&&[e.id,e.otherId].includes(host)),firstCharge=all.find(e=>e.kind==='charge'&&e.id===host);
  const waitFrames=frames.filter(f=>actor(f,host)?.launchPending),beforeRelease=waitFrames.at(-1);
  const witness=await p.evaluate(()=>window.SPINBREAK_CUES?.diagnostic?.()?.launchLandmark||null);const row={mode,round,code,host,rival,witness,initial:{me:brief(actor(initial,host)),bot:brief(actor(initial,'bot0'))},decision,release,firstContact,firstCharge,beforeRelease:{t:beforeRelease?.time,me:brief(actor(beforeRelease,host)),bot:brief(actor(beforeRelease,'bot0'))},waitFrames:waitFrames.map(f=>({t:f.time,me:brief(actor(f,host)),bot:brief(actor(f,'bot0'))})),samples,result:result.results};report.rounds.push(row);console.log('RC179_ROUND '+JSON.stringify({...row,samples:undefined,waitFrames:undefined}));
  await p.screenshot({path:path.join(out,mode+'-result.png')});
  if(mode==='immediate'){await p.locator('#btnAgain').scrollIntoViewIfNeeded();await tap('#btnAgain');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='lobby');}
 }
 assert.equal(report.errors.length,0);assert.equal(report.rounds.length,2);const [A,B]=report.rounds;assert.equal(B.round,A.round+1);assert.equal(sent.filter(e=>e.t==='create').length,1);
 assert(A.initial.me&&!A.initial.me.pending&&B.initial.me?.pending,'initial launch choices not distinct');
 assert.deepEqual(A.initial.bot,B.initial.bot,'rival initial state differs');
 assert(B.waitFrames.length&&B.waitFrames.every(f=>f.me.pending&&f.me.vx===0&&f.me.vy===0&&f.me.rpm===0&&f.me.spin===100&&!f.me.ready&&f.me.x===B.initial.me.x&&f.me.y===B.initial.me.y),'pending body changed state');
 assert(!A.witness,'simultaneous launch lit the waiting-only inlay');assert(B.decision?.witness?.segments>0&&B.release?.reason==='manual'&&B.release.at<=2.001,'no actual painted landmark-based manual launch');const cross=B.decision.witness;assert(cross.before.r>64&&cross.after.r<=64&&cross.x>0&&Math.abs(cross.angle)<=Math.PI/3&&cross.at<=B.release.at,'painted cue not tied to inward east crossing');assert(B.waitFrames.some((f,i)=>i>0&&f.bot&&B.waitFrames[i-1].bot&&len(B.waitFrames[i-1].bot.x,B.waitFrames[i-1].bot.y)>64&&len(f.bot.x,f.bot.y)<=64),'no authoritative inward crossing before release');
 assert(!A.release&&!A.firstCharge&&!B.firstCharge,'launch consumed a combat action');
 assert(!B.firstContact||B.firstContact.at>=B.release.at,'collision before launch');
 assert(len(B.release.x-A.initial.me.x,B.release.y-A.initial.me.y)<1&&len(B.release.vx-A.initial.me.vx,B.release.vy-A.initial.me.vy)<1.5&&Math.abs(B.release.rpm-A.initial.me.rpm)<=1,'launch values changed');
 assert(A.firstContact,'no initial immediate contact to compare');const position=B.firstContact?len(A.firstContact.x-B.firstContact.x,A.firstContact.y-B.firstContact.y):null,alignment=B.firstContact?Math.abs(A.firstContact.contact.alignment-B.firstContact.contact.alignment):null,avoided=!B.firstContact||B.firstContact.at>3.5;
 console.log('RC179_COMPARE '+JSON.stringify({code,immediate:A.firstContact,delayed:B.firstContact,landmark:B.decision,release:B.release,positionDelta:position,alignmentDelta:alignment,avoided}));
 // A real, visible position or approach-angle distinction, or avoided early
 // encounter. Not time difference alone, win/loss, or a skill event.
 assert(avoided||position>=40||alignment>=.30,'first encounter has no meaningful position/angle change');console.log('RC179_DONE '+JSON.stringify({code,position,alignment,avoided,release:B.release.at,results:[A.result.length,B.result.length]}));
}finally{await fs.writeFile(path.join(out,'results.json'),JSON.stringify(report,null,2));await ctx?.close();await browser?.close();server.kill();}
