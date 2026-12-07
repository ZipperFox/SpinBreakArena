import {chromium} from 'playwright';
import fs from 'node:fs/promises';import path from 'node:path';import {spawn} from 'node:child_process';import assert from 'node:assert/strict';
const out=path.resolve('captures-nextgen/known-ko'),url='http://127.0.0.1:31885',sleep=ms=>new Promise(r=>setTimeout(r,ms));await fs.mkdir(out,{recursive:true});
const oldSync=await fs.readFile('/tmp/rc185-original-sync.js','utf8'),oldClient=await fs.readFile('/tmp/rc185-original-client.js','utf8');
const server=spawn(process.execPath,['--require',path.resolve('labs/forge-zero/scripts/rc185-ko-fixture.cjs'),'server.js'],{env:{...process.env,PORT:'31885',HOST:'127.0.0.1',RC185_KO_OUT:out},stdio:'inherit'});
let browser,ctx,ws;const report={capture:[],rounds:[],errors:[]};
try{
 let healthy=false;for(let i=0;i<150;i++){try{if((await(await fetch(url+'/health')).json()).version==='11.0-rc1.85'){healthy=true;break;}}catch{}await sleep(150);}assert(healthy);
 // Capture exactly one real round using the unchanged server protocol.
 const messages=report.capture;ws=new WebSocket(url.replace('http','ws')+'/ws');
 ws.addEventListener('message',e=>messages.push({wall:Date.now(),m:JSON.parse(e.data)}));
 const until=async(fn)=>{for(let i=0;i<500;i++){const x=fn();if(x)return x;await sleep(10);}throw Error('capture timeout');};
 const hello=(await until(()=>messages.find(x=>x.m.t==='hello'))).m;
 ws.send(JSON.stringify({t:'create',name:'Phoenix',top:'phoenix',build:{ratchet:'wide7',bit:'taper',core:'alloy'},launch:{angle:35,power:100,lane:0}}));
 const joined=(await until(()=>messages.find(x=>x.m.t==='joined'))).m;ws.send(JSON.stringify({t:'chaos',enabled:false}));
 const lobby=(await until(()=>messages.find(x=>x.m.t==='room'&&x.m.room.status==='lobby'&&x.m.room.chaos===false))).m;
 ws.send(JSON.stringify({t:'start'}));await until(()=>messages.find(x=>x.m.t==='room'&&x.m.room.status==='results'));
 ws.close();ws=null;
 const start=messages.findIndex(x=>x.m.t==='room'&&x.m.room.status==='playing');const stream=messages.slice(start);
 const hit=stream.filter(x=>x.m.t==='event'&&x.m.kind==='hit'),ko=stream.filter(x=>x.m.t==='event'&&x.m.kind==='ko'),ticks=stream.filter(x=>x.m.t==='tick'),result=stream.find(x=>x.m.t==='result');
 const physics=JSON.parse(await fs.readFile(path.join(out,'physics.json'),'utf8'));report.physics=physics;
 const sourceOK=hit.length===1&&ko.length===1&&hit[0].m.id==='P1'&&hit[0].m.otherId==='bot0'&&Math.abs(hit[0].m.at-.0667)<.0001&&hit[0].m.amount===464&&ko[0].m.id==='bot0'&&ko[0].m.gateConfirmed===true&&ko[0].m.y>=255.2&&Math.abs(ko[0].m.y-256.0124969482422)<.01&&Math.abs(ko[0].m.at-.1333)<.0001&&physics.contacts.some(x=>x.kind==='rival'&&x.points.some(p=>p.impulse>0))&&!physics.contacts.some(x=>x.kind==='pillar')&&physics.ko[0]?.state.lastHitSpeed>=3.5&&Math.abs(physics.ko[0].state.velocity[2]-14.89693546295166)<.001&&result?.m.results.find(x=>x.id==='bot0')?.reason==='擊出場外'&&ticks.length>=4;
 report.sourceOK=sourceOK;await fs.writeFile(path.join(out,'wire.json'),JSON.stringify(messages,null,2));console.log('RC185_KO_SOURCE '+JSON.stringify({sourceOK,hit:hit.map(x=>x.m),ko:ko.map(x=>x.m),ticks:ticks.map(x=>({seq:x.m.seq,time:x.m.time,fighters:x.m.fighters.map(f=>({id:f.id,x:f.x,y:f.y,alive:f.alive}))})),result:result?.m,physics:physics.ko,contactCount:physics.contacts.length}));
 assert(sourceOK,'original fixture did not reproduce; do not retry');
 browser=await chromium.launch({headless:true,args:['--disable-webgl']});
 for(const mode of ['baseline','candidate']){
  const dir=path.join(out,mode);await fs.mkdir(dir,{recursive:true});ctx=await browser.newContext({viewport:{width:1280,height:800},recordVideo:{dir,size:{width:1280,height:800}}});
  await ctx.addInitScript(()=>{localStorage.setItem('spinbreak-graphics-quality','low');localStorage.setItem('spinbreak-portrait-hint-v2','1');});
  if(mode==='baseline'){await ctx.route('**/sync.js?*',r=>r.fulfill({contentType:'application/javascript',body:oldSync}));await ctx.route('**/client.js?*',r=>r.fulfill({contentType:'application/javascript',body:oldClient}));}
  const p=await ctx.newPage();p.on('pageerror',e=>{if(!/WebGL|Error creating WebGL context/i.test(e.message))report.errors.push({mode,error:String(e)});});
  let sent=false;const delivered=[];await p.routeWebSocket('**/ws',socket=>{
   const send=m=>socket.send(JSON.stringify(m));
   socket.onMessage(raw=>{const m=JSON.parse(String(raw));if(m.t==='ping')send({t:'pong',sentAt:m.sentAt,serverNow:Date.now()});else if(m.t==='catalog')send(hello);else if(m.t==='create'){send({...joined,room:lobby.room});send(lobby);}else if(m.t==='start'&&!sent){sent=true;
     const shift=Date.now()-stream[0].wall;
     // Shift only the transport clock origin; preserve captured time spacing,
     // event IDs, game times, geometry, actors, payloads and ordering.
     for(const x of stream)setTimeout(()=>{const data=x.m.t==='tick'?{...x.m,serverNow:x.m.serverNow+shift}:x.m;delivered.push({type:data.t,seq:data.seq,at:data.at,time:data.time});send(data);},Math.max(0,x.wall-stream[0].wall));
   }});
   send(hello);
  });
  const wait=(f,a,t=15000)=>p.waitForFunction(f,a,{timeout:t,polling:25});await p.goto(url);await wait(()=>window.SPINBREAK_BOOT?.state.catalog==='ready'&&!document.getElementById('btnCreate').disabled);
  await p.locator('#overlayPlay').click();await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.code);
  await p.selectOption('#cameraMode','arena');await p.locator('.settings-fold summary').click();await p.locator('#combatText').uncheck();await p.locator('.settings-fold summary').click();
  await p.evaluate(()=>{
   const cues=window.SPINBREAK_CUES,draw=cues.draw.bind(cues),frames=[],dispatched=[],paint=new Map();window.__koQA={frames,dispatched,paint};
   window.addEventListener('spinbreak-impact',e=>dispatched.push({event:e.detail,wall:performance.now()}));
   cues.draw=(s,project,w,h)=>{const ret=draw(s,project,w,h),f=s.latest,d=cues.diagnostic(),r=s.room;
     if(!f||!['playing','results'].includes(r?.status))return ret;
     const overlay=document.getElementById('centerOverlay'),row={t:f.time,wall:performance.now(),status:r.status,renderer:window.SPINBREAK_SPIN_DIAGNOSTICS?.renderer,overlay:!!overlay&&!overlay.classList.contains('hidden')&&overlay.classList.contains('match-results'),actors:f.fighters.map(a=>({id:a.id,x:a.x,y:a.y,alive:a.alive})),draws:(d?.renderedEvents||[]).filter(e=>e.kind==='hit'||e.kind==='ko')};frames.push(row);
     for(const e of row.draws){const k=e.kind+':'+e.seq;if(!paint.has(k)){const source=dispatched.find(x=>x.event.seq===e.seq)?.event;paint.set(k,{draw:e,source,frame:row,contactProjection:source?project(source):null,mouthProjection:project({x:0,y:212})});}}
     return ret;
   };
  });
  await p.locator('#dynamicOverlayBtn').click();await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='results');await sleep(1700);
  const data=await p.evaluate(()=>({frames:window.__koQA.frames,dispatched:window.__koQA.dispatched,paint:[...window.__koQA.paint.values()],meta:window.SPINBREAK_3D_BRIDGE.getMeta().room?.status,overlay:document.getElementById('centerOverlay')?.innerText}));
  const H=hit[0].m,K=ko[0].m,h=data.paint.find(x=>x.draw.seq===H.seq&&x.draw.kind==='hit'),k=data.paint.find(x=>x.draw.seq===K.seq&&x.draw.kind==='ko');
  const recoilDirection=(b,a)=>{const x=a[0]-b[0],y=a[1]-b[1],l=Math.hypot(x,y);return {x:x/l,y:y/l};},expected=[[H.id,recoilDirection(H.contact.before,H.contact.after)],[H.otherId,recoilDirection(H.contact.otherBefore,H.contact.otherAfter)]];
  const directionOK=!!h&&expected.every(([id,d])=>h.draw.directions?.some(x=>x.id===id&&Math.hypot(x.d.x-d.x,x.d.y-d.y)<1e-6));
  const near=(a,b)=>a&&b&&Math.hypot(a.x-b.x,a.y-b.y)<1;
  const unique=data.dispatched.filter(x=>x.event.kind==='hit'||x.event.kind==='ko').map(x=>x.event.seq);
  const victim=k?.frame.actors.find(x=>x.id===K.id),final=ticks.at(-1).m.fighters.find(x=>x.id===K.id);
  const checks={sent,complete:delivered.length===stream.length,realIDs:unique.length===2&&new Set(unique).size===2&&unique[0]===H.seq&&unique[1]===K.seq,onlyTwoUniquePaints:data.paint.length===2,hit:!!h&&h.draw.sparks>0&&near(h.draw.contact,h.contactProjection)&&h.frame.t>=H.at-.005&&h.frame.t-H.at<=.075,directionOK,gate:!!k&&k.draw.gate===true&&k.draw.sign===1&&near(k.draw.contact,k.mouthProjection)&&k.frame.t>=K.at-.005&&k.frame.t-K.at<=.075&&victim?.alive===false&&victim.y>=255.2&&final?.alive===false,notPremature:!data.frames.some(f=>f.t<K.at-.005&&f.draws.some(x=>x.kind==='ko'&&x.gate)),noWrongGate:!data.frames.some(f=>f.draws.some(x=>x.kind==='ko'&&x.gate&&x.sign!==1)),lastEventBeforeOverlay:!!k&&!k.frame.overlay&&data.meta==='results'&&data.frames.some(f=>f.wall>k.frame.wall&&f.overlay),renderer2D:data.frames.some(f=>f.renderer==='2d')};
  const row={mode,checks,pass:Object.values(checks).every(Boolean),hit:h,ko:k,delivered,data};report.rounds.push(row);console.log('RC185_KO_REPLAY '+JSON.stringify({mode,checks,pass:row.pass,hit:h,ko:k,unique,final,overlay:data.overlay}));
  await ctx.close();ctx=null;
 }
 report.pass=report.sourceOK&&report.rounds.length===2&&report.rounds.every(x=>x.pass)&&report.errors.length===0;console.log('RC185_KO_GATE '+JSON.stringify({pass:report.pass,errors:report.errors}));assert(report.pass,'known KO presentation regression not passed');
}finally{await fs.writeFile(path.join(out,'results.json'),JSON.stringify(report,null,2));ws?.close();await ctx?.close();await browser?.close();server.kill();}
