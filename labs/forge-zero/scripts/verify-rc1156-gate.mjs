import {chromium,devices} from 'playwright';
import fs from 'node:fs/promises';
import {spawn,execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const out='captures-nextgen/rc1177',url='http://127.0.0.1:31996',sleep=ms=>new Promise(r=>setTimeout(r,ms));
await fs.mkdir(out,{recursive:true});
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31996',HOST:'127.0.0.1'},stdio:'inherit'});
const report={candidate:'RC1.178',device:'Chromium iPhone 13 emulation, 844x390 CSS pixels; NOT a physical iPhone',pair:'exact same rendered four-actor raster, CSS-only layout rescale; separate normal-speed performance and live screenshots',font:{},perf:{},screens:{},errors:[]};
let browser,ctx;
try{
 let healthy=false;for(let i=0;i<120;i++){try{healthy=(await(await fetch(url+'/health')).json()).version==='11.0-rc1.138';if(healthy)break;}catch{}await sleep(100);}assert(healthy);
 try{report.font.installedZh=execFileSync('fc-list',[':lang=zh','family'],{encoding:'utf8'}).trim().split('\n').filter(Boolean);}catch(e){report.font.error=e.message;}
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--disable-webgl']});
 ctx=await browser.newContext({...devices['iPhone 13'],viewport:{width:844,height:390},screen:{width:844,height:390},recordVideo:{dir:out,size:{width:844,height:390}}});
 await ctx.addInitScript(()=>{
  const native=window.requestAnimationFrame.bind(window);window.__qaNativeRAF=native;window.__qaHold=false;
  window.requestAnimationFrame=fn=>native(function wrapped(t){if(window.__qaHold){native(wrapped);return;}fn(t);});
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
 await tap('#dynamicOverlayBtn');
 await wait(()=>{const d=window.SPINBREAK_SPIN_DIAGNOSTICS;return d?.castSteel&&d.actors?.length===4&&d.actors.every(a=>a.alive)&&d.time>=.25;});
 const round=await p.evaluate(()=>window.SPINBREAK_SPIN_DIAGNOSTICS.round);
 const layout=async baseline=>p.evaluate(b=>{document.body.toggleAttribute('data-rc1178-baseline',b);},baseline);
 const measure=()=>p.evaluate(()=>{
  const d=window.SPINBREAK_SPIN_DIAGNOSTICS,c=document.getElementById('stage'),r=c.getBoundingClientRect(),f=document.getElementById('stageFrame').getBoundingClientRect(),hud=document.getElementById('fightHud').getBoundingClientRect(),box=r=>({x:r.x,y:r.y,width:r.width,height:r.height,right:r.right,bottom:r.bottom});
  const button=id=>{const e=document.getElementById(id),b=e.getBoundingClientRect(),points=[[.5,.5],[.2,.2],[.8,.8]],hits=points.every(([x,y])=>e.contains(document.elementFromPoint(b.x+b.width*x,b.y+b.height*y)));return {id,rect:box(b),within:b.width>=48&&b.height>=48&&b.x>=0&&b.y>=0&&b.right<=innerWidth+.5&&b.bottom<=innerHeight+.5,uncovered:hits};};
  return {viewport:[innerWidth,innerHeight],dpr:devicePixelRatio,touch:navigator.maxTouchPoints,round:d.round,time:d.time,actors:d.actors,world:d.world,stage:box(r),frame:box(f),hud:box(hud),fit:d.castFrame,diameterCss:440.8*r.width/d.world.width,outerDiameterCss:522.4*r.width/d.world.width,aspectError:Math.abs(r.width/r.height-d.world.width/d.world.height)/(d.world.width/d.world.height),portsVisible:d.world.width/2>=287&&d.world.height/2>=266&&r.x>=0&&r.y>=0&&r.right<=innerWidth+.5&&r.bottom<=innerHeight+.5,buttons:['touchTarget','touchGuard','touchCounter','touchBurst'].map(button)};
 });
 const raster=()=>p.evaluate(()=>document.getElementById('stage').toDataURL()+'|'+document.getElementById('combatCues').toDataURL());
 const hash=x=>createHash('sha256').update(x).digest('hex');
 // Freeze only the browser's animation callbacks, not server state. Both images
 // contain the exact same raster and actor diagnostics. No gameplay code altered.
 await p.evaluate(()=>{window.__qaHold=true;});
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
 // Live frame intervals: same foreground context, same round and roster,
 // exclude switch/cache warm-up and do not mix desktop or still captures.
 const sample=async(name,baseline)=>{
  await layout(baseline);await sleep(350);
  const result=await p.evaluate(()=>new Promise(resolve=>{
   const native=window.__qaNativeRAF,begin=performance.now(),rows=[];let last=null,prev=null;
   function frame(t){const d=window.SPINBREAK_SPIN_DIAGNOSTICS,m=window.SPINBREAK_3D_BRIDGE.getMeta();
    if(d!==prev&&d?.castSteel&&d.actors?.length===4&&m.room?.status==='playing'){
     if(last!==null)rows.push({interval:t-last,alive:d.actors.filter(a=>a.alive).length,ids:d.actors.map(a=>a.id).sort(),round:d.round,cache:d.castFrame?.builds});last=t;prev=d;
    }
    if(t-begin>=1800)resolve(rows);else native(frame);
   }native(frame);
  }));
  const a=result.map(x=>x.interval).sort((a,b)=>a-b),pct=f=>a[Math.min(a.length-1,Math.floor(a.length*f))]??null;
  report.perf[name]={frames:a.length,medianMs:pct(.5),p95Ms:pct(.95),fourAliveFrames:result.filter(x=>x.alive===4).length,rosters:[...new Set(result.map(x=>x.ids.join(',')))],rounds:[...new Set(result.map(x=>x.round))],cacheBuilds:[...new Set(result.map(x=>x.cache))],raw:result};
  report.screens[name+'Live']=await measure();await p.screenshot({path:out+'/'+name+'-live-full.png'});
 };
 await sample('A',true);await sample('B',false);
 // CDP identifies actual installed fonts used for the Chinese HUD.
 try{const c=await ctx.newCDPSession(p);await c.send('DOM.enable');await c.send('CSS.enable');const {root}=await c.send('DOM.getDocument');for(const selector of ['#stageTitle','#touchGuard','.hud-name']){const {nodeId}=await c.send('DOM.querySelector',{nodeId:root.nodeId,selector});if(nodeId)report.font[selector]=await c.send('CSS.getPlatformFontsForNode',{nodeId});}await c.detach();}catch(e){report.font.cdpError=e.message;}
 const A=report.screens.A,B=report.screens.B,AL=report.screens.ALive,BL=report.screens.BLive,a=report.perf.A,b=report.perf.B;
 report.gate={exactPair:A.rasterHash===B.rasterHash&&A.time===B.time&&A.actors.length===4,larger:BL.diameterCss>=AL.diameterCss*1.25,ports:BL.portsVisible&&B.portsVisible,controls:BL.buttons.every(x=>x.within&&x.uncovered)&&B.buttons.every(x=>x.within&&x.uncovered),noStretch:A.aspectError<.02&&B.aspectError<.02,comparable:a.frames>=60&&b.frames>=60&&a.rosters.length===1&&a.rosters.join()===b.rosters.join()&&a.rounds.join()===b.rounds.join()&&a.fourAliveFrames>=60&&b.fourAliveFrames>=60,performance:b.medianMs<=20&&b.medianMs<=a.medianMs+2&&b.p95Ms<=33.4&&b.p95Ms<=Math.max(25,a.p95Ms+4),noErrors:report.errors.filter(e=>!/WebGL|Error creating WebGL context/i.test(e)).length===0};
 console.log('RC1178_LAYOUT '+JSON.stringify({A:{...AL,actors:AL.actors.length},B:{...BL,actors:BL.actors.length},fixedPair:{A:A.rasterHash,B:B.rasterHash,diameters:[A.diameterCss,B.diameterCss]},font:report.font,perf:{A:{...a,raw:undefined},B:{...b,raw:undefined}},gate:report.gate}));
 assert(Object.values(report.gate).every(Boolean),JSON.stringify(report.gate));
}finally{await fs.writeFile(out+'/results.json',JSON.stringify(report,null,2));await ctx?.close();await browser?.close();server.kill();}
