import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import vm from 'node:vm';
const require=createRequire(import.meta.url),GATE=require('../../../short-forge-gate.cjs'),PHYSICS=require('../../../physics3d.js'),SHORT=require('../../../short-score.cjs'),{TOPS,PARTS,validBuild,validLaunch,ko,finish,publicRoom}=require('../../../server.js');
const out='captures-nextgen/rc1164',url='http://127.0.0.1:31996',sleep=ms=>new Promise(r=>setTimeout(r,ms));
await fs.mkdir(out,{recursive:true});
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31996',HOST:'127.0.0.1'},stdio:'inherit'});
let browser,ctx;const report={rule:'Two same-room ordinary-speed rounds, same coarse-cut configuration. One initial charge and one post-contact hold/release comparison per round; no rerolls.',rounds:[]};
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
 assert(!await p.locator('#holdCutTrial').isChecked());
 const initial=await read(),code=initial.room.code,own=initial.ownId;let roster=null;
 await p.evaluate(()=>{window.__holdPaint=[];function sample(){const m=window.SPINBREAK_3D_BRIDGE.getMeta(),d=window.SPINBREAK_SPIN_DIAGNOSTICS,q=window.SPINBREAK_CUES?.diagnostic?.(),a=d?.actors?.find(x=>x.id===m.ownId);if(d?.renderer==='2d'&&(a?.holdCutLatch||q?.renderedEvents?.length))window.__holdPaint.push({round:d.round,time:d.time,latch:a?.holdCutLatch||null,held:m.heldCut,events:q?.renderedEvents||[]});requestAnimationFrame(sample);}requestAnimationFrame(sample);});
 for(const on of [false,true]){
  await p.locator('#holdCutTrial').setChecked(on);await wait(v=>!!window.SPINBREAK_3D_BRIDGE.getMeta().room?.holdCutTrial===v,on);
  await tap('#dynamicOverlayBtn');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='playing');const start=await read(),round=start.room.round;assert.equal(start.room.code,code);assert(start.room.coarseCutTrial);
  await wait(r=>window.SPINBREAK_3D_BRIDGE.getMeta().latest?.round===r,round);
  const first=wire.find(e=>e.t==='tick'&&e.round===round),load=first.fighters.map(f=>({id:f.id,top:f.top,build:f.build,launch:f.launch}));assert.equal(load.length,3);if(roster)assert.deepEqual(load,roster);else roster=load;
  const events=()=>wire.filter(e=>e.t==='event'&&e.round===round),charges=()=>events().filter(e=>e.kind==='charge'&&e.id===own),acks=()=>wire.filter(e=>e.t==='charge_ack'&&e.round===round),me=m=>m.latest?.fighters?.find(f=>f.id===own),hit=()=>events().find(e=>e.kind==='hit'&&[e.id,e.otherId].includes(own)&&e.contact?.approach>=1.5);
  await wait(()=>{const m=window.SPINBREAK_3D_BRIDGE.getMeta();return m.room.status==='results'||m.latest?.time>=.25;},null,5000);
  if((await read()).room.status==='playing'){await p.keyboard.down('ArrowLeft');await p.keyboard.press('Space');await p.keyboard.up('ArrowLeft');}
  let prepared=null,ready=null,released=null,after=null,firstContact=null,reason='no post-contact blocked opportunity';
  // One mid-round decision only. Require a real prior own contact and a
  // normal blocked state at >=2s; no injected poses or fixed opponent.
  for(let i=0;i<64;i++){const m=await read(),a=me(m),h=hit();if(m.room.status!=='playing'||!a?.alive)break;
   if(h&&m.latest.time>=2&&m.latest.time>h.at+.1&&a.chargeAvailable!==true&&['cooldown','rebound'].includes(a.chargeBlock)){
    firstContact=h;prepared={time:m.latest.time,block:a.chargeBlock,cd:a.chargeCd,count:charges().length,acks:acks().length};break;
   }await sleep(100);
  }
  if(prepared){
   await p.keyboard.down('ArrowLeft');await p.keyboard.down('Space');await sleep(180);await p.keyboard.up('ArrowLeft');await p.keyboard.down('ArrowRight');
   for(let i=0;i<100;i++){const m=await read(),a=me(m);if(m.room.status!=='playing'||!a?.alive){reason='ended or eliminated while held';break;}
    if(a.chargeAvailable===true&&!a.rail&&!a.actionBlocked&&(!on||m.heldCut==='ready')){ready={time:m.latest.time,count:charges().length,acks:acks().length,latch:m.heldCut,aim:m.chargeAim};reason='ready while held';break;}await sleep(70);}
   if(ready){await sleep(250);const m=await read(),a=me(m);released={time:m.latest?.time,count:charges().length,acks:acks().length,available:!!(m.room.status==='playing'&&a?.alive&&a.chargeAvailable===true&&!a.rail&&!a.actionBlocked),latch:m.heldCut,aim:m.chargeAim};}
   await p.keyboard.up('Space');await sleep(140);await p.keyboard.up('ArrowRight');const m=await read();after={time:m.latest?.time,count:charges().length,acks:acks().length,latch:m.heldCut};
  }
  await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='results',null,30000);await wait(()=>!document.getElementById('centerOverlay').classList.contains('hidden'),null,12000);
  const end=await read(),ev=events(),frames=wire.filter(e=>e.t==='tick'&&e.round===round),allCharges=charges(),allAcks=acks(),paint=await p.evaluate(r=>window.__holdPaint.filter(x=>x.round===r),round),shot=released?allCharges.slice(released.count)[0]:null;
  const contacts=shot?ev.filter(e=>e.kind==='hit'&&[e.id,e.otherId].includes(own)&&e.at>=shot.at&&e.at-shot.at<=.7501):[],cut=shot?.routeObservation?.coarseCut,confirmed=contacts.filter(e=>cut?.selected&&[e.id,e.otherId].includes(cut.selected)&&e.spinSmash?.owner===own&&e.spinSmash.requestId===cut.requestId&&e.chargedIds?.length===1&&e.chargedIds[0]===own&&!e.counterBy&&e.contact?.approach>=1.5&&e.contact?.rebound>0);
  const blockedPaint=!!prepared&&paint.some(x=>x.latch==='blocked'&&x.time>=prepared.time-.04&&(!ready||x.time<=ready.time)),readyPaint=!!ready&&paint.some(x=>x.latch==='ready'&&x.time>=ready.time-.15&&(!released||x.time<=released.time+.04));
  const noFireHeld=!!(prepared&&ready&&released&&prepared.count===ready.count&&ready.count===released.count&&prepared.acks===released.acks);
  const noReleaseShot=!shot,releaseAccepted=!!(shot&&released?.available&&shot.at>=released.time-.04&&shot.routeObservation?.aim===released.aim&&allAcks.some(a=>a.accepted&&a.requestId===shot.spinSmash?.requestId));
  if(!on)assert(!paint.some(x=>x.latch));if(on&&prepared&&released)assert(noFireHeld,'no automatic dispatch during hold');
  const row={on,round,code,roster:load,prepared,ready,released,after,firstContact,reason,noFireHeld,noReleaseShot,releaseAccepted,blockedPaint,readyPaint,shot,contacts,confirmed,allCharges,allAcks,results:end.room.results,frames,events:ev,paint};report.rounds.push(row);console.log('RC1164_ROUND '+JSON.stringify({on,round,code,prepared,ready,released,after,firstContact,reason,noFireHeld,noReleaseShot,releaseAccepted,blockedPaint,readyPaint,shot,contacts,confirmed,results:row.results}));await p.screenshot({path:out+'/result-'+round+'.png'});
  if(!on){await tap('#btnAgain');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='lobby');assert.equal((await read()).room.code,code);}
 }
 const [off,on]=report.rounds;const gate={twoRounds:report.rounds.length===2,offBlockedThenReady:!!off.prepared&&!!off.ready&&off.noFireHeld&&off.noReleaseShot,onBlockedThenReady:!!on.prepared&&!!on.ready&&on.noFireHeld,onRelease:on.releaseAccepted,actualLatch:on.blockedPaint&&on.readyPaint,cleared:!on.after?.latch};
 report.gate=gate;report.errors=errors;console.log('RC1164_GATE '+JSON.stringify(gate));assert.deepEqual(errors.filter(e=>!/WebGL|Error creating WebGL context/i.test(e)),[]);if(!Object.values(gate).every(Boolean))console.log('RC1164_STOP natural mid-round release not demonstrated; no reroll or deploy');else console.log('RC1164_CANDIDATE natural mid-round release; matched contact='+String(on.confirmed.length>0)+'; human readability unverified');
}finally{await fs.writeFile(out+'/results.json',JSON.stringify(report,null,2));await ctx?.close();await browser?.close();server.kill();}
