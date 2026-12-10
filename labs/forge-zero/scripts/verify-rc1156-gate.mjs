import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import vm from 'node:vm';
const require=createRequire(import.meta.url),GATE=require('../../../short-forge-gate.cjs'),PHYSICS=require('../../../physics3d.js'),SHORT=require('../../../short-score.cjs'),{TOPS,PARTS,validBuild,validLaunch,ko,finish,publicRoom}=require('../../../server.js');
const out='captures-nextgen/rc1171',url='http://127.0.0.1:31996',sleep=ms=>new Promise(r=>setTimeout(r,ms));
await fs.mkdir(out,{recursive:true});
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31996',HOST:'127.0.0.1'},stdio:'inherit'});
let browser,ctx;const report={rule:'Four ordinary same-room 2D rounds: full idle, small idle, small central, small side. No rerolls.',rounds:[]};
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
 assert(!await p.locator('#readableTrial').isChecked());assert(!await p.locator('#survivalTrial').isChecked());
 await p.locator('.settings-fold summary').click();await p.locator('#readableTrial').check();await p.locator('.settings-fold summary').click();
 assert(!await p.locator('#smallArenaTrial').isChecked());
 const initial=await read(),code=initial.room.code,own=initial.ownId;let roster=null;
 for(const mode of ['full','small','central','side']){
  if(mode==='small'){await p.locator('#smallArenaTrial').check();await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.smallArenaTrial);}
  await tap('#dynamicOverlayBtn');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='playing');const start=await read(),round=start.room.round;assert.equal(start.room.code,code);assert.equal(!!start.room.smallArenaTrial,mode!=='full');
  await wait(r=>window.SPINBREAK_3D_BRIDGE.getMeta().latest?.round===r,round);
  const first=wire.find(e=>e.t==='tick'&&e.round===round),load=first.fighters.map(f=>({id:f.id,top:f.top,build:f.build,launch:f.launch,contactRadius:f.contactRadius,mass:f.mass}));if(roster)assert.deepEqual(load,roster);else roster=load;
  const g=first.geometry.smallArena;
  assert.equal(first.radius,mode==='full'?230:172.5);if(g){assert.equal(g.scale,.75);assert(Math.abs(g.exitZ-4.785)<1e-8);assert.equal(g.rails.length,44);assert(g.guards.every(p=>Math.abs(Math.hypot(p.x,p.z)-4.3125)<.001&&Math.abs(p.rad-.16875)<.0001));assert(g.rails.every(p=>Math.abs(Math.hypot(p.x,p.z)-5.13)<.001));}
  let input=null;
  if(mode==='central'||mode==='side'){const a=mode==='central'?'ArrowUp':'ArrowDown',b='ArrowRight';input={at:(await read()).latest.time,keys:[a,b,'Space'],holdMs:550};await p.keyboard.down(a);await p.keyboard.down(b);await p.keyboard.press('Space');await sleep(550);await p.keyboard.up(a);await p.keyboard.up(b);}
  await wait(r=>{const d=window.SPINBREAK_SPIN_DIAGNOSTICS;return d?.renderer==='2d'&&d.round===r&&d.actors?.length===2&&d.time>=.3;},round);
  await p.screenshot({path:out+'/arena-'+mode+'.png'});
  await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='results',null,30000);await wait(()=>!document.getElementById('centerOverlay').classList.contains('hidden'),null,12000);
  const end=await read(),ev=wire.filter(e=>e.t==='event'&&e.round===round),frames=wire.filter(e=>e.t==='tick'&&e.round===round),hits=ev.filter(e=>e.kind==='hit'&&[e.id,e.otherId].includes(own)),walls=ev.filter(e=>e.kind==='wall'),exits=ev.filter(e=>e.kind==='ko'),tracks=frames.map(f=>{const a=f.fighters.find(p=>p.id===own),b=f.fighters.find(p=>p.bot);return {time:f.time,distance:Math.hypot(a.x-b.x,a.y-b.y)/40,player:[a.x,a.y,a.vx,a.vy],opponent:[b.x,b.y,b.vx,b.vy],alive:a.alive&&b.alive,rail:a.rail||b.rail};});
  const genuine=hits.filter(e=>e.contact?.approach>=.6&&e.contact?.rebound>0),firstHit=genuine[0],separated=firstHit?tracks.find(t=>t.time>firstHit.at+.19&&t.alive&&t.distance>(load[0].contactRadius+load[1].contactRadius)/40+.2):null,second=separated?genuine.find(e=>e.at>separated.time+.12):null;
  const live=tracks.filter(x=>x.alive),intervals=genuine.map(e=>e.at),endAt=frames.at(-1)?.time??0,empty=Math.max(...[0,...intervals,endAt].slice(1).map((v,i)=>v-[0,...intervals,endAt][i])),summary={mode,code,round,input,roster:load,radius:first.radius,spawn:first.fighters.map(p=>({id:p.id,x:p.x,y:p.y,vx:p.vx,vy:p.vy})),firstHit:firstHit||null,separated:separated||null,second:second||null,longestNoEngagement:empty,firstWall:walls[0]||null,walls:walls.length,exits,railReturns:ev.filter(e=>e.kind==='rail_exit'),points:end.room.shortScore.points,outcome:end.room.shortScore.outcome,openingTrack:tracks.filter(t=>t.time<=2.5).filter((_,i)=>i%6===0)};
  report.rounds.push({...summary,frames,tracks,events:ev});console.log('RC1171_ROUND '+JSON.stringify(summary));await p.screenshot({path:out+'/result-'+mode+'.png'});
  if(mode==='full'){await tap('#btnAgain');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='lobby');assert.equal((await read()).room.code,code);}
 }
 const [full,small,central,side]=report.rounds,gate={fourRounds:report.rounds.length===4,earlierNatural:!!small.firstHit&&(!full.firstHit||small.firstHit.at<full.firstHit.at),reengage:!!small.second,routeContacts:!!central.firstHit&&!!side.firstHit,routeDifference:!!central.firstHit&&!!side.firstHit&&Math.abs(central.firstHit.at-side.firstHit.at)>=.5,notJustExit:!small.exits.some(e=>e.id===own&&e.reason==='擊出場外'&&!e.gateConfirmed)};
 report.gate=gate;report.errors=errors;console.log('RC1171_GATE '+JSON.stringify(gate));assert.deepEqual(errors.filter(e=>!/WebGL|Error creating WebGL context/i.test(e)),[]);console.log('RC1171_CAPTURE review normal-speed video; technical metrics not proof of readability or fun, no extra trials');
}finally{await fs.writeFile(out+'/results.json',JSON.stringify(report,null,2));await ctx?.close();await browser?.close();server.kill();}
