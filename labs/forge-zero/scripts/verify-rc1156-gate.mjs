import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import vm from 'node:vm';
const require=createRequire(import.meta.url),GATE=require('../../../short-forge-gate.cjs'),PHYSICS=require('../../../physics3d.js'),SHORT=require('../../../short-score.cjs'),{TOPS,PARTS,validBuild,validLaunch,ko,finish,publicRoom}=require('../../../server.js');
const out='captures-nextgen/rc1170',url='http://127.0.0.1:31996',sleep=ms=>new Promise(r=>setTimeout(r,ms));
await fs.mkdir(out,{recursive:true});
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31996',HOST:'127.0.0.1'},stdio:'inherit'});
let browser,ctx;const report={rule:'Three ordinary same-room rounds: no use, mid-distance J, too-far J. One choice each, no reroll.',rounds:[]};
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
 assert(!await p.locator('#magnetTrial').isChecked());await p.locator('#magnetTrial').check();await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.magnetTrial);
 const initial=await read(),code=initial.room.code,own=initial.ownId;let roster=null;
 await p.evaluate(()=>{window.__magnetPaint=[];function sample(){const d=window.SPINBREAK_SPIN_DIAGNOSTICS,q=window.SPINBREAK_CUES?.diagnostic?.();if(d?.renderer==='2d'&&(d.magnetPaint||q?.renderedEvents?.length))window.__magnetPaint.push({round:d.round,time:d.time,magnet:d.magnetPaint||null,events:q?.renderedEvents||[]});requestAnimationFrame(sample);}requestAnimationFrame(sample);});
 for(const mode of ['none','middle','far']){
  await tap('#dynamicOverlayBtn');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='playing');const start=await read(),round=start.room.round;assert.equal(start.room.code,code);assert(start.room.magnetTrial);
  await wait(r=>window.SPINBREAK_3D_BRIDGE.getMeta().latest?.round===r,round);
  const first=wire.find(e=>e.t==='tick'&&e.round===round),load=first.fighters.map(f=>({id:f.id,top:f.top,build:f.build,launch:f.launch}));if(roster)assert.deepEqual(load,roster);else roster=load;assert.equal(load.find(f=>f.id===own).top,'phoenix');
  let press=null;const events=()=>wire.filter(e=>e.t==='event'&&e.round===round),frames=()=>wire.filter(e=>e.t==='tick'&&e.round===round);
  // A mid-distance or out-of-range choice from natural observed positions.
  // No steering, special launch, forced contact, retries or AI changes.
  if(mode!=='none')for(let i=0;i<320;i++){const m=await read(),a=m.latest?.fighters?.find(f=>f.id===own),b=m.latest?.fighters?.find(f=>f.bot);if(m.room.status!=='playing'||!a?.alive||!b?.alive)break;
   const dist=Math.hypot(a.x-b.x,a.y-b.y)/40,outer=Math.hypot(b.x,b.y)/40,available=!a.rail&&!b.rail&&!a.actionBlocked&&!b.actionBlocked&&a.spin>=18&&b.spin>=13;
   if(m.latest.time>=.4&&available&&(mode==='middle'?dist>=2.2&&dist<=4.1&&outer>=2.5:dist>=4.9)){press={at:m.latest.time,distance:dist,outer};await p.keyboard.press('j');break;}await sleep(65);
  }
  await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='results',null,30000);await wait(()=>!document.getElementById('centerOverlay').classList.contains('hidden'),null,12000);
  const end=await read(),ev=events(),fs0=frames(),paint=await p.evaluate(r=>window.__magnetPaint.filter(x=>x.round===r),round),acks=wire.filter(e=>e.t==='magnet_ack'&&e.round===round),casts=ev.filter(e=>e.kind==='magnet_start'),ends=ev.filter(e=>e.kind==='magnet_end'),cast=casts[0],stop=ends[0],hits=ev.filter(e=>e.kind==='hit'&&[e.id,e.otherId].includes(own)),related=cast?hits.filter(e=>e.at>=cast.at&&e.at<=(stop?.at??cast.at+.75)+.0001):[],tracks=fs0.map(f=>{const a=f.fighters.find(p=>p.id===own),b=f.fighters.find(p=>p.bot);return {time:f.time,distance:Math.hypot(a.x-b.x,a.y-b.y)/40,player:[a.x,a.y,a.vx,a.vy],opponent:[b.x,b.y,b.vx,b.vy],magnet:f.magnet||null,used:a.magnetUsed,spin:a.spin};});
  const active=cast?tracks.filter(f=>f.time>=cast.at-.04&&f.time<=(stop?.at??cast.at+.75)+.04):[],minDistance=cast?Math.min(cast.magnet.distance,stop?.magnet.minDistance??Infinity,...active.map(x=>x.distance)):null,realContact=stop?.magnet.reason==='physical-contact',drawn=related.filter(e=>e.impactTier==='heavy'&&paint.some(x=>x.events.some(m=>m.seq===e.seq&&m.shape==='readable-rebound-fan'&&m.sparks>0)));
  assert(casts.length<=1&&acks.length<=1);if(mode==='none')assert(!casts.length&&!acks.length);if(mode==='far'&&acks.length){assert(!acks[0].accepted&&acks[0].reason==='too-far'&&!acks[0].used&&acks[0].spinBefore===acks[0].spinAfter);assert(!casts.length&&!tracks.some(t=>t.used));}
  if(cast){assert(mode==='middle'&&acks[0]?.accepted&&cast.magnet.spinBefore-cast.magnet.spinAfter===5);if(stop)assert(stop.magnet.steps<=63&&stop.magnet.totalImpulse>=0);}
  const summary={mode,code,round,roster:load,press,acks,cast,stop,minDistance,realContact:!!realContact,related,drawn:drawn.map(e=>e.seq),twoMarks:paint.some(x=>x.magnet?.tracks.length===2),hits:hits.map(e=>({seq:e.seq,at:e.at,tier:e.impactTier,contact:e.contact})),points:end.room.shortScore.points,outcome:end.room.shortScore.outcome};report.rounds.push({...summary,frames:fs0,tracks,events:ev,paint});console.log('RC1170_ROUND '+JSON.stringify(summary));await p.screenshot({path:out+'/result-'+round+'.png'});
 }
 const [none,mid,far]=report.rounds;
 const lo=mid.cast?.at,hi=mid.stop?.at??(lo===undefined?undefined:lo+.7),baseline=lo===undefined?[]:none.tracks.filter(x=>x.time>=lo-.04&&x.time<=hi+.04),baselineClosure=baseline.length>=2?baseline[0].distance-Math.min(...baseline.map(x=>x.distance)):null,midClosure=mid.cast?mid.cast.magnet.distance-mid.minDistance:null;
 const gate={threeRounds:report.rounds.length===3,midAccepted:!!mid.cast&&mid.acks[0]?.accepted===true,farRejected:far.acks[0]?.reason==='too-far'&&!far.acks[0]?.used,pairedMarks:mid.twoMarks,convergence:midClosure!==null&&baselineClosure!==null&&midClosure-baselineClosure>=.5,realContact:mid.realContact};
 report.gate=gate;report.comparison={baselineClosure,midClosure};report.errors=errors;console.log('RC1170_GATE '+JSON.stringify({gate,baselineClosure,midClosure}));assert.deepEqual(errors.filter(e=>!/WebGL|Error creating WebGL context/i.test(e)),[]);console.log(Object.values(gate).every(Boolean)?'RC1170_CANDIDATE technical natural comparison; human repeatability unverified':'RC1170_STOP natural engagement choice not demonstrated; no reroll or deploy');
}finally{await fs.writeFile(out+'/results.json',JSON.stringify(report,null,2));await ctx?.close();await browser?.close();server.kill();}
