import {chromium} from 'playwright';
import fs from 'node:fs/promises';import {spawn} from 'node:child_process';import assert from 'node:assert/strict';
const out='captures-nextgen/rc1143',url='http://127.0.0.1:31996',sleep=ms=>new Promise(r=>setTimeout(r,ms));
await fs.mkdir(out,{recursive:true});
const saved=JSON.parse(await fs.readFile(process.env.RC1142_RECORDING,'utf8')).cases[0],wire=saved.wire;
assert.equal(saved.code,'ZJNT4');assert(saved.pass);
const hello=wire.find(m=>m.t==='hello'),joined=wire.find(m=>m.t==='joined');
const priorSource=await fs.readFile(process.env.RC1142_CLIENT,'utf8');
const clips=[1,2].map(round=>{
 const begin=wire.findIndex(m=>m.t==='room'&&m.room.round===round&&m.room.status==='playing'),end=wire.findIndex((m,i)=>i>begin&&m.t==='room'&&m.room.round===round&&m.room.status==='results');
 assert(begin>=0&&end>begin);const messages=wire.slice(begin,end+1).filter(m=>['room','tick','event','result'].includes(m.t)),first=messages.find(m=>m.t==='tick'),last=messages.filter(m=>m.t==='tick').at(-1);
 return {round,messages,first,last};
});
assert(clips[1].messages.some(m=>m.t==='event'&&m.seq==='470b32'&&m.gateConfirmed));
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31996',HOST:'127.0.0.1'},stdio:'inherit'});
let browser;const report={source:{run:48333197742,artifact:16300672554,room:saved.code,gateSeq:'470b32',return:saved.checks[0].return},rule:'Same archived real server wire, timestamps rebased only, replay at recorded 1x cadence into production browser client via local WebSocket interception. No physics rerun, no outcome selection. Original and candidate JS differ only by camera. Playback receipt not actual hearing.',cases:[]};
async function run(mode){
 const ctx=await browser.newContext({viewport:{width:1348,height:936},deviceScaleFactor:1,recordVideo:{dir:out,size:{width:1348,height:936}}});
 const row={mode,clips:[],errors:[]};report.cases.push(row);let p;
 try{
 await ctx.addInitScript(()=>localStorage.setItem('spinbreak-portrait-hint-v2','1'));
 p=await ctx.newPage();p.on('pageerror',e=>row.errors.push(e.message));
 if(mode==='A')await p.route('**/client.js?*',r=>r.fulfill({contentType:'application/javascript',body:priorSource}));
 let socket,clockOffset=0;
 await p.routeWebSocket('**/ws',ws=>{
  socket=ws;ws.onMessage(data=>{let m;try{m=JSON.parse(data);}catch{return;}if(m.t==='ping')ws.send(JSON.stringify({t:'pong',sentAt:m.sentAt,serverNow:Date.now()}));});
  ws.send(JSON.stringify(hello));
 });
 const wait=(f,a,t=30000)=>p.waitForFunction(f,a,{timeout:t,polling:50});
 await p.goto(url);await wait(()=>window.SPINBREAK_BOOT?.state.catalog==='ready'&&window.SPIN3D_READY===true&&window.SPINBREAK_CADENCE_CONTROL?.config?.quality!==undefined,null,90000);
 assert(socket);socket.send(JSON.stringify({...joined,token:null}));
 await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='lobby');
 await p.selectOption('#cameraMode','arena');
 await p.locator('.settings-fold summary').click();
 await p.locator('#graphicsQuality').selectOption({label:'流暢'});
 await wait(()=>document.getElementById('graphicsQuality').value==='low'&&window.SPINBREAK_CADENCE_CONTROL.config.quality==='low');
 await p.locator('#combatText').uncheck();await p.locator('.settings-fold summary').click();
 await p.evaluate(()=>{
  const a=window.__gateReplay={frames:[],events:[],audio:[],lastGeometry:null};
  const L=window.SPINBREAK_COLOSSEUM_LAYOUT,draw=L.draw2D.bind(L),lamps=L.drawGateScore2D.bind(L);
  const measure=(ctx,sign)=>{const m=ctx.getTransform(),c=ctx.canvas,r=c.getBoundingClientRect(),sx=r.width/c.width,sy=r.height/c.height;
   const project=(x,y)=>({x:r.left+(m.a*x+m.c*y+m.e)*sx,y:r.top+(m.b*x+m.d*y+m.f)*sy});
   const pts=[project(-72,sign*192),project(72,sign*192),project(-72,sign*266),project(72,sign*266)];
   const bounds={left:Math.min(...pts.map(p=>p.x)),right:Math.max(...pts.map(p=>p.x)),top:Math.min(...pts.map(p=>p.y)),bottom:Math.max(...pts.map(p=>p.y))};
   return {center:project(0,0),scale:m.a*sx,rect:{left:r.left,top:r.top,right:r.right,bottom:r.bottom},bounds,visible:bounds.left>=r.left-1&&bounds.right<=r.right+1&&bounds.top>=r.top-1&&bounds.bottom<=r.bottom+1&&bounds.left>=0&&bounds.right<=innerWidth&&bounds.top>=0&&bounds.bottom<=innerHeight};};
  L.draw2D=(ctx,...args)=>{a.lastGeometry={north:measure(ctx,-1),south:measure(ctx,1)};return draw(ctx,...args);};
  L.drawGateScore2D=(ctx,sign,age)=>{const result=lamps(ctx,sign,age);if(result)a.lastLamp={...measure(ctx,sign),stage:result.stage,age,wall:performance.now()};return result;};
  const C=window.SPINBREAK_CUES,cues=C.draw.bind(C);
  C.draw=(s,...args)=>{const d=window.SPINBREAK_SPIN_DIAGNOSTICS,latest=window.SPINBREAK_3D_BRIDGE.getMeta().latest;const ret=cues(s,...args);
   if(s.room?.shortMode&&['playing','results'].includes(s.room.status)&&d?.renderer==='2d'&&s.latest&&a.lastGeometry)a.frames.push({round:s.room.round,status:s.room.status,sim:s.latest.time,latest:latest?.time,wall:performance.now(),geometry:a.lastGeometry,lamp:d.gateScore?{...a.lastLamp,seq:d.gateScore.seq,side:d.gateScore.side}:null,actors:s.latest.fighters.map(f=>({id:f.id,x:f.x,y:f.y,alive:f.alive})),button:!document.getElementById('centerOverlay').classList.contains('hidden')&&!!document.getElementById('shortSwapBtn'),text:s.combatText});
   return ret;};
  window.addEventListener('spinbreak-impact',e=>{const d=e.detail;a.events.push({seq:d.seq,round:d.round,kind:d.kind,at:d.at,wall:performance.now()});});
  const sound=window.SPINBREAK_FORGE_AUDIO,play=sound.play.bind(sound);sound.play=(kind,d)=>{const ret=play(kind,d);if(d?.seq)a.audio.push({round:d.round,seq:d.seq,kind,played:ret,wall:performance.now()});return ret;};
 });
 // The same audio path is enabled by an actual UI click. No synthetic audio.
 await p.locator('.settings-fold summary').click();await p.locator('#btnSound').click();await wait(()=>window.SPINBREAK_FORGE_AUDIO?.diagnostics.context==='running');await p.locator('.settings-fold summary').click();
 for(const clip of clips){
  // Align replay time to the recorded server timestamp, including the
  // original gap between packets. The only changed field is serverNow.
  const start=performance.now(),epoch=Date.now(),first=clip.first.serverNow;
  let previous=0;
  for(let i=0;i<clip.messages.length;i++){
   const m=clip.messages[i];let due;
   if(m.t==='tick')due=m.serverNow-first;
   else if(m.t==='event'){const next=clip.messages.slice(i+1).find(x=>x.t==='tick');due=next?next.serverNow-first:previous;}
   else due=previous;
   due=Math.max(previous,due);previous=due;const remain=start+due-performance.now();if(remain>0)await sleep(remain);
   socket.send(JSON.stringify(m.t==='tick'?{...m,serverNow:epoch+due}:m));
  }
  const end=performance.now();await wait(round=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.round===round&&window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='results'&&!!document.getElementById('shortSwapBtn')&&!document.getElementById('centerOverlay').classList.contains('hidden'),clip.round,10000);
  await sleep(300);
  const data=await p.evaluate(round=>{const a=window.__gateReplay;return {frames:a.frames.filter(f=>f.round===round),events:a.events.filter(e=>e.round===round),audio:a.audio.filter(e=>e.round===round)};},clip.round);
  const summary={round:clip.round,recordedMs:clip.last.serverNow-clip.first.serverNow,replayedMs:end-start,frames:data.frames.length,button:data.frames.find(f=>f.button)?.wall};
  assert(Math.abs(summary.recordedMs-summary.replayedMs)<250,'replay 1x timing');
  assert(data.frames.every(f=>!f.text));const lamp=data.frames.filter(f=>f.lamp),sounds=data.audio.filter(e=>e.kind==='gate_score');
  if(clip.round===1){assert(!lamp.length&&!sounds.length);const n=saved.checks[0].return,around=data.frames.filter(f=>f.sim>=n.at-.15&&f.sim<=n.returnAt+.15);assert(around.length>0);summary.return={...n,frames:around.length};}
  else{
   const before=data.frames.filter(f=>f.status==='playing').at(-1),firstLamp=lamp[0];assert(before&&firstLamp);
   assert(lamp.every(f=>f.lamp.seq==='470b32'&&f.lamp.side==='north'&&f.lamp.visible));assert.deepEqual([...new Set(lamp.map(f=>f.lamp.stage))],[1,2]);
   assert.equal(sounds.length,1);assert(sounds[0].played===true);
   const p0=before.geometry.north,delta=f=>Math.hypot(f.geometry.north.center.x-p0.center.x,f.geometry.north.center.y-p0.center.y),edge=f=>Math.abs(f.geometry.north.bounds.top-p0.bounds.top);
   summary.gate={frames:lamp.length,stages:[...new Set(lamp.map(f=>f.lamp.stage))],before:p0,first:firstLamp.geometry.north,scaleRatio:firstLamp.geometry.north.scale/p0.scale,maxCenterShift:Math.max(...lamp.map(delta)),maxDoorShift:Math.max(...lamp.map(edge)),ageLast:lamp.at(-1).lamp.age,firstLampWall:firstLamp.wall,buttonsAfterLamp:summary.button-firstLamp.wall,after:data.frames.filter(f=>f.button).at(-1)?.geometry.north,sound:sounds[0]};
   if(mode==='B'){assert(summary.gate.scaleRatio<=1.001&&summary.gate.maxCenterShift<=3&&summary.gate.maxDoorShift<=3,'held framing');assert(summary.gate.after.scale>p0.scale,'release to original result camera');}
  }
  row.clips.push({summary,...data});console.log('RC1143_CLIP '+JSON.stringify({mode,...summary}));
  await p.screenshot({path:out+'/'+mode+'-round'+clip.round+'-result.png'});
 }
 assert.equal(row.errors.length,0);row.pass=true;const v=p.video();await ctx.close();if(v)await v.saveAs(out+'/'+mode+'-uncut.webm');
 }catch(e){row.failure=String(e.stack||e);console.error('RC1143_FAIL '+mode+' '+row.failure);if(p){try{row.partial=await p.evaluate(()=>window.__gateReplay);}catch{}}await ctx.close().catch(()=>{});}
}
try{
 let healthy=false;for(let i=0;i<120;i++){try{healthy=(await(await fetch(url+'/health')).json()).version==='11.0-rc1.138';if(healthy)break;}catch{}await sleep(100);}assert(healthy);
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 await run('A');await run('B');assert(report.cases.every(x=>x.pass));
 const [a,b]=report.cases.map(x=>x.clips[1].summary.gate);assert(a.maxDoorShift>b.maxDoorShift+8,'must materially reduce actual door jump');assert(b.buttonsAfterLamp<1100&&Math.abs(a.buttonsAfterLamp-b.buttonsAfterLamp)<250,'existing result timer, no added wait');
 console.log('RC1143_COMPARE '+JSON.stringify({a,b}));console.log('RC1143_REPLAY_PASS');
}finally{await fs.writeFile(out+'/results.json',JSON.stringify(report,null,2));await browser?.close();server.kill();}
