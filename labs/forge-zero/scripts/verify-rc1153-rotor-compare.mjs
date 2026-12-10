import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
const out='captures-nextgen/rc1153',url='http://127.0.0.1:31996',sleep=ms=>new Promise(r=>setTimeout(r,ms));
await fs.mkdir(out,{recursive:true});
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31996',HOST:'127.0.0.1'},stdio:'inherit'});
let browser,ctx;const report={rule:'Exact RC1.150 game tree, QA-only. One normal private 2D pure A pursuit room, Phoenix→Behemoth→Phoenix via original result swap. Same ordinary right hold and release, no skill/charge/counter, no seed/retry. Real-time recording; no victory criterion.',rounds:[]};
try{
 let healthy=false;for(let i=0;i<120;i++){try{healthy=(await(await fetch(url+'/health')).json()).version==='11.0-rc1.138';if(healthy)break;}catch{}await sleep(100);}assert(healthy);
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--disable-webgl']});
 ctx=await browser.newContext({viewport:{width:1348,height:936},recordVideo:{dir:out,size:{width:1348,height:936}}});
 const p=await ctx.newPage(),wire=[],sent=[],errors=[];p.on('pageerror',e=>{if(!/WebGL|Error creating WebGL context/i.test(e.message))errors.push(e.message);});
 p.on('websocket',ws=>{ws.on('framereceived',f=>{try{wire.push(JSON.parse(String(f.payload)));}catch{}});ws.on('framesent',f=>{try{sent.push(JSON.parse(String(f.payload)));}catch{}});});
 const wait=(f,a,t=30000)=>p.waitForFunction(f,a,{timeout:t,polling:50}),tap=id=>p.locator(id).click({timeout:20000}),read=()=>p.evaluate(()=>window.SPINBREAK_3D_BRIDGE.getMeta());
 await p.goto(url);await wait(()=>window.SPINBREAK_BOOT?.state.catalog==='ready'&&!document.getElementById('btnCreate').disabled);
 await tap('#overlayPlay');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.code);
 await p.selectOption('#botCount','1');await p.selectOption('#chaosSelect','off');await p.selectOption('#arenaSelect','colosseum');await p.selectOption('#cameraMode','arena');
 await p.locator('.settings-fold summary').click();await p.locator('#graphicsQuality').selectOption({label:'流暢'});await p.locator('#combatText').uncheck();await p.locator('.settings-fold summary').click();
 await p.locator('.workshop-fold summary').click();await p.selectOption('#bladeSelect','phoenix');await p.selectOption('#ratchetSelect','wide7');await p.selectOption('#bitSelect','taper');await p.selectOption('#coreSelect','alloy');await p.locator('.workshop-fold summary').click();
 await p.locator('#duelExchange').setChecked(false);await p.locator('#launchObserve').setChecked(false);await p.locator('#shortScoreMode').check();await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.shortMode);
 assert.equal(await p.locator('#shortOpponent').inputValue(),'pursuit');
 await p.evaluate(()=>{window.__paints=[];let prior=null;function observe(){const d=window.SPINBREAK_SPIN_DIAGNOSTICS,m=window.SPINBREAK_3D_BRIDGE.getMeta();if(m.room?.status==='playing'&&d?.renderer==='2d'&&d.round===m.room.round&&d.time!==prior){prior=d.time;window.__paints.push({round:d.round,time:d.time,wall:performance.now(),actors:d.actors});}requestAnimationFrame(observe);}requestAnimationFrame(observe);});
 await tap('#dynamicOverlayBtn');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='playing');
 const firstMeta=await read(),code=firstMeta.room.code,own=firstMeta.ownId;let firstLoad=null;
 for(const [index,top] of ['phoenix','behemoth','phoenix'].entries()){
  const m=await read(),round=m.room.round;await wait(round=>window.SPINBREAK_3D_BRIDGE.getMeta().latest?.round===round,round);
  const start=wire.find(e=>e.t==='tick'&&e.round===round),load=start.fighters.map(f=>({id:f.id,top:f.top,build:f.build,launch:f.launch}));
  if(!firstLoad)firstLoad=load;assert.equal(m.room.code,code);assert.equal(m.room.shortOpponent,'pursuit');assert.equal(load[0].top,top);assert.deepEqual(load[0].build,firstLoad[0].build);assert.deepEqual(load[0].launch,firstLoad[0].launch);assert.deepEqual(load[1],firstLoad[1]);assert(!m.room.centerTrial);
  // One broad input from the same spawn, followed by neutral movement.
  const inputAt=(await read()).latest.time;await p.keyboard.down('ArrowRight');await sleep(550);await p.keyboard.up('ArrowRight');
  await wait(round=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='results'&&window.SPINBREAK_3D_BRIDGE.getMeta().room?.round===round&&document.getElementById('centerOverlay').classList.contains('short-rematch')&&!document.getElementById('centerOverlay').classList.contains('hidden'),round,45000);
  const events=wire.filter(e=>e.t==='event'&&e.round===round),frames=wire.filter(e=>e.t==='tick'&&e.round===round),result=wire.find(e=>e.t==='result'&&e.round===round),paints=await p.evaluate(round=>window.__paints.filter(x=>x.round===round),round);
  const hits=events.filter(e=>e.kind==='hit'&&(e.id===own||e.otherId===own));
  const ordinary=hits.filter(e=>e.contact&&Array.isArray(e.chargedIds)&&e.chargedIds.length===0&&!e.counterBy&&!e.fortressHit&&!e.recoilStance&&!e.spinSmash);
  const contacts=ordinary.map(e=>{
   const c=e.contact,sign=e.id===own?-1:1,pre=e.id===own?c.before:c.otherBefore,post=e.id===own?c.after:c.otherAfter,botPre=e.id===own?c.otherBefore:c.before,n=[e.dx*sign,e.dz*sign];
   const dot=v=>v[0]*n[0]+v[1]*n[1];
   return {seq:e.seq,at:e.at,approach:c.approach,alignment:c.alignment,tangent:c.tangent,ownBefore:pre,ownAfter:post,botBefore:botPre,normal:n,retreat:dot(post),change:dot(post)-dot(pre),frontal:c.alignment>=.75&&c.approach>=1.5};
  });
  const row={top,round,code,inputAt,load,events,frames,paints,contacts,result};report.rounds.push(row);
  console.log('RC1153_ROUND '+JSON.stringify({top,round,code,inputAt,load,contacts:contacts.slice(0,12),hits:hits.length,paintCount:paints.length,result:result.results}));
  await p.screenshot({path:out+'/result-'+round+'.png'});
  if(index<2){await tap('#shortSwapBtn');await wait(r=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.round===r+1&&window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='playing',round);}
 }
 assert.equal(report.rounds.length,3);assert.equal(sent.filter(x=>x.t==='create').length,1);assert.equal(sent.filter(x=>x.t==='short_again').length,2);assert(!sent.some(x=>x.t==='input'&&(x.charge||x.burst||x.counter)));assert.deepEqual(errors,[]);
 const candidates=report.rounds.map(r=>r.contacts.find(c=>c.frontal));report.candidates=candidates;
 // Report evidence without declaring readability or manufacturing a pass.
 console.log('RC1153_COMPARE '+JSON.stringify(candidates));console.log('RC1153_FLOW_PASS only; no human readability claim');
}finally{report.errors=errorsSafe();await fs.writeFile(out+'/results.json',JSON.stringify(report,null,2));await ctx?.close();await browser?.close();server.kill();}
function errorsSafe(){return report.errors||[];}
