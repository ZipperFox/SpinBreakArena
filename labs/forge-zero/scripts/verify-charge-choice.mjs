import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
const mode=process.env.QA_MODE||'desktop2d',mobile=mode==='phone2d',out=path.resolve('captures-nextgen/opening-routes',mode),url='http://127.0.0.1:31864',plans={central:{power:100,angle:35,lane:0},side:{power:100,angle:-30,lane:1}};
await fs.mkdir(out,{recursive:true});const report={mode,rounds:[],errors:[],version:'11.0-rc1.40'},sleep=ms=>new Promise(r=>setTimeout(r,ms));
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31864',HOST:'127.0.0.1'},stdio:'inherit'});let browser,ctx;
try{
 let healthy=false;for(let i=0;i<120;i++){try{if((await(await fetch(url+'/health')).json()).version===report.version){healthy=true;break;}}catch{}await sleep(150);}assert(healthy);
 browser=await chromium.launch({headless:true,args:['--disable-webgl']});ctx=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1280,height:800},deviceScaleFactor:1,isMobile:mobile,hasTouch:mobile});
 await ctx.addInitScript(()=>localStorage.setItem('spinbreak-graphics-quality','low'));
 const p=await ctx.newPage(),events=[],ticks=[],sent=[],results=[],acks=[];
 p.on('pageerror',e=>{if(!/WebGL|Error creating WebGL context/i.test(e.message))report.errors.push(e.message);});
 p.on('websocket',ws=>{ws.on('framesent',f=>{try{sent.push(JSON.parse(String(f.payload)))}catch{}});ws.on('framereceived',f=>{try{const m=JSON.parse(String(f.payload));if(m.t==='event')events.push(m);if(m.t==='tick')ticks.push(m);if(m.t==='result')results.push(m);if(m.t==='charge_ack')acks.push(m);}catch{}});});
 const wait=(f,a,t=35000)=>p.waitForFunction(f,a,{timeout:t,polling:50}),read=()=>p.evaluate(()=>window.SPINBREAK_3D_BRIDGE.getMeta()),tap=id=>mobile?p.locator(id).tap():p.locator(id).click();
 await p.goto(url);await wait(()=>window.SPINBREAK_BOOT?.state.catalog==='ready'&&!document.getElementById('btnCreate').disabled);assert((await p.locator('.version').innerText()).includes('RC1.40'));
 await tap('#btnCreate');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.code);
 await p.selectOption('#botCount','3');await p.selectOption('#chaosSelect','off');await p.selectOption('#arenaSelect','colosseum');
 await p.locator('.workshop-fold summary').click();await p.selectOption('#bladeSelect','phoenix');await p.selectOption('#ratchetSelect','wide7');await p.selectOption('#bitSelect','taper');await p.selectOption('#coreSelect','alloy');await p.locator('.workshop-fold summary').click();
 await p.locator('.settings-fold summary').click();await p.locator('#combatText').uncheck();await p.locator('.settings-fold summary').click();
 const initial=await read(),host=initial.ownId,code=initial.room.code,build=initial.build;
 // Sample every actual draw, not polling hits. Never slow the simulation.
 await p.evaluate(()=>{const layer=window.SPINBREAK_CUES,old=layer.draw.bind(layer),windows=[],waits=[],photos=[];let active=null,hold=null;window.qaChase={windows,waits,photos};
  const photo=()=>{const stage=document.getElementById('stage'),o=document.getElementById('combatCues'),c=document.createElement('canvas');c.width=stage.width;c.height=stage.height;const g=c.getContext('2d');g.drawImage(stage,0,0);g.drawImage(o,0,0,c.width,c.height);return c.toDataURL('image/jpeg',.82);};
  const close=(w,reason)=>{if(w){w.endReason=reason;w.durationMs=w.lastWall-w.startWall;w.simDurationMs=(w.lastSim-w.startSim)*1000;}};
  layer.draw=(s,...args)=>{old(s,...args);const m=window.SPINBREAK_3D_BRIDGE.getMeta(),d=layer.diagnostic(),raw=m.latest,me=raw?.fighters.find(x=>x.id===m.ownId),q=raw?.fighters.find(x=>x.id===m.targetId),now=performance.now(),dir=d?.chargeDirection;
   const eligible=s.room?.status==='playing'&&me?.alive&&q?.alive,visible=eligible&&dir?.ready&&dir.id===m.targetId;
   if(active&&(!visible||active.round!==s.room.round||active.target!==m.targetId||now-active.lastWall>100)){close(active,!visible?'hidden':'switch-or-frame-gap');active=null;}
   if(visible){if(!active){active={round:s.room.round,target:dir.id,startWall:now,lastWall:now,startSim:s.latest.time,lastSim:s.latest.time,frames:0,minDistance:dir.distance,maxDistance:dir.distance,heading:dir.heading,stableSeconds:dir.stableSeconds,postReturn:!!raw.fighters.find(x=>x.id===m.ownId)&&!me.rail};windows.push(active);if(photos.filter(x=>x.kind==='near'&&x.round===s.room.round).length===0)photos.push({kind:'near',round:s.room.round,sim:s.latest.time,target:dir.id,photo:photo()});}
    active.lastWall=now;active.lastSim=s.latest.time;active.frames++;active.minDistance=Math.min(active.minDistance,dir.distance);active.maxDistance=Math.max(active.maxDistance,dir.distance);active.durationMs=now-active.startWall;active.simDurationMs=(active.lastSim-active.startSim)*1000;
   }
   const why=d?.chargeWait,waiting=eligible&&!visible&&me.chargeAvailable===true&&['far','occupied','crossing'].includes(why?.reason);
   if(hold&&(!waiting||hold.round!==s.room.round||hold.target!==m.targetId||hold.reason!==why.reason||now-hold.lastWall>100)){close(hold,'changed');hold=null;}
   if(waiting){if(!hold){hold={round:s.room.round,target:m.targetId,reason:why.reason,blocker:why.blocker,distance:why.distance,startWall:now,lastWall:now,startSim:s.latest.time,lastSim:s.latest.time,frames:0};waits.push(hold);if(photos.filter(x=>x.kind==='wait'&&x.round===s.room.round).length===0)photos.push({kind:'wait',round:s.room.round,sim:s.latest.time,target:m.targetId,reason:why.reason,photo:photo()});}hold.lastWall=now;hold.lastSim=s.latest.time;hold.frames++;hold.durationMs=now-hold.startWall;hold.simDurationMs=(hold.lastSim-hold.startSim)*1000;}
   window.qaChase.active=active;
  };
 });
 const rounds=[];
 for(let n=0;n<2;n++){
  await p.selectOption('#launchRoute','side');await wait(({plan,host})=>{const m=window.SPINBREAK_3D_BRIDGE.getMeta(),l=m.room?.players.find(p=>p.id===host)?.launch;return m.room?.status==='lobby'&&m.room.bots===3&&Object.keys(plan).every(k=>l?.[k]===plan[k]);},{plan:plans.side,host});
  await tap('#btnStart');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().latest?.fighters?.length===4);
  const round=(await read()).room.round,deadline=Date.now()+100000;let pressed=null,tabAt=-1;
  while(Date.now()<deadline&&!results.some(e=>e.round===round)){
   const v=await p.evaluate(()=>{const m=window.SPINBREAK_3D_BRIDGE.getMeta(),d=window.SPINBREAK_CUES.diagnostic();return {room:m.room,targetId:m.targetId,s:m.latest,dir:d?.chargeDirection,active:window.qaChase.active};}),s=v.s,me=s?.fighters?.find(x=>x.id===host);
   if(v.room?.status==='playing'&&me?.alive&&!pressed){
    const exit=events.find(e=>e.round===round&&e.kind==='rail_exit'&&e.id===host);
    if(n===1&&exit&&v.dir?.ready&&v.active?.target===v.targetId&&v.active.durationMs>=180&&me.chargeAvailable===true){
     pressed={at:s.time,target:v.targetId,heading:v.dir.heading,distance:v.dir.distance,visibleMs:v.active.durationMs,startSim:v.active.startSim,stableSeconds:v.dir.stableSeconds};await p.keyboard.press('Space');
    }else if(!v.active&&s.time-tabAt>.85){
     // First room leaves a distant lock to document waiting, then tests
     // nearer rivals using ordinary TAB. No gameplay target-selection code.
     const foes=s.fighters.filter(q=>q.alive&&q.id!==host&&!q.rail).sort((a,b)=>Math.hypot(a.x-me.x,a.y-me.y)-Math.hypot(b.x-me.x,b.y-me.y)),desired=(n===0&&s.time<1.5)?foes.at(-1):foes[0];
     if(desired&&desired.id!==v.targetId){for(let k=0;k<foes.length;k++){await p.keyboard.press('Tab');if((await read()).targetId===desired.id)break;}}tabAt=s.time;
    }
   }
   await sleep(45);
  }
  const result=results.find(e=>e.round===round);assert.equal(result?.results?.length,4);assert.equal(result.practice,null);
  const obs=await p.evaluate(r=>{const q=window.qaChase;return {windows:q.windows.filter(x=>x.round===r),waits:q.waits.filter(x=>x.round===r),photos:q.photos.filter(x=>x.round===r)};},round);
  const ev=events.filter(e=>e.round===round);const row={round,pressed,windows:obs.windows,waits:obs.waits,acks:acks.filter(x=>x.round===round),exit:ev.find(e=>e.kind==='rail_exit'&&e.id===host)?.at??null,charges:ev.filter(e=>e.kind==='charge'&&e.id===host),results:result.results};
  for(const [i,v] of obs.photos.entries())await fs.writeFile(path.join(out,round+'-'+v.kind+'-'+i+'.jpg'),Buffer.from(v.photo.split(',')[1],'base64'));
  assert(row.windows.every(w=>w.maxDistance<=125.001&&w.stableSeconds>=.1599));if(pressed)assert(row.acks.some(a=>a.accepted&&a.requested===pressed.target));
  console.log('RC140_WINDOW '+JSON.stringify(row));rounds.push(row);await fs.writeFile(path.join(out,'windows.json'),JSON.stringify(rounds,null,2));
  await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='results'&&!document.getElementById('btnAgain').disabled);await tap('#btnAgain');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='lobby'&&!document.getElementById('btnStart').disabled);
 }
 assert.equal(report.errors.length,0);assert(rounds.some(r=>r.windows.some(w=>w.durationMs>=180&&w.frames>=5)),'no usable continuous near window');assert(rounds.some(r=>r.waits.some(w=>w.durationMs>=100)),'no actual far/blocked hold contrast');console.log('RC140_PASS '+JSON.stringify({rounds:rounds.map(r=>({round:r.round,pressed:r.pressed,windows:r.windows.length,longest:Math.max(0,...r.windows.map(w=>w.durationMs)),waits:r.waits.length,acks:r.acks}))}));
}finally{await ctx?.close();await browser?.close();server.kill();}
