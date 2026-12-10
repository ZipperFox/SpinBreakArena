import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import vm from 'node:vm';
const require=createRequire(import.meta.url),GATE=require('../../../short-forge-gate.cjs'),PHYSICS=require('../../../physics3d.js'),SHORT=require('../../../short-score.cjs'),{TOPS,PARTS,validBuild,validLaunch,ko,finish,publicRoom}=require('../../../server.js');
const out='captures-nextgen/rc1169',url='http://127.0.0.1:31996',sleep=ms=>new Promise(r=>setTimeout(r,ms));
await fs.mkdir(out,{recursive:true});
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31996',HOST:'127.0.0.1'},stdio:'inherit'});
let browser,ctx;const report={rule:'Two ordinary same-room rounds: leave or J after rendered heavy rebound. No reroll.',rounds:[]};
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
 assert(!await p.locator('#reboundTrial').isChecked());await p.locator('#reboundTrial').check();await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.reboundTrial);
 const initial=await read(),code=initial.room.code,own=initial.ownId;let roster=null;
 await p.evaluate(()=>{window.__returnPaint=[];function sample(){const d=window.SPINBREAK_SPIN_DIAGNOSTICS,q=window.SPINBREAK_CUES?.diagnostic?.();if(d?.renderer==='2d'&&(d.actors?.some(a=>a.reboundReadyMark)||q?.renderedEvents?.length))window.__returnPaint.push({round:d.round,time:d.time,ready:!!d.actors?.some(a=>a.reboundReadyMark),events:q?.renderedEvents||[]});requestAnimationFrame(sample);}requestAnimationFrame(sample);});
 for(const choose of [false,true]){
  await tap('#dynamicOverlayBtn');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='playing');const start=await read(),round=start.room.round;assert.equal(start.room.code,code);assert(start.room.reboundTrial);
  await wait(r=>window.SPINBREAK_3D_BRIDGE.getMeta().latest?.round===r,round);
  const first=wire.find(e=>e.t==='tick'&&e.round===round),load=first.fighters.map(f=>({id:f.id,top:f.top,build:f.build,launch:f.launch}));if(roster)assert.deepEqual(load,roster);else roster=load;
  await p.keyboard.down('ArrowRight');await sleep(550);await p.keyboard.up('ArrowRight');
  let press=null;const events=()=>wire.filter(e=>e.t==='event'&&e.round===round);
  if(choose)for(let i=0;i<300;i++){const m=await read(),a=m.latest?.fighters?.find(f=>f.id===own);if(m.room.status!=='playing'||!a?.alive)break;
   const seen=await p.evaluate(r=>{const d=window.SPINBREAK_SPIN_DIAGNOSTICS;return d?.round===r&&d.actors?.some(a=>a.reboundReadyMark)?d.time:null;},round);
   if(a.reboundReady&&seen!==null&&events().some(e=>e.kind==='hit'&&e.impactTier==='heavy'&&[e.id,e.otherId].includes(own))){press={at:m.latest.time,paintTime:seen,choice:a.reboundChoice};await p.keyboard.press('j');break;}await sleep(65);
  }
  await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='results',null,30000);await wait(()=>!document.getElementById('centerOverlay').classList.contains('hidden'),null,12000);
  const end=await read(),ev=events(),frames=wire.filter(e=>e.t==='tick'&&e.round===round),paint=await p.evaluate(r=>window.__returnPaint.filter(x=>x.round===r),round),heavy=ev.filter(e=>e.kind==='hit'&&e.impactTier==='heavy'&&[e.id,e.otherId].includes(own)),returns=ev.filter(e=>e.kind==='rebound_return'&&e.id===own),hits=ev.filter(e=>e.kind==='hit'&&e.returnHit?.owner===own),firstHeavy=heavy[0],shot=returns[0],later=shot?ev.filter(e=>e.kind==='hit'&&[e.id,e.otherId].includes(own)&&e.at>shot.at):[],rendered=hits.filter(e=>paint.some(x=>x.events.some(m=>m.seq===e.seq&&m.returnHit&&m.sparks>0)));
  const states=frames.map(f=>({time:f.time,me:f.fighters.find(p=>p.id===own)})).filter(x=>x.me?.reboundChoice),available=states.filter(x=>x.me.reboundReady).map(x=>x.time),reason=!firstHeavy?'no natural heavy':!available.length?'no separated near-fighting rebound window':!choose?'left unspent':!press?'no rendered ready cue before expiry':!shot?'J not accepted':!later.length?'no second physical contact':!hits.length?'second contact did not qualify':'second physical hit confirmed';
  assert(returns.length<=1&&hits.length<=1);if(!choose)assert(!returns.length&&!hits.length);if(shot){const x=shot.reboundReturn;assert(firstHeavy&&Math.abs(firstHeavy.at-x.firstAt)<.0002&&shot.at-firstHeavy.at<=1.0001&&x.spinBefore-x.spinAfter>=7.999&&Math.abs(x.axialAfter)<Math.abs(x.axialBefore));}if(hits.length){assert(shot&&hits[0].at>shot.at&&hits[0].at-shot.at<=.8001);assert(!hits[0].scoreAward||hits[0].scoreAward.chargeSeq);}
  const summary={choose,code,round,roster:load,press,firstHeavy,available,readyPaint:paint.some(x=>x.ready),returns,secondContacts:later,hits,rendered:rendered.map(e=>e.seq),reason,points:end.room.shortScore.points,outcome:end.room.shortScore.outcome};report.rounds.push({...summary,frames,events:ev,paint});console.log('RC1169_ROUND '+JSON.stringify(summary));await p.screenshot({path:out+'/result-'+round+'.png'});
 }
 const [leave,attack]=report.rounds;const gate={naturalHeavyBoth:!!leave.firstHeavy&&!!attack.firstHeavy,leaveChoice:leave.available.length>0&&leave.readyPaint&&!leave.returns.length,attackChoice:!!attack.press&&attack.returns.length===1,secondContact:attack.hits.length===1,painted:attack.rendered.length===1};
 report.gate=gate;report.errors=errors;console.log('RC1169_GATE '+JSON.stringify(gate));assert.deepEqual(errors.filter(e=>!/WebGL|Error creating WebGL context/i.test(e)),[]);console.log(Object.values(gate).every(Boolean)?'RC1169_CANDIDATE technical comparison; human repeatability unverified':'RC1169_STOP natural post-contact choice not demonstrated; no reroll or deploy');
}finally{await fs.writeFile(out+'/results.json',JSON.stringify(report,null,2));await ctx?.close();await browser?.close();server.kill();}
