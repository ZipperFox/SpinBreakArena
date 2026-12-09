import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
const out='captures-nextgen/rc1124',url='http://127.0.0.1:31994',sleep=ms=>new Promise(r=>setTimeout(r,ms));
await fs.mkdir(out,{recursive:true});
const old=JSON.parse(await fs.readFile('rc1124-source/results.json','utf8'));
const near=old.rounds.find(r=>r.name==='near'),away=old.rounds.find(r=>r.name==='away'),noSkill=old.rounds.find(r=>r.name==='noSkill');
const hit=near.actions.find(a=>a.proof)?.hit;
assert(hit?.spinSmash?.owner==='P1'&&hit.force>0&&hit.contact.rebound>0);
assert(away.actions.some(a=>a.miss)&&noSkill.events.some(e=>e.kind==='hit'&&!e.spinSmash)&&noSkill.events.some(e=>e.kind==='ko'&&e.gateConfirmed));
const source=await fs.readFile('public/client.js','utf8');
const seed='rc1124-seed.cjs';await fs.writeFile(seed,"let n=124;Math.random=()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296);");
const server=spawn(process.execPath,['--require','./'+seed,'server.js'],{env:{...process.env,PORT:'31994',HOST:'127.0.0.1'},stdio:'inherit'});
let browser,context;
const report={source:{run:48083484229,artifact:16178921241,hit},replay:[],normal:null,errors:[]};
const keys=[['ArrowRight'],['ArrowRight','ArrowDown'],['ArrowDown'],['ArrowDown','ArrowLeft'],['ArrowLeft'],['ArrowLeft','ArrowUp'],['ArrowUp'],['ArrowUp','ArrowRight']];
const p95=a=>{const b=a.filter(Number.isFinite).sort((x,y)=>x-y);return b.length?b[Math.floor((b.length-1)*.95)]:null;};
async function open(label,replay=false,enabled=true){
 context=await browser.newContext({viewport:{width:1280,height:800},deviceScaleFactor:1,recordVideo:{dir:out,size:{width:1280,height:800}}});
 await context.addInitScript(()=>{localStorage.setItem('spinbreak-graphics-quality','low');localStorage.setItem('spinbreak-portrait-hint-v2','1');localStorage.setItem('spinbreak-combat-text','0');});
 const p=await context.newPage(),wire=[],sent=[];
 p.on('pageerror',e=>{if(!/WebGL|Error creating WebGL context/i.test(e.message))report.errors.push(label+': '+e.message);});
 p.on('websocket',ws=>{ws.on('framesent',f=>{try{sent.push(JSON.parse(String(f.payload)));}catch{}});ws.on('framereceived',f=>{try{wire.push(JSON.parse(String(f.payload)));}catch{}});});
 if(replay){
  // Test-only message replay. No product debug endpoint, no simulated collision:
  // feed the archived real authoritative ticks, ACKs and events to normal onMessage.
  let patch=source.replace('const metalDustEnabled=true','const metalDustEnabled='+enabled);
  patch=patch.replace('sock.onmessage=e=>{if(ws!==sock)return;','sock.onmessage=e=>{if(ws!==sock||window.__rc1124ReplayActive)return;');
  assert(patch.includes('__rc1124ReplayActive')&&patch.trimEnd().endsWith('})();'));
  const hook=[
   'window.__rc1124Replay={start(row){window.__rc1124ReplayActive=true;ownId="P1";const a=row.load[0];onMessage({t:"room",room:{...room,code:row.room,host:"P1",round:row.round,status:"playing",shortMode:true,chaos:false,players:[{...room.players[0],...a,id:"P1",connected:true}],bots:1,shortScore:row.ticks[0].shortScore,shortGate:null,results:null}});timeline.reset();},',
   'feed(m){onMessage(m);},pending(a){chargeStatus({code:room.code,round:room.round,requestId:a.requestId,actor:"P1",status:"pending",at:a.at});},',
   'finish(r){onMessage(r);onMessage({t:"room",room:{...room,status:"results",results:r.results,shortScore:r.shortScore,shortGate:r.shortGate}});}};'
  ].join('\n');
  patch=patch.replace(/\}\)\(\);\s*$/,hook+'\n})();');
  await p.route('**/client.js?*',route=>route.fulfill({status:200,contentType:'application/javascript',body:patch}));
 }
 const wait=(f,a,t=20000)=>p.waitForFunction(f,a,{timeout:t,polling:35}),tap=id=>p.locator(id).click({timeout:15000});
 await p.goto(url);await wait(()=>window.SPINBREAK_BOOT?.state.catalog==='ready'&&!document.getElementById('btnCreate').disabled);await tap('#overlayPlay');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.code);
 await p.selectOption('#botCount','1');await p.selectOption('#chaosSelect','off');await p.selectOption('#arenaSelect','colosseum');await p.selectOption('#cameraMode','arena');
 await p.locator('#duelExchange').setChecked(false);await p.locator('#launchObserve').setChecked(false);
 const defaultOff=await p.locator('#shortScoreMode').isChecked()===false;
 await p.locator('#shortScoreMode').check();await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.shortMode);
 // Observe completed production frame drawing; collect both rotors, actual cue marks and dust layer.
 await p.evaluate(()=>{const c=window.SPINBREAK_CUES,draw=c.draw.bind(c);window.__dustQA={frames:[],marks:[],last:null,snapshots:[],captureTargets:[],captured:new Set()};
 c.draw=(s,project,w,h)=>{const q=draw(s,project,w,h),d=window.SPINBREAK_SPIN_DIAGNOSTICS,qa=window.__dustQA;
  if(!s.latest||s.room?.status!=='playing'&&s.room?.status!=='results'||!d||d.renderer!=='2d')return q;
  const f=s.latest,me=f.fighters.find(a=>a.id===s.ownId),bot=f.fighters.find(a=>a.id!==s.ownId);if(!me||!bot)return q;
  const a=project(me),b=project(bot),now=performance.now(),last=qa.last;
  const marks=(c.diagnostic()?.renderedEvents||[]).map(e=>({seq:e.seq,kind:e.kind,shape:e.shape,contact:e.contact,heading:e.heading,paths:e.paths?.map(p=>({id:p.id,heading:p.heading,segments:p.segments}))}));
  const row={time:f.time,wall:now,dt:last?now-last.wall:null,ownId:s.ownId,a:{...a,alive:me.alive,rail:me.rail},b:{...b,alive:bot.alive,rail:bot.rail},world:[{x:me.x,y:me.y},{x:bot.x,y:bot.y}],ready:!document.getElementById('touchGuard').disabled,key:document.getElementById('chargeKeyText').textContent,width:w,height:h,renderer:d.renderer,dust:d.metalDust||null,dustMs:d.metalDustMs,marks,actors:d.actors.map(x=>({id:x.id,alive:x.alive,axis:x.axis})),text:s.combatText};
  qa.last=row;qa.frames.push(row);
  for(const t of qa.captureTargets){if(f.time>=t&&!qa.captured.has(t)){qa.captured.add(t);const stage=document.getElementById('stage'),cues=document.getElementById('combatCues'),cv=document.createElement('canvas');cv.width=stage.width;cv.height=stage.height;const x=cv.getContext('2d');x.drawImage(stage,0,0);x.drawImage(cues,0,0,cv.width,cv.height);qa.snapshots.push({target:t,time:f.time,data:cv.toDataURL('image/png')});}}
  return q;};});
 return {p,wire,sent,defaultOff,tap,wait};
}
async function close(label,p){const v=p.video();await context.close();context=null;if(v)await v.saveAs(out+'/'+label+'.webm');}
async function capture(label,p){const data=await p.evaluate(()=>({frames:window.__dustQA.frames,snapshots:window.__dustQA.snapshots}));for(const s of data.snapshots){await fs.writeFile(out+'/'+label+'-'+String(s.target).replace('.','_')+'.png',Buffer.from(s.data.split(',')[1],'base64'));delete s.data;}return data;}
async function replay(row,enabled,end,targets,label){
 const {p,defaultOff}=await open(label,true,enabled);
 const feed=row.ticks.filter(t=>t.time<=end+.001).map(t=>({at:t.time,order:3,m:t})).concat(row.events.filter(e=>e.at<=end).map(e=>({at:e.at,order:2,m:e})),row.acks.filter(a=>a.at<=end).map(a=>({at:a.at,order:1,m:a}))).sort((a,b)=>a.at-b.at||a.order-b.order);
 await p.evaluate(({row,feed,end,targets})=>new Promise(resolve=>{
  const qa=window.__dustQA;qa.frames.length=0;qa.last=null;qa.captureTargets=targets;
  const api=window.__rc1124Replay;api.start(row);const wall=Date.now(),start=performance.now();let i=0,finished=false;
  function update(){const elapsed=(performance.now()-start)/1000;
   while(i<feed.length&&feed[i].at<=elapsed+.001){const x=feed[i++],m={...x.m};if(m.t==='charge_ack')api.pending(m);if(m.t==='tick')m.serverNow=wall+m.time*1000;api.feed(m);}
   if(!finished&&row.result&&row.ticks.at(-1).time<=end&&elapsed>=row.ticks.at(-1).time+.14){finished=true;api.finish(row.result);}
   if(elapsed<end+.7)requestAnimationFrame(update);else resolve();
  }requestAnimationFrame(update);
 }),{row:{room:row.room,round:row.round,load:row.load,ticks:[row.ticks[0],row.ticks.at(-1)],result:row.result},feed,end,targets});
 const data=await capture(label,p),frames=data.frames,dust=frames.filter(f=>f.dust),marks=frames.flatMap(f=>f.marks),summary={label,enabled,defaultOff,frames:frames.length,activeFrames:dust.length,first:dust[0]?.dust||null,last:dust.at(-1)?.dust||null,rotorsVisible:dust.every(f=>f.actors.filter(a=>a.alive).length===2),directionDot:dust[0]?(dust[0].dust.heading.x*hit.contact.otherAfter[0]+dust[0].dust.heading.y*hit.contact.otherAfter[1])/Math.hypot(...hit.contact.otherAfter):null,p95FrameMs:p95(frames.map(f=>f.dt)),p95DustMs:p95(dust.map(f=>f.dustMs)),maxDustMs:Math.max(0,...dust.map(f=>f.dustMs||0)),fanFrames:frames.filter(f=>f.marks.some(m=>m.shape==='spin-smash-metal-fan')).length,ordinaryFrames:frames.filter(f=>f.marks.some(m=>m.shape==='contact-short-chips')).length,gateShapes:[...new Set(marks.filter(m=>m.kind==='ko').map(m=>m.shape))],textOff:frames.every(f=>!f.text),snapshots:data.snapshots};
 await fs.writeFile(out+'/'+label+'.json',JSON.stringify({summary,frames},null,2));report.replay.push(summary);console.log('RC1124_REPLAY '+JSON.stringify(summary));await close(label,p);return summary;
}
try{
 let healthy=false;for(let i=0;i<100;i++){try{healthy=(await(await fetch(url+'/health')).json()).version==='11.0-rc1.124';if(healthy)break;}catch{}await sleep(100);}assert(healthy);
 browser=await chromium.launch({headless:true,args:['--disable-webgl']});
 // The same recorded real hit, camera and authoritative frames, in normal time.
 const off=await replay(near,false,2,[.50,.57,.64,.71,.80,.92,1.10],'heavy-off');
 const on=await replay(near,true,2,[.50,.57,.64,.71,.80,.92,1.10],'heavy-on');
 const miss=await replay(away,true,1.4,[.25,.5,.8,1.0],'miss');
 const ordinary=await replay(noSkill,true,5.4,[4.31,4.45,5.14],'ordinary-gate');
 assert(off.activeFrames===0&&on.activeFrames>0&&on.rotorsVisible&&on.directionDot>.999&&on.fanFrames>0&&off.fanFrames>0);
 assert(miss.activeFrames===0&&ordinary.activeFrames===0&&ordinary.ordinaryFrames>0);
 assert(ordinary.gateShapes.length>0,'true gate must retain existing presentation');
 assert(on.first.age>=.045&&on.last.age<.29&&on.maxDustMs<5);
 assert(report.replay.every(x=>x.defaultOff&&x.textOff));
 // Exactly one new normal-room run. Inputs based on visible approach and existing ready UI only.
 const {p,wire,sent,defaultOff,tap,wait}=await open('normal',false,true);
 await tap('#dynamicOverlayBtn');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='playing');
 const own=await p.evaluate(()=>window.SPINBREAK_3D_BRIDGE.getMeta().ownId),decisions=[];let prev=null;
 for(let i=0;i<240&&!wire.some(x=>x.t==='result');i++){
  const f=await p.evaluate(()=>window.__dustQA.last);
  if(f&&f.a.alive&&f.b.alive&&!f.a.rail&&!f.b.rail){
   const dx=f.b.x-f.a.x,dy=f.b.y-f.a.y,dist=Math.hypot(dx,dy),scale=Math.max(.5,Math.min(1.2,f.width/1050)),closing=prev?Math.hypot(prev.b.x-prev.a.x,prev.b.y-prev.a.y)-dist:0;
   if(f.ready&&dist>=52*scale&&dist<=106*scale&&closing>1&&decisions.length===0){
    const aim=(Math.round(Math.atan2(dy,dx)/(Math.PI/4))+8)%8;
    decisions.push({time:f.time,dist,aim,closing,key:f.key});
    for(const k of keys[aim])await p.keyboard.down(k);await p.keyboard.press('Space');for(const k of keys[aim])await p.keyboard.up(k);
   }prev=f;
  }await sleep(115);
 }
 const result=wire.find(x=>x.t==='result');assert(result,'single normal round must settle');await sleep(1000);
 const data=await capture('normal',p),events=wire.filter(e=>e.t==='event'),acks=wire.filter(e=>e.t==='charge_ack'),hits=events.filter(e=>e.kind==='hit'&&e.spinSmash?.owner===own&&e.force>0&&e.contact.rebound>0),dust=data.frames.filter(f=>f.dust);
 const bad=dust.filter(f=>!hits.some(h=>h.seq===f.dust.seq));
 report.normal={defaultOff,decisions,acks,load:wire.find(x=>x.t==='tick')?.fighters.map(f=>({id:f.id,top:f.top,build:f.build,launch:f.launch})),normalHits:events.filter(e=>e.kind==='hit'&&!e.spinSmash).length,heavyHits:hits,dustFrames:dust.length,falseDust:bad.length,gate:events.filter(e=>e.kind==='ko'&&e.gateConfirmed),outcome:result.shortScore?.outcome||result.results,p95FrameMs:p95(data.frames.map(f=>f.dt)),p95DustMs:p95(dust.map(f=>f.dustMs))};
 console.log('RC1124_NORMAL '+JSON.stringify(report.normal));await fs.writeFile(out+'/normal-raw.json',JSON.stringify({wire,sent,frames:data.frames},null,2));await close('normal',p);
 assert(!bad.length&&defaultOff&&report.errors.length===0);
 console.log('RC1124_TECHNICAL_PASS');
}finally{await fs.writeFile(out+'/report.json',JSON.stringify(report,null,2));await context?.close();await browser?.close();server.kill();await fs.unlink(seed).catch(()=>{});}
