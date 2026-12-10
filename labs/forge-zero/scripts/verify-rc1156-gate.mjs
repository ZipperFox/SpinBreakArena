import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import vm from 'node:vm';
const require=createRequire(import.meta.url),GATE=require('../../../short-forge-gate.cjs'),PHYSICS=require('../../../physics3d.js'),SHORT=require('../../../short-score.cjs'),{TOPS,PARTS,validBuild,validLaunch,ko,finish,publicRoom}=require('../../../server.js');
const out='captures-nextgen/rc1163',url='http://127.0.0.1:31996',sleep=ms=>new Promise(r=>setTimeout(r,ms));
await fs.mkdir(out,{recursive:true});
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31996',HOST:'127.0.0.1'},stdio:'inherit'});
let browser,ctx;const report={rule:'Two same-room normal 2D rounds, one early left/right explicit charge each. No forced positions, extra attempts or rerolls.',rounds:[]};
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
 await p.selectOption('#shortOpponent','dual');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.shortOpponent==='dual');assert(!await p.locator('#centerTrial').isChecked());assert(!await p.locator('#coarseCutTrial').isChecked());await p.locator('#coarseCutTrial').check();await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.coarseCutTrial);
 const initial=await read(),code=initial.room.code,own=initial.ownId;let roster=null;
 await p.evaluate(()=>{window.__cutPaint=[];function sample(){const m=window.SPINBREAK_3D_BRIDGE.getMeta(),d=window.SPINBREAK_CUES?.diagnostic?.();if(d&&(d.driveStamp||d.renderedEvents?.length))window.__cutPaint.push({round:m.room?.round,time:m.latest?.time,stamp:d.driveStamp,events:d.renderedEvents});requestAnimationFrame(sample);}requestAnimationFrame(sample);});
 for(const dir of ['ArrowLeft','ArrowRight']){
  await tap('#dynamicOverlayBtn');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='playing');const start=await read(),round=start.room.round;assert.equal(start.room.code,code);assert(start.room.coarseCutTrial);
  await wait(r=>window.SPINBREAK_3D_BRIDGE.getMeta().latest?.round===r,round);
  const first=wire.find(e=>e.t==='tick'&&e.round===round),load=first.fighters.map(f=>({id:f.id,top:f.top,build:f.build,launch:f.launch}));assert.equal(load.length,3);if(roster)assert.deepEqual(load,roster);else roster=load;
  // Same early decision by coarse side, no diagnostic-derived targeting.
  await wait(()=>{const m=window.SPINBREAK_3D_BRIDGE.getMeta();return m.room.status==='results'||m.latest?.time>=.25;},null,5000);
  if((await read()).room.status==='playing'){await p.keyboard.down(dir);await p.keyboard.press('Space');await p.keyboard.up(dir);}
  await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='results',null,30000);
  await wait(()=>!document.getElementById('centerOverlay').classList.contains('hidden'),null,12000);
  const end=await read(),events=wire.filter(e=>e.t==='event'&&e.round===round),frames=wire.filter(e=>e.t==='tick'&&e.round===round),acks=wire.filter(e=>e.t==='charge_ack'&&e.round===round),charges=events.filter(e=>e.kind==='charge'&&e.id===own),charge=charges[0],cut=charge?.routeObservation?.coarseCut,paint=await p.evaluate(r=>window.__cutPaint.filter(x=>x.round===r),round);
  assert(charges.length<=1);if(cut){assert(Math.abs(cut.turnDeg)<=20.00001&&cut.actualDelta<=cut.originalDelta+1e-6&&cut.actualSpeed<=cut.originalSpeed+1e-6);if(cut.selected){assert.equal(cut.selected,cut.candidates[0].id);assert(cut.candidates[0].distance<=3.8&&Math.abs(cut.candidates[0].offset)<=Math.PI/4);}}
  const windowHits=charge?events.filter(e=>e.kind==='hit'&&[e.id,e.otherId].includes(own)&&e.at>=charge.at&&e.at-charge.at<=.7501):[];
  const confirmed=windowHits.filter(e=>cut?.selected&&[e.id,e.otherId].includes(cut.selected)&&e.spinSmash?.owner===own&&e.spinSmash.requestId===cut.requestId&&e.chargedIds?.length===1&&e.chargedIds[0]===own&&!e.counterBy&&e.contact?.approach>=1.5&&e.contact?.rebound>0);
  const drawn=confirmed.filter(e=>paint.some(p=>p.events?.some(m=>m.seq===e.seq&&m.ownPair&&m.sparks>0))),stamp=paint.find(p=>p.stamp?.seq===charge?.seq&&p.stamp?.mode==='coarse-cut');
  const row={dir,round,code,roster:load,acks,charge,cut,windowHits,confirmed,drawn:drawn.map(e=>e.seq),stamp,results:end.room.results,frames,events,paint};report.rounds.push(row);console.log('RC1163_ROUND '+JSON.stringify({dir,round,code,roster:load,acks,charge,cut,windowHits,confirmed,drawn:row.drawn,stamp,results:row.results}));await p.screenshot({path:out+'/result-'+round+'.png'});
  if(dir==='ArrowLeft'){await tap('#btnAgain');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='lobby');assert.equal((await read()).room.code,code);}
 }
 const [l,r]=report.rounds;const gate={twoRounds:report.rounds.length===2,bothAccepted:!!l.cut&&!!r.cut,differentSelected:!!l.cut?.selected&&!!r.cut?.selected&&l.cut.selected!==r.cut.selected,actualDrawnHit:report.rounds.some(x=>x.drawn.length>0),actualStamps:report.rounds.every(x=>!!x.stamp)};
 report.gate=gate;report.errors=errors;console.log('RC1163_GATE '+JSON.stringify(gate));assert.deepEqual(errors.filter(e=>!/WebGL|Error creating WebGL context/i.test(e)),[]);if(!Object.values(gate).every(Boolean))console.log('RC1163_STOP natural choice/readability not demonstrated; no reroll or deployment');else console.log('RC1163_CANDIDATE actual distinct selection and painted contact; human readability unverified');
}finally{await fs.writeFile(out+'/results.json',JSON.stringify(report,null,2));await ctx?.close();await browser?.close();server.kill();}
