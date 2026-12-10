import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import vm from 'node:vm';
const require=createRequire(import.meta.url),GATE=require('../../../short-forge-gate.cjs'),PHYSICS=require('../../../physics3d.js'),SHORT=require('../../../short-score.cjs'),{TOPS,PARTS,validBuild,validLaunch,ko,finish,publicRoom}=require('../../../server.js');
const out='captures-nextgen/rc1174',url='http://127.0.0.1:31996',sleep=ms=>new Promise(r=>setTimeout(r,ms));
await fs.mkdir(out,{recursive:true});
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31996',HOST:'127.0.0.1'},stdio:'inherit'});
let browser,ctx;const report={rule:'Two ordinary four-way rounds, select near or away from existing action only after natural own out. No fixed spawn, injection or reroll.',rounds:[]};
try{
 let healthy=false;for(let i=0;i<120;i++){try{healthy=(await(await fetch(url+'/health')).json()).version==='11.0-rc1.138';if(healthy)break;}catch{}await sleep(100);}assert(healthy);
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--disable-webgl']});
 ctx=await browser.newContext({viewport:{width:1348,height:936},recordVideo:{dir:out,size:{width:1348,height:936}}});
 const p=await ctx.newPage(),wire=[],sent=[],errors=[];p.on('pageerror',e=>errors.push(e.message));
 p.on('websocket',ws=>{ws.on('framereceived',f=>{try{wire.push(JSON.parse(String(f.payload)));}catch{}});ws.on('framesent',f=>{try{sent.push(JSON.parse(String(f.payload)));}catch{}});});
 const wait=(f,a,t=30000)=>p.waitForFunction(f,a,{timeout:t,polling:50}),tap=id=>p.locator(id).click({timeout:20000}),read=()=>p.evaluate(()=>window.SPINBREAK_3D_BRIDGE.getMeta());
 await p.goto(url);await wait(()=>window.SPINBREAK_BOOT?.state.catalog==='ready'&&!document.getElementById('btnCreate').disabled);
 await wait(()=>!window.SPIN3D_READY&&window.SPINBREAK_BOOT?.state.renderer==='failed',null,90000);
 await tap('#overlayPlay');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.code);
 await p.selectOption('#botCount','3');await p.selectOption('#chaosSelect','off');await p.selectOption('#arenaSelect','colosseum');
 await p.locator('.settings-fold summary').click();await p.locator('#graphicsQuality').selectOption({label:'流暢'});await p.locator('#combatText').uncheck();await p.locator('.settings-fold summary').click();
 await p.locator('.workshop-fold summary').click();await p.selectOption('#bladeSelect','phoenix');await p.selectOption('#ratchetSelect','wide7');await p.selectOption('#bitSelect','taper');await p.selectOption('#coreSelect','alloy');await p.locator('.workshop-fold summary').click();
 const initial=await read(),code=initial.room.code,own=initial.ownId;assert.equal(initial.room.bots,3);assert(!initial.room.shortMode);assert.equal(initial.room.chaos,false);assert(!await p.locator('#quadTrial').isChecked());assert(!await p.locator('#reserveTrial').isChecked());
 await p.locator('.settings-fold summary').click();await p.locator('#reserveTrial').check();await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.reserveTrial);await p.locator('.settings-fold summary').click();
 await p.evaluate(()=>{window.__reservePaint=[];window.__reserveImages={};function sample(){const d=window.SPINBREAK_SPIN_DIAGNOSTICS;if(d?.renderer==='2d'&&d.reservePaint){const q=d.reservePaint;window.__reservePaint.push({round:d.round,time:d.time,...q});const key=d.round+':'+(q.lamps.some(l=>l.enabled)?'choose':q.lamps.some(l=>l.selected)?'selected':q.exits.length?'exit':q.phase==='launched'?'launched':null);if(!key.endsWith(':null')&&!window.__reserveImages[key]){const a=document.getElementById('stage'),b=document.getElementById('combatCues'),c=document.createElement('canvas');c.width=a.width;c.height=a.height;const g=c.getContext('2d');g.drawImage(a,0,0);g.drawImage(b,0,0,c.width,c.height);window.__reserveImages[key]={time:d.time,mark:q,image:c.toDataURL('image/png')};}}requestAnimationFrame(sample);}requestAnimationFrame(sample);});
 for(const mode of ['near','away']){
  await tap('#dynamicOverlayBtn');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='playing');const start=await read(),round=start.room.round;assert.equal(start.room.code,code);assert(start.room.reserveTrial);
  await wait(r=>{const d=window.SPINBREAK_SPIN_DIAGNOSTICS;return d?.renderer==='2d'&&d.round===r&&d.actors?.length===4&&d.time>=0;},round);
  const first=wire.find(e=>e.t==='tick'&&e.round===round),roster=first.fighters.map(a=>({id:a.id,top:a.top,build:a.build,launch:a.launch}));
  let choice=null,normalPress=null,afterPress=null;
  for(let i=0;i<1500;i++){const m=await p.evaluate(()=>{const b=window.SPINBREAK_3D_BRIDGE,meta=b.getMeta(),v=b.getState();return {room:meta.room,ownId:meta.ownId,latest:meta.latest,visual:v.latest,draw:window.SPINBREAK_SPIN_DIAGNOSTICS};});const a=m.latest?.fighters?.find(f=>f.id===own),s=a?.reserve;
   if(m.room.status!=='playing')break;
   if(s?.phase==='waiting'&&s.side===null&&!choice&&m.draw?.round===round&&m.draw.reservePaint?.lamps.filter(l=>l.enabled).length===2){
    const bots=m.visual.fighters.filter(f=>f.id!==own&&f.alive),dist=side=>bots.length?Math.min(...bots.map(f=>Math.hypot(f.x-side*216,f.y)/40)):99,east=dist(1),west=dist(-1),side=mode==='near'?(east<west?1:-1):(east>=west?1:-1);
    choice={at:m.visual.time,rawTime:m.latest.time,side,east,west,opponents:bots.map(f=>({id:f.id,x:f.x,y:f.y}))};await p.keyboard.press(side===1?'ArrowRight':'ArrowLeft');
   }else if(a?.alive&&a.chargeAvailable===true&&!a.rail&&!a.actionBlocked){
    const d=Math.min(...m.latest.fighters.filter(f=>f.id!==own&&f.alive).map(f=>Math.hypot(f.x-a.x,f.y-a.y)/40));
    if(d>=1.4&&d<=3.6&&s?.phase==='launched'&&!afterPress){afterPress={time:m.latest.time,distance:d};await p.keyboard.press('Space');}
    else if(d>=1.4&&d<=3.6&&!s&&!normalPress){normalPress={time:m.latest.time,distance:d};await p.keyboard.press('Space');}
   }await sleep(65);
  }
  await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='results',null,110000);await wait(()=>!document.getElementById('centerOverlay').classList.contains('hidden'),null,15000);
  const end=await read(),ev=wire.filter(e=>e.t==='event'&&e.round===round),frames=wire.filter(e=>e.t==='tick'&&e.round===round),waits=ev.filter(e=>e.kind==='reserve_wait'),choices=ev.filter(e=>e.kind==='reserve_choice'),launches=ev.filter(e=>e.kind==='reserve_launch'),acks=wire.filter(e=>e.t==='reserve_ack'&&e.round===round),kos=ev.filter(e=>e.kind==='ko'),returns=ev.filter(e=>e.kind==='rail_exit'),ownWait=waits.find(e=>e.id===own),ownLaunch=launches.find(e=>e.id===own),ownChoice=choices.find(e=>e.id===own),ownReturn=ownLaunch&&returns.find(e=>e.id===own&&e.at>=ownLaunch.at&&e.side===ownLaunch.reserve.side),ready=ownReturn&&frames.find(f=>f.time>=ownReturn.at&&f.fighters.some(a=>a.id===own&&a.alive&&!a.rail&&!a.actionBlocked&&a.chargeAvailable)),chargeAcks=wire.filter(e=>e.t==='charge_ack'&&e.round===round),afterAck=afterPress&&chargeAcks.find(a=>a.accepted&&a.at>=afterPress.time),paint=await p.evaluate(r=>window.__reservePaint.filter(f=>f.round===r),round);
  for(const id of roster.map(f=>f.id)){const w=waits.filter(e=>e.id===id),c=choices.filter(e=>e.id===id),l=launches.filter(e=>e.id===id),k=kos.filter(e=>e.id===id);assert(w.length<=1&&c.length<=1&&l.length<=1);if(w.length){assert(k[0]?.reason==='擊出場外'&&k[0].reservePending===true&&k[0].at===w[0].at);}if(l.length){assert(w.length===1&&c.length===1&&l[0].at>=c[0].at&&l[0].reserve.side===c[0].reserve.side&&Math.sign(l[0].x)===l[0].reserve.side);assert(l[0].reserve.spin===w[0].reserve.spin);}}
  if(ownChoice?.reserve.source==='player')assert(acks.some(a=>a.accepted&&a.requestId===ownChoice.reserve.requestId&&a.side===ownChoice.reserve.side));
  const pictures=await p.evaluate(r=>Object.entries(window.__reserveImages).filter(([k])=>k.startsWith(r+':')),round);for(const [k,v] of pictures)await fs.writeFile(out+'/'+mode+'-'+k.split(':')[1]+'.png',Buffer.from(v.image.split(',')[1],'base64'));
  const summary={mode,code,round,roster,normalPress,choice,acks,waits,choices,launches,kos,ownReturn:ownReturn||null,ready:ready?{time:ready.time,actor:ready.fighters.find(f=>f.id===own)}:null,afterPress,afterAck:afterAck||null,choicePaint:paint.some(f=>f.lamps.filter(l=>l.enabled).length===2),exitPaint:paint.filter(f=>f.exits.some(e=>e.id===own)).length,results:end.room.results,reason:!ownWait?'no natural own ring-out':!choice?'no visible choice before default':!ownLaunch?'not relaunched':!ownReturn?'no confirmed rail return':!ready?'no controllable snapshot':'returned to controllable arena'};
  report.rounds.push({...summary,frames,events:ev,paint});console.log('RC1174_ROUND '+JSON.stringify(summary));await p.screenshot({path:out+'/result-'+mode+'.png'});
  if(mode==='near'){await tap('#dynamicOverlayBtn');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='lobby');assert.equal((await read()).room.code,code);}
 }
 const [a,b]=report.rounds,manual=x=>x.choices.find(c=>c.id===own&&c.reserve.source==='player'),gate={twoRounds:report.rounds.length===2,ownNaturalBoth:!!a.waits.find(e=>e.id===own)&&!!b.waits.find(e=>e.id===own),choiceBoth:!!manual(a)&&!!manual(b)&&a.choicePaint&&b.choicePaint,distinctSides:!!manual(a)&&!!manual(b)&&manual(a).reserve.side!==manual(b).reserve.side,returnedBoth:!!a.ownReturn&&!!b.ownReturn&&!!a.ready&&!!b.ready};report.gate=gate;report.errors=errors;console.log('RC1174_GATE '+JSON.stringify(gate));assert.deepEqual(errors.filter(e=>!/WebGL|Error creating WebGL context/i.test(e)),[]);console.log(Object.values(gate).every(Boolean)?'RC1174_CAPTURE review normal speed video, human decision unverified':'RC1174_STOP natural reserve choice not demonstrated; no reroll or deploy');
}finally{await fs.writeFile(out+'/results.json',JSON.stringify(report,null,2));await ctx?.close();await browser?.close();server.kill();}
