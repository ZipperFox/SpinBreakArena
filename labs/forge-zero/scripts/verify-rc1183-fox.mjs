import {chromium,devices} from 'playwright';
import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
const out='captures-nextgen/rc1183',url='http://127.0.0.1:31997',sleep=ms=>new Promise(r=>setTimeout(r,ms));await fs.mkdir(out,{recursive:true});
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31997',HOST:'127.0.0.1'},stdio:'inherit'});let browser,ctx;
const report={note:'two ordinary rounds, no resets/reposition/rerolls; automated input, not human readability or fun evidence',rounds:[],errors:[]};
try{
 let healthy=false;for(let i=0;i<120;i++){try{healthy=(await(await fetch(url+'/health')).json()).version==='11.0-rc1.138';if(healthy)break;}catch{}await sleep(100);}assert(healthy);
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--disable-webgl']});
 ctx=await browser.newContext({viewport:{width:1280,height:800},recordVideo:{dir:out,size:{width:1280,height:800}}});
 const p=await ctx.newPage();p.on('pageerror',e=>report.errors.push(e.message));
 await p.addInitScript(()=>{window.__foxEvents=[];window.__foxTicks=[];const WS=window.WebSocket;window.WebSocket=class extends WS{constructor(...args){super(...args);this.addEventListener('message',e=>{try{const m=JSON.parse(e.data);if(m.t==='event')window.__foxEvents.push(m);if(m.t==='tick')window.__foxTicks.push({round:m.round,time:m.time,fighters:m.fighters});}catch{}});}};});
 const wait=(f,a,t=30000)=>p.waitForFunction(f,a,{timeout:t,polling:50}),tap=s=>p.locator(s).click({timeout:20000});
 await p.goto(url);await wait(()=>window.SPINBREAK_BOOT?.state.catalog==='ready'&&!document.getElementById('btnCreate').disabled);await wait(()=>!window.SPIN3D_READY&&window.SPINBREAK_BOOT?.state.renderer==='failed',null,90000);
 if(!await p.locator('.roster-fold').evaluate(e=>e.open))await tap('.roster-fold summary');
 await tap('[data-top="fox"]');await tap('.roster-fold summary');await tap('#overlayPlay');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.code);
 await p.selectOption('#botCount','3');await p.selectOption('#chaosSelect','off');await p.selectOption('#arenaSelect','colosseum');await p.locator('.settings-fold summary').click();await p.locator('#graphicsQuality').selectOption({label:'流暢'});await p.locator('#combatText').uncheck();await p.locator('#castSteelTrial').check();assert(!await p.locator('#foxCutTrial').isChecked());await p.locator('.settings-fold summary').click();
 const initial=await p.evaluate(()=>window.SPINBREAK_3D_BRIDGE.getMeta());assert.equal(initial.room.players[0].top,'fox');assert.equal(initial.room.bots,3);assert.equal(initial.room.chaos,false);assert(!initial.room.shortMode);
 for(const [i,enabled] of [false,true].entries()){
  if(i){await tap('#dynamicOverlayBtn');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='lobby');await p.locator('.settings-fold summary').click();await p.locator('#foxCutTrial').check();await p.locator('.settings-fold summary').click();}
  await tap('#dynamicOverlayBtn');await wait(()=>window.SPINBREAK_SPIN_DIAGNOSTICS?.castSteel&&window.SPINBREAK_SPIN_DIAGNOSTICS?.actors?.length===4);
  const round=await p.evaluate(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room.round);
  const rec={round,enabled,rule:enabled?'first eligible close approach after 2.5s (non-opening), radius<=3.5m, distance 1.3-2.8m':'first eligible close approach after 0.25s, radius<=3.5m, distance 1.3-2.8m',roster:await p.evaluate(()=>window.SPINBREAK_3D_BRIDGE.getMeta().latest?.fighters.map(f=>({id:f.id,top:f.top,build:f.build,launch:f.launch}))),action:null};
  // A single predeclared opportunity per round, no retry after a cast.
  const opportunity=await p.evaluate(({enabled,round})=>new Promise(resolve=>{let start=performance.now();function poll(){const m=window.SPINBREAK_3D_BRIDGE.getMeta(),s=m.latest,me=s?.fighters.find(f=>f.id===m.ownId);
    if(m.room?.round!==round||m.room?.status==='results'||performance.now()-start>22000||s?.time>18||me&&!me.alive)return resolve(null);
    if(s?.time>=(enabled?2.5:.25)&&me?.alive&&!me.actionBlocked&&!me.rail&&!me.railPrep&&me.cool<=.08&&Math.hypot(me.x,me.y)<=140){const q=s.fighters.filter(f=>f.alive&&f.id!==me.id).sort((a,b)=>Math.hypot(a.x-me.x,a.y-me.y)-Math.hypot(b.x-me.x,b.y-me.y))[0];const distance=q?Math.hypot(q.x-me.x,q.y-me.y):Infinity;if(distance>=52&&distance<=112)return resolve({time:s.time,me,q,distance});}
    requestAnimationFrame(poll);
   }poll();}),{enabled,round});
  if(opportunity){
   rec.action=opportunity;await p.keyboard.press('j');await sleep(420);await p.screenshot({path:out+'/'+(enabled?'ON':'OFF')+'-after.png'});await sleep(450);
   const data=await p.evaluate(({round,time})=>({events:window.__foxEvents.filter(e=>e.round===round&&e.at>=time-.1&&e.at<=time+1.1),ticks:window.__foxTicks.filter(e=>e.round===round&&e.time>=time-.1&&e.time<=time+1.1)}),{round,time:opportunity.time});rec.events=data.events;rec.ticks=data.ticks;
   const cast=data.events.find(e=>e.kind==='skill'&&e.id===opportunity.me.id);rec.accepted=!!cast;rec.receipt=cast?.foxCut||null;const first=data.ticks.find(t=>t.time>=((cast?.at??opportunity.time)+.25)),owner=first?.fighters.find(f=>f.id===opportunity.me.id),q=first?.fighters.find(f=>f.id===opportunity.q.id);
   rec.after=owner&&q?{time:first.time,travel:Math.hypot(owner.x-opportunity.me.x,owner.y-opportunity.me.y)/40,distance:Math.hypot(owner.x-q.x,owner.y-q.y)/40}:null;
   rec.contactBeforeAfter=data.events.some(e=>e.kind==='hit'&&[e.id,e.otherId].includes(opportunity.me.id)&&e.at>=(cast?.at??opportunity.time)&&e.at<=((cast?.at??opportunity.time)+.25));
  }
  report.rounds.push(rec);await fs.writeFile(out+'/normal.json',JSON.stringify(report,null,2));
  await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='results',null,105000);await p.locator('#dynamicOverlayBtn').waitFor({state:'visible',timeout:10000});
 }
 report.gate={noErrors:report.errors.length===0,twoRounds:report.rounds.length===2,offNoReceipt:!report.rounds[0]?.receipt,onAccepted:!!report.rounds[1]?.receipt,midRound:report.rounds[1]?.action?.time>=2.5};
 console.log('RC1183_NORMAL '+JSON.stringify({room:initial.room.code,rounds:report.rounds.map(({ticks,events,...r})=>({...r,eventKinds:events?.map(e=>[e.kind,e.id,e.otherId,e.at])})),gate:report.gate}));
 // Natural opportunity / human readability are reported, not manufactured.
 assert(report.gate.noErrors&&report.gate.twoRounds&&report.gate.offNoReceipt);
}finally{await fs.writeFile(out+'/normal.json',JSON.stringify(report,null,2));await ctx?.close();await browser?.close();server.kill();}
