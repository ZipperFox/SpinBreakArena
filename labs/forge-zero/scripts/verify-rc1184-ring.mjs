import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
const out='captures-nextgen/rc1184',url='http://127.0.0.1:31996',sleep=ms=>new Promise(r=>setTimeout(r,ms));await fs.mkdir(out,{recursive:true});
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31996',HOST:'127.0.0.1'},stdio:'inherit'});let browser,ctx;
const report={note:'one ordinary solo duel, first natural close opportunity, no rerolls; fixed case is not fun/readability proof',errors:[],events:[],inputs:[]};
try{
 let healthy=false;for(let i=0;i<120;i++){try{healthy=(await(await fetch(url+'/health')).json()).version==='11.0-rc1.138';if(healthy)break;}catch{}await sleep(100);}assert(healthy);
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--disable-webgl']});
 ctx=await browser.newContext({viewport:{width:1280,height:800},recordVideo:{dir:out,size:{width:1280,height:800}}});
 const p=await ctx.newPage();p.on('pageerror',e=>report.errors.push(e.message));
 await p.addInitScript(()=>{window.__ringEvents=[];window.__ringTicks=[];window.__ringPaint=[];const WS=window.WebSocket;window.WebSocket=class extends WS{constructor(...args){super(...args);this.addEventListener('message',e=>{try{const m=JSON.parse(e.data);if(m.t==='event')window.__ringEvents.push(m);if(m.t==='tick')window.__ringTicks.push(m);}catch{}});}};const raf=window.requestAnimationFrame.bind(window);window.requestAnimationFrame=fn=>raf(t=>{fn(t);const d=window.SPINBREAK_SPIN_DIAGNOSTICS;if(d?.ringDamage?.some(x=>x.count))window.__ringPaint.push({time:d.time,ringDamage:d.ringDamage,ringPieces:d.ringPieces});});});
 const wait=(f,a,t=30000)=>p.waitForFunction(f,a,{timeout:t,polling:50}),tap=s=>p.locator(s).click({timeout:20000});
 await p.goto(url);await wait(()=>window.SPINBREAK_BOOT?.state.catalog==='ready'&&!document.getElementById('btnCreate').disabled);await wait(()=>!window.SPIN3D_READY&&window.SPINBREAK_BOOT?.state.renderer==='failed',null,90000);
 report.startupErrors=[...report.errors];assert(report.errors.every(e=>e==='Error creating WebGL context.'));
 await tap('#overlayPlay');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.code);
 await p.selectOption('#botCount','1');await p.selectOption('#chaosSelect','off');await p.selectOption('#arenaSelect','colosseum');
 await p.locator('.settings-fold summary').click();await p.locator('#graphicsQuality').selectOption({label:'流暢'});await p.locator('#combatText').uncheck();assert(!await p.locator('#ringBreakTrial').isChecked());await p.locator('#ringBreakTrial').check();await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.ringBreakTrial===true);await p.locator('.settings-fold summary').click();
 // Existing central preset, not a new launch or scripted foe.
 await tap('#duelOpeningChoices button[data-route="central"]');
 await wait(()=>{const l=window.SPINBREAK_3D_BRIDGE.getMeta().room?.players?.[0]?.launch;return l?.power===100&&l.angle===35&&l.lane===0;});
 const initial=await p.evaluate(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room);assert.equal(initial.bots,1);assert.equal(initial.chaos,false);assert(!initial.shortMode);assert(initial.ringBreakTrial);report.room=initial.code;report.player=initial.players[0];
 await tap('#dynamicOverlayBtn');
 await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().latest?.fighters?.length===2);
 report.roster=await p.evaluate(()=>window.SPINBREAK_3D_BRIDGE.getMeta().latest.fighters.map(f=>({id:f.id,top:f.top,build:f.build,launch:f.launch})));
 const opportunity=async(min)=>p.evaluate(min=>new Promise(resolve=>{const begin=performance.now();function poll(){const m=window.SPINBREAK_3D_BRIDGE.getMeta(),s=m.latest,me=s?.fighters.find(f=>f.id===m.ownId),q=s?.fighters.find(f=>f.id!==m.ownId);
  if(m.room?.status==='results'||!me?.alive||!q?.alive||s?.time>min+15||performance.now()-begin>18000)return resolve(null);
  if(s.time>=min&&me.chargeAvailable&&!me.rail&&!q.charging&&!q.countering){const distance=Math.hypot(me.x-q.x,me.y-q.y)/40;if(distance>=1.6&&distance<=3.8)return resolve({time:s.time,me:me.id,other:q.id,distance,positions:[[me.x,me.y],[q.x,q.y]]});}requestAnimationFrame(poll);}poll();}),min);
 const a=await opportunity(.20);if(a){report.inputs.push(a);await p.keyboard.press('Space');await sleep(850);await p.screenshot({path:out+'/after-first.png'});}
 const first=await p.evaluate(()=>window.__ringEvents.find(e=>e.ringBreak?.count===1));
 if(first&&first.ringBreak.owner==='P1'){const b=await opportunity(first.at+4);if(b){report.inputs.push(b);await p.keyboard.press('Space');await sleep(850);await p.screenshot({path:out+'/after-second.png'});}}
 await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='results',null,105000);
 const data=await p.evaluate(()=>({events:window.__ringEvents,ticks:window.__ringTicks.filter(t=>t.fighters.some(f=>f.ringBreak)),paint:window.__ringPaint,result:window.SPINBREAK_3D_BRIDGE.getMeta().room.results}));Object.assign(report,data);
 report.gate={oneRound:true,ownFirst:report.events.some(e=>e.ringBreak?.owner==='P1'&&e.ringBreak.count===1),visibleGap:report.paint.some(p=>p.ringDamage.some(d=>d.count===1)),unexpectedErrors:report.errors.slice(report.startupErrors.length)};
 console.log('RC1184_NORMAL '+JSON.stringify({room:report.room,player:report.player,roster:report.roster,inputs:report.inputs,charges:report.events.filter(e=>e.kind==='charge'),hits:report.events.filter(e=>e.ringBreak),painted:report.paint.length,result:report.result,gate:report.gate,errors:report.errors}));assert(!report.gate.unexpectedErrors.length);
}finally{await fs.writeFile(out+'/normal.json',JSON.stringify(report,null,2));await ctx?.close();await browser?.close();server.kill();}
