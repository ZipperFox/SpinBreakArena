import {chromium,devices} from 'playwright';
import fs from 'node:fs/promises';
import {spawn,execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const out='captures-nextgen/rc1177',url='http://127.0.0.1:31996',sleep=ms=>new Promise(r=>setTimeout(r,ms));
await fs.mkdir(out,{recursive:true});
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31996',HOST:'127.0.0.1'},stdio:'inherit'});
const report={candidate:'RC1.182 fixed render comparison (test only)',device:'Chromium iPhone 13 emulation, 844x390 CSS pixels; NOT a physical iPhone',pair:'one captured live four-actor state; exact raster CSS rescale plus two actual Canvas redraw samples of the same immutable snapshot; no live physics performance claim',font:{},perf:{},screens:{},errors:[]};
let browser,ctx;
try{
 let healthy=false;for(let i=0;i<120;i++){try{healthy=(await(await fetch(url+'/health')).json()).version==='11.0-rc1.138';if(healthy)break;}catch{}await sleep(100);}assert(healthy);
 try{report.font.installedZh=execFileSync('fc-list',[':lang=zh','family'],{encoding:'utf8'}).trim().split('\n').filter(Boolean);}catch(e){report.font.error=e.message;}
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--disable-webgl']});
 ctx=await browser.newContext({...devices['iPhone 13'],viewport:{width:844,height:390},screen:{width:844,height:390},recordVideo:{dir:out,size:{width:844,height:390}}});
 await ctx.addInitScript(()=>{
  const native=window.requestAnimationFrame.bind(window);window.__qaNativeRAF=native;window.__qaHold=false;
  window.__qaFixed=null;window.__qaLastSample=null;window.__qaFrames=[];
  window.__qaNetwork={ticks:0,minAlive:null,lastTime:null,results:0};
  // Test-browser input isolation only. The authoritative server is not paused,
  // and no collision, movement, or game source is changed. After the first
  // complete four-actor paint, keep subsequent live game messages out of this
  // fixed rendering comparison. Count them separately (not a performance gate).
  const NativeWS=window.WebSocket;
  window.WebSocket=class extends NativeWS{
   constructor(...args){super(...args);this.addEventListener('message',e=>{
    if(!window.__qaFixed)return;
    let m;try{m=JSON.parse(e.data);}catch{return;}
    if(m.t==='tick'){
     const n=m.fighters.filter(x=>x.alive).length,net=window.__qaNetwork;
     net.ticks++;net.lastTime=m.time;net.minAlive=net.minAlive===null?n:Math.min(net.minAlive,n);
    }
    if(m.t==='result')window.__qaNetwork.results++;
    if(['tick','room','event','result'].includes(m.t))e.stopImmediatePropagation();
   });}
  };
  // Witness the actual stage canvas operations, not simply requestAnimationFrame
  // ticks or a screenshot being held on screen. Leave all operations intact.
  const counters={clearRect:0,drawImage:0,stroke:0,fill:0};
  for(const method of Object.keys(counters)){
   const original=CanvasRenderingContext2D.prototype[method];
   CanvasRenderingContext2D.prototype[method]=function(...args){if(this.canvas?.id==='stage')counters[method]++;return original.apply(this,args);};
  }
  window.requestAnimationFrame=fn=>native(function wrapped(t){
   if(window.__qaHold){native(wrapped);return;}
   const old=window.SPINBREAK_SPIN_DIAGNOSTICS,before={...counters},begin=performance.now();
   fn(t);
   const d=window.SPINBREAK_SPIN_DIAGNOSTICS;
   if(d===old||!d?.castSteel)return;
   const stage=document.getElementById('stage'),m=window.SPINBREAK_3D_BRIDGE?.getMeta(),s=window.__qaLastSample;
   if(!window.__qaFixed&&window.__qaCapture&&m?.room?.status==='playing'&&s?.fighters?.length===4&&s.fighters.every(a=>a.alive)&&d.actors?.length===4&&d.actors.every(a=>a.alive)&&d.time===s.time&&d.round===s.round){
    // The first complete painted authoritative sample, not a selected outcome.
    const snapshot=structuredClone(s);
    const freeze=v=>{if(v&&typeof v==='object'&&!Object.isFrozen(v)){for(const x of Object.values(v))freeze(x);Object.freeze(v);}return v;};
    window.__qaFixed=freeze(snapshot);window.__qaHold=true;
   }
   if(window.__qaFixed){
    const f=window.__qaFixed;
    window.__qaFrames.push({timestamp:t,paintMs:performance.now()-begin,time:d.time,round:d.round,ids:d.actors.map(a=>a.id).sort(),alive:d.actors.filter(a=>a.alive).length,cache:d.castFrame?.builds,cacheKey:d.castFrame?.key,backing:[stage.width,stage.height],ops:Object.fromEntries(Object.keys(counters).map(k=>[k,counters[k]-before[k]])),fixedSample:window.__qaLastSample===f,roomStatus:m?.room?.status,actors:d.actors.map(a=>({id:a.id,top:a.top,phase:a.phase,rpm:a.rpm,axis:a.axis,alive:a.alive}))});
   }
  });
 });
 const p=await ctx.newPage();p.on('pageerror',e=>report.errors.push(e.message));
 const wait=(f,a,t=30000)=>p.waitForFunction(f,a,{timeout:t,polling:50}),tap=id=>p.locator(id).click({timeout:20000});
 await p.goto(url);await wait(()=>window.SPINBREAK_BOOT?.state.catalog==='ready'&&!document.getElementById('btnCreate').disabled);
 await wait(()=>!window.SPIN3D_READY&&window.SPINBREAK_BOOT?.state.renderer==='failed',null,90000);
 await tap('#overlayPlay');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.code);
 await p.selectOption('#botCount','3');await p.selectOption('#chaosSelect','off');await p.selectOption('#arenaSelect','colosseum');
 await p.locator('.settings-fold summary').click();await p.locator('#graphicsQuality').selectOption({label:'流暢'});await p.locator('#combatText').uncheck();await p.locator('.settings-fold summary').click();
 const initial=await p.evaluate(()=>window.SPINBREAK_3D_BRIDGE.getMeta());assert.equal(initial.room.bots,3);assert(!initial.room.shortMode);assert.equal(initial.room.chaos,false);assert(!await p.locator('#castSteelTrial').isChecked());report.defaultOff=true;
 await p.evaluate(()=>{const e=document.getElementById('castSteelTrial');e.checked=true;e.dispatchEvent(new Event('change'));document.body.setAttribute('data-rc1178-baseline','');});
 // Capture the exact sample used by production presentationState, with no
 // edits to production JS. Freeze only the presentation input after capture.
 await p.evaluate(()=>{
  const proto=window.SPINBREAK_SYNC.Timeline.prototype,original=proto.sample;
  proto.sample=function(...args){
   if(window.__qaFixed){this.visualTime=window.__qaFixed.time;window.__qaLastSample=window.__qaFixed;return window.__qaFixed;}
   const s=original.apply(this,args);window.__qaLastSample=s;return s;
  };
  window.__qaCapture=true;
 });
 await tap('#dynamicOverlayBtn');
 await wait(()=>!!window.__qaFixed&&window.__qaHold);
 const snapshot=await p.evaluate(()=>window.__qaFixed);
 assert.equal(snapshot.fighters.length,4);assert(snapshot.fighters.every(a=>a.alive));
 const round=await p.evaluate(()=>window.SPINBREAK_SPIN_DIAGNOSTICS.round);
 const layout=async baseline=>p.evaluate(b=>{document.body.toggleAttribute('data-rc1178-baseline',b);},baseline);
 const measure=()=>p.evaluate(()=>{
  const d=window.SPINBREAK_SPIN_DIAGNOSTICS,c=document.getElementById('stage'),r=c.getBoundingClientRect(),f=document.getElementById('stageFrame').getBoundingClientRect(),hud=document.getElementById('fightHud').getBoundingClientRect(),box=r=>({x:r.x,y:r.y,width:r.width,height:r.height,right:r.right,bottom:r.bottom});
  const button=id=>{const e=document.getElementById(id),b=e.getBoundingClientRect(),points=[[.5,.5],[.2,.2],[.8,.8]],hits=points.every(([x,y])=>e.contains(document.elementFromPoint(b.x+b.width*x,b.y+b.height*y)));return {id,rect:box(b),within:b.width>=48&&b.height>=48&&b.x>=0&&b.y>=0&&b.right<=innerWidth+.5&&b.bottom<=innerHeight+.5,uncovered:hits};};
  return {viewport:[innerWidth,innerHeight],dpr:devicePixelRatio,touch:navigator.maxTouchPoints,round:d.round,time:d.time,actors:d.actors,world:d.world,stage:box(r),frame:box(f),hud:box(hud),fit:d.castFrame,diameterCss:440.8*r.width/d.world.width,outerDiameterCss:522.4*r.width/d.world.width,aspectError:Math.abs(r.width/r.height-d.world.width/d.world.height)/(d.world.width/d.world.height),portsVisible:d.world.width/2>=287&&d.world.height/2>=266&&r.x>=0&&r.y>=0&&r.right<=innerWidth+.5&&r.bottom<=innerHeight+.5,buttons:['touchTarget','touchGuard','touchCounter','touchBurst'].map(button)};
 });
 const raster=()=>p.evaluate(()=>document.getElementById('stage').toDataURL()+'|'+document.getElementById('combatCues').toDataURL());
 const hash=x=>createHash('sha256').update(x).digest('hex');
 report.fixedInput={hash:hash(JSON.stringify(snapshot)),time:snapshot.time,round:snapshot.round,seq:snapshot.seq,actors:snapshot.fighters.map(({id,top,x,y,h,q,spinPhase,rpm,alive})=>({id,top,x,y,h,q,spinPhase,rpm,alive}))};
 await fs.writeFile(out+'/fixed-input.json',JSON.stringify(snapshot,null,2));
 // This first pair retains the exact original raster: only the CSS changes.
 // The following timed phase releases RAF and uses actual full redraws.
 assert(await p.evaluate(()=>window.__qaHold));
 try{
  report.screens.A=await measure();report.screens.A.rasterHash=hash(await raster());
  assert(report.screens.A.actors.every(a=>a.alive));
  await p.screenshot({path:out+'/A-same-state-full.png',timeout:10000});
  await layout(false);
  await p.evaluate(()=>{const f=document.getElementById('stageFrame');f.style.maxWidth=Math.min(f.parentElement.clientWidth,Math.floor(f.clientHeight*1000/620))+'px';});
  report.screens.B=await measure();report.screens.B.rasterHash=hash(await raster());
  await p.screenshot({path:out+'/B-same-state-full.png',timeout:10000});
 }finally{await p.evaluate(()=>{window.__qaHold=false;});}
 assert.equal(report.screens.A.rasterHash,report.screens.B.rasterHash);
 assert.deepEqual(report.screens.A.actors,report.screens.B.actors);
 assert.equal(report.screens.A.round,round);assert.equal(report.screens.B.round,round);
 // Same immutable snapshot, same foreground device, and actual production
 // canvas paints. Sample 90 intervals after 24 warm-up paints on each layout.
 // A missing/incorrect paint is a failure, not an omitted sample or a reroll.
 const sample=async(name,baseline)=>{
  await layout(baseline);
  const start=await p.evaluate(()=>window.__qaFrames.length);
  await wait(n=>window.__qaFrames.length>=n,start+24,15000);
  const begin=await p.evaluate(()=>window.__qaFrames.length);
  await wait(n=>window.__qaFrames.length>=n,begin+91,15000);
  const all=await p.evaluate(({start,begin})=>({warm:window.__qaFrames.slice(start,begin),frames:window.__qaFrames.slice(begin,begin+91),input:window.__qaFixed}),{start,begin});
  assert.equal(hash(JSON.stringify(all.input)),report.fixedInput.hash,'fixed snapshot unchanged');
  const rows=all.frames.slice(1).map((f,i)=>({...f,interval:f.timestamp-all.frames[i].timestamp}));
  const valid=f=>f.fixedSample&&f.roomStatus==='playing'&&f.round===snapshot.round&&f.time===snapshot.time&&f.alive===4&&f.ids.join(',')===snapshot.fighters.map(x=>x.id).sort().join(',')&&f.ops.clearRect>0&&f.ops.drawImage>0&&f.ops.stroke>0&&f.ops.fill>0;
  assert.equal(all.frames.length,91);assert(all.frames.every(valid),'every measured frame must actually redraw the same four living actors');
  assert(all.warm.length>=24);
  const stats=key=>{const a=rows.map(x=>x[key]).sort((a,b)=>a-b);return {median:a[Math.min(a.length-1,Math.floor(a.length*.5))],p95:a[Math.min(a.length-1,Math.floor(a.length*.95))]};};
  const t=stats('interval'),cpu=stats('paintMs'),cacheBuilds=[...new Set(all.frames.map(x=>x.cache))],backings=[...new Set(all.frames.map(x=>x.backing.join('x')))],cacheKeys=[...new Set(all.frames.map(x=>x.cacheKey))];
  assert.equal(cacheBuilds.length,1,'cache must be warmed, not rebuilt during measurement');assert.equal(backings.length,1);assert.deepEqual(cacheKeys,backings);
  assert.deepEqual(all.frames[0].actors,all.frames.at(-1).actors,'fixed rendered actor pose unchanged');
  report.perf[name]={frames:rows.length,paintedFrames:all.frames.length,warmupFrames:all.warm.length,medianMs:t.median,p95Ms:t.p95,paintCpuMedianMs:cpu.median,paintCpuP95Ms:cpu.p95,fourAliveFrames:rows.filter(x=>x.alive===4).length,rosters:[...new Set(rows.map(x=>x.ids.join(',')))],rounds:[...new Set(rows.map(x=>x.round))],backings,cacheBuilds,cacheKeys,actualPaints:all.frames.every(valid),fixedInputHash:report.fixedInput.hash,actorPose:all.frames[0].actors,raw:rows};
  report.screens[name+'Fixed']=await measure();report.screens[name+'Fixed'].rasterHash=hash(await raster());
  await p.screenshot({path:out+'/'+name+'-fixed-redraw-full.png'});
 };
 await sample('A',true);await sample('B',false);
 report.serverDiagnostic=await p.evaluate(()=>({...window.__qaNetwork}));
 report.serverDiagnostic.note='live server messages after capture; not live render or physics performance';
 assert.equal(hash(JSON.stringify(await p.evaluate(()=>window.__qaFixed))),report.fixedInput.hash);
 // CDP identifies actual installed fonts used for the Chinese HUD.
 try{const c=await ctx.newCDPSession(p);await c.send('DOM.enable');await c.send('CSS.enable');const {root}=await c.send('DOM.getDocument');for(const selector of ['#stageTitle','#touchGuard','.hud-name']){const {nodeId}=await c.send('DOM.querySelector',{nodeId:root.nodeId,selector});if(nodeId)report.font[selector]=await c.send('CSS.getPlatformFontsForNode',{nodeId});}await c.detach();}catch(e){report.font.cdpError=e.message;}
 const A=report.screens.A,B=report.screens.B,AL=report.screens.AFixed,BL=report.screens.BFixed,a=report.perf.A,b=report.perf.B;
 report.gate={exactPair:A.rasterHash===B.rasterHash&&A.time===B.time&&A.actors.length===4,larger:BL.diameterCss>=AL.diameterCss*1.25,ports:BL.portsVisible&&B.portsVisible,controls:BL.buttons.every(x=>x.within&&x.uncovered)&&B.buttons.every(x=>x.within&&x.uncovered),noStretch:A.aspectError<.02&&B.aspectError<.02,comparable:a.frames>=60&&b.frames>=60&&a.rosters.length===1&&a.rosters.join()===b.rosters.join()&&a.rounds.join()===b.rounds.join()&&a.fourAliveFrames>=60&&b.fourAliveFrames>=60&&a.actualPaints&&b.actualPaints&&a.fixedInputHash===b.fixedInputHash&&JSON.stringify(a.actorPose)===JSON.stringify(b.actorPose)&&a.backings[0]!==b.backings[0]&&AL.actors.length===4&&BL.actors.length===4&&AL.time===BL.time&&AL.time===snapshot.time,performance:b.medianMs<=20&&b.medianMs<=a.medianMs+2&&b.p95Ms<=33.4&&b.p95Ms<=Math.max(25,a.p95Ms+4),noErrors:report.errors.filter(e=>!/WebGL|Error creating WebGL context/i.test(e)).length===0};
 console.log('RC1182_FIXED_RENDER '+JSON.stringify({A:{...AL,actors:AL.actors.length},B:{...BL,actors:BL.actors.length},fixedPair:{A:A.rasterHash,B:B.rasterHash,diameters:[A.diameterCss,B.diameterCss]},fixedInput:report.fixedInput,font:report.font,perf:{A:{...a,raw:undefined},B:{...b,raw:undefined}},serverDiagnostic:report.serverDiagnostic,gate:report.gate}));
 assert(Object.values(report.gate).every(Boolean),JSON.stringify(report.gate));
}finally{await fs.writeFile(out+'/results.json',JSON.stringify(report,null,2));await ctx?.close();await browser?.close();server.kill();}
