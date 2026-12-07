import {chromium} from 'playwright';
import fs from 'node:fs/promises';import path from 'node:path';import {spawn} from 'node:child_process';import assert from 'node:assert/strict';
const out=path.resolve('captures-nextgen/short-attack-defense'),url='http://127.0.0.1:31911',sleep=ms=>new Promise(r=>setTimeout(r,ms));await fs.mkdir(out,{recursive:true});
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31911',HOST:'127.0.0.1'},stdio:'inherit'});let browser,ctx;
const report={rounds:[],errors:[],rule:'one natural private room and its first opponent, central +35; one attack, one passive near-gate control, one K near-gate, one repeat K near-gate; no fixture or reroll; decision based on presented actors only; server events used afterward'};
try{
 let healthy=false;for(let i=0;i<150;i++){try{if((await(await fetch(url+'/health')).json()).version==='11.0-rc1.91'){healthy=true;break;}}catch{}await sleep(150);}assert(healthy);
 browser=await chromium.launch({headless:true,args:['--disable-webgl']});ctx=await browser.newContext({viewport:{width:1280,height:800},recordVideo:{dir:out,size:{width:1280,height:800}}});
 await ctx.addInitScript(()=>{localStorage.setItem('spinbreak-graphics-quality','low');localStorage.setItem('spinbreak-portrait-hint-v2','1');});
 const p=await ctx.newPage(),wire=[],sent=[];p.on('pageerror',e=>{if(!/WebGL|Error creating WebGL context/i.test(e.message))report.errors.push(String(e));});p.on('websocket',ws=>{ws.on('framesent',f=>{try{sent.push(JSON.parse(String(f.payload)));}catch{}});ws.on('framereceived',f=>{try{wire.push(JSON.parse(String(f.payload)));}catch{}});});
 const wait=(f,a,t=35000)=>p.waitForFunction(f,a,{timeout:t,polling:35}),tap=id=>p.locator(id).click({timeout:10000}),read=()=>p.evaluate(()=>window.SPINBREAK_3D_BRIDGE.getMeta());
 await p.goto(url);await wait(()=>window.SPINBREAK_BOOT?.state.catalog==='ready'&&!document.getElementById('btnCreate').disabled);
 await tap('#overlayPlay');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.code);
 await p.selectOption('#botCount','1');await p.selectOption('#chaosSelect','off');await p.selectOption('#arenaSelect','colosseum');await p.selectOption('#cameraMode','arena');
 await p.locator('.settings-fold summary').click();await p.locator('#combatText').uncheck();await p.locator('.settings-fold summary').click();
 await p.locator('.workshop-fold summary').click();await p.selectOption('#bladeSelect','phoenix');await p.selectOption('#ratchetSelect','wide7');await p.selectOption('#bitSelect','taper');await p.selectOption('#coreSelect','alloy');await p.locator('.workshop-fold summary').click();
 await p.locator('#duelExchange').setChecked(false);await p.locator('#launchObserve').setChecked(false);await tap('#duelRouteDock button[data-route="central"]');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.players[0]?.launch?.angle===35);
 report.defaultOff=!(await read()).room.shortMode&&!(await p.locator('#shortScoreMode').isChecked());assert(report.defaultOff);
 await p.locator('#shortScoreMode').check();await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.shortMode===true);
 const code=(await read()).room.code;
 await p.evaluate(()=>{const cues=window.SPINBREAK_CUES,draw=cues.draw.bind(cues),frames=[],hits=new Map();window.__qa191={frames,hits,last:null};cues.draw=(s,project,w,h)=>{const ret=draw(s,project,w,h),f=s.latest;if(!f||s.room?.status!=='playing')return ret;const row={round:s.room.round,t:f.time,wall:performance.now(),actors:f.fighters.map(a=>({id:a.id,x:a.x,y:a.y,alive:a.alive,rail:a.rail,axis:a.axis,project:project(a)})),renderer:window.SPINBREAK_SPIN_DIAGNOSTICS?.renderer};frames.push(row);window.__qa191.last=row;for(const e of cues.diagnostic()?.renderedEvents||[])if(e.kind==='hit'&&!hits.has(e.seq))hits.set(e.seq,{...e,t:f.time,round:s.room.round});return ret;};});
 const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
 function clear(a,b){const dx=b.x-a.x,dy=b.y-a.y,l=dx*dx+dy*dy;if(l<1)return false;return [-128,128].every(y=>{const u=Math.max(0,Math.min(1,(-a.x*dx+(y-a.y)*dy)/l));return Math.hypot(a.x+u*dx,a.y+u*dy-y)>34;});}
 let initial=null;
 for(const mode of ['attack','control','defense','repeat-defense']){
  const sentStart=sent.length;if(mode==='attack')await tap('#dynamicOverlayBtn');await wait(()=>['playing','results'].includes(window.SPINBREAK_3D_BRIDGE.getMeta().room?.status));const m=await read(),round=m.room.round,host=m.ownId;assert.equal(m.room.code,code);
  let previous=null,last=-1,decision=null;const opportunities=[];
  for(let i=0;i<1500&&!wire.some(x=>x.t==='result'&&x.round===round);i++){
   const f=await p.evaluate(()=>window.__qa191.last);
   if(f?.round===round&&f.t!==last){last=f.t;const a=f.actors.find(x=>x.id===host),b=f.actors.find(x=>x.id==='bot0');if(a?.alive&&b?.alive&&!a.rail&&previous&&f.t>previous.t){const d=distance(a,b),dt=f.t-previous.t,close=(previous.d-d)/dt,central=Math.hypot(a.x,a.y)<130&&Math.hypot(b.x,b.y)<130,gate=Math.abs(a.x)<95&&Math.abs(a.y)>115&&Math.sign(a.y)===Math.sign(b.y),attack=central&&d>=65&&d<=145&&close>35&&clear(a,b),defend=gate&&d>=42&&d<=115&&close>40&&clear(a,b);
    if((mode==='attack'?attack:defend)&&!decision){decision={t:f.t,wall:f.wall,a,b,d,close,central,gate,reason:mode==='attack'?'clear approaching central pair':'near gate, approaching pair'};opportunities.push(decision);if(mode==='attack')await p.keyboard.press('Space');else if(mode!=='control')await p.keyboard.press('k');}
    previous={t:f.t,d};}else if(a&&b)previous={t:f.t,d:distance(a,b)};}
   await sleep(20);
  }
  const result=wire.find(x=>x.t==='result'&&x.round===round);assert(result?.shortScore?.outcome);await wait(()=>{const e=document.getElementById('centerOverlay');return e.classList.contains('match-results')&&!e.classList.contains('hidden');});
  const events=wire.filter(x=>x.t==='event'&&x.round===round),ticks=wire.filter(x=>x.t==='tick'&&x.round===round),inputs=sent.slice(sentStart).filter(x=>x.t==='input'&&(x.charge||x.counter)),acks=wire.filter(x=>x.t==='charge_ack'&&x.round===round);
  const load=ticks[0].fighters.map(f=>({id:f.id,top:f.top,build:f.build,launch:f.launch,x:f.x,y:f.y,vx:f.vx,vy:f.vy}));if(initial)assert.deepEqual(load,initial);else initial=load;
  const view=await p.evaluate(r=>({frames:window.__qa191.frames.filter(x=>x.round===r),hits:[...window.__qa191.hits.values()].filter(x=>x.round===r),overlay:document.getElementById('centerOverlay').innerText}),round);
  const ready=events.find(e=>e.kind==='counter_ready'&&e.id===host&&e.shortDefense),charge=events.find(e=>e.kind==='charge'&&e.id===host),ownAward=result.shortScore.awards.find(a=>a.id===host),defenseHit=events.find(e=>e.kind==='hit'&&e.counterBy===host&&e.shortDefense),nearHit=decision&&events.find(e=>e.kind==='hit'&&(e.id===host||e.otherId===host)&&e.at>=decision.t&&e.at-decision.t<=.9);
  const afterReady=ready&&ticks.find(t=>t.time>=ready.at&&t.fighters.find(f=>f.id===host)?.countering),afterCharge=charge&&ticks.find(t=>t.time>=charge.at&&t.fighters.find(f=>f.id===host)?.charging);
  const cds=t=>t?.fighters.find(f=>f.id===host);const shared=mode==='attack'?!!afterCharge&&cds(afterCharge).counterCd>0&&cds(afterCharge).chargeCd>0:mode==='control'?true:!!afterReady&&cds(afterReady).chargeCd>0&&cds(afterReady).counterCd>0;
  const attackOK=mode==='attack'&&inputs.length===1&&acks.some(a=>a.accepted&&a.requestId===ownAward?.requestId)&&ownAward&&view.hits.some(h=>h.seq===ownAward.hitSeq&&h.sparks>0)&&shared;
  const defenseOK=mode.startsWith('defense')||mode==='repeat-defense'?!!(decision&&inputs.length===1&&ready&&defenseHit&&defenseHit.at>=ready.at&&defenseHit.at<=ready.until+.0001&&defenseHit.shortDefense.defenseExtra<defenseHit.shortDefense.normalExtra&&view.hits.some(h=>h.seq===defenseHit.seq&&h.sparks>0)&&shared&&!ownAward):false;
  const row={mode,round,room:code,decision,inputs,acks,ready,charge,ownAward,defenseHit,nearHit,shared,attackOK,defenseOK,result,finishTime:ticks.at(-1).time,view,events,ticks,load};report.rounds.push(row);console.log('RC191_CASE '+JSON.stringify({...row,view:{overlay:view.overlay,hits:view.hits.length},events:undefined,ticks:undefined}));
  if(mode!=='repeat-defense'){await tap('#dynamicOverlayBtn');await wait(r=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.round>r,round);}
 }
 const [A,C,D,R]=report.rounds;
 // Same opponent and starting configuration; stochastic AI means only
 // comparable near-gate genuine contacts may support a counterfactual.
 const victim=(hit,id)=>hit?(hit.id===id?hit.contact.after:hit.contact.otherAfter):null;
 const normal=C.nearHit,blocked=D.defenseHit;
 const comparable=!!(normal&&blocked&&C.decision&&D.decision&&Math.sign(C.decision.a.y)===Math.sign(D.decision.a.y)&&Math.abs(normal.contact.approach-blocked.contact.approach)<=3&&Math.hypot(normal.x-blocked.x,normal.y-blocked.y)<=65&&normal.chargedIds?.includes('bot0'));
 const a=victim(normal,'P1'),b=victim(blocked,'P1'),reduced=!!(comparable&&a&&b&&Math.hypot(...b)<Math.hypot(...a)*.85);
 report.gate={defaultOff:report.defaultOff,attack:!!A.attackOK,controlOpportunity:!!C.decision,defense:D.defenseOK,repeat:R.defenseOK,comparable,reduced,pass:!!(A.attackOK&&C.decision&&D.defenseOK&&R.defenseOK&&comparable&&reduced&&report.errors.length===0)};console.log('RC191_GATE '+JSON.stringify(report.gate));
}finally{await fs.writeFile(path.join(out,'results.json'),JSON.stringify(report,null,2));await ctx?.close();await browser?.close();server.kill();}
