import {chromium} from 'playwright';
import fs from 'node:fs/promises';import path from 'node:path';import {spawn} from 'node:child_process';import assert from 'node:assert/strict';
const out=path.resolve('captures-nextgen/short-lane-block'),url='http://127.0.0.1:31971',sleep=ms=>new Promise(r=>setTimeout(r,ms));await fs.mkdir(out,{recursive:true});
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31971',HOST:'127.0.0.1'},stdio:'inherit'});let browser,ctx;
const report={rounds:[],errors:[],rule:'same first rival side -30; passive then two attempts to brake and occupy the inside of own return lane, one manual charge only after visible rival return; no fixture or rerolls; ordinary separate'};
const keys=[['ArrowRight'],['ArrowRight','ArrowDown'],['ArrowDown'],['ArrowDown','ArrowLeft'],['ArrowLeft'],['ArrowLeft','ArrowUp'],['ArrowUp'],['ArrowUp','ArrowRight']];
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y),mag=a=>Math.hypot(a.x,a.y),dot=(a,b)=>a.x*b.x+a.y*b.y,normal=a=>{let m=mag(a);return m>.001?{x:a.x/m,y:a.y/m}:null;},angle=a=>(Math.round(Math.atan2(a.y,a.x)/(Math.PI/4))+8)%8,dir=i=>({x:Math.cos(i*Math.PI/4),y:Math.sin(i*Math.PI/4)});
function clear(a,b){const dx=b.x-a.x,dy=b.y-a.y,l=dx*dx+dy*dy;if(l<1)return false;return [-128,128].every(y=>{const u=Math.max(0,Math.min(1,(-a.x*dx+(y-a.y)*dy)/l));return Math.hypot(a.x+u*dx,a.y+u*dy-y)>34;});}
try{
 let healthy=false;for(let i=0;i<150;i++){try{if((await(await fetch(url+'/health')).json()).version==='11.0-rc1.97'){healthy=true;break;}}catch{}await sleep(150);}assert(healthy);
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
 await p.evaluate(()=>{const cues=window.SPINBREAK_CUES,draw=cues.draw.bind(cues),frames=[],hits=new Map();window.__qa197={frames,hits,last:null};cues.draw=(s,project,w,h)=>{const ret=draw(s,project,w,h),f=s.latest;if(!f||!['playing','results'].includes(s.room?.status))return ret;const d=cues.diagnostic(),row={round:s.room.round,t:f.time,wall:performance.now(),actors:f.fighters.map(a=>({id:a.id,x:a.x,y:a.y,alive:a.alive,rail:a.rail,project:project(a)})),aim:d.chargeAim,renderer:window.SPINBREAK_SPIN_DIAGNOSTICS?.renderer};frames.push(row);window.__qa197.last=row;for(const e of d.renderedEvents||[])if(e.kind==='hit'&&!hits.has(e.seq))hits.set(e.seq,{...e,t:f.time,round:s.room.round});return ret;};});
 await p.locator('#shortScoreMode').check();await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.shortMode===true);

 const code=(await read()).room.code;let initial=null;
 for(const mode of ['passive','block','repeat','ordinary']){
  const sentStart=sent.length;if(mode==='passive'||mode==='ordinary')await tap('#dynamicOverlayBtn');await wait(()=>['playing','results'].includes(window.SPINBREAK_3D_BRIDGE.getMeta().room?.status));const meta=await read(),round=meta.room.round,host=meta.ownId;assert.equal(meta.room.code,code);
  let sawRail=false,exit=null,brake=null,station=null,decision=null,last=-1,held=null,holdAt=0,lastSwitch=0,arrivedAt=null,streak=0,windowBest=null,prev=null,history=[],attempts=[];
  async function setAim(a,t){if(held===a)return;for(const k of held===null?[]:keys[held])await p.keyboard.up(k);held=a;for(const k of held===null?[]:keys[held])await p.keyboard.down(k);attempts.push({t,aim:a});lastSwitch=t;}
  for(let i=0;i<5500&&!wire.some(x=>x.t==='result'&&x.round===round);i++){
   const f=await p.evaluate(()=>window.__qa197.last);if(f?.round===round&&f.t!==last){last=f.t;const a=f.actors.find(x=>x.id===host),b=f.actors.find(x=>x.id==='bot0');if(a?.rail)sawRail=true;
    if(a&&b){history.push({t:f.t,a,b});while(history.length>1&&f.t-history[0].t>.14)history.shift();}
    const past=history[0],dt=past?f.t-past.t:0,vel=dt>.065&&a?{x:(a.x-past.a.x)/dt,y:(a.y-past.a.y)/dt}:null,oppVel=dt>.065&&b?{x:(b.x-past.b.x)/dt,y:(b.y-past.b.y)/dt}:null;
    if(!exit&&sawRail&&a?.alive&&!a.rail&&Math.abs(a.x)>115&&Math.abs(a.x)<212&&mag(a)<214&&vel){
      // Fixed visible inner station, on the returning side, not a moving target.
      exit={t:f.t,wall:f.wall,a,b,vel};station={x:Math.sign(a.x)*100,y:-35};holdAt=f.t;
    }
    if(exit&&a?.alive&&b?.alive&&!a.rail&&vel&&!decision){
      const d=dist(a,station),speed=mag(vel),atStation=d<=40&&speed<=75,oppNearRim=mag(b)>125&&mag(b)<253,returning=oppVel&&dot(b,oppVel)<-500&&Math.sign(b.x)===Math.sign(station.x)&&b.x*station.x>0;
      if(atStation){arrivedAt??=f.t;streak=f.t-arrivedAt;if(!windowBest||streak>windowBest.seconds)windowBest={seconds:streak,from:arrivedAt,to:f.t,a,b,station};}else{arrivedAt=null;streak=0;}
      if(mode==='ordinary'&&!decision&&dist(a,b)>65&&dist(a,b)<135&&clear(a,b)){decision={t:f.t,a,b,mode:'ordinary'};await p.keyboard.press('Space');}
      if(mode==='block'||mode==='repeat'){
        if(!brake){brake={t:f.t,a,b,vel,aim:angle({x:-vel.x,y:-vel.y})};await setAim(brake.aim,f.t);}
        // Brake from the observed current travel, then use discrete arrows
        // toward a stationary point. No enemy position is used for steering.
        if(!decision&&f.t-holdAt<5&&f.t-lastSwitch>.12){
          const to={x:station.x-a.x,y:station.y-a.y},travel=normal(vel),toward=normal(to);
          const stopping=speed*speed/(2*360);
          const stop=speed>35&&(d<stopping+25||travel&&toward&&dot(travel,toward)<.15);
          const next=stop?angle({x:-vel.x,y:-vel.y}):d>22?angle(to):null;
          await setAim(next,f.t);
        }
        // Require a real, sustained pre-attack station and an opponent
        // visibly returning from the same rim. No exact collision solver.
        if(!decision&&streak>=.30&&oppNearRim&&returning&&dist(a,b)>=70&&dist(a,b)<=150&&clear(a,b)&&oppVel){
          const point={x:b.x+normal(oppVel).x*24,y:b.y+normal(oppVel).y*24},aim=angle({x:point.x-a.x,y:point.y-a.y});
          decision={t:f.t,wall:f.wall,a,b,vel,oppVel,station,streak,point,aim};await setAim(aim,f.t);await p.keyboard.press('Space');await setAim(null,f.t);
        }
        if(f.t-holdAt>=5&&held!==null)await setAim(null,f.t);
      }
    }
    if(a&&(!a.alive||a.rail)&&held!==null)await setAim(null,f.t);
    prev=f;
   }await sleep(25);
  }
  await setAim(null,last);const result=wire.find(x=>x.t==='result'&&x.round===round);assert(result);await wait(()=>{const e=document.getElementById('centerOverlay');return e.classList.contains('match-results')&&!e.classList.contains('hidden');},undefined,12000);
  const events=wire.filter(x=>x.t==='event'&&x.round===round),ticks=wire.filter(x=>x.t==='tick'&&x.round===round),inputs=sent.slice(sentStart).filter(x=>x.t==='input'&&x.charge||x.t==='light_control'),acks=wire.filter(x=>x.t==='charge_ack'&&x.round===round);
  const load=ticks[0].fighters.map(f=>({id:f.id,top:f.top,build:f.build,launch:f.launch,x:f.x,y:f.y,vx:f.vx,vy:f.vy}));if(initial)assert.deepEqual(load,initial);else initial=load;
  const view=await p.evaluate(r=>({frames:window.__qa197.frames.filter(x=>x.round===r),hits:[...window.__qa197.hits.values()].filter(x=>x.round===r),overlay:document.getElementById('centerOverlay').innerText,scoreHidden:document.getElementById('shortScoreBoard').hidden}),round);
  const own=t=>t.fighters.find(x=>x.id===host),ctl=own(ticks.at(-1)).lightControl,charge=events.find(e=>e.kind==='charge'&&e.id===host),ack=acks.find(a=>a.accepted),award=result.shortScore?.awards.find(a=>a.id===host),hit=award&&events.find(e=>e.kind==='hit'&&e.seq===award.hitSeq),paint=hit&&view.hits.find(e=>e.seq===hit.seq&&e.sparks>0);
  const brakeStart=brake&&ticks.find(t=>t.time>=brake.t&&own(t).lightControl?.brakeSteps>0),prior=brakeStart&&ticks[ticks.indexOf(brakeStart)-1],after=brakeStart&&ticks.find(t=>t.time>=brakeStart.time+.25&&own(t).alive);
  const slowed=!!(prior&&after&&Math.hypot(own(after).vx,own(after).vy)<Math.hypot(own(prior).vx,own(prior).vy)*.8&&!events.some(e=>['hit','wall','ko'].includes(e.kind)&&e.at>=prior.time&&e.at<=after.time));
  const proof=!!(decision&&charge?.routeObservation?.manualDirection&&charge.routeObservation.aim===decision.aim&&ack&&hit&&paint&&award.requestId===ack.requestId&&award.chargeSeq===charge.seq&&hit.chargedIds?.length===1&&hit.at-charge.at<=.7501&&hit.contact.rebound>0);
  const protectedIntervals=ticks.filter((t,i)=>i>0&&own(t).lightReboundUntil>t.time&&own(ticks[i-1]).lightReboundUntil>t.time&&own(t).lightControl?.steps!==own(ticks[i-1]).lightControl?.steps);
  const row={mode,room:code,round,host,load,exit,station,brake,brakeStart:brakeStart?.time,slowed,windowBest,decision,charge,ack,award,hit,paint,proof,ctl,protectedViolations:protectedIntervals.length,attempts,inputs,result,finishTime:ticks.at(-1)?.time,view,events,ticks};report.rounds.push(row);
  console.log('RC197_CASE '+JSON.stringify({...row,view:{overlay:view.overlay,scoreHidden:view.scoreHidden},events:undefined,ticks:undefined,inputs:inputs.slice(0,5)}));
  if(mode==='passive'||mode==='block'){await tap('#dynamicOverlayBtn');await wait(r=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.round>r,round);}
  if(mode==='repeat'){await tap('#btnAgain');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='lobby');await p.locator('#shortScoreMode').uncheck();await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.shortMode===false);}
 }
 const [P,A,B,O]=report.rounds;
 const standing=r=>!!(r.exit&&r.slowed&&r.ctl?.brakeSteps>10&&r.ctl.maxStep<=.100001&&r.ctl.maxCapExcess<.001&&r.windowBest?.seconds>=.30&&r.protectedViolations===0);
 const contrast=!!(P.exit&&!P.ctl&&(!P.windowBest||P.windowBest.seconds<.30)&&[A,B].some(standing));
 const repeat=standing(A)&&standing(B),real=[A,B].some(r=>standing(r)&&r.proof);
 const ordinary=!!(!O.result.shortScore&&O.view.scoreHidden&&!O.ctl&&O.ack?.accepted&&O.charge?.routeObservation?.mode==='direct');
 report.gate={defaultOff:report.defaultOff,contrast,first:standing(A),repeat:standing(B),real,ordinary,pass:report.defaultOff&&contrast&&repeat&&real&&ordinary&&report.errors.length===0};console.log('RC197_GATE '+JSON.stringify(report.gate));
}finally{await fs.writeFile(path.join(out,'results.json'),JSON.stringify(report,null,2));await ctx?.close();await browser?.close();server.kill();}
