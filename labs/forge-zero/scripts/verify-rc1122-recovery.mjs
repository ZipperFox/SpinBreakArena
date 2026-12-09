import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {chromium} from 'playwright';
const out='captures-nextgen/rc1122',url='http://127.0.0.1:31993',sleep=ms=>new Promise(r=>setTimeout(r,ms));
await fs.mkdir(out,{recursive:true});
// Fixed RNG, one normal room. No test-only UI or changes to opponents/physics.
await fs.writeFile('rc1122-browser-seed.cjs',"let n=122;Math.random=()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296);");
const server=spawn(process.execPath,['--require','./rc1122-browser-seed.cjs','server.js'],{env:{...process.env,PORT:'31993',HOST:'127.0.0.1'},stdio:'inherit'});
let browser,ctx;
const report={frames:[],wire:[],sent:[],errors:[],action:null,charge:null};
try{
 let ok=false;for(let i=0;i<100;i++){try{ok=(await(await fetch(url+'/health')).json()).version==='11.0-rc1.122';if(ok)break;}catch{}await sleep(100);}assert(ok);
 browser=await chromium.launch({headless:true,args:['--disable-webgl']});
 ctx=await browser.newContext({viewport:{width:1280,height:800},recordVideo:{dir:out,size:{width:1280,height:800}}});await ctx.addInitScript(()=>{localStorage.setItem('spinbreak-graphics-quality','low');localStorage.setItem('spinbreak-portrait-hint-v2','1');localStorage.setItem('spinbreak-combat-text','0');});
 const p=await ctx.newPage();
 p.on('pageerror',e=>{if(!/WebGL|Error creating WebGL context/i.test(e.message))report.errors.push(e.message);});
 p.on('websocket',ws=>{ws.on('framesent',f=>{try{report.sent.push(JSON.parse(String(f.payload)));}catch{}});ws.on('framereceived',f=>{try{report.wire.push(JSON.parse(String(f.payload)));}catch{}});});
 const wait=(f,a,t=20000)=>p.waitForFunction(f,a,{timeout:t,polling:30}),tap=id=>p.locator(id).click({timeout:15000});
 await p.goto(url);await wait(()=>window.SPINBREAK_BOOT?.state.catalog==='ready'&&!document.getElementById('btnCreate').disabled);await tap('#overlayPlay');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.code);
 await p.selectOption('#botCount','1');await p.selectOption('#chaosSelect','off');await p.selectOption('#arenaSelect','colosseum');await p.selectOption('#cameraMode','arena');
 await p.locator('#duelExchange').setChecked(false);await p.locator('#launchObserve').setChecked(false);await p.locator('#shortScoreMode').check();await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.shortMode);
 await wait(()=>!!window.SPINBREAK_FORGE_AUDIO);
 await p.evaluate(()=>{const a=window.SPINBREAK_FORGE_AUDIO,play=a.play.bind(a);window.__recoverySound=[];a.play=(kind,d)=>{const ok=play(kind,d);if(kind==='stance_lock')window.__recoverySound.push({kind,d,ok});return ok;};});
 await p.locator('.settings-fold summary').click();await tap('#btnSound');await wait(()=>window.SPINBREAK_FORGE_AUDIO.diagnostics.context==='running'&&window.SPINBREAK_FORGE_AUDIO.diagnostics.decoded>0);await p.locator('.settings-fold summary').click();await tap('#dynamicOverlayBtn');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='playing');
 const ownId=await p.evaluate(()=>window.SPINBREAK_3D_BRIDGE.getMeta().ownId);
 const sample=()=>p.evaluate(()=>{const m=window.SPINBREAK_3D_BRIDGE.getMeta(),me=m.latest?.fighters.find(f=>f.id===m.ownId),d=window.SPINBREAK_SPIN_DIAGNOSTICS,actor=d?.actors.find(f=>f.id===m.ownId);return {time:m.latest?.time,renderTime:d?.time,renderer:d?.renderer,me,actor,button:document.getElementById('touchGuard').textContent,disabled:document.getElementById('touchGuard').disabled,k:document.getElementById('touchCounter').textContent};});
 let claspShot=false,afterShot=false,firstHit=null;
 for(let i=0;i<1100;i++){
  const f=await sample();if(f.me&&f.actor){report.frames.push({time:f.time,renderTime:f.renderTime,axis:f.actor.axis,flat:f.actor.visibleFlat,clasp:f.actor.recoveryClasp,state:f.actor.recovery?.state||null,authority:f.me.chargeAvailable,disabled:f.disabled,k:f.k,button:f.button});
   firstHit??=report.wire.find(e=>e.t==='event'&&e.kind==='hit'&&(e.id===ownId||e.otherId===ownId));
   if(!report.action&&firstHit&&f.me.stanceAvailable&&f.actor.axis?.[1]<Math.cos(20*Math.PI/180)&&f.me.alive){report.action={time:f.time,renderTime:f.renderTime,axis:f.actor.axis,hitAt:firstHit.at};await p.keyboard.press('k');}
   if(report.action&&f.actor.recoveryClasp&&!claspShot){claspShot=true;}
   if(report.action&&f.actor.recovery?.state==='recovered'&&f.actor.axis?.[1]>=Math.cos(12*Math.PI/180)&&f.me.chargeAvailable&&!f.disabled&&!report.charge&&Math.hypot(f.me.vx,f.me.vy)>=14){report.charge={time:f.time,renderTime:f.renderTime,axis:f.actor.axis,button:f.button};await p.keyboard.press('Space');}
   if(report.charge&&report.wire.some(e=>e.t==='charge_ack'&&e.accepted)){afterShot=true;await p.screenshot({path:out+'/after-space.png'});break;}
  }
  if(report.wire.some(e=>e.t==='result'))break;
  await sleep(25);
 }
 report.sound=await p.evaluate(()=>window.__recoverySound||[]);
 const ack=report.wire.find(e=>e.t==='stance_ack'&&e.accepted),charge=report.wire.find(e=>e.t==='charge_ack'&&e.accepted),active=report.frames.filter(f=>f.clasp&&f.state==='active'),recovered=report.frames.filter(f=>f.state==='recovered'&&f.axis?.[1]>=Math.cos(12*Math.PI/180)&&!f.disabled&&f.authority);
 report.summary={ack,charge,activeFrames:active.length,recoveredFrames:recovered.length,action:report.action,chargeAction:report.charge,sound:report.sound,errors:report.errors};
 console.log('RC1122_VISUAL '+JSON.stringify(report.summary));
 assert.equal(report.errors.length,0);assert(ack&&charge&&claspShot&&afterShot&&active.length>0&&recovered.length>0,'one normal-room actual drawn recovery and next Space required');assert(report.sound.filter(x=>x.ok).length===1,'one accepted metal click');
 console.log('RC1122_VISUAL_PASS');
}finally{await fs.writeFile(out+'/browser.json',JSON.stringify(report,null,2));await ctx?.close();await browser?.close();server.kill();await fs.unlink('rc1122-browser-seed.cjs').catch(()=>{});}
