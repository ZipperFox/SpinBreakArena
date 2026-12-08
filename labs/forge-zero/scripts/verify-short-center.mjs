import {chromium} from 'playwright';
import fs from 'node:fs/promises';import path from 'node:path';import {spawn} from 'node:child_process';import assert from 'node:assert/strict';
const out=path.resolve('captures-nextgen/short-center'),url='http://127.0.0.1:31941',sleep=ms=>new Promise(r=>setTimeout(r,ms));await fs.mkdir(out,{recursive:true});
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31941',HOST:'127.0.0.1'},stdio:'inherit'});let browser,ctx;
const report={rounds:[],errors:[],rule:'natural first rival, same side -30: passive, inward cut, contest/interruption attempt, ordinary; no reroll or fixture. Control on visible positions only.'};
try{
 let healthy=false;for(let i=0;i<150;i++){try{if((await(await fetch(url+'/health')).json()).version==='11.0-rc1.94'){healthy=true;break;}}catch{}await sleep(150);}assert(healthy);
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
 await p.locator('#shortScoreMode').check();await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.shortMode===true);
 const code=(await read()).room.code;
 await p.evaluate(()=>{const cues=window.SPINBREAK_CUES,draw=cues.draw.bind(cues),frames=[],hits=new Map();window.__qa194={frames,hits,last:null};cues.draw=(s,project,w,h)=>{const ret=draw(s,project,w,h),f=s.latest;if(!f||!['playing','results'].includes(s.room?.status))return ret;const d=cues.diagnostic(),row={round:s.room.round,t:f.time,wall:performance.now(),actors:f.fighters.map(a=>({id:a.id,x:a.x,y:a.y,alive:a.alive,rail:a.rail,project:project(a)})),center:d.centerPaint,score:document.getElementById('shortScoreBoard').textContent,renderer:window.SPINBREAK_SPIN_DIAGNOSTICS?.renderer};frames.push(row);window.__qa194.last=row;for(const e of d.renderedEvents||[])if(e.kind==='hit'&&!hits.has(e.seq))hits.set(e.seq,{...e,t:f.time,round:s.room.round});return ret;};});
 let initial=null;
 const norm=a=>Math.hypot(a.x,a.y);
 for(const mode of ['passive','cut','contest','ordinary']){
  const sentStart=sent.length;if(mode==='passive'||mode==='ordinary')await tap('#dynamicOverlayBtn');await wait(()=>['playing','results'].includes(window.SPINBREAK_3D_BRIDGE.getMeta().room?.status));const meta=await read(),round=meta.room.round,host=meta.ownId;assert.equal(meta.room.code,code);
  let sawRail=false,decision=null,release=null,key=null,last=-1,contest=null,charged=false,previous=null;
  for(let i=0;i<5500&&!wire.some(x=>x.t==='result'&&x.round===round);i++){
   const f=await p.evaluate(()=>window.__qa194.last);if(f?.round===round&&f.t!==last){last=f.t;const a=f.actors.find(x=>x.id===host),b=f.actors.find(x=>x.id==='bot0');if(a?.rail)sawRail=true;
    if(!decision&&sawRail&&a?.alive&&!a.rail&&Math.abs(a.x)<212&&Math.abs(a.x)>115&&norm(a)<214){
      decision={t:f.t,wall:f.wall,a,b};if(mode==='cut'||mode==='contest'||mode==='ordinary'){key=a.x>0?'ArrowLeft':'ArrowRight';await p.keyboard.down(key);}
    }
    if(key&&a&&(norm(a)<=52||f.wall-decision.wall>=1800||!a.alive||a.rail)){await p.keyboard.up(key);key=null;release={t:f.t,wall:f.wall,a,b};}
    // Contest once: only visible owner, visible approaching actors, no hidden
    // readiness/velocity. Press Space only if the rival is occupying the ring.
    if(mode==='contest'&&!charged&&!key&&a?.alive&&b?.alive&&f.center?.owner==='bot0'&&!f.center.claimedBy&&f.center.progress>0&&norm(b)<=64&&norm(a)<140&&Math.hypot(a.x-b.x,a.y-b.y)<120&&previous&&Math.hypot(a.x-b.x,a.y-b.y)<previous.d){
      contest={t:f.t,a,b,center:f.center,wall:f.wall};await p.keyboard.press('Space');charged=true;
    }
    if(mode==='ordinary'&&decision&&!key&&!charged&&a?.alive&&!a.rail){await p.keyboard.press('Space');charged=true;}
    if(a&&b)previous={d:Math.hypot(a.x-b.x,a.y-b.y)};
   }await sleep(20);
  }
  if(key)await p.keyboard.up(key);
  const result=wire.find(x=>x.t==='result'&&x.round===round);assert(result);await wait(()=>{const e=document.getElementById('centerOverlay');return e.classList.contains('match-results')&&!e.classList.contains('hidden');},undefined,12000);
  const events=wire.filter(x=>x.t==='event'&&x.round===round),ticks=wire.filter(x=>x.t==='tick'&&x.round===round),inputs=sent.slice(sentStart).filter(x=>x.t==='light_control'||x.t==='input'&&x.charge),acks=wire.filter(x=>x.t==='charge_ack'&&x.round===round);
  const load=ticks[0].fighters.map(f=>({id:f.id,top:f.top,build:f.build,launch:f.launch,x:f.x,y:f.y,vx:f.vx,vy:f.vy}));if(initial)assert.deepEqual(load,initial);else initial=load;
  const view=await p.evaluate(r=>({frames:window.__qa194.frames.filter(x=>x.round===r),hits:[...window.__qa194.hits.values()].filter(x=>x.round===r),overlay:document.getElementById('centerOverlay').innerText,scoreHidden:document.getElementById('shortScoreBoard').hidden}),round);
  const centerEvents=events.filter(e=>['center_change','center_score'].includes(e.kind)),award=centerEvents.find(e=>e.kind==='center_score'),firstOwn=centerEvents.find(e=>e.kind==='center_change'&&e.center.owner===host),interrupt=centerEvents.find(e=>e.kind==='center_change'&&e.contested&&e.previous),claimPaint=award&&view.frames.find(f=>f.center?.claimedBy===award.id&&f.center.lit>0&&f.score.includes('中心1')),interruptPaint=interrupt&&view.frames.find(f=>f.t>=interrupt.at-.005&&f.center?.contested&&f.center.progress===0);
  const hit=contest&&events.find(e=>e.kind==='hit'&&(e.id===host||e.otherId===host)&&e.at>=contest.t&&e.at<=contest.t+.9&&view.hits.some(h=>h.seq===e.seq&&h.sparks>0));
  const block=contest&&hit&&centerEvents.find(e=>e.kind==='center_change'&&e.previous==='bot0'&&e.center.owner!=='bot0'&&e.at>=hit.at-.034&&e.at<=hit.at+.2);
  const readableProgress=view.frames.filter(f=>f.center?.owner&&f.center.progress>.05&&f.center.progress<1&&f.center.lit>0);
  const row={mode,room:code,round,host,load,decision,release,contest,hit,block,firstOwn,interrupt,interruptPaint,award,claimPaint,progressFrames:readableProgress.length,centerEvents,inputs,acks,result,finishTime:ticks.at(-1)?.time,view,events,ticks};report.rounds.push(row);console.log('RC194_CASE '+JSON.stringify({...row,view:{overlay:view.overlay,scoreHidden:view.scoreHidden},events:undefined,ticks:undefined,inputs:inputs.slice(0,4)}));
  if(mode==='passive'||mode==='cut'){await tap('#dynamicOverlayBtn');await wait(r=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.round>r,round);}
  if(mode==='contest'){await tap('#btnAgain');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='lobby');await p.locator('#shortScoreMode').uncheck();await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.shortMode===false);}
 }
 const [A,B,D,O]=report.rounds,short=[A,B,D];
 const controlledBenefit=!!(B.firstOwn&&B.decision&&B.inputs.some(x=>x.t==='light_control'&&x.aim!==null)&&(!A.firstOwn||B.firstOwn.at+.15<A.firstOwn.at)&&B.award?.id===B.host&&A.award?.id!==A.host&&B.claimPaint&&B.progressFrames>10);
 const contested=!!(D.interrupt&&D.interruptPaint&&D.interrupt.previous&&D.progressFrames>5&&D.contest&&D.hit&&D.block&&D.acks.some(a=>a.accepted));
 const scoring=short.every(r=>r.centerEvents.filter(x=>x.kind==='center_score').length<=1&&(!r.award||r.award.center.claimedBy===r.award.id&&r.award.scoreAward.kind==='center'&&r.award.at-r.award.scoreAward.since>=.9998&&r.claimPaint));
 const ordinary=!!(!O.result.shortScore&&O.view.scoreHidden&&!O.centerEvents.length&&!O.view.frames.some(f=>f.center)&&O.acks.some(a=>a.accepted));
 report.gate={defaultOff:report.defaultOff,controlledBenefit,contested,scoring,ordinary,pass:report.defaultOff&&controlledBenefit&&contested&&scoring&&ordinary&&report.errors.length===0};console.log('RC194_GATE '+JSON.stringify(report.gate));
}finally{await fs.writeFile(path.join(out,'results.json'),JSON.stringify(report,null,2));await ctx?.close();await browser?.close();server.kill();}
