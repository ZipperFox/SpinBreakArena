import {chromium} from 'playwright';
import fs from 'node:fs/promises';import path from 'node:path';import {spawn} from 'node:child_process';import assert from 'node:assert/strict';
const out=path.resolve('captures-nextgen/short-series'),url='http://127.0.0.1:31951',sleep=ms=>new Promise(r=>setTimeout(r,ms));await fs.mkdir(out,{recursive:true});
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31951',HOST:'127.0.0.1'},stdio:'inherit'});let browser,ctx;
const report={rounds:[],errors:[],rule:'one normal room, first random rival; central, alternate side, if needed original side. One Space per round from visible approach, no fixture or reroll. Then ordinary room.'};
try{
 let healthy=false;for(let i=0;i<150;i++){try{if((await(await fetch(url+'/health')).json()).version==='11.0-rc1.95'){healthy=true;break;}}catch{}await sleep(150);}assert(healthy);
 browser=await chromium.launch({headless:true,args:['--disable-webgl']});ctx=await browser.newContext({viewport:{width:1280,height:800},recordVideo:{dir:out,size:{width:1280,height:800}}});
 await ctx.addInitScript(()=>{localStorage.setItem('spinbreak-graphics-quality','low');localStorage.setItem('spinbreak-portrait-hint-v2','1');});
 const p=await ctx.newPage(),wire=[],sent=[];p.on('pageerror',e=>{if(!/WebGL|Error creating WebGL context/i.test(e.message))report.errors.push(String(e));});p.on('websocket',ws=>{ws.on('framesent',f=>{try{sent.push(JSON.parse(String(f.payload)));}catch{}});ws.on('framereceived',f=>{try{wire.push(JSON.parse(String(f.payload)));}catch{}});});
 const read=()=>p.evaluate(()=>window.SPINBREAK_3D_BRIDGE.getMeta()),wait=(f,a,t=35000)=>p.waitForFunction(f,a,{timeout:t,polling:35}),tap=id=>p.locator(id).click({timeout:10000});
 await p.goto(url);await wait(()=>window.SPINBREAK_BOOT?.state.catalog==='ready'&&!document.getElementById('btnCreate').disabled);await tap('#overlayPlay');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.code);
 await p.selectOption('#botCount','1');await p.selectOption('#chaosSelect','off');await p.selectOption('#arenaSelect','colosseum');await p.selectOption('#cameraMode','arena');
 await p.locator('.settings-fold summary').click();await p.locator('#combatText').uncheck();await p.locator('.settings-fold summary').click();
 await p.locator('.workshop-fold summary').click();await p.selectOption('#bladeSelect','phoenix');await p.selectOption('#ratchetSelect','wide7');await p.selectOption('#bitSelect','taper');await p.selectOption('#coreSelect','alloy');await p.locator('.workshop-fold summary').click();
 await p.locator('#duelExchange').setChecked(false);await p.locator('#launchObserve').setChecked(false);await tap('#duelRouteDock button[data-route="central"]');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.players[0]?.launch?.angle===35);
 report.defaultOff=!(await read()).room.shortMode&&!(await p.locator('#shortScoreMode').isChecked());assert(report.defaultOff);
 await p.evaluate(()=>{const cues=window.SPINBREAK_CUES,draw=cues.draw.bind(cues),frames=[],hits=new Map();window.__qa195={frames,hits,last:null};cues.draw=(s,project,w,h)=>{const ret=draw(s,project,w,h),f=s.latest;if(!f||!['playing','results'].includes(s.room?.status))return ret;const d=cues.diagnostic(),o=document.getElementById('centerOverlay'),row={round:s.room.round,t:f.time,wall:performance.now(),actors:f.fighters.map(a=>({id:a.id,x:a.x,y:a.y,alive:a.alive,rail:a.rail,project:project(a)})),overlay:o.classList.contains('match-results')&&!o.classList.contains('hidden'),score:document.getElementById('shortScoreBoard').textContent,draws:d.renderedEvents||[]};frames.push(row);window.__qa195.last=row;for(const e of row.draws)if(e.kind==='hit'&&!hits.has(e.seq))hits.set(e.seq,{...e,t:f.time,wall:row.wall,round:s.room.round});return ret;};});
 await p.locator('#shortScoreMode').check();await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.shortMode===true);
 const code=(await read()).room.code;let rival=null;
 const clear=(a,b)=>{const dx=b.x-a.x,dy=b.y-a.y,l=dx*dx+dy*dy;if(l<1)return false;return [-128,128].every(y=>{const u=Math.max(0,Math.min(1,(-a.x*dx+(y-a.y)*dy)/l));return Math.hypot(a.x+u*dx,a.y+u*dy-y)>34;});};
 async function round(mode){
  const startSent=sent.length;await wait(()=>['playing','results'].includes(window.SPINBREAK_3D_BRIDGE.getMeta().room?.status));const meta=await read(),r=meta.room.round,host=meta.ownId;assert.equal(meta.room.code,code);
  let previous=null,last=-1,decision=null,sawRail=false,key=null,cut=null,release=null;
  for(let i=0;i<5500&&!wire.some(x=>x.t==='result'&&x.round===r);i++){
   const f=await p.evaluate(()=>window.__qa195.last);if(f?.round===r&&f.t!==last){last=f.t;const a=f.actors.find(x=>x.id===host),b=f.actors.find(x=>x.id==='bot0');if(a?.rail)sawRail=true;
    if(mode==='side'&&!cut&&sawRail&&a?.alive&&!a.rail&&Math.abs(a.x)>115&&Math.abs(a.x)<212&&Math.hypot(a.x,a.y)<214){cut={t:f.t,a,b,wall:f.wall};key=a.x>0?'ArrowLeft':'ArrowRight';await p.keyboard.down(key);}
    if(key&&a&&(Math.abs(a.x)<=80||f.wall-cut.wall>=1800||!a.alive||a.rail)){await p.keyboard.up(key);key=null;release={t:f.t,a,b};}
    if(a?.alive&&b?.alive&&!a.rail&&!key&&previous&&f.t>previous.t){const d=Math.hypot(a.x-b.x,a.y-b.y),close=(previous.d-d)/(f.t-previous.t);if(!decision&&d>=65&&d<=145&&close>35&&clear(a,b)&&Math.hypot(a.x,a.y)<175&&Math.hypot(b.x,b.y)<175){decision={t:f.t,a,b,d,close};await p.keyboard.press('Space');}previous={t:f.t,d};}else if(a&&b)previous={t:f.t,d:Math.hypot(a.x-b.x,a.y-b.y)};
   }await sleep(20);
  }
  if(key)await p.keyboard.up(key);const result=wire.find(x=>x.t==='result'&&x.round===r);assert(result);
  await wait(()=>{const e=document.getElementById('centerOverlay');return e.classList.contains('match-results')&&!e.classList.contains('hidden');},undefined,12000);
  const events=wire.filter(x=>x.t==='event'&&x.round===r),ticks=wire.filter(x=>x.t==='tick'&&x.round===r),inputs=sent.slice(startSent).filter(x=>x.t==='input'&&x.charge||x.t==='light_control'),acks=wire.filter(x=>x.t==='charge_ack'&&x.round===r);
  const initial=ticks[0].fighters.map(f=>({id:f.id,top:f.top,build:f.build,launch:f.launch,x:f.x,y:f.y,vx:f.vx,vy:f.vy})),bot=initial.find(x=>x.id==='bot0'),load={top:bot.top,build:bot.build,launch:bot.launch};if(rival)assert.deepEqual(load,rival);else rival=load;
  const view=await p.evaluate(r=>({frames:window.__qa195.frames.filter(x=>x.round===r),hits:[...window.__qa195.hits.values()].filter(x=>x.round===r),overlay:document.getElementById('centerOverlay').innerText,scoreHidden:document.getElementById('shortScoreBoard').hidden}),r);
  const st=result.shortScore,o=st?.outcome,award=st?.awards[0],hit=award&&events.find(e=>e.kind==='hit'&&e.seq===award.hitSeq),paint=hit&&view.hits.find(e=>e.seq===hit.seq&&e.sparks>0),gate=events.find(e=>e.kind==='ko'&&e.gateConfirmed&&e.seq===o?.seq);
  const valid=o?.reason==='hit'?!!(hit&&paint&&hit.chargedIds?.length===1&&award.id===o.winnerId):o?.reason==='gate'?!!(gate&&view.frames.some(f=>f.draws.some(x=>x.kind==='ko'&&x.seq===gate.seq&&x.shape==='short-gate-frame')&&!f.overlay)):!!o?.draw;
  const ownProof=!!(award?.id===host&&acks.some(a=>a.accepted&&a.requestId===award.requestId)&&hit&&paint);
  const rail=events.find(e=>e.kind==='rail_exit'&&e.id===host),firstHit=events.find(e=>e.kind==='hit');
  const row={mode,room:code,round:r,host,initial,decision,cut,release,rail,firstHit,inputs,acks,award,hit,paint,gate,valid,ownProof,result,finishTime:ticks.at(-1).time,view,events,ticks};report.rounds.push(row);console.log('RC195_CASE '+JSON.stringify({...row,view:{overlay:view.overlay,scoreHidden:view.scoreHidden},events:undefined,ticks:undefined,inputs:inputs.slice(0,5)}));return row;
 }
 await tap('#dynamicOverlayBtn');let cur=await round('central');
 await tap('#duelAlternate');await wait(r=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.round>r,cur.round);cur=await round('side');
 if(!cur.result.shortScore.matchOutcome){await tap('#dynamicOverlayBtn');await wait(r=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.round>r,cur.round);cur=await round('side');}
 assert(cur.result.shortScore.matchOutcome);
 await tap('#btnAgain');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='lobby');await p.locator('#shortScoreMode').uncheck();await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.shortMode===false);await tap('#duelRouteDock button[data-route="central"]');await tap('#dynamicOverlayBtn');const ordinary=await round('ordinary');
 const rounds=report.rounds.filter(r=>r.mode!=='ordinary'),[A,B]=rounds;let totals={P1:0,bot0:0};
 const continuity=rounds.every((r,i)=>{const s=r.result.shortScore,o=s.outcome;const first=r.ticks[0].shortScore;const ok=JSON.stringify(first.points)===JSON.stringify(totals)&&s.index===i+1&&s.rounds.length===i+1;if(o.winnerId)totals[o.winnerId]++;return ok&&JSON.stringify(s.points)===JSON.stringify(totals)&&r.valid&&r.finishTime<=6.0001;});
 const routeChanged=A.initial[0].launch.angle===35&&B.initial[0].launch.angle===-30;
 const consequence=!!(routeChanged&&B.rail&&A.firstHit&&B.firstHit&&Math.abs(A.firstHit.at-B.firstHit.at)>.5&&rounds.some(r=>r.ownProof)&&rounds.some(r=>r.mode==='side'&&(r.ownProof||r.gate)));
 const normal=!!(!ordinary.result.shortScore&&ordinary.view.scoreHidden&&!ordinary.inputs.some(x=>x.t==='light_control')&&ordinary.acks.some(a=>a.accepted));
 report.gate={defaultOff:report.defaultOff,continuity,routeChanged,consequence,realPoint:rounds.some(r=>r.ownProof||r.gate),ordinary:normal,pass:report.defaultOff&&continuity&&consequence&&normal&&report.errors.length===0};console.log('RC195_GATE '+JSON.stringify(report.gate));
}finally{await fs.writeFile(path.join(out,'results.json'),JSON.stringify(report,null,2));await ctx?.close();await browser?.close();server.kill();}
