import {chromium} from 'playwright';
import fs from 'node:fs/promises';import path from 'node:path';import {spawn} from 'node:child_process';import assert from 'node:assert/strict';
// Wire event.at is seconds rounded to four decimals by server.js.
// Convert each timestamp independently to integer 0.1 ms units, then subtract.
// No tolerance or relaxed threshold: exactly 1000 units (100 ms) is required.
const wireTimeUnits=t=>Number.isFinite(t)?Math.round(t*10000):null;
const wireTimeGap=(a,b)=>{const x=wireTimeUnits(a),y=wireTimeUnits(b);return x===null||y===null?null:Math.abs(y-x);};
const distinctChargeTimes=(a,b)=>{const gap=wireTimeGap(a,b);return gap!==null&&gap>=1000;};
assert.equal(wireTimeGap(1.6667,1.7667),1000);
assert.equal(distinctChargeTimes(1.6667,1.7667),true);
assert.equal(distinctChargeTimes(1.7667,1.6667),true);
assert.equal(wireTimeGap(1.6667,1.7666),999);
assert.equal(distinctChargeTimes(1.6667,1.7666),false);
assert.equal(distinctChargeTimes(1.6667,1.75),false);
assert.equal(distinctChargeTimes(1.6667,1.7668),true);
assert.equal(distinctChargeTimes(1.6667,1.6667),false);
assert.equal(distinctChargeTimes(undefined,1.7667),false);
console.log('RC1102_TIME_BOUNDARY '+JSON.stringify({exact100ms:wireTimeGap(1.6667,1.7667),below100ms:wireTimeGap(1.6667,1.7666),thresholdUnits:1000,pass:true}));
const out=path.resolve('captures-nextgen/rc1102-crossing-floor'),url='http://127.0.0.1:31991',sleep=ms=>new Promise(r=>setTimeout(r,ms));await fs.mkdir(out,{recursive:true});
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31991',HOST:'127.0.0.1'},stdio:'inherit'});let browser,ctx;
const report={rounds:[],errors:[],rule:'natural first rival, fixed two visible floor seams; cut and wrong at entry, repeat at exit; 125ms screen samples, 100ms reaction plus 250ms direction hold; no hidden state, fixed delay after recognition or rerolls; ordinary separate'};
const keys=[['ArrowRight'],['ArrowRight','ArrowDown'],['ArrowDown'],['ArrowDown','ArrowLeft'],['ArrowLeft'],['ArrowLeft','ArrowUp'],['ArrowUp'],['ArrowUp','ArrowRight']];
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y),mag=a=>Math.hypot(a.x,a.y),dot=(a,b)=>a.x*b.x+a.y*b.y,normal=a=>{let m=mag(a);return m>.001?{x:a.x/m,y:a.y/m}:null;},angle=a=>(Math.round(Math.atan2(a.y,a.x)/(Math.PI/4))+8)%8,dir=i=>({x:Math.cos(i*Math.PI/4),y:Math.sin(i*Math.PI/4)});
function clear(a,b){const dx=b.x-a.x,dy=b.y-a.y,l=dx*dx+dy*dy;if(l<1)return false;return [-128,128].every(y=>{const u=Math.max(0,Math.min(1,(-a.x*dx+(y-a.y)*dy)/l));return Math.hypot(a.x+u*dx,a.y+u*dy-y)>34;});}
try{
 let healthy=false;for(let i=0;i<150;i++){try{if((await(await fetch(url+'/health')).json()).version==='11.0-rc1.102'){healthy=true;break;}}catch{}await sleep(150);}assert(healthy);
 browser=await chromium.launch({headless:true,args:['--disable-webgl']});ctx=await browser.newContext({viewport:{width:1280,height:800},recordVideo:{dir:out,size:{width:1280,height:800}}});
 await ctx.addInitScript(()=>{localStorage.setItem('spinbreak-graphics-quality','low');localStorage.setItem('spinbreak-portrait-hint-v2','1');});
 const p=await ctx.newPage(),wire=[],sent=[];p.on('pageerror',e=>{if(!/WebGL|Error creating WebGL context/i.test(e.message))report.errors.push(String(e));});p.on('websocket',ws=>{ws.on('framesent',f=>{try{sent.push(JSON.parse(String(f.payload)));}catch{}});ws.on('framereceived',f=>{try{wire.push(JSON.parse(String(f.payload)));}catch{}});});
 const read=()=>p.evaluate(()=>window.SPINBREAK_3D_BRIDGE.getMeta()),wait=(f,a,t=35000)=>p.waitForFunction(f,a,{timeout:t,polling:35}),tap=id=>p.locator(id).click({timeout:10000});
 await p.goto(url);await wait(()=>window.SPINBREAK_BOOT?.state.catalog==='ready'&&!document.getElementById('btnCreate').disabled);await tap('#overlayPlay');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.code);
 await p.selectOption('#botCount','1');await p.selectOption('#chaosSelect','off');await p.selectOption('#arenaSelect','colosseum');await p.selectOption('#cameraMode','arena');
 await p.locator('.settings-fold summary').click();await p.locator('#combatText').uncheck();await p.locator('.settings-fold summary').click();
 await p.locator('.workshop-fold summary').click();await p.selectOption('#bladeSelect','phoenix');await p.selectOption('#ratchetSelect','wide7');await p.selectOption('#bitSelect','taper');await p.selectOption('#coreSelect','alloy');await p.locator('.workshop-fold summary').click();
 await p.locator('#duelExchange').setChecked(false);await p.locator('#launchObserve').setChecked(false);await tap('#duelRouteDock button[data-route="side"]');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.players[0]?.launch?.angle===-30);
 report.defaultOff=!(await read()).room.shortMode&&!(await p.locator('#shortScoreMode').isChecked())&&await p.locator('#shortScoreBoard').isHidden();assert(report.defaultOff);
 await p.evaluate(()=>{const cues=window.SPINBREAK_CUES,draw=cues.draw.bind(cues),frames=[],hits=new Map();window.__qa1102={frames,hits,last:null};cues.draw=(s,project,w,h)=>{const ret=draw(s,project,w,h),f=s.latest;if(!f||!['playing','results'].includes(s.room?.status))return ret;const d=cues.diagnostic(),row={round:s.room.round,t:f.time,wall:performance.now(),actors:f.fighters.map(a=>({id:a.id,x:a.x,y:a.y,alive:a.alive,rail:a.rail,project:project(a)})),floor:window.SPINBREAK_COLOSSEUM_LAYOUT.crossingVisible(s.room)?window.SPINBREAK_COLOSSEUM_LAYOUT.crossingLines.map(l=>({id:l.id,a:project({x:l.a[0]*40,y:l.a[1]*40,h:0}),b:project({x:l.b[0]*40,y:l.b[1]*40,h:0})})):[],aim:d.chargeAim,renderer:window.SPINBREAK_SPIN_DIAGNOSTICS?.renderer};frames.push(row);window.__qa1102.last=row;for(const e of d.renderedEvents||[])if(e.kind==='hit'&&!hits.has(e.seq))hits.set(e.seq,{...e,t:f.time,round:s.room.round});return ret;};});
 await p.locator('#shortScoreMode').check();await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.shortMode===true);



 const code=(await read()).room.code;let initial=null,rival=null;
 const originalTip='SPACE 直追；WASD／方向鍵＋SPACE 定向切入。手機點按衝鋒直追，拖曳方向後放開切入；槽內方向＋衝鋒可預備一次。';
 const shortTip=await p.locator('#battleTip').innerText(),routeHidden=await p.locator('#duelOpeningChoices').isHidden();
 // Read only screen-space positions actually used by the renderer and
 // the existing on-body direction mark. No simulation clock or metadata
 // is returned to the decision loop. Coarse 250 ms cadence.
 const screen=round=>p.evaluate(round=>{const f=window.__qa1102.last;if(!f||f.round!==round)return null;const a=f.actors.find(x=>x.id==='P1'),b=f.actors.find(x=>x.id==='bot0');if(!a||!b)return null;return {wall:performance.now(),a:{...a.project,alive:a.alive,rail:a.rail},b:{...b.project,alive:b.alive},floor:f.floor,ready:!!f.aim};},round);
 for(const mode of ['cut','wrong','repeat','ordinary']){
  const sentStart=sent.length;if(mode==='cut'||mode==='ordinary')await tap('#dynamicOverlayBtn');await wait(()=>['playing','results'].includes(window.SPINBREAK_3D_BRIDGE.getMeta().room?.status));const meta=await read(),round=meta.room.round,host=meta.ownId;assert.equal(meta.room.code,code);
  let recognition=null,decision=null,previous=null,first=null,lastChoice=null,observations=[],held=[];
  const press=async a=>{held=keys[a];for(const k of held)await p.keyboard.down(k);};
  const release=async()=>{for(const k of held)await p.keyboard.up(k);held=[];};
  for(let i=0;i<380&&!wire.some(x=>x.t==='result'&&x.round===round);i++){
   const f=await screen(round);if(f?.a.alive&&f.b.alive){
    first??=f;observations.push(f);
    const dx=f.b.x-f.a.x,dy=f.b.y-f.a.y;
    if(!recognition&&previous&&f.b.x<previous.b.x-3&&f.b.y>previous.b.y+2&&dx>15&&dy< -15)recognition=f;
    const elapsed=recognition?(f.wall-recognition.wall)/1000:0;
    const wanted=mode==='repeat'?'exit':'entry',line=f.floor.find(l=>l.id===wanted),prior=previous?.floor.find(l=>l.id===wanted);
    const side=(p,l)=>((l.b.x-l.a.x)*(p.y-l.a.y)-(l.b.y-l.a.y)*(p.x-l.a.x))/Math.hypot(l.b.x-l.a.x,l.b.y-l.a.y);
    if(recognition&&line&&prior&&side(previous.b,prior)<0&&side(f.b,line)>=0&&f.b.x<previous.b.x&&f.b.y>previous.b.y)lastChoice={...f,elapsed,mark:wanted};
    if(!decision&&mode!=='ordinary'&&lastChoice?.wall===f.wall&&f.ready&&elapsed>=.20){
      const cutAim=0,aim=mode==='wrong'?1:cutAim;
      decision={...f,elapsed,aim,cutAim,action:mode==='wrong'?'wrong-angle':'cut',seamCross:lastChoice,mark:wanted};
      await sleep(100);
      await press(aim);
      await sleep(250);
      decision.keyWall=await p.evaluate(()=>performance.now());
      await p.keyboard.press('Space');
      await release();
      await p.screenshot({path:path.join(out,mode+'-decision.png')});
    }
    if(!decision&&mode==='ordinary'&&!f.a.rail&&Math.hypot(dx,dy)>65&&Math.hypot(dx,dy)<130){decision={...f,action:'ordinary'};await p.keyboard.press('Space');}
    previous=f;
   }await sleep(125);
  }
  await release();
  const result=wire.find(x=>x.t==='result'&&x.round===round);assert(result);await wait(()=>{const e=document.getElementById('centerOverlay');return e.classList.contains('match-results')&&!e.classList.contains('hidden');},undefined,12000);
  const events=wire.filter(x=>x.t==='event'&&x.round===round),ticks=wire.filter(x=>x.t==='tick'&&x.round===round),inputs=sent.slice(sentStart).filter(x=>x.t==='input'&&x.charge||x.t==='light_control'),acks=wire.filter(x=>x.t==='charge_ack'&&x.round===round);
  const load=ticks[0].fighters.map(f=>({id:f.id,top:f.top,build:f.build,launch:f.launch,x:f.x,y:f.y,vx:f.vx,vy:f.vy,rpm:f.rpm})),bot=load.find(x=>x.id==='bot0'),botLoad={top:bot.top,build:bot.build,launch:bot.launch};if(rival)assert.deepEqual(botLoad,rival);else rival=botLoad;if(mode!=='ordinary'){if(initial)assert.deepEqual(load,initial);else initial=load;}
  const view=await p.evaluate(r=>({frames:window.__qa1102.frames.filter(x=>x.round===r),hits:[...window.__qa1102.hits.values()].filter(x=>x.round===r),overlay:document.getElementById('centerOverlay').innerText,scoreHidden:document.getElementById('shortScoreBoard').hidden,tip:document.getElementById('battleTip').innerText}),round);
  const charge=events.find(e=>e.kind==='charge'&&e.id===host),ack=acks.find(a=>a.accepted),award=result.shortScore?.awards.find(a=>a.id===host),hit=award&&events.find(e=>e.kind==='hit'&&e.seq===award.hitSeq),paint=hit&&view.hits.find(e=>e.seq===hit.seq&&e.sparks>0);
  const actual=!!(decision&&charge?.routeObservation?.manualDirection&&charge.routeObservation.aim===decision.aim&&charge.routeObservation.leadSeconds===0&&ack&&dot(dir(decision.aim),{x:charge.dx,y:charge.dz})>.9999);
  const after=charge?.routeObservation?.after,before=charge?.routeObservation?.actors?.find(a=>a.id===host),aligned=charge?.routeObservation?.alignedOnset;
  const actualVelocity=after?{x:after.vx,y:after.vy}:null;
  const aimError=decision&&actualVelocity&&mag(actualVelocity)>0?Math.acos(Math.max(-1,Math.min(1,dot(dir(decision.aim),normal(actualVelocity)))))*180/Math.PI:null;
  const deltaV=before&&after?Math.hypot(after.vx-before.vx,after.vy-before.vy):null;
  const directionOK=!!(actual&&aligned&&aimError!==null&&aimError<1&&deltaV!==null&&deltaV<=aligned.budget+1e-5);
  const preFrame=decision&&view.frames.reduce((best,f)=>!best||Math.abs(f.wall-decision.wall)<Math.abs(best.wall-decision.wall)?f:best,null),preActor=preFrame?.actors.find(a=>a.id===host);
  const drift=before&&preActor?{x:before.x-preActor.x,y:before.y-preActor.y,velocity:{x:before.vx,y:before.vy}}:null;
  const rivalAtCharge=charge?.routeObservation?.actors?.find(a=>a.id==='bot0');
  const proof=!!(directionOK&&hit&&paint&&hit.impactTier==='heavy'&&award.requestId===ack.requestId&&award.chargeSeq===charge.seq&&hit.chargedIds?.length===1&&hit.at-charge.at<=.7501&&hit.contact.rebound>0);
  const openingEnd=ticks.find(t=>t.fighters.find(x=>x.id==='bot0')?.arcadeOpening?.ended),firstContact=events.find(e=>e.kind==='hit'&&(e.id===host||e.otherId===host));
  const initialSpin=load.every(x=>x.rpm>0),earlyRail=events.some(e=>e.kind==='rail'&&e.at<=2.65);
  const wrongMiss=!!(mode==='wrong'&&directionOK&&!award&&!events.some(e=>e.kind==='hit'&&e.chargedIds?.includes(host)&&e.at>=charge.at&&e.at-charge.at<=.7501));
  const wallBeforeContact=!!(charge&&events.some(e=>e.kind==='wall'&&e.id===host&&e.at>=charge.at&&e.at<=(hit?.at??charge.at+.7501)));
  const latency=charge&&preFrame?{displayTime:preFrame.t,serverCharge:charge.at,displayToChargeMs:(charge.at-preFrame.t)*1000,decisionToKeyMs:decision.keyWall===undefined?null:decision.keyWall-decision.wall}:null;
  const row={mode,wallBeforeContact,latency,room:code,round,host,load,first,recognition,decision,lastChoice,openingEnd:openingEnd?.time,opening:openingEnd?.fighters.find(x=>x.id==='bot0')?.arcadeOpening,firstContact,initialSpin,earlyRail,charge,ack,award,hit,paint,actual,proof,aimError,deltaV,directionOK,drift,rivalAtCharge,wrongMiss,inputs,result,finishTime:ticks.at(-1)?.time,observations,view,events,ticks};report.rounds.push(row);
  console.log('RC1102_CASE '+JSON.stringify({...row,view:{overlay:view.overlay,scoreHidden:view.scoreHidden,tip:view.tip},events:undefined,ticks:undefined,observations:undefined,inputs:inputs.slice(0,5)}));
  if(mode==='cut'||mode==='wrong'){await tap('#dynamicOverlayBtn');await wait(r=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.round>r,round);}
  if(mode==='repeat'){await tap('#btnAgain');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='lobby');await p.locator('#shortScoreMode').uncheck();await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.shortMode===false);}
 }
 const [A,V,B,O]=report.rounds;
 const readOK=r=>!!(r.initialSpin&&!r.earlyRail&&r.recognition&&r.decision?.seamCross&&r.decision.elapsed>=.20&&!r.wallBeforeContact);
 const same=!!(A.recognition&&V.recognition&&B.recognition&&[V,B].every(r=>dist(r.recognition.b,A.recognition.b)<70));
 const ordinary=!!(O.first?.floor?.length===0&&!O.result.shortScore&&O.view.scoreHidden&&!O.opening&&O.ack?.accepted&&O.charge?.routeObservation?.mode==='direct'&&O.view.tip===originalTip);
 const distinct=!!(A.charge&&B.charge&&distinctChargeTimes(A.charge.at,B.charge.at));
 const matchedWrong=!!(A.charge&&V.charge&&wireTimeGap(A.charge.at,V.charge.at)<=2500&&A.decision?.mark==='entry'&&V.decision?.mark==='entry'&&B.decision?.mark==='exit');
 const tip=shortTip.includes('單按 SPACE 沿滑行方向')&&!shortTip.includes('直追');
 report.gate={defaultOff:report.defaultOff,routeHidden,readable:readOK(A),wrongReadable:readOK(V),repeat:readOK(B),same,real:A.proof&&B.proof,distinct,matchedWrong,chargeGapUnits:wireTimeGap(A.charge?.at,B.charge?.at),chargeTimes:[A.charge?.at,V.charge?.at,B.charge?.at],directionAll:[A,V,B].every(r=>r.directionOK),wrongMiss:V.wrongMiss,ordinary,tip,pass:report.defaultOff&&routeHidden&&readOK(A)&&readOK(V)&&readOK(B)&&same&&distinct&&matchedWrong&&(A.proof&&B.proof)&&[A,V,B].every(r=>r.directionOK)&&V.wrongMiss&&ordinary&&tip&&report.errors.length===0};console.log('RC1102_GATE '+JSON.stringify(report.gate));
}finally{await fs.writeFile(path.join(out,'results.json'),JSON.stringify(report,null,2));await ctx?.close();await browser?.close();server.kill();}
