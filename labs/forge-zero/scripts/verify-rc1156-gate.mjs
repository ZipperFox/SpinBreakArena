import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import vm from 'node:vm';
const require=createRequire(import.meta.url),GATE=require('../../../short-forge-gate.cjs'),PHYSICS=require('../../../physics3d.js'),SHORT=require('../../../short-score.cjs'),{TOPS,PARTS,validBuild,validLaunch}=require('../../../server.js');
const out='captures-nextgen/rc1161',url='http://127.0.0.1:31996',sleep=ms=>new Promise(r=>setTimeout(r,ms));
await fs.mkdir(out,{recursive:true});
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31996',HOST:'127.0.0.1'},stdio:'inherit'});
let browser,ctx;const report={rule:'Three ordinary launches, same room and opponent. Central, side, then a route selected from observed earlier contact. No scripted opponent, seed, reroll, or human-fun claim.',rounds:[]};
try{
 let healthy=false;for(let i=0;i<120;i++){try{healthy=(await(await fetch(url+'/health')).json()).version==='11.0-rc1.138';if(healthy)break;}catch{}await sleep(100);}assert(healthy);
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 ctx=await browser.newContext({viewport:{width:1348,height:936},recordVideo:{dir:out,size:{width:1348,height:936}}});
 const p=await ctx.newPage(),wire=[],errors=[];p.on('pageerror',e=>errors.push(e.message));
 p.on('websocket',ws=>ws.on('framereceived',f=>{try{wire.push(JSON.parse(String(f.payload)));}catch{}}));
 const wait=(f,a,t=30000)=>p.waitForFunction(f,a,{timeout:t,polling:50}),tap=id=>p.locator(id).click({timeout:20000}),read=()=>p.evaluate(()=>window.SPINBREAK_3D_BRIDGE.getMeta());
 await p.goto(url);await wait(()=>window.SPINBREAK_BOOT?.state.catalog==='ready'&&!document.getElementById('btnCreate').disabled);
 await wait(()=>window.SPIN3D_READY===true&&window.SPINBREAK_CADENCE_CONTROL?.config?.quality!==undefined,null,90000);
 await tap('#overlayPlay');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.code);
 await p.selectOption('#botCount','1');await p.selectOption('#chaosSelect','off');await p.selectOption('#arenaSelect','colosseum');await p.selectOption('#cameraMode','arena');
 await p.locator('.settings-fold summary').click();await p.locator('#graphicsQuality').selectOption({label:'流暢'});await p.locator('#combatText').uncheck();await p.locator('.settings-fold summary').click();
 await p.locator('.workshop-fold summary').click();await p.selectOption('#bladeSelect','phoenix');await p.selectOption('#ratchetSelect','wide7');await p.selectOption('#bitSelect','taper');await p.selectOption('#coreSelect','alloy');await p.locator('.workshop-fold summary').click();
 await p.locator('#duelExchange').setChecked(false);await p.locator('#launchObserve').setChecked(false);await p.locator('#shortScoreMode').check();await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.shortMode);
 assert.equal(await p.locator('#shortOpponent').inputValue(),'pursuit');assert(!await p.locator('#centerTrial').isVisible());
 assert(!await p.locator('#forgeGateTrial').isChecked());
 assert(!await p.locator('#threeTrial').isChecked());await p.locator('#threeTrial').check();await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.threeTrial);
 await tap('#duelOpeningChoices button[data-route="central"]');await wait(()=>{const m=window.SPINBREAK_3D_BRIDGE.getMeta(),p=m.room.players.find(x=>x.id===m.ownId);return p.launch.power===100&&p.launch.angle===35&&p.launch.lane===0;});
 const init=await read(),code=init.room.code,own=init.ownId;let route='central',load=null;
 await tap('#dynamicOverlayBtn');
 for(let i=0;i<3;i++){
  await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='playing');const live=await read(),round=live.room.round;assert.equal(live.room.code,code);assert.equal(live.room.threeShots.number,i+1);assert.equal(live.room.threeShots.route,route);assert.equal(live.room.threeShots.shots.length,i);
  await wait(r=>window.SPINBREAK_3D_BRIDGE.getMeta().latest?.round===r,round);const first=wire.find(e=>e.t==='tick'&&e.round===round),players=first.fighters.map(f=>({id:f.id,top:f.top,build:f.build,...(f.id==='bot0'?{launch:f.launch}:{})}));if(load)assert.deepEqual(players,load);else load=players;
  const actor=first.fighters.find(f=>f.id===own);assert.equal(actor.launch.angle,route==='central'?35:-30);assert.equal(actor.launch.lane,route==='central'?0:1);assert(first.shortScore.awards.length===0&&!first.forgeGate);
  await p.screenshot({path:out+'/launch-'+(i+1)+'.png'});
  // No precise timed attack. Preserve inertia, one same coarse input in each.
  await p.keyboard.down('ArrowRight');await sleep(550);await p.keyboard.up('ArrowRight');
  await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='results',null,20000);
  await wait(()=>!document.getElementById('centerOverlay').classList.contains('hidden')&&document.getElementById('centerOverlay').classList.contains('short-rematch')&&document.getElementById('shortSwapBtn'),null,12000);
  const m=await read(),series=m.room.threeShots,events=wire.filter(e=>e.t==='event'&&e.round===round),frames=wire.filter(e=>e.t==='tick'&&e.round===round),hits=events.filter(e=>e.kind==='hit'&&[e.id,e.otherId].includes(own)&&[e.id,e.otherId].includes('bot0')),qualified=hits.filter(e=>e.contact?.approach>=1.5&&e.contact?.alignment>=.5&&e.force>=38),ownRail=events.filter(e=>e.id===own&&['rail','return','rail_exit'].includes(e.kind)),receipt=series.shots.at(-1),outcome=m.room.shortScore.outcome;
  assert.equal(series.shots.length,i+1);assert.equal(series.complete,i===2);assert.equal(receipt.winnerId,outcome.winnerId);assert(receipt.at<=8.034);assert.equal(receipt.route,route);
  if(outcome.reason==='point')assert(m.room.shortScore.awards.length>=1);
  const buttons=await p.evaluate(()=>{const a=document.getElementById('dynamicOverlayBtn'),b=document.getElementById('shortSwapBtn'),rect=e=>{const r=e.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height};};return {a:{text:a.textContent,disabled:a.disabled,rect:rect(a)},b:{text:b.textContent,disabled:b.disabled,rect:rect(b)},stage:rect(document.getElementById('stage')),overlay:rect(document.getElementById('centerOverlay')),viewport:[innerWidth,innerHeight],textOff:!document.getElementById('combatText').checked};});
  assert(buttons.textOff&&!buttons.a.disabled&&!buttons.b.disabled);for(const b of [buttons.a,buttons.b])assert(b.rect.top>=-1&&b.rect.bottom<=buttons.viewport[1]+1&&b.rect.left>=-1&&b.rect.right<=buttons.viewport[0]+1);
  const row={route,round,spawn:{x:actor.x,y:actor.y,vx:actor.vx,vy:actor.vy},firstHit:qualified[0]?.at??null,hits:qualified.map(h=>({at:h.at,seq:h.seq,x:h.x,y:h.y,approach:h.contact.approach,alignment:h.contact.alignment})),rail:ownRail.map(e=>({kind:e.kind,at:e.at})),outcome,points:m.room.shortScore.points,receipt,series,buttons,frames,events};report.rounds.push(row);
  console.log('RC1161_SHOT '+JSON.stringify({route,round,spawn:row.spawn,firstHit:row.firstHit,hits:row.hits,rail:row.rail,outcome,points:row.points,receipt,series,buttons}));
  await p.screenshot({path:out+'/result-'+(i+1)+'.png'});
  if(i===2)break;
  const next=i===0?'side':(report.rounds[0].firstHit!==null&&(row.firstHit===null||report.rounds[0].firstHit<row.firstHit)?'central':'side');
  const button=next===route?'#dynamicOverlayBtn':'#shortSwapBtn';console.log('RC1161_CHOICE '+JSON.stringify({after:i+1,next,basis:i===0?'compare other route':'earlier qualifying contact if available; not human preference'}));
  await tap(button);await wait(r=>{const m=window.SPINBREAK_3D_BRIDGE.getMeta();return m.room?.status==='playing'&&m.room.round===r+1;},round);route=next;
 }
 const [a,b,c]=report.rounds;const actualRouteDifference=Math.hypot(a.spawn.x-b.spawn.x,a.spawn.y-b.spawn.y)>40;
 const gate={threeShots:report.rounds.length===3&&c.series.complete,actualRouteDifference,bothContact:a.firstHit!==null&&b.firstHit!==null,distinctEncounter:a.firstHit!==null&&b.firstHit!==null&&(Math.abs(a.firstHit-b.firstHit)>.8||b.rail.some(e=>e.kind==='rail_exit')&&!a.rail.some(e=>e.kind==='rail_exit')),thirdContact:c.firstHit!==null,oneClick:true};
 report.gate=gate;report.errors=errors;console.log('RC1161_GATE '+JSON.stringify(gate));assert.deepEqual(errors.filter(e=>!/WebGL|Error creating WebGL context/i.test(e)),[]);assert(gate.threeShots);if(!Object.values(gate).every(Boolean))console.log('RC1161_STOP no convincing alternative contact choices; no reroll or deploy');else console.log('RC1161_CANDIDATE distinct ordinary routes and three-shot flow only; no human acceptance or deployment');
}finally{await fs.writeFile(out+'/results.json',JSON.stringify(report,null,2));await ctx?.close();await browser?.close();server.kill();}
