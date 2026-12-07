import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
const out=path.resolve('captures-nextgen/recovery-choice'),url='http://127.0.0.1:31880',sleep=ms=>new Promise(r=>setTimeout(r,ms));await fs.mkdir(out,{recursive:true});
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31880',HOST:'127.0.0.1'},stdio:'inherit'});let browser,ctx;const report={rounds:[],errors:[]};
const len=Math.hypot,actor=(f,id)=>f?.fighters?.find(a=>a.id===id);
const brief=a=>a&&({id:a.id,x:a.x,y:a.y,h:a.h,vx:a.vx,vy:a.vy,rpm:a.rpm,spin:a.spin,alive:a.alive,rail:a.rail,blocked:a.actionBlocked,available:a.recoveryAvailable,used:a.recoveryUsed,first:a.recoveryFirst});
const radial=a=>{const r=len(a.x,a.y);return r>0?(a.x*a.vx+a.y*a.vy)/r/40:0;};
function windowFor(frames,id,at){
 const samples=frames.filter(f=>f.time>=at&&f.time<=at+1.2).map(f=>({t:f.time,a:brief(actor(f,id))}));let start=null,end=null,best=null;
 for(const s of samples){if(s.a?.available&&s.a.alive&&!s.a.rail&&!s.a.blocked){if(start===null)start=s.t;end=s.t;}else if(start!==null){if(!best||end-start>best.end-best.start)best={start,end};start=end=null;}}
 if(start!==null&&(!best||end-start>best.end-best.start))best={start,end};
 return {duration:best?best.end-best.start:0,best,samples};
}
try{
 let healthy=false;for(let i=0;i<150;i++){try{if((await(await fetch(url+'/health')).json()).version==='11.0-rc1.80'){healthy=true;break;}}catch{}await sleep(150);}assert(healthy);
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
 await p.locator('#duelExchange').setChecked(false);await p.locator('#launchObserve').setChecked(false);await p.locator('#recoveryTest').setChecked(true);await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.recoveryTest===true);await tap('#duelRouteDock button[data-route="central"]');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.players[0]?.launch?.angle===35);
 const first=await read(),code=first.room.code,host=first.ownId,build=first.build;let rival=null;
 for(const mode of ['hold','recover']){
  await tap('#dynamicOverlayBtn');await wait(()=>{const s=window.SPINBREAK_3D_BRIDGE.getMeta();return s.room?.status==='playing'&&s.latest?.fighters?.length===2;});
  const s=await read(),round=s.room.round,q=actor(s.latest,'bot0'),load={top:q.top,build:q.build,launch:q.launch};assert.equal(s.room.code,code);assert.equal(s.ownId,host);assert.deepEqual(s.build,build);assert.equal(s.combatText,false);assert.equal(s.room.duelExchange,false);assert.equal(s.room.launchObserve,false);assert.equal(s.room.recoveryTest,true);assert.equal(s.room.players[0].launch.angle,35);if(rival)assert.deepEqual(load,rival);else rival=load;
  let decision=null,prev=null,streak=null,last=-1,heavyShot=false,recoverShot=false;const samples=[],paint=[];
  for(let i=0;i<4200&&!results.some(e=>e.round===round);i++){
   const st=await visual(),f=st.latest,t=f?.time,a=actor(f,host),b=actor(f,'bot0');if(!a||!b||!Number.isFinite(t)||t===last){await sleep(25);continue;}last=t;
   const rr=len(a.x,a.y),row={t,me:brief(a),bot:brief(b),r:rr/40};if(samples.length<3000)samples.push(row);
   const hit=events.find(e=>e.round===round&&e.kind==='hit'&&e.impactTier==='heavy'&&[e.id,e.otherId].includes(host));
   if(hit&&!heavyShot&&t>=hit.at){heavyShot=true;await p.screenshot({path:path.join(out,mode+'-heavy.png')});}
   // Visible sustained outbound motion: no hidden availability-triggered
   // button press. Never press before the depicted first heavy collision.
   const outward=prev&&t>prev.t?(rr-prev.r*40)/(t-prev.t)/40:0;
   const visible=hit&&t>=hit.at&&t-hit.at<=1.2&&a.alive&&!a.actionBlocked&&!a.rail&&rr/40>=1.25&&rr/40<4.4&&outward>=1.5;
   if(visible){streak??={t,first:row};}else streak=null;
   if(mode==='recover'&&!decision&&streak&&t-streak.t>=.22&&t-hit.at>=.30){
    decision={first:streak.first,decision:row,outward};await p.keyboard.press('r');await p.screenshot({path:path.join(out,'recover-decision.png')});
   }
   const receipt=events.find(e=>e.round===round&&e.kind==='recover'&&e.id===host);
   if(receipt&&!recoverShot&&t>=receipt.at){recoverShot=true;await p.screenshot({path:path.join(out,'recover-receipt.png')});}
   const d=await p.evaluate(()=>window.SPINBREAK_CUES?.diagnostic?.()?.renderedEvents||[]);for(const e of d)if(e.kind==='recover'&&!paint.some(x=>x.seq===e.seq))paint.push(e);
   prev=row;await sleep(25);
  }
  const result=results.find(e=>e.round===round);assert.equal(result?.results?.length,2);await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='results',undefined,15000);await p.locator('#dynamicOverlayBtn').waitFor({state:'visible',timeout:12000});
  const all=events.filter(e=>e.round===round),frames=ticks.filter(e=>e.round===round),initial=frames.find(f=>f.time===0)||frames[0],firstHeavy=all.find(e=>e.kind==='hit'&&e.impactTier==='heavy'&&[e.id,e.otherId].includes(host)),receipt=all.find(e=>e.kind==='recover'&&e.id===host),window=firstHeavy?windowFor(frames,host,firstHeavy.at):{duration:0,best:null,samples:[]};
  const row={mode,round,code,host,rival,initial:{me:brief(actor(initial,host)),bot:brief(actor(initial,'bot0'))},firstHeavy,decision,receipt,paint,window,samples,events:all,frames:frames.map(f=>({t:f.time,me:brief(actor(f,host)),bot:brief(actor(f,'bot0'))})),result:result.results};report.rounds.push(row);console.log('RC180_ROUND '+JSON.stringify({...row,samples:undefined,frames:undefined,events:undefined,window:{...window,samples:undefined}}));
  await p.screenshot({path:path.join(out,mode+'-result.png')});
  if(mode==='hold'){await p.locator('#btnAgain').scrollIntoViewIfNeeded();await tap('#btnAgain');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='lobby');}
 }
 assert.equal(report.errors.length,0);assert.equal(report.rounds.length,2);const [A,B]=report.rounds;assert.equal(B.round,A.round+1);assert.equal(sent.filter(e=>e.t==='create').length,1);
 const fail=reason=>{console.log('RC180_GATE '+JSON.stringify({pass:false,reason,holdWindow:A.window.duration,recoverWindow:B.window.duration,holdHeavy:A.firstHeavy?.at,recoverHeavy:B.firstHeavy?.at,decision:B.decision?.decision?.t,receipt:B.receipt?.at}));throw Error(reason);};
 assert.deepEqual(A.initial,B.initial,'initial states differ');
 if(!A.firstHeavy||!B.firstHeavy)fail('no actual heavy contact in both rounds');
 if(Math.abs(A.firstHeavy.at-B.firstHeavy.at)>.07||len(A.firstHeavy.x-B.firstHeavy.x,A.firstHeavy.y-B.firstHeavy.y)>8)fail('first heavy contacts not comparable');
 if(A.window.duration<.50)fail('ordinary hold: less than 0.50s of continuous usable outward-slide window');
 if(!B.decision||!B.receipt)fail('no visible actionable slide or no accepted R');
 if(A.receipt||B.events.filter(e=>e.kind==='recover').length!==1)fail('single-use action not verified');
 const e=B.receipt,vel=e.before,after=e.after;
 assert(Math.abs(e.outwardAfter/e.outwardBefore-.4)<.002&&Math.abs(vel[1]-after[1])<.0001&&Math.abs(e.spinBefore-e.spinAfter-3)<.001&&e.positionBefore.every((v,i)=>Math.abs(v-e.positionAfter[i])<.00001),'brake changed prohibited quantities');
 const dt=e.at-B.firstHeavy.at,compareAt=A.firstHeavy.at+dt,a0=A.frames.find(f=>f.t>=compareAt),b0=B.frames.filter(f=>f.t<=e.at).at(-1);
 if(!a0||!b0||len(a0.me.x-b0.me.x,a0.me.y-b0.me.y)>20||Math.abs(radial(a0.me)-radial(b0.me))>2)fail('pre-action trajectories not matched');
 const end=.35,fa=A.frames.filter(f=>f.t>=compareAt&&f.t<=compareAt+end),fb=B.frames.filter(f=>f.t>=e.at&&f.t<=e.at+end);
 if(!fa.length||!fb.length)fail('missing matched post-action samples');
 const radius=f=>len(f.me.x,f.me.y)/40,peakA=Math.max(...fa.map(radius)),peakB=Math.max(...fb.map(radius));
 const change=peakA-peakB,otherDrift=len(fa.at(-1).bot.x-fb.at(-1).bot.x,fa.at(-1).bot.y-fb.at(-1).bot.y)/40;
 report.comparison={dt,peakA,peakB,change,otherDrift,holdWindow:A.window.duration,grounded:e.grounded,paint:B.paint};
 console.log('RC180_COMPARE '+JSON.stringify(report.comparison));
 if(change<.55)fail('no visibly meaningful radial path difference');
 if(!e.grounded||!B.paint.some(x=>x.seq===e.seq))fail('grounded friction spark not witnessed');
 console.log('RC180_GATE '+JSON.stringify({pass:true,...report.comparison}));
}finally{await fs.writeFile(path.join(out,'results.json'),JSON.stringify(report,null,2));await ctx?.close();await browser?.close();server.kill();}
