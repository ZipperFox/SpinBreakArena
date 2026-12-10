import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),GATE=require('../../../short-forge-gate.cjs'),PHYSICS=require('../../../physics3d.js'),SHORT=require('../../../short-score.cjs'),{TOPS,PARTS,validBuild,validLaunch}=require('../../../server.js');
const out='captures-nextgen/rc1156',url='http://127.0.0.1:31996',sleep=ms=>new Promise(r=>setTimeout(r,ms));
await fs.mkdir(out,{recursive:true});
await PHYSICS.init();
function fixed(side,open){
 const members=[{id:'P1',name:'P',top:'phoenix',build:validBuild({ratchet:'wide7',bit:'taper',core:'alloy'}),launch:validLaunch({power:85,angle:0,lane:0}),bot:false},{id:'bot0',name:'A',top:'golem',build:validBuild({ratchet:'wide7',bit:'taper',core:'alloy'}),launch:validLaunch({power:78,angle:-16,lane:-1}),bot:true}];
 const r={arena:'colosseum',status:'playing',age:0,round:1,chaos:false,shortMode:true,forgeGateTrial:true,shortOpponent:'pursuit',players:[members[0]],bots:1},events=[];
 const engine=PHYSICS.makeEngine(TOPS,PARTS,{event:(r,kind,msg,id,amount,extra={})=>events.push({kind,id,at:r.age,...extra}),ko:(r,p,reason,obs={})=>{p.alive=false;p.body.setEnabled(false);events.push({kind:'ko',id:p.id,reason,...obs});},finish:r=>{r.status='results';}});
 try{
  r.fighters=engine.create(r,members);r.shortScore=SHORT.create(members.map(m=>m.id));const [p,b]=r.fighters;
  const initial=engine.snapshot(r).forgeGate;assert(initial.colliders>0&&initial.phase==='closed');
  const place=(p,x,z,v)=>{p.body.setTranslation({x,y:.39,z},true);p.body.setRotation({x:0,y:0,z:0,w:1},true);p.body.setLinvel({x:v,y:0,z:0},true);};
  place(p,side*4.4,0,side*11);place(b,0,3.8,0);b.aiTimer=999;if(b.arcadeOpening)b.arcadeOpening.ended=true;
  r.age=open?10:8;let max=0;
  for(let i=0;i<27&&p.alive;i++){engine.tick(r,1/30);max=Math.max(max,Math.abs(p.body.translation().x));}
  const last=engine.snapshot(r).forgeGate,exit=events.find(e=>e.forgeGateExit);
  if(open){assert.equal(last.phase,'open');assert.equal(last.colliders,0);assert(exit&&exit.forgeGateExit.side===(side>0?'east':'west'));assert(Math.abs(exit.forgeGateExit.x)>=GATE.EXIT_X*40);}
  else{assert.equal(last.phase,'warning');assert(last.colliders===initial.colliders);assert(!exit&&p.alive&&max<6.1);}
  r.age=0;r.status='playing';r.round++;r.fighters=engine.create(r,members);const reset=engine.snapshot(r).forgeGate;assert(reset.phase==='closed'&&reset.colliders===initial.colliders&&!reset.exit);
  return {side,open,max,initial:initial.colliders,final:last.colliders,exit:exit?.forgeGateExit||null,reset:reset.phase};
 }finally{engine.free(r);}
}
const fixedCases=[fixed(-1,false),fixed(1,false),fixed(-1,true),fixed(1,true)];console.log('RC1156_FIXED '+JSON.stringify(fixedCases));

const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31996',HOST:'127.0.0.1'},stdio:'inherit'});
let browser,ctx;const report={rule:'Four natural same-room rounds: baseline twice, gates twice; matched coarse inputs. Fixed engine fixtures are not natural evidence.',rounds:[],fixed:fixedCases};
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
 const initial=await read(),code=initial.room.code,own=initial.ownId;
 for(const spec of [{on:false,dir:'ArrowRight'},{on:false,dir:'ArrowLeft'},{on:true,dir:'ArrowRight'},{on:true,dir:'ArrowLeft'}]){
  await p.locator('#forgeGateTrial').setChecked(spec.on);await wait(on=>!!window.SPINBREAK_3D_BRIDGE.getMeta().room?.forgeGateTrial===on,spec.on);
  await tap('#dynamicOverlayBtn');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='playing');
  const meta=await read(),round=meta.room.round;await wait(round=>window.SPINBREAK_3D_BRIDGE.getMeta().latest?.round===round,round);
  assert.equal(meta.room.code,code);assert.equal((await read()).latest.fighters.length,2);
  await p.keyboard.down(spec.dir);await sleep(550);await p.keyboard.up(spec.dir);
  for(const target of [8.5,11]){await wait(t=>{const m=window.SPINBREAK_3D_BRIDGE.getMeta();return m.room?.status==='results'||m.latest?.time>=t;},target,25000);if((await read()).room.status==='playing'){await p.keyboard.down(spec.dir);await sleep(650);await p.keyboard.press('Space');await p.keyboard.up(spec.dir);}}
  await p.screenshot({path:out+'/early-'+round+'.png'});
  await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='results',null,30000);
  await wait(()=>!document.getElementById('centerOverlay').classList.contains('hidden')&&document.querySelectorAll('#centerOverlay .result-row').length===2,null,10000);
  const end=await read(),frames=wire.filter(e=>e.t==='tick'&&e.round===round),events=wire.filter(e=>e.t==='event'&&e.round===round),row={...spec,round,code,time:end.latest?.time,results:end.room.results,frames,events};
  report.rounds.push(row);assert.equal(row.results.length,2);assert(row.time<=20.1);
  const states=frames.filter(f=>f.forgeGate).map(f=>({time:f.time,phase:f.forgeGate.phase,colliders:f.forgeGate.colliders})),gateEvents=events.filter(e=>e.kind.startsWith('forge_gate_')),exits=events.filter(e=>e.forgeGateExit);row.states=states;row.gateEvents=gateEvents;row.exits=exits;
  if(!spec.on){assert.equal(states.length,0);assert.equal(gateEvents.length,0);assert.equal(exits.length,0);}
  else{assert(states[0]?.phase==='closed'&&states[0].colliders>0);assert(frames.every(f=>f.forgeGate&&!f.centerControl));const opened=states.find(s=>s.phase==='open');if(opened){assert(opened.time>=10-.001&&opened.colliders===0);assert(states.some(s=>s.phase==='warning'&&s.colliders>0));}assert(states.every(s=>s.phase==='open'?s.colliders===0:s.colliders===states[0].colliders));for(const e of exits){assert(opened&&e.at>=opened.time-.034&&Math.abs(e.x)>=GATE.EXIT_X*40&&Math.abs(e.forgeGateExit.crossZ)<=GATE.HALF*40);}}
  const initial=frames[0].fighters.map(f=>({id:f.id,top:f.top,build:f.build,launch:f.launch}));row.load=initial;if(report.rounds.length>1)assert.deepEqual(initial,report.rounds[0].load);
  const opened=states.find(s=>s.phase==='open');console.log('RC1156_ROUND '+JSON.stringify({on:spec.on,dir:spec.dir,round,time:row.time,results:row.results,opened:opened?.time,gateEvents,exits,load:initial}));
  await p.screenshot({path:out+'/result-'+round+'.png'});
  if(report.rounds.length<4){await tap('#btnAgain');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='lobby');}
 }
 const trials=report.rounds.filter(r=>r.on);const gate={fourRounds:report.rounds.length===4,openInNatural:trials.some(r=>r.states.some(s=>s.phase==='open')),fixedPhysical:fixedCases.length===4};
 report.gate=gate;report.errors=errors;console.log('RC1156_GATE '+JSON.stringify(gate));
 assert.deepEqual(errors.filter(e=>!/WebGL|Error creating WebGL context/i.test(e)),[]);
 assert(Object.values(gate).every(Boolean),'Natural playable gate phase not demonstrated; do not deploy or reroll');console.log('RC1156_TECH_PASS fixed and natural flow only, not human preference or turnaround');
}finally{await fs.writeFile(out+'/results.json',JSON.stringify(report,null,2));await ctx?.close();await browser?.close();server.kill();}
