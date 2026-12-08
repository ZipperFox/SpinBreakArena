import {chromium} from 'playwright';
import fs from 'node:fs/promises';import path from 'node:path';import {spawn} from 'node:child_process';import assert from 'node:assert/strict';
const out=path.resolve('captures-nextgen/short-readable-approach'),url='http://127.0.0.1:31981',sleep=ms=>new Promise(r=>setTimeout(r,ms));await fs.mkdir(out,{recursive:true});
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31981',HOST:'127.0.0.1'},stdio:'inherit'});let browser,ctx;
const report={rounds:[],errors:[],rule:'same first rival, side -30; wait-cut, wrong angle, direct chase; no fixtures or rerolls; recognition uses shown motion only, time to last observed viable choice (not station time); ordinary separate'};
const keys=[['ArrowRight'],['ArrowRight','ArrowDown'],['ArrowDown'],['ArrowDown','ArrowLeft'],['ArrowLeft'],['ArrowLeft','ArrowUp'],['ArrowUp'],['ArrowUp','ArrowRight']];
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y),mag=a=>Math.hypot(a.x,a.y),dot=(a,b)=>a.x*b.x+a.y*b.y,normal=a=>{let m=mag(a);return m>.001?{x:a.x/m,y:a.y/m}:null;},angle=a=>(Math.round(Math.atan2(a.y,a.x)/(Math.PI/4))+8)%8,dir=i=>({x:Math.cos(i*Math.PI/4),y:Math.sin(i*Math.PI/4)});
function clear(a,b){const dx=b.x-a.x,dy=b.y-a.y,l=dx*dx+dy*dy;if(l<1)return false;return [-128,128].every(y=>{const u=Math.max(0,Math.min(1,(-a.x*dx+(y-a.y)*dy)/l));return Math.hypot(a.x+u*dx,a.y+u*dy-y)>34;});}
try{
 let healthy=false;for(let i=0;i<150;i++){try{if((await(await fetch(url+'/health')).json()).version==='11.0-rc1.98'){healthy=true;break;}}catch{}await sleep(150);}assert(healthy);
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
 await p.evaluate(()=>{const cues=window.SPINBREAK_CUES,draw=cues.draw.bind(cues),frames=[],hits=new Map();window.__qa198={frames,hits,last:null};cues.draw=(s,project,w,h)=>{const ret=draw(s,project,w,h),f=s.latest;if(!f||!['playing','results'].includes(s.room?.status))return ret;const d=cues.diagnostic(),row={round:s.room.round,t:f.time,wall:performance.now(),actors:f.fighters.map(a=>({id:a.id,x:a.x,y:a.y,alive:a.alive,rail:a.rail,project:project(a)})),aim:d.chargeAim,renderer:window.SPINBREAK_SPIN_DIAGNOSTICS?.renderer};frames.push(row);window.__qa198.last=row;for(const e of d.renderedEvents||[])if(e.kind==='hit'&&!hits.has(e.seq))hits.set(e.seq,{...e,t:f.time,round:s.room.round});return ret;};});
 await p.locator('#shortScoreMode').check();await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.shortMode===true);


 const code=(await read()).room.code;let initial=null;
 const originalTip='SPACE 直追；WASD／方向鍵＋SPACE 定向切入。手機點按衝鋒直追，拖曳方向後放開切入；槽內方向＋衝鋒可預備一次。';
 report.shortTip=await p.locator('#battleTip').innerText();
 for(const mode of ['wait-cut','wrong','chase','ordinary']){
  const sentStart=sent.length;if(mode==='wait-cut'||mode==='ordinary')await tap('#dynamicOverlayBtn');await wait(()=>['playing','results'].includes(window.SPINBREAK_3D_BRIDGE.getMeta().room?.status));const meta=await read(),round=meta.room.round,host=meta.ownId;assert.equal(meta.room.code,code);
  let sawRail=false,exit=null,station=null,decision=null,last=-1,held=null,lastSwitch=0,history=[],recognition=null,seenSince=null,lastChoice=null,choiceCount=0,approachFrames=0,keysUsed=[];
  async function setAim(a,t){if(held===a)return;for(const k of held===null?[]:keys[held])await p.keyboard.up(k);held=a;for(const k of held===null?[]:keys[held])await p.keyboard.down(k);keysUsed.push({t,aim:a});lastSwitch=t;}
  for(let i=0;i<5500&&!wire.some(x=>x.t==='result'&&x.round===round);i++){
   const f=await p.evaluate(()=>window.__qa198.last);if(f?.round===round&&f.t!==last){last=f.t;const a=f.actors.find(x=>x.id===host),b=f.actors.find(x=>x.id==='bot0');if(a?.rail)sawRail=true;
    if(a&&b){history.push({t:f.t,a,b,wall:f.wall});while(history.length>1&&f.t-history[0].t>.22)history.shift();}
    const past=history[0],dt=past?f.t-past.t:0,vel=dt>.12&&a?{x:(a.x-past.a.x)/dt,y:(a.y-past.a.y)/dt}:null,oppVel=dt>.12&&b?{x:(b.x-past.b.x)/dt,y:(b.y-past.b.y)/dt}:null;
    // Recognition based only on shown positions, not server plan phase.
    // The approach must be visibly coherent for .18 s, starting at the
    // east flank, moving diagonally toward the inside.
    const heading=oppVel&&normal(oppVel),visible=b?.alive&&!b.rail&&b.x>70&&b.x<220&&heading&&mag(oppVel)>=40&&mag(oppVel)<=150&&dot(heading,{x:-.65,y:-Math.sqrt(1-.65*.65)})>.88;
    if(visible){seenSince??=f.t;approachFrames++;if(!recognition&&f.t-seenSince>=.18&&b.x>110)recognition={t:f.t,wall:f.wall,a,b,oppVel,visibleSince:seenSince};}else seenSince=null;
    if(!exit&&sawRail&&a?.alive&&!a.rail&&Math.abs(a.x)>115&&Math.abs(a.x)<212&&mag(a)<214&&vel){exit={t:f.t,wall:f.wall,a,b,vel};station={x:100,y:-35};}
    if(exit&&a?.alive&&b?.alive&&!a.rail&&vel&&!decision){
     const d=dist(a,station),speed=mag(vel);
     if((mode==='wait-cut'||mode==='wrong')&&f.t-exit.t<5&&f.t-lastSwitch>.12){
      const to={x:station.x-a.x,y:station.y-a.y},travel=normal(vel),toward=normal(to),stop=speed>35&&(d<speed*speed/(2*360)+25||travel&&toward&&dot(travel,toward)<.15);
      await setAim(stop?angle({x:-vel.x,y:-vel.y}):d>22?angle(to):null,f.t);
     }
     const distance=dist(a,b),point=heading?{x:b.x+heading.x*25,y:b.y+heading.y*25}:b,aim=angle({x:point.x-a.x,y:point.y-a.y});
     // A visible opportunity is not a predicted hit; it means ready own
     // rotor, a clear direction and reachable separation. Require the
     // existing direction notch and two consecutive observations.
     const viable=recognition&&visible&&f.aim&&distance>=58&&distance<=155&&clear(a,point)&&mag(point)<205&&dot(dir(aim),normal({x:point.x-a.x,y:point.y-a.y}))>.90;
     if(viable){choiceCount++;lastChoice={t:f.t,wall:f.wall,a,b,aim,point,elapsed:f.t-recognition.t};}
     if(mode==='ordinary'&&distance>65&&distance<135&&clear(a,b)){decision={t:f.t,a,b,mode:'ordinary'};await p.keyboard.press('Space');}
     if(mode==='chase'&&recognition&&distance>65&&distance<140&&clear(a,b)){decision={t:f.t,wall:f.wall,a,b,aim:angle({x:b.x-a.x,y:b.y-a.y}),point:b};await setAim(decision.aim,f.t);await p.keyboard.press('Space');await setAim(null,f.t);}
     if((mode==='wait-cut'||mode==='wrong')&&viable&&choiceCount>=2&&lastChoice.elapsed>=.90){
      const chosen=mode==='wrong'?(aim+4)%8:aim;decision={...lastChoice,good:aim,aim:chosen};await setAim(chosen,f.t);await p.keyboard.press('Space');await setAim(null,f.t);
     }
    }
    if(a&&(!a.alive||a.rail)&&held!==null)await setAim(null,f.t);
   }await sleep(25);
  }
  await setAim(null,last);const result=wire.find(x=>x.t==='result'&&x.round===round);assert(result);await wait(()=>{const e=document.getElementById('centerOverlay');return e.classList.contains('match-results')&&!e.classList.contains('hidden');},undefined,12000);
  const events=wire.filter(x=>x.t==='event'&&x.round===round),ticks=wire.filter(x=>x.t==='tick'&&x.round===round),inputs=sent.slice(sentStart).filter(x=>x.t==='input'&&x.charge||x.t==='light_control'),acks=wire.filter(x=>x.t==='charge_ack'&&x.round===round);
  const load=ticks[0].fighters.map(f=>({id:f.id,top:f.top,build:f.build,launch:f.launch,x:f.x,y:f.y,vx:f.vx,vy:f.vy}));if(initial)assert.deepEqual(load,initial);else initial=load;
  const view=await p.evaluate(r=>({frames:window.__qa198.frames.filter(x=>x.round===r),hits:[...window.__qa198.hits.values()].filter(x=>x.round===r),overlay:document.getElementById('centerOverlay').innerText,scoreHidden:document.getElementById('shortScoreBoard').hidden,tip:document.getElementById('battleTip').innerText}),round);
  const bot=t=>t.fighters.find(x=>x.id==='bot0'),commit=ticks.find(t=>bot(t)?.shortApproach?.phase==='committed'),end=ticks.find(t=>bot(t)?.shortApproach?.phase==='done'),plan=bot(ticks.at(-1)).shortApproach;
  const charge=events.find(e=>e.kind==='charge'&&e.id===host),ack=acks.find(a=>a.accepted),award=result.shortScore?.awards.find(a=>a.id===host),hit=award&&events.find(e=>e.kind==='hit'&&e.seq===award.hitSeq),paint=hit&&view.hits.find(e=>e.seq===hit.seq&&e.sparks>0);
  const actual=!!(decision&&charge?.routeObservation?.manualDirection&&charge.routeObservation.aim===decision.aim&&charge.routeObservation.leadSeconds===0&&ack&&dot(dir(decision.aim),{x:charge.dx,y:charge.dz})>.9999);
  const proof=!!(actual&&hit&&paint&&hit.impactTier==='heavy'&&award.requestId===ack.requestId&&award.chargeSeq===charge.seq&&hit.chargedIds?.length===1&&hit.at-charge.at<=.7501&&hit.contact.rebound>0);
  const contact=charge&&events.find(e=>e.kind==='hit'&&(e.id===host||e.otherId===host)&&e.at>=charge.at&&e.at-charge.at<=.7501);
  const window=recognition&&lastChoice?{sim:lastChoice.t-recognition.t,wall:(lastChoice.wall-recognition.wall)/1000,lastChoice}:null;
  const recognized=!!(recognition&&commit&&recognition.t>=commit.time-.25&&(!end||recognition.t<=end.time+.05));
  const row={mode,room:code,round,host,load,exit,station,recognition,recognized,approachFrames,window,choiceCount,decision,commit:commit?.time,end:end?.time,plan,charge,ack,award,hit,paint,contact,proof,actual,keysUsed,inputs,result,finishTime:ticks.at(-1)?.time,view,events,ticks};report.rounds.push(row);
  console.log('RC198_CASE '+JSON.stringify({...row,view:{overlay:view.overlay,scoreHidden:view.scoreHidden,tip:view.tip},events:undefined,ticks:undefined,inputs:inputs.slice(0,5)}));
  if(mode==='wait-cut'||mode==='wrong'){await tap('#dynamicOverlayBtn');await wait(r=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.round>r,round);}
  if(mode==='chase'){await tap('#btnAgain');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='lobby');await p.locator('#shortScoreMode').uncheck();await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.shortMode===false);}
 }
 const [A,W,C,O]=report.rounds;
 const readable=r=>!!(r.recognized&&r.window?.sim>=.90&&r.window.wall>=.85&&r.choiceCount>=2);
 const comparable=!!(A.recognition&&W.recognition&&dist(A.recognition.b,W.recognition.b)<40&&dot(normal(A.recognition.oppVel),normal(W.recognition.oppVel))>.94);
 const wrong=!!(W.actual&&!W.contact&&!W.award);
 const ordinary=!!(!O.result.shortScore&&O.view.scoreHidden&&!O.plan&&O.ack?.accepted&&O.charge?.routeObservation?.mode==='direct'&&O.view.tip===originalTip);
 const tip=report.shortTip.includes('單按 SPACE 沿滑行方向')&&!report.shortTip.includes('直追');
 report.gate={defaultOff:report.defaultOff,readable:readable(A),repeat:readable(W),comparable,real:A.proof,wrong,ordinary,tip,pass:report.defaultOff&&readable(A)&&readable(W)&&comparable&&A.proof&&wrong&&ordinary&&tip&&report.errors.length===0};console.log('RC198_GATE '+JSON.stringify(report.gate));
}finally{await fs.writeFile(path.join(out,'results.json'),JSON.stringify(report,null,2));await ctx?.close();await browser?.close();server.kill();}
