import {chromium} from 'playwright';
import fs from 'node:fs/promises';import path from 'node:path';import {spawn} from 'node:child_process';import assert from 'node:assert/strict';
const out=path.resolve('captures-nextgen/rotor-identity'),url='http://127.0.0.1:31886',sleep=ms=>new Promise(r=>setTimeout(r,ms));await fs.mkdir(out,{recursive:true});
const original=await fs.readFile('/tmp/rc186-original-client.js','utf8');
const server=spawn(process.execPath,['--require',path.resolve('labs/forge-zero/scripts/rc186-identity-preload.cjs'),'server.js'],{env:{...process.env,PORT:'31886',HOST:'127.0.0.1'},stdio:'inherit'});
let browser,ctx;const report={cases:[],errors:[],rule:'two normal launches (same custom paint Phoenix vs Phoenix; gold Phoenix vs blue Leviathan), no input after launch, exact server stream replay in old client once per case, maximum 20 seconds of natural battle'};
const near=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const setup=async(mode,which,wire=null)=>{
 const dir=path.join(out,which,mode);await fs.mkdir(dir,{recursive:true});
 ctx=await browser.newContext({viewport:{width:1280,height:800},recordVideo:{dir,size:{width:1280,height:800}}});
 await ctx.addInitScript(()=>{localStorage.setItem('spinbreak-graphics-quality','low');localStorage.setItem('spinbreak-portrait-hint-v2','1');});
 if(mode==='baseline')await ctx.route('**/client.js?*',r=>r.fulfill({contentType:'application/javascript',body:original}));
 const p=await ctx.newPage(),messages=[];
 p.on('pageerror',e=>{if(!/WebGL|Error creating WebGL context/i.test(e.message))report.errors.push({which,mode,error:String(e)});});
 if(wire){
  const hello=wire.find(x=>x.m.t==='hello').m,joined=wire.find(x=>x.m.t==='joined').m,start=wire.findIndex(x=>x.m.t==='room'&&x.m.room.status==='playing'),lobby=wire.slice(0,start).filter(x=>x.m.t==='room'&&x.m.room.status==='lobby').at(-1).m,stream=wire.slice(start);let sent=false;
  await p.routeWebSocket('**/ws',socket=>{const send=m=>socket.send(JSON.stringify(m));socket.onMessage(raw=>{const m=JSON.parse(String(raw));if(m.t==='catalog')send(hello);else if(m.t==='ping')send({t:'pong',sentAt:m.sentAt,serverNow:Date.now()});else if(m.t==='create'){send({...joined,room:lobby.room});send(lobby);}else if(m.t==='start'&&!sent){sent=true;const shift=Date.now()-stream[0].wall;for(const x of stream)setTimeout(()=>send(x.m.t==='tick'?{...x.m,serverNow:x.m.serverNow+shift}:x.m),Math.max(0,x.wall-stream[0].wall));}});send(hello);});
 }else p.on('websocket',ws=>ws.on('framereceived',f=>{try{const m=JSON.parse(String(f.payload));if(['hello','joined','room','tick','event','result'].includes(m.t))messages.push({wall:Date.now(),m});}catch{}}));
 const wait=(f,a,t=15000)=>p.waitForFunction(f,a,{timeout:t,polling:25}),tap=id=>p.locator(id).click({timeout:10000});
 await p.goto(url);await wait(()=>window.SPINBREAK_BOOT?.state.catalog==='ready'&&!document.getElementById('btnCreate').disabled);
 await tap('#overlayPlay');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.code);
 if(!wire){
  await p.selectOption('#botCount','1');await p.selectOption('#chaosSelect','off');await p.selectOption('#arenaSelect','colosseum');
  await p.locator('.workshop-fold summary').click();await p.selectOption('#bladeSelect','phoenix');await p.selectOption('#ratchetSelect','wide7');await p.selectOption('#bitSelect','taper');await p.selectOption('#coreSelect','alloy');await p.locator('#paintSelect').fill('#a98b48');await p.locator('.workshop-fold summary').click();
  await p.locator('#duelExchange').setChecked(false);await p.locator('#launchObserve').setChecked(false);await tap('#duelRouteDock button[data-route="central"]');await wait(()=>{const m=window.SPINBREAK_3D_BRIDGE.getMeta();return m.room?.players[0]?.launch?.angle===35&&m.room.players[0].build?.paint==='#a98b48';});
 }
 await p.selectOption('#cameraMode','arena');await p.locator('.settings-fold summary').click();await p.locator('#combatText').uncheck();await p.locator('.settings-fold summary').click();
 await p.evaluate(()=>{
  const cues=window.SPINBREAK_CUES,draw=cues.draw.bind(cues),frames=[],events=new Map();window.__qa186={frames,events};
  cues.draw=(s,project,w,h)=>{const ret=draw(s,project,w,h),f=s.latest,diag=window.SPINBREAK_SPIN_DIAGNOSTICS;
   if(!f||f.fighters?.length!==2||!['playing','results'].includes(s.room?.status))return ret;
   const actors=f.fighters.map(a=>({id:a.id,top:a.top,paint:a.build?.paint||null,x:a.x,y:a.y,r:a.contactRadius,alive:a.alive,posture:a.posture,axis:diag?.actors?.find(x=>x.id===a.id)?.axis,identity:diag?.actors?.find(x=>x.id===a.id)?.identity||null,drawn:diag?.actors?.some(x=>x.id===a.id),project:project(a)}));
   const row={t:f.time,wall:performance.now(),renderer:diag?.renderer,actors,ownId:s.ownId,text:s.combatText};frames.push(row);
   for(const e of cues.diagnostic()?.renderedEvents||[])if(e.kind==='hit'&&!events.has(e.seq))events.set(e.seq,{...e,t:f.time});
   return ret;};
 });
 await tap('#dynamicOverlayBtn');
 return {p,messages,wait};
};
const data=async p=>p.evaluate(()=>({frames:window.__qa186.frames,events:[...window.__qa186.events.values()]}));
function summarize(rows,wire,which,mode){
 const f=rows.frames.filter(x=>x.actors.every(a=>a.drawn)),hits=wire.filter(x=>x.m.t==='event'&&x.m.kind==='hit'&&x.m.otherId).map(x=>x.m),first=hits[0];
 const own=f[0]?.ownId,bot='bot0',pair=x=>[x.actors.find(a=>a.id===own),x.actors.find(a=>a.id===bot)];
 const pre=first&&f.filter(x=>x.t<=first.at-.05).at(-1),close=first&&f.filter(x=>Math.abs(x.t-first.at)<.11).sort((a,b)=>near(...pair(a))-near(...pair(b)))[0];
 const post=first&&close&&f.find(x=>x.t>=first.at+.12&&near(...pair(x))>=near(...pair(close))+18);
 const lean=f.find(x=>x.t>=(first?.at||0)&&x.actors.some(a=>a.id===bot&&a.axis&&Math.abs(a.axis[1])<.65));
 const crossed=first&&f.find(x=>x.t>first.at&&x.t<=first.at+2&&pre&&((pair(x)[0].x-pair(x)[1].x)*(pair(pre)[0].x-pair(pre)[1].x)<0||(pair(x)[0].y-pair(x)[1].y)*(pair(pre)[0].y-pair(pre)[1].y)<0)&&near(...pair(x))>55);
 const expected=which==='same'&&mode==='candidate'?'steel-six-pad':null;
 const markOK=f.length>0&&f.every(x=>{const [a,b]=pair(x);return a.paint==='#a98b48'&&a.identity===null&&b.identity===expected&&(which==='same'?b.paint==='#a98b48':b.paint===null)&&x.renderer==='2d'&&x.text===false;});
 return {mode,which,frames:f.length,first,pre,close,post,lean,crossed,markOK,paintedHits:rows.events.map(x=>({seq:x.seq,t:x.t})),uniqueHits:hits.map(x=>x.seq),end:f.at(-1)?.t};
}
try{
 let healthy=false;for(let i=0;i<150;i++){try{if((await(await fetch(url+'/health')).json()).version==='11.0-rc1.86'){healthy=true;break;}}catch{}await sleep(150);}assert(healthy);
 browser=await chromium.launch({headless:true,args:['--disable-webgl']});
 for(const which of ['same','distinct']){
  const {p,messages}=await setup('candidate',which);
  // No blocking screenshots or extra combat input. End the short natural
  // sample after 20 sim seconds or a real finish, not after a favorable result.
  for(let i=0;i<1200;i++){
   if(messages.some(x=>x.m.t==='result')||messages.filter(x=>x.m.t==='tick').at(-1)?.m.time>=20)break;
   await sleep(25);
  }
  await sleep(1100);const candidate=await data(p),wire=messages.slice();
  const start=wire.findIndex(x=>x.m.t==='room'&&x.m.room.status==='playing'),stream=wire.slice(start);
  assert(start>=0&&stream.some(x=>x.m.t==='tick'));
  await fs.writeFile(path.join(out,which,'wire.json'),JSON.stringify(wire,null,2));
  await ctx.close();ctx=null;
  const b=await setup('baseline',which,wire);await sleep(stream.at(-1).wall-stream[0].wall+1700);const baseline=await data(b.p);await ctx.close();ctx=null;
  const A=summarize(baseline,wire,which,'baseline'),B=summarize(candidate,wire,which,'candidate');
  const result={which,baseline:A,candidate:B,rows:{baseline,candidate},pass:!!(A.markOK&&B.markOK&&A.first&&B.first&&A.pre&&B.pre&&A.close&&B.close&&A.post&&B.post&&A.paintedHits.some(x=>x.seq===A.first.seq)&&B.paintedHits.some(x=>x.seq===B.first.seq)&&(which==='distinct'||(A.lean&&B.lean&&A.crossed&&B.crossed)))};
  report.cases.push(result);console.log('RC186_CASE '+JSON.stringify({...result,rows:undefined}));
 }
 report.pass=report.cases.length===2&&report.cases.every(x=>x.pass)&&report.errors.length===0;console.log('RC186_GATE '+JSON.stringify({pass:report.pass,errors:report.errors,cases:report.cases.map(x=>[x.which,x.pass])}));
}finally{await fs.writeFile(path.join(out,'results.json'),JSON.stringify(report,null,2));await ctx?.close();await browser?.close();server.kill();}
