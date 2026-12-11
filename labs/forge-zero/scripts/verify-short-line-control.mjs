import {chromium} from 'playwright';
import fs from 'node:fs/promises';import path from 'node:path';import {spawn} from 'node:child_process';import assert from 'node:assert/strict';
const out=path.resolve('captures-nextgen/short-line-control'),url='http://127.0.0.1:31931',sleep=ms=>new Promise(r=>setTimeout(r,ms));await fs.mkdir(out,{recursive:true});
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31931',HOST:'127.0.0.1'},stdio:'inherit'});let browser,ctx;
const report={rounds:[],errors:[],rule:'same natural private room first rival, side -30; passive, inward hold after visible exit, repeat same inward hold, then ordinary round. No Space in short rounds, no reroll, no fixture; decisions on presented actors only'};
try{
 let healthy=false;for(let i=0;i<150;i++){try{if((await(await fetch(url+'/health')).json()).version==='11.0-rc1.93'){healthy=true;break;}}catch{}await sleep(150);}assert(healthy);
 browser=await chromium.launch({headless:true,args:['--disable-webgl']});ctx=await browser.newContext({viewport:{width:1280,height:800},recordVideo:{dir:out,size:{width:1280,height:800}}});
 await ctx.addInitScript(()=>{localStorage.setItem('spinbreak-graphics-quality','low');localStorage.setItem('spinbreak-portrait-hint-v2','1');});
 const p=await ctx.newPage(),wire=[],sent=[];p.on('pageerror',e=>{if(!/WebGL|Error creating WebGL context/i.test(e.message))report.errors.push(String(e));});p.on('websocket',ws=>{ws.on('framesent',f=>{try{sent.push(JSON.parse(String(f.payload)));}catch{}});ws.on('framereceived',f=>{try{wire.push(JSON.parse(String(f.payload)));}catch{}});});
 const read=()=>p.evaluate(()=>window.SPINBREAK_3D_BRIDGE.getMeta()),wait=(f,a,t=35000)=>p.waitForFunction(f,a,{timeout:t,polling:35}),tap=id=>p.locator(id).click({timeout:10000});
 await p.goto(url);await wait(()=>window.SPINBREAK_BOOT?.state.catalog==='ready'&&!document.getElementById('btnCreate').disabled);await tap('#overlayPlay');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.code);
 await p.selectOption('#botCount','1');await p.selectOption('#chaosSelect','off');await p.selectOption('#arenaSelect','colosseum');await p.selectOption('#cameraMode','arena');
 await p.locator('.settings-fold summary').click();await p.locator('#combatText').uncheck();await p.locator('.settings-fold summary').click();
 await p.locator('.workshop-fold summary').click();await p.selectOption('#bladeSelect','phoenix');await p.selectOption('#ratchetSelect','wide7');await p.selectOption('#bitSelect','taper');await p.selectOption('#coreSelect','alloy');await p.locator('.workshop-fold summary').click();
 await p.locator('#duelExchange').setChecked(false);await p.locator('#launchObserve').setChecked(false);await tap('#duelRouteDock button[data-route="side"]');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.players[0]?.launch?.angle===-30);
 report.defaultOff=!(await read()).room.shortMode&&!(await p.locator('#shortScoreMode').isChecked());assert(report.defaultOff);
 await p.locator('#shortScoreMode').check();await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.shortMode===true);
 const code=(await read()).room.code;
 await p.evaluate(()=>{const cues=window.SPINBREAK_CUES,draw=cues.draw.bind(cues),frames=[],events=[],hits=new Map();window.__qa193={frames,events,hits,last:null};window.addEventListener('spinbreak-impact',e=>events.push({event:e.detail,wall:performance.now()}));cues.draw=(s,project,w,h)=>{const ret=draw(s,project,w,h),f=s.latest;if(!f||!['playing','results'].includes(s.room?.status))return ret;const row={round:s.room.round,t:f.time,wall:performance.now(),actors:f.fighters.map(a=>({id:a.id,x:a.x,y:a.y,alive:a.alive,rail:a.rail,project:project(a)})),renderer:window.SPINBREAK_SPIN_DIAGNOSTICS?.renderer};frames.push(row);window.__qa193.last=row;for(const e of cues.diagnostic()?.renderedEvents||[])if(e.kind==='hit'&&!hits.has(e.seq))hits.set(e.seq,{...e,t:f.time,round:s.room.round});return ret;};});
 let initial=null;
 for(const mode of ['passive','cut','repeat','ordinary']){
  const sentStart=sent.length;if(mode==='passive'||mode==='ordinary')await tap('#dynamicOverlayBtn');await wait(()=>['playing','results'].includes(window.SPINBREAK_3D_BRIDGE.getMeta().room?.status));const m=await read(),round=m.room.round,host=m.ownId;assert.equal(m.room.code,code);let sawRail=false,decision=null,release=null,key=null,last=-1,previous=null,charged=false;
  for(let i=0;i<5500&&!wire.some(x=>x.t==='result'&&x.round===round);i++){
   const f=await p.evaluate(()=>window.__qa193.last);if(f?.round===round&&f.t!==last){last=f.t;const a=f.actors.find(x=>x.id===host),b=f.actors.find(x=>x.id==='bot0');if(a?.rail)sawRail=true;
    // Publicly presented rotor crossing the return mouth, already inside rim.
    if(!decision&&sawRail&&a?.alive&&!a.rail&&Math.abs(a.x)<212&&Math.abs(a.x)>115&&Math.hypot(a.x,a.y)<214){
      const side=Math.sign(a.x),k=side>0?'ArrowLeft':'ArrowRight';decision={t:f.t,wall:f.wall,a,b,side,key:k};
      if(mode!=='passive'){key=k;await p.keyboard.down(key);}
    }
    if(key&&a&&(Math.abs(a.x)<=80||f.wall-decision.wall>=1800||!a.alive||a.rail)){await p.keyboard.up(key);key=null;release={t:f.t,wall:f.wall,a,b};}
    if(mode==='ordinary'&&decision&&!charged&&!key&&a?.alive&&!a.rail){await p.keyboard.press('Space');charged=true;}
    previous=f;
   }await sleep(20);
  }
  if(key)await p.keyboard.up(key);
  const result=wire.find(x=>x.t==='result'&&x.round===round);assert(result);await wait(()=>{const e=document.getElementById('centerOverlay');return e.classList.contains('match-results')&&!e.classList.contains('hidden');},undefined,12000);
  const events=wire.filter(x=>x.t==='event'&&x.round===round),ticks=wire.filter(x=>x.t==='tick'&&x.round===round),inputs=sent.slice(sentStart).filter(x=>x.t==='light_control'||x.t==='input'&&x.charge),acks=wire.filter(x=>x.t==='charge_ack'&&x.round===round);
  const load=ticks[0].fighters.map(f=>({id:f.id,top:f.top,build:f.build,launch:f.launch,x:f.x,y:f.y,vx:f.vx,vy:f.vy}));if(initial)assert.deepEqual(load,initial);else initial=load;
  const view=await p.evaluate(r=>({frames:window.__qa193.frames.filter(x=>x.round===r),events:window.__qa193.events.filter(x=>x.event.round===r),hits:[...window.__qa193.hits.values()].filter(x=>x.round===r),overlay:document.getElementById('centerOverlay').innerText,scoreHidden:document.getElementById('shortScoreBoard').hidden}),round);
  const own=f=>f.fighters.find(x=>x.id===host),rail=events.find(e=>e.kind==='rail_exit'&&e.id===host),lc=ticks.filter(t=>own(t)?.lightControl?.steps>0),ctl=lc.at(-1)?own(lc.at(-1)).lightControl:null;
  const track=decision?view.frames.filter(f=>f.t>=decision.t&&f.t<=decision.t+1.8).map(f=>({t:f.t,...f.actors.find(x=>x.id===host)})):[];
  const entry=track.find(f=>f.alive&&Math.abs(f.x)<=80&&Math.abs(f.y)<=105),startX=decision?.a.x;
  const engagement=entry&&events.find(e=>e.kind==='hit'&&(e.id===host||e.otherId===host)&&e.at>=entry.t-.05&&e.at<=entry.t+1.2&&Math.hypot(e.x,e.y)<145&&view.hits.some(x=>x.seq===e.seq&&x.sparks>0));
  const released=inputs.some(x=>x.t==='light_control'&&x.aim===null),lastControl=release&&ticks.find(t=>t.time>=release.t+.35),late=ticks.find(t=>lastControl&&t.time>=lastControl.time+.25),stopped=!!(lastControl&&late&&own(lastControl).lightControl?.steps===own(late).lightControl?.steps);
  const row={mode,room:code,round,host,load,decision,release,rail,ctl,entry,engagement,inputs,acks,stopped,result,finishTime:ticks.at(-1)?.time,track,view,events,ticks};report.rounds.push(row);console.log('RC193_CASE '+JSON.stringify({...row,track:undefined,view:{overlay:view.overlay,scoreHidden:view.scoreHidden},events:undefined,ticks:undefined,inputs:inputs.slice(0,4)}));
  if(mode==='passive'||mode==='cut'){await tap('#dynamicOverlayBtn');await wait(r=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.round>r,round);}
  if(mode==='repeat'){await tap('#btnAgain');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='lobby');await p.locator('#shortScoreMode').uncheck();await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.shortMode===false);}
 }
 const [A,B,D,O]=report.rounds;
 const valid=r=>!!(r.decision&&r.rail&&r.ctl&&r.ctl.seconds>=.30&&r.ctl.maxStep<=100*Math.PI/180/90+.00001&&r.ctl.speedError<.001&&r.ctl.turn>=.30&&r.entry&&r.release&&r.stopped&&r.inputs.some(x=>x.t==='light_control'&&x.aim!==null)&&r.inputs.some(x=>x.t==='light_control'&&x.aim===null)&&!r.inputs.some(x=>x.charge));
 const comparable=!!(A.decision&&B.decision&&D.decision&&A.rail&&B.rail&&D.rail&&[B,D].every(r=>r.decision.side===A.decision.side&&Math.hypot(r.decision.a.x-A.decision.a.x,r.decision.a.y-A.decision.a.y)<40));
 const repeated=!!(B.entry&&D.entry&&Math.abs(B.entry.y-D.entry.y)<60&&Math.abs((B.entry.t-B.decision.t)-(D.entry.t-D.decision.t))<.5);
 const benefit=!!((B.engagement||D.engagement)&&!A.engagement&&(!A.entry||[B,D].every(r=>r.entry.t-r.decision.t+.15<A.entry.t-A.decision.t)));
 const ordinary=!!(!O.result.shortScore&&O.view.scoreHidden&&!O.ctl&&!O.inputs.some(x=>x.t==='light_control')&&O.acks.some(a=>a.accepted));
 report.gate={defaultOff:report.defaultOff,comparable,first:valid(B),repeat:valid(D),repeated,benefit,ordinary,pass:report.defaultOff&&comparable&&valid(B)&&valid(D)&&repeated&&benefit&&ordinary&&report.errors.length===0};console.log('RC193_GATE '+JSON.stringify(report.gate));
}finally{await fs.writeFile(path.join(out,'results.json'),JSON.stringify(report,null,2));await ctx?.close();await browser?.close();server.kill();}
