import {chromium} from 'playwright';
import fs from 'node:fs/promises';import {spawn} from 'node:child_process';import assert from 'node:assert/strict';
const out='captures-nextgen/rc1137',url='http://127.0.0.1:31996',sleep=ms=>new Promise(r=>setTimeout(r,ms));
await fs.mkdir(out,{recursive:true});
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31996',HOST:'127.0.0.1'},stdio:'inherit'});
let browser,ctx;const report={rounds:[],errors:[],rule:'Three ordinary same-room rounds: Behemoth J, swap to Phoenix J, same Phoenix J. No seed/retry, same coarse visible trigger. Actual server error and duplicate packet negative checks; public human-room exclusion smoke.'};
try{
 let healthy=false;for(let i=0;i<120;i++){try{healthy=(await(await fetch(url+'/health')).json()).version==='11.0-rc1.137';if(healthy)break;}catch{}await sleep(100);}assert(healthy);
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--disable-webgl']});
 ctx=await browser.newContext({viewport:{width:1280,height:800},recordVideo:{dir:out,size:{width:1280,height:800}}});
 await ctx.addInitScript(()=>{localStorage.setItem('spinbreak-graphics-quality','low');localStorage.setItem('spinbreak-portrait-hint-v2','1');const send=WebSocket.prototype.send;WebSocket.prototype.send=function(data){let msg;try{msg=JSON.parse(data);}catch{}if(msg?.t==='short_again'){window.__rematchSocket=this;window.__rematchPacket={...msg};if(window.__rejectNext){window.__rejectNext=false;return send.call(this,JSON.stringify({...msg,top:'invalid-for-rematch'}));}if(window.__duplicateNext){window.__duplicateNext=false;send.call(this,data);return send.call(this,data);}}return send.call(this,data);};});
 const p=await ctx.newPage(),wire=[],sent=[];
 p.on('pageerror',e=>{if(!/WebGL|Error creating WebGL context/i.test(e.message))report.errors.push(e.message);});
 p.on('websocket',ws=>{ws.on('framesent',f=>{try{sent.push(JSON.parse(String(f.payload)));}catch{}});ws.on('framereceived',f=>{try{wire.push(JSON.parse(String(f.payload)));}catch{}});});
 const wait=(f,a,t=20000)=>p.waitForFunction(f,a,{timeout:t,polling:40}),tap=id=>p.locator(id).click({timeout:15000}),read=()=>p.evaluate(()=>window.SPINBREAK_3D_BRIDGE.getMeta());
 await p.goto(url);await wait(()=>window.SPINBREAK_BOOT?.state.catalog==='ready'&&!document.getElementById('btnCreate').disabled);await tap('#overlayPlay');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.code);
 await p.selectOption('#botCount','1');await p.selectOption('#chaosSelect','off');await p.selectOption('#arenaSelect','colosseum');await p.selectOption('#cameraMode','arena');
 await p.locator('.settings-fold summary').click();await p.locator('#combatText').uncheck();await tap('#btnSound');await wait(()=>window.SPINBREAK_FORGE_AUDIO?.diagnostics.context==='running');await p.locator('.settings-fold summary').click();
 await p.locator('.workshop-fold summary').click();await p.selectOption('#bladeSelect','behemoth');await p.selectOption('#ratchetSelect','wide7');await p.selectOption('#bitSelect','taper');await p.selectOption('#coreSelect','alloy');await p.locator('.workshop-fold summary').click();
 await p.locator('#duelExchange').setChecked(false);await p.locator('#launchObserve').setChecked(false);
 report.defaultOff=!await p.locator('#shortScoreMode').isChecked();
 await p.locator('#shortScoreMode').check();await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.shortMode);
 await p.evaluate(()=>{
  const c=window.SPINBREAK_CUES,draw=c.draw.bind(c);window.__jqa={frames:[],last:null,sounds:[],shots:{}};
  const a=window.SPINBREAK_FORGE_AUDIO,play=a.play.bind(a);a.play=(kind,d)=>{const ok=play(kind,d);window.__jqa.sounds.push({kind,d,ok});return ok;};
  c.draw=(s,project,w,h)=>{const ret=draw(s,project,w,h),d=window.SPINBREAK_SPIN_DIAGNOSTICS;if(!s.latest||s.room?.status!=='playing'||d?.renderer!=='2d')return ret;
   const me=s.latest.fighters.find(f=>f.id===s.ownId),bot=s.latest.fighters.find(f=>f.id!==s.ownId);if(!me||!bot)return ret;
   const A=project(me),B=project(bot),left=project({x:me.x-22,y:me.y}),right=project({x:me.x+22,y:me.y}),button=document.getElementById('touchBurst'),center=project({x:0,y:0}),rim=project({x:0,y:230});
   const visible={round:s.room.round,A,B,center,rim,diameter:Math.hypot(right.x-left.x,right.y-left.y),alive:me.alive&&bot.alive,button:button.textContent,disabled:button.disabled||button.classList.contains('cooling')};
   window.__jqa.last=visible;
   window.__jqa.frames.push({...visible,time:s.latest.time,rendered:d.actors.map(a=>({id:a.id,alive:a.alive,posture:a.posture})),heat:d.blastHeat||null,trace:d.blastTrace||[],fortressHit:d.fortressHit||null,shield:!!d.actors.find(a=>a.id===s.ownId)?.fortressLatch,armed:me.fortressArmed,used:me.fortressUsed,jKey:document.getElementById('burstKeyText')?.textContent,renderer:d.renderer,text:s.combatText});
   const frame=window.__jqa.frames.at(-1),stage=document.getElementById('stage');for(const [name,on] of [['latch',frame.shield],['break',!!frame.fortressHit]]){const key=s.room.round+'-'+name;if(on&&stage?.toDataURL&&!window.__jqa.shots[key])window.__jqa.shots[key]=stage.toDataURL('image/png');}
   return ret;
  };
 });
 await tap('#dynamicOverlayBtn');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='playing');
 const code=(await read()).room.code;let firstLoad;report.transitions=[];
 const settings=()=>p.evaluate(()=>({camera:document.getElementById('cameraMode').value,graphics:document.getElementById('graphicsQuality').value,text:document.getElementById('combatText').checked,blade:document.getElementById('bladeSelect').value}));
 const originalSettings=await settings();
 for(const [index,kind] of ['behemoth','phoenix','phoenix'].entries()){
  const meta=await read(),round=meta.room.round,own=meta.ownId;assert.equal(meta.room.code,code);
  const startSent=sent.length;let decision=null,prev=null;const samples=[];
  // Only painted centres and apparent rotor diameter (not world coordinates,
  // timers, velocities, hidden skill range or server state) enter the decision.
  for(let i=0;i<280&&!wire.some(x=>x.t==='result'&&x.round===round);i++){
   const f=await p.evaluate(()=>window.__jqa.last);
   if(f?.round===round&&f.diameter>0&&f.alive){
    // Screen-space proxy for a coarse visual impression, not precision timing.
    // Round to half a visible rotor width; compare consecutive visible samples.
    const d=f.diameter,bin=(a,b)=>Math.round(Math.hypot(a.x-b.x,a.y-b.y)/d*2)/2;
    const gap=bin(f.A,f.B),previousGap=prev?bin(prev.A,prev.B):null;
    const botApproach=prev?bin(prev.A,prev.B)-bin(prev.A,f.B):0;
    const approaching=prev&&gap<=3&&previousGap-gap>=.5&&botApproach>=.5;
    samples.push({visibleTime:f.time,gap,previousGap,botApproach,approaching:!!approaching,ready:!f.disabled});
    if(!decision&&approaching&&!f.disabled){
     // Record authority timestamp only AFTER deciding, not to trigger input.
     decision={...f,gap,previousGap,botApproach,authorityAt:wire.filter(x=>x.t==='tick'&&x.round===round).at(-1)?.time??null};
     await p.keyboard.press('j');
    }
    prev=f;
   }else prev=null;
   await sleep(250);
  }
  const result=wire.find(x=>x.t==='result'&&x.round===round);assert(result,'round settles');
  await wait(()=>document.getElementById('centerOverlay').classList.contains('match-results')&&!document.getElementById('centerOverlay').classList.contains('hidden'));
  const ticks=wire.filter(x=>x.t==='tick'&&x.round===round),events=wire.filter(x=>x.t==='event'&&x.round===round),load=ticks[0]?.fighters.map(f=>({id:f.id,top:f.top,build:f.build,launch:f.launch}));
  if(!firstLoad)firstLoad=load;
  assert.equal(load[0].top,kind);assert.deepEqual(load[0].build,firstLoad[0].build);assert.deepEqual(load[0].launch,firstLoad[0].launch);assert.deepEqual(load[1],firstLoad[1],'same AI and setup');
  const fresh=ticks[0],me=fresh.fighters.find(f=>f.id===own);assert.equal(fresh.time,0);assert.equal(me.cool,0);assert(!me.fortressArmed&&!me.fortressUsed);assert(Object.values(fresh.shortScore.points).every(v=>v===0));assert.equal(fresh.shortScore.awards.length,0);
  assert.equal(meta.room.arena,'colosseum');assert.equal(meta.room.chaos,false);assert.deepEqual(await settings(),{...originalSettings,blade:kind});
  const skill=events.find(e=>e.kind==='skill'&&e.id===own),inputs=sent.slice(startSent).filter(x=>x.t==='input'),view=await p.evaluate(round=>({frames:window.__jqa.frames.filter(x=>x.round===round),sounds:window.__jqa.sounds.filter(x=>x.d?.round===round)}),round);
  const shots=await p.evaluate(r=>Object.entries(window.__jqa.shots).filter(([k])=>k.startsWith(r+'-')),round);for(const [key,shot] of shots)await fs.writeFile(out+'/'+key+'.png',Buffer.from(shot.split(',')[1],'base64'));const row={kind,round,code,own,load,decision,samples,inputs,skill,events,ticks,view,result};report.rounds.push(row);
  console.log('RC1137_ROOM '+JSON.stringify({kind,round,load,decision,inputs,skill,outcome:result.shortScore?.outcome||result.results,heatFrames:view.frames.filter(x=>x.heat).length,ordinaryHits:events.filter(e=>e.kind==='hit').length}));
  const labels=await p.evaluate(()=>({same:document.getElementById('dynamicOverlayBtn').innerText,swap:document.getElementById('shortSwapBtn')?.innerText||''}));
  assert(labels.same.includes(kind==='behemoth'?'鋼鐵巨獸':'緋焰鳳凰')&&labels.swap.includes(kind==='behemoth'?'緋焰鳳凰':'鋼鐵巨獸'));
  assert(labels.same.includes(kind==='behemoth'?'下一次有效碰撞':'推開近身對手')&&labels.swap.includes(kind==='behemoth'?'推開近身對手':'下一次有效碰撞'));
  row.labels=labels;
  if(index===0){
   // Keep one actual loss/draw switch as the acceptance gate. No reroll.
   const o=result.shortScore.outcome;report.switchedAfterNonWin=o.draw||o.winnerId!==own;
   const checkLayout=async tag=>{await p.locator('#centerOverlay').scrollIntoViewIfNeeded();const layout=await p.evaluate(()=>{const a=document.getElementById('dynamicOverlayBtn'),b=document.getElementById('shortSwapBtn'),o=document.getElementById('centerOverlay'),stage=document.getElementById('stage'),r=e=>{const v=e.getBoundingClientRect();return {left:v.left,right:v.right,top:v.top,bottom:v.bottom,width:v.width,height:v.height};};return {a:r(a),b:r(b),o:r(o),stage:r(stage),viewport:[innerWidth,innerHeight],overlap:!(r(a).right<=r(b).left||r(b).right<=r(a).left||r(a).bottom<=r(b).top||r(b).bottom<=r(a).top)};});assert(!layout.overlap&&layout.a.width>100&&layout.b.width>100&&layout.a.height>=44&&layout.b.height>=44);for(const z of [layout.a,layout.b])assert(z.left>=-1&&z.right<=layout.viewport[0]+1&&z.left>=layout.o.left-1&&z.right<=layout.o.right+1);assert(layout.o.bottom<=layout.stage.top+1||layout.o.top>=layout.stage.bottom-1,'result strip must not cover stage');await p.screenshot({path:out+'/'+tag+'.png'});return layout;};
   report.desktop=await checkLayout('desktop-result');
   await p.setViewportSize({width:390,height:844});report.narrow=await checkLayout('narrow-result');
   await p.setViewportSize({width:1280,height:800});
   // Real server rejection via an invalid requested top; original result stays.
   const before=await read();await p.evaluate(()=>window.__rejectNext=true);await tap('#shortSwapBtn');
   await wait(()=>document.getElementById('shortRematchError')?.textContent.includes('只允許'));
   assert.deepEqual((await read()).room,before.room);assert(await p.locator('#shortSwapBtn').isEnabled());assert(await p.locator('#dynamicOverlayBtn').isEnabled());report.rejection={msg:await p.locator('#shortRematchError').innerText(),round,code};
   await p.screenshot({path:out+'/rejected-result.png'});
   await p.evaluate(()=>window.__duplicateNext=true);
   await p.evaluate(()=>{const b=document.getElementById('shortSwapBtn');b.click();b.click();});
  }else if(index===1){
   // Replay the old request while the next result is visible; it cannot start.
   const before=await read();await p.evaluate(()=>window.__rematchSocket.send(JSON.stringify(window.__rematchPacket)));await sleep(200);assert.deepEqual((await read()).room,before.room);report.staleRejected=true;
   await p.evaluate(()=>window.__duplicateNext=true);await p.evaluate(()=>{const b=document.getElementById('dynamicOverlayBtn');b.click();b.click();});
  }
  if(index<2){await wait(r=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.round>r&&window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='playing',round);const next=await read();assert.equal(next.room.round,round+1);assert.equal(next.room.code,code);report.transitions.push({from:round,to:next.room.round,code,top:next.room.players.find(f=>f.id===own).top});}
 }
 const checks=report.rounds.map(r=>({kind:r.kind,round:r.round,code:r.code,load:r.load,outcome:r.result.shortScore.outcome,inputs:r.inputs,skill:r.skill,initial:r.ticks[0]?.fighters.map(f=>({id:f.id,top:f.top,cool:f.cool,armed:f.fortressArmed,used:f.fortressUsed})),latchFrames:r.view.frames.filter(f=>f.shield).length,blastFrames:r.view.frames.filter(f=>f.heat).length,labels:r.labels,textOff:r.view.frames.every(f=>!f.text)}));
 report.checks=checks;
 assert(report.rounds.length===3&&report.defaultOff&&report.errors.length===0&&report.transitions.length===2);
 assert(checks.every(x=>x.textOff&&x.inputs.filter(i=>i.burst).length===1&&!x.inputs.some(i=>i.counter||i.charge)&&x.skill));
 assert(checks[0].skill.msg.includes('絕對要塞')&&checks[0].latchFrames>0&&!checks[0].skill.blastHeat);
 assert(checks.slice(1).every(x=>x.skill.msg.includes('赤焰爆裂')&&x.skill.blastHeat&&x.blastFrames>0&&!x.latchFrames));
 const privateStarts=wire.filter(e=>e.t==='event'&&e.kind==='start');assert.deepEqual(privateStarts.map(x=>x.round),report.rounds.map(x=>x.round));
 assert.equal(wire.filter(e=>e.t==='joined').length,1);assert.equal(sent.filter(e=>e.t==='create').length,1);
 report.duplicatePackets=sent.filter(e=>e.t==='short_again').map(e=>({round:e.round,top:e.top,requestId:e.requestId}));
 // Public/non-short negative smoke using a real second browser seat.
 // No extra private gameplay round; peer leaves after ordinary server start.
 await p.locator('#btnAgain').click();await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='lobby');
 await p.locator('#shortScoreMode').setChecked(false);await wait(()=>!window.SPINBREAK_3D_BRIDGE.getMeta().room?.shortMode);
 await p.selectOption('#botCount','0');
 const guest=await browser.newContext({viewport:{width:900,height:700}});const g=await guest.newPage();await g.goto(url);
 await g.waitForFunction(()=>window.SPINBREAK_BOOT?.state.catalog==='ready'&&!document.getElementById('btnCreate').disabled);
 await g.locator('#roomInput').fill(code);await g.locator('#btnJoin').click();
 await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.players.length===2);
 await p.locator('#btnStart').click();await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='playing');
 await g.waitForFunction(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='playing');
 await g.locator('#btnLeave').click();await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='results');
 await wait(()=>document.getElementById('centerOverlay').classList.contains('match-results')&&!document.getElementById('centerOverlay').classList.contains('hidden'));
 const publicResult=await read(),publicButtons=await p.evaluate(()=>({swap:!!document.getElementById('shortSwapBtn'),quick:document.getElementById('centerOverlay').classList.contains('short-rematch'),label:document.getElementById('dynamicOverlayBtn')?.innerText}));
 assert(!publicButtons.swap&&!publicButtons.quick);
 await p.evaluate(({code,round})=>window.__rematchSocket.send(JSON.stringify({t:'short_again',code,round,requestId:'public-denied',top:'behemoth'})),{code,round:publicResult.room.round});
 await sleep(200);assert.deepEqual((await read()).room,publicResult.room);
 report.public={...publicButtons,denied:wire.some(x=>x.t==='short_again_rejected'&&x.requestId==='public-denied'),round:publicResult.room.round};assert(report.public.denied);await guest.close();
 console.log('RC1137_NORMAL '+JSON.stringify({checks,transitions:report.transitions,rejection:report.rejection,staleRejected:report.staleRejected,duplicatePackets:report.duplicatePackets,switchedAfterNonWin:report.switchedAfterNonWin,desktop:report.desktop,narrow:report.narrow,public:report.public,errors:report.errors}));
 assert(report.switchedAfterNonWin,'first ordinary round was not a loss/draw: preserve all evidence; do not reroll');
 console.log('RC1137_NORMAL_COMPLETE');
 const v=p.video();await ctx.close();ctx=null;if(v)await v.saveAs(out+'/uncut.webm');
}finally{await fs.writeFile(out+'/results.json',JSON.stringify(report,null,2));await ctx?.close();await browser?.close();server.kill();}
