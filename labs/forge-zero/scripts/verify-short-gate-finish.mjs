import {chromium} from 'playwright';
import fs from 'node:fs/promises';import path from 'node:path';import {spawn} from 'node:child_process';import assert from 'node:assert/strict';
const out=path.resolve('captures-nextgen/short-gate-finish'),sleep=ms=>new Promise(r=>setTimeout(r,ms));await fs.mkdir(out,{recursive:true});
let browser,ctx,server;const report={cases:[],errors:[],rule:'two natural short rounds same room first rival, no inputs and no rerolls; one ordinary room; fixed archived south KO only if missing natural gate, explicitly controlled'};
const run=async(fixed=false)=>{
 const url='http://127.0.0.1:'+(fixed?31901:31900);
 server=spawn(process.execPath,[...(fixed?['--require',path.resolve('labs/forge-zero/scripts/rc190-known-ko-fixture.cjs')]:[]),'server.js'],{env:{...process.env,PORT:fixed?'31901':'31900',HOST:'127.0.0.1',RC190_KO_OUT:out},stdio:'inherit'});
 let healthy=false;for(let i=0;i<150;i++){try{if((await(await fetch(url+'/health')).json()).version==='11.0-rc1.90'){healthy=true;break;}}catch{}await sleep(150);}assert(healthy);
 const dir=path.join(out,fixed?'controlled':'normal');await fs.mkdir(dir,{recursive:true});ctx=await browser.newContext({viewport:{width:1280,height:800},recordVideo:{dir,size:{width:1280,height:800}}});await ctx.addInitScript(()=>{localStorage.setItem('spinbreak-graphics-quality','low');localStorage.setItem('spinbreak-portrait-hint-v2','1');});
 const p=await ctx.newPage(),wire=[];p.on('pageerror',e=>{if(!/WebGL|Error creating WebGL context/i.test(e.message))report.errors.push(String(e));});p.on('websocket',ws=>ws.on('framereceived',f=>{try{wire.push(JSON.parse(String(f.payload)));}catch{}}));
 const read=()=>p.evaluate(()=>window.SPINBREAK_3D_BRIDGE.getMeta()),wait=(f,a,t=35000)=>p.waitForFunction(f,a,{timeout:t,polling:35}),tap=id=>p.locator(id).click({timeout:10000});
 await p.goto(url);await wait(()=>window.SPINBREAK_BOOT?.state.catalog==='ready'&&!document.getElementById('btnCreate').disabled);
 await tap('#overlayPlay');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.code);
 await p.selectOption('#botCount','1');await p.selectOption('#chaosSelect','off');await p.selectOption('#arenaSelect','colosseum');await p.selectOption('#cameraMode','arena');
 await p.locator('.settings-fold summary').click();await p.locator('#combatText').uncheck();await p.locator('.settings-fold summary').click();
 await p.locator('.workshop-fold summary').click();await p.selectOption('#bladeSelect','phoenix');await p.selectOption('#ratchetSelect','wide7');await p.selectOption('#bitSelect','taper');await p.selectOption('#coreSelect','alloy');await p.locator('.workshop-fold summary').click();
 await p.locator('#duelExchange').setChecked(false);await p.locator('#launchObserve').setChecked(false);await tap('#duelRouteDock button[data-route="central"]');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.players[0]?.launch?.angle===35);
 const defaultOff=!(await read()).room.shortMode&&!(await p.locator('#shortScoreMode').isChecked())&&await p.locator('#shortScoreBoard').isHidden();assert(defaultOff);
 await p.evaluate(()=>{const cues=window.SPINBREAK_CUES,draw=cues.draw.bind(cues),frames=[],events=[];window.__qa190={frames,events};window.addEventListener('spinbreak-impact',e=>events.push({event:e.detail,wall:performance.now()}));cues.draw=(s,project,w,h)=>{const ret=draw(s,project,w,h),f=s.latest;if(!f||!['playing','results'].includes(s.room?.status))return ret;const d=cues.diagnostic(),overlay=document.getElementById('centerOverlay'),diag=window.SPINBREAK_SPIN_DIAGNOSTICS;frames.push({round:s.room.round,t:f.time,wall:performance.now(),overlay:!!overlay&&!overlay.classList.contains('hidden')&&overlay.classList.contains('match-results'),actors:f.fighters.map(a=>({id:a.id,x:a.x,y:a.y,alive:a.alive,drawn:diag?.actors?.some(x=>x.id===a.id)})),renderer:diag?.renderer,draws:(d?.renderedEvents||[]).filter(x=>x.kind==='hit'||x.kind==='ko')});return ret;};});
 const runRound=async(mode,alreadyStarted=false)=>{
  if(!alreadyStarted)await tap('#dynamicOverlayBtn');
  await wait(()=>['playing','results'].includes(window.SPINBREAK_3D_BRIDGE.getMeta().room?.status));const meta=await read(),round=meta.room.round,host=meta.ownId;
  await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='results',undefined,mode==='ordinary'?110000:35000);
  await wait(()=>{const x=document.getElementById('centerOverlay');return !x.classList.contains('hidden')&&x.classList.contains('match-results');},undefined,12000);
  await sleep(250);
  const result=wire.find(x=>x.t==='result'&&x.round===round),ticks=wire.filter(x=>x.t==='tick'&&x.round===round),events=wire.filter(x=>x.t==='event'&&x.round===round);
  const data=await p.evaluate(r=>({frames:window.__qa190.frames.filter(x=>x.round===r),dispatched:window.__qa190.events.filter(x=>x.event.round===r),overlay:document.getElementById('centerOverlay').innerText,scoreHidden:document.getElementById('shortScoreBoard').hidden,markup:document.getElementById('centerOverlay').innerHTML}),round);
  const g=result?.shortGate,k=events.find(e=>e.seq===g?.seq&&e.kind==='ko'),draws=data.frames.flatMap(f=>f.draws.filter(x=>x.kind==='ko'&&x.shape==='short-gate-frame').map(x=>({draw:x,frame:f}))),first=draws[0],last=draws.at(-1),overlay=data.frames.find(f=>f.overlay),unique=[...new Set(draws.map(x=>x.draw.seq))];
  const hit=events.filter(e=>e.kind==='hit'&&(e.id===g?.id||e.otherId===g?.id)).at(-1),paintedHit=hit&&data.frames.find(f=>f.draws.some(x=>x.kind==='hit'&&x.seq===hit.seq&&x.sparks>0));
  const expected=g?(g.id===host?'己方':'對手')+' · '+(g.side==='south'?'南門':'北門')+'出界':null,order=expected?data.markup.indexOf(expected)<data.markup.indexOf('result-list'):true;
  const crossing=first?.frame.actors.find(x=>x.id===g?.id);
  const gateOK=!!g&&!!k&&k.gateConfirmed&&unique.length===1&&unique[0]===g.seq&&draws.every(x=>x.draw.sign===Math.sign(g.y)&&x.frame.t>=g.at-.005&&!x.frame.overlay)&&crossing?.alive===false&&crossing.drawn&&Math.abs(crossing.y)>255.2&&first.draw.segments===2&&!!overlay&&overlay.wall-first.frame.wall>=800&&last.frame.wall-first.frame.wall>=300&&data.overlay.includes(expected)&&order&&!!paintedHit;
  const nonGateOK=!g&&draws.length===0&&!data.overlay.includes('南門出界')&&!data.overlay.includes('北門出界')&&!!result;
  const ordinaryOK=mode==='ordinary'&&!result?.shortScore&&data.scoreHidden&&draws.length===0&&!data.overlay.includes('搶分短局')&&!!result?.results?.length;
  const row={mode,fixed,room:meta.room.code,round,defaultOff,initial:ticks[0]?.fighters.map(f=>({id:f.id,top:f.top,build:f.build,launch:f.launch})),result,gateEvent:k,gateOK,nonGateOK,ordinaryOK,unique,first,last,overlay,hit,paintedHit:paintedHit?{t:paintedHit.t,wall:paintedHit.wall,draw:paintedHit.draws.find(x=>x.seq===hit.seq)}:null,data,events,ticks};report.cases.push(row);
  console.log('RC190_CASE '+JSON.stringify({...row,data:{overlay:data.overlay,scoreHidden:data.scoreHidden},events:undefined,ticks:undefined}));await p.screenshot({path:path.join(dir,mode+'-result.png')});return row;
 };
 await p.locator('#shortScoreMode').check();await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.shortMode===true);
 await runRound(fixed?'controlled-gate':'natural-short-1');
 if(!fixed){
  const round=(await read()).room.round;await tap('#dynamicOverlayBtn');await wait(r=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.round>r,round);await runRound('natural-short-2',true);
  // Return to lobby through original sidebar control, disable short mode, same room.
  await tap('#btnAgain');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='lobby');await p.locator('#shortScoreMode').uncheck();await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.shortMode===false);await runRound('ordinary');
 }
 await ctx.close();ctx=null;server.kill();server=null;
};
try{
 browser=await chromium.launch({headless:true,args:['--disable-webgl']});await run(false);
 if(!report.cases.some(x=>!x.fixed&&x.mode.startsWith('natural')&&x.result?.shortGate))await run(true);
 const short=report.cases.filter(x=>x.mode!=='ordinary'),gates=short.filter(x=>x.result?.shortGate),non=short.filter(x=>!x.result?.shortGate);report.pass=gates.length>0&&gates.every(x=>x.gateOK)&&non.length>0&&non.every(x=>x.nonGateOK)&&report.cases.some(x=>x.ordinaryOK)&&report.errors.length===0;
 console.log('RC190_GATE '+JSON.stringify({pass:report.pass,naturalGate:gates.some(x=>!x.fixed),gates:gates.map(x=>[x.mode,x.gateOK]),non:non.map(x=>[x.mode,x.nonGateOK]),ordinary:report.cases.some(x=>x.ordinaryOK),errors:report.errors}));
}finally{await fs.writeFile(path.join(out,'results.json'),JSON.stringify(report,null,2));await ctx?.close();await browser?.close();server?.kill();}
