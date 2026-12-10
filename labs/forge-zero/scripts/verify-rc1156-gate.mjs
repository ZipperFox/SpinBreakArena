import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import vm from 'node:vm';
const require=createRequire(import.meta.url),GATE=require('../../../short-forge-gate.cjs'),PHYSICS=require('../../../physics3d.js'),SHORT=require('../../../short-score.cjs'),{TOPS,PARTS,validBuild,validLaunch,ko,finish,publicRoom}=require('../../../server.js');
const out='captures-nextgen/rc1175',url='http://127.0.0.1:31996',sleep=ms=>new Promise(r=>setTimeout(r,ms));
await fs.mkdir(out,{recursive:true});
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31996',HOST:'127.0.0.1'},stdio:'inherit'});
let browser,ctx;const report={rule:'Two ordinary same-room four-way rounds with retained random roster: coast versus one live reel choice after a natural mid-round cluster. No reroll.',rounds:[]};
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
 const initial=await read(),code=initial.room.code,own=initial.ownId;assert.equal(initial.room.bots,3);assert(!initial.room.shortMode);assert.equal(initial.room.chaos,false);assert(!await p.locator('#quadTrial').isChecked());assert(!await p.locator('#reelTrial').isChecked());
 await p.locator('.settings-fold summary').click();await p.locator('#reelTrial').check();await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.reelTrial);await p.locator('.settings-fold summary').click();
 await p.evaluate(()=>{window.__reelPaint=[];window.__reelPictures={};function sample(){const d=window.SPINBREAK_SPIN_DIAGNOSTICS,q=d?.reelPaint;if(d?.renderer==='2d'&&q){window.__reelPaint.push({round:d.round,time:d.time,...q});const key=d.round+':'+(q.phase||'ready');if(!window.__reelPictures[key]&&q.lamps?.length){const a=document.getElementById('stage'),b=document.getElementById('combatCues'),c=document.createElement('canvas');c.width=a.width;c.height=a.height;const g=c.getContext('2d');g.drawImage(a,0,0);g.drawImage(b,0,0,c.width,c.height);window.__reelPictures[key]={time:d.time,image:c.toDataURL('image/png')};}}requestAnimationFrame(sample);}requestAnimationFrame(sample);});
 let roster=null;
 for(const mode of ['coast','reel']){
  await tap('#dynamicOverlayBtn');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='playing');const start=await read(),round=start.room.round;assert.equal(start.room.code,code);assert(start.room.reelTrial);
  await wait(r=>{const d=window.SPINBREAK_SPIN_DIAGNOSTICS;return d?.renderer==='2d'&&d.round===r&&d.actors?.length===4;},round);
  const first=wire.find(e=>e.t==='tick'&&e.round===round),load=first.fighters.map(a=>({id:a.id,top:a.top,build:a.build,launch:a.launch}));if(roster)assert.deepEqual(load,roster);else roster=load;
  let crowd=null,open=null,choice=null,afterPress=null;
  for(let i=0;i<1500;i++){const m=await p.evaluate(()=>{const b=window.SPINBREAK_3D_BRIDGE,meta=b.getMeta(),v=b.getState();return {room:meta.room,latest:meta.latest,visual:v.latest,draw:window.SPINBREAK_SPIN_DIAGNOSTICS};});const me=m.latest?.fighters?.find(f=>f.id===own),vm=m.visual?.fighters?.find(f=>f.id===own),bots=m.visual?.fighters?.filter(f=>f.id!==own&&f.alive&&!f.actionBlocked)||[];if(m.room.status!=='playing')break;if(!me?.alive){await sleep(65);continue;}
   const hit=wire.some(e=>e.t==='event'&&e.round===round&&e.kind==='hit'&&e.at>=0&&e.at<m.visual?.time);
   const diameter=bots.length===3?Math.max(...bots.flatMap(a=>bots.map(b=>Math.hypot(a.x-b.x,a.y-b.y)/40))):Infinity,cx=bots.reduce((n,b)=>n+b.x,0)/Math.max(1,bots.length),cy=bots.reduce((n,b)=>n+b.y,0)/Math.max(1,bots.length),distance=side=>bots.length?Math.min(...bots.map(b=>Math.hypot(b.x-side*216,b.y)/40)):99,east=distance(1),west=distance(-1),lamps=m.draw?.reelPaint?.lamps||[];
   // First natural mid-round crowd after an actual collision. No timed cast,
   // artificial positions, fixed enemy or extra round if this never occurs.
   if(!crowd&&hit&&m.visual?.time>=5&&bots.length===3&&diameter<=3.4&&Math.abs(east-west)>=1&&vm?.alive&&me.reelReady&&lamps.filter(l=>l.clear).length===2){crowd={time:m.visual.time,rawTime:m.latest.time,diameter,center:[cx,cy],east,west,owner:[vm.x,vm.y],opponents:bots.map(b=>({id:b.id,x:b.x,y:b.y}))};if(mode==='reel'){open={time:m.latest.time};await p.keyboard.press('j');}}
   if(mode==='reel'&&open&&!choice&&me.reel?.phase==='select'&&m.draw?.reelPaint?.phase==='select'&&bots.length===3&&diameter<=3.4&&Math.abs(east-west)>=1&&lamps.filter(l=>l.active).length===2){const side=east<west?1:-1;choice={time:m.visual.time,rawTime:m.latest.time,side,east,west,diameter,opponents:bots.map(b=>({id:b.id,x:b.x,y:b.y}))};await p.keyboard.press(side===1?'ArrowRight':'ArrowLeft');}
   if(mode==='reel'&&me.reel?.phase==='returned'&&!afterPress&&me.chargeAvailable===true&&!me.rail&&!me.actionBlocked){const dist=Math.min(...m.latest.fighters.filter(b=>b.id!==own&&b.alive).map(b=>Math.hypot(b.x-me.x,b.y-me.y)/40));if(dist>=1.4&&dist<=3.6){afterPress={time:m.latest.time,distance:dist};await p.keyboard.press('Space');}}
   await sleep(65);
  }
  await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='results',null,110000);await wait(()=>!document.getElementById('centerOverlay').classList.contains('hidden'),null,15000);
  const end=await read(),ev=wire.filter(e=>e.t==='event'&&e.round===round),frames=wire.filter(e=>e.t==='tick'&&e.round===round),reels=ev.filter(e=>e.id===own&&e.kind.startsWith('reel_')),confirm=reels.find(e=>e.kind==='reel_confirm'),capture=reels.find(e=>e.kind==='reel_capture'),returned=reels.find(e=>e.kind==='reel_return'),acks=wire.filter(e=>e.t==='reel_ack'&&e.round===round),paint=await p.evaluate(r=>window.__reelPaint.filter(f=>f.round===r),round),hits=ev.filter(e=>e.kind==='hit'&&[e.id,e.otherId].includes(own)),next=returned?hits.find(e=>e.at>returned.at&&e.at<=returned.at+5&&e.contact?.approach>0&&e.contact?.rebound>0):null,baseline=crowd?hits.find(e=>e.at>crowd.time&&e.at<=crowd.time+5):null,afterAck=afterPress?wire.find(e=>e.t==='charge_ack'&&e.round===round&&e.accepted&&e.at>=afterPress.time):null;
  const track=confirm?frames.filter(f=>f.time>=confirm.at-.04&&f.time<=(returned?.at??confirm.at+5)+.1).map(f=>{const p=f.fighters.find(p=>p.id===own);return {time:f.time,x:p.x,y:p.y,vx:p.vx,vy:p.vy,alive:p.alive,rail:p.rail,spin:p.spin,phase:p.reel?.phase,cool:p.cool,chargeCd:p.chargeCd,counterCd:p.counterCd};}):[];
  const maxStep=track.length>1?Math.max(...track.slice(1).map((p,i)=>Math.hypot(p.x-track[i].x,p.y-track[i].y)/40)):null;
  assert(reels.filter(e=>e.kind==='reel_confirm').length<=1);if(mode==='coast')assert(!confirm&&!acks.length);if(confirm){assert(choice&&acks.some(e=>e.accepted&&e.action==='choose'&&e.requestId===confirm.reel.requestId)&&Math.abs(confirm.reel.spinBefore-confirm.reel.spinAfter-4)<.0001&&confirm.reel.lanes.find(l=>l.side===choice.side)?.clear);}
  if(returned)assert(capture&&confirm&&returned.reel.side===confirm.reel.side&&returned.at>=capture.at&&ev.some(e=>e.kind==='rail_exit'&&e.id===own&&e.side===confirm.reel.side&&e.at===returned.at));
  const images=await p.evaluate(r=>Object.entries(window.__reelPictures).filter(([k])=>k.startsWith(r+':')),round);for(const [k,v] of images)await fs.writeFile(out+'/'+mode+'-'+k.split(':')[1]+'.png',Buffer.from(v.image.split(',')[1],'base64'));
  const summary={mode,code,round,roster:load,crowd,open,choice,acks,reels,baseline:baseline||null,next:next||null,afterPress,afterAck:afterAck||null,painted:{pre:paint.some(f=>f.phase===null&&f.lamps.filter(l=>l.clear).length===2),select:paint.some(f=>f.phase==='select'&&f.lamps.filter(l=>l.active).length===2),cable:paint.filter(f=>f.phase==='pull'&&f.cable).length,rail:paint.some(f=>f.phase==='rail'&&f.lamps.some(l=>l.chosen))},maxStep,track:track.filter((_,i)=>i%5===0),results:end.room.results,reason:!crowd?'no natural middle crowd':mode==='coast'?'kept spinning':!confirm?'no confirmed choice':!capture?'no selected physical lane capture':!returned?'no actual rail return':!next?'no following physical engagement':'physical return and next engagement observed'};
  report.rounds.push({...summary,frames,events:ev,paint,fullTrack:track});console.log('RC1175_ROUND '+JSON.stringify(summary));await p.screenshot({path:out+'/result-'+mode+'.png'});
  if(mode==='coast'){await tap('#dynamicOverlayBtn');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='lobby');assert.equal((await read()).room.code,code);}
 }
 const [a,b]=report.rounds,gate={twoRounds:report.rounds.length===2,coastCrowd:!!a.crowd,reelCrowd:!!b.crowd,choice:!!b.choice&&b.reels.some(e=>e.kind==='reel_confirm'),physicalReturn:b.reels.some(e=>e.kind==='reel_return'),painted:b.painted.pre&&b.painted.select&&b.painted.cable>0&&b.painted.rail,nextEngagement:!!b.next};report.gate=gate;report.errors=errors;console.log('RC1175_GATE '+JSON.stringify(gate));assert.deepEqual(errors.filter(e=>!/WebGL|Error creating WebGL context/i.test(e)),[]);console.log(Object.values(gate).every(Boolean)?'RC1175_CAPTURE inspect normal speed video; no proof of human choice yet':'RC1175_STOP natural reel choice not demonstrated; no reroll or third launch variant');
}finally{await fs.writeFile(out+'/results.json',JSON.stringify(report,null,2));await ctx?.close();await browser?.close();server.kill();}
