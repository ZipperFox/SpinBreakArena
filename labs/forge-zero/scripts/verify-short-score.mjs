import {chromium} from 'playwright';
import fs from 'node:fs/promises';import path from 'node:path';import {spawn} from 'node:child_process';import assert from 'node:assert/strict';
const out=path.resolve('captures-nextgen/short-steer'),url='http://127.0.0.1:31888',sleep=ms=>new Promise(r=>setTimeout(r,ms));await fs.mkdir(out,{recursive:true});
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31888',HOST:'127.0.0.1'},stdio:'inherit'});let browser,ctx;
const report={rounds:[],errors:[],rule:'normal randomized rival once, same room rematch, central +35; first visible turn opportunity, immediate direct Space vs .55s left/right then direct Space; no fixture, no reroll, no speed change'};
const keys=[['ArrowRight'],['ArrowRight','ArrowDown'],['ArrowDown'],['ArrowLeft','ArrowDown'],['ArrowLeft'],['ArrowLeft','ArrowUp'],['ArrowUp'],['ArrowRight','ArrowUp']];
const actor=(s,id)=>s?.fighters?.find(x=>x.id===id),brief=a=>a&&({id:a.id,top:a.top,build:a.build,launch:a.launch,x:a.x,y:a.y,vx:a.vx,vy:a.vy,alive:a.alive,rail:a.rail,ready:a.chargeAvailable,r:a.contactRadius,impulse:a.chargeImpulse,blocked:a.actionBlocked,charging:a.charging});
function choose(a,b){
 const dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy),speed=Math.hypot(a.vx,a.vy);
 if(d<95||d>220||speed<45||!a.ready||a.rail||a.blocked||!a.alive||!b.alive||b.charging||Math.hypot(a.x,a.y)>175)return null;
 const duration=.55,rate=110*Math.PI/180,heading=Math.atan2(a.vy,a.vx),times=[.3,.4,.55,.65];
 const predict=(dir,t)=>{const r=dir*rate,turn=Math.min(t,duration);let x=a.x,y=a.y;if(dir){x+=speed/r*(Math.sin(heading+r*turn)-Math.sin(heading));y+=speed/r*(Math.cos(heading)-Math.cos(heading+r*turn));}else{x+=a.vx*turn;y+=a.vy*turn;}x+=speed*Math.cos(heading+r*turn)*(t-turn);y+=speed*Math.sin(heading+r*turn)*(t-turn);return {x,y,miss:Math.hypot(b.x+b.vx*t-x,b.y+b.vy*t-y)};};
 const direct=Math.min(...times.map(t=>predict(0,t).miss)),options=[-1,1].map(dir=>({dir,end:predict(dir,duration),miss:Math.min(...times.map(t=>predict(dir,t).miss))})).filter(x=>Math.hypot(x.end.x,x.end.y)<195).sort((x,y)=>x.miss-y.miss);
 const best=options[0];return best&&direct-best.miss>=25?{...best,direct,duration,distance:d}:null;
}

try{
 let healthy=false;for(let i=0;i<150;i++){try{if((await(await fetch(url+'/health')).json()).version==='11.0-rc1.88'){healthy=true;break;}}catch{}await sleep(150);}assert(healthy);
 browser=await chromium.launch({headless:true,args:['--disable-webgl']});ctx=await browser.newContext({viewport:{width:1280,height:800},recordVideo:{dir:out,size:{width:1280,height:800}}});
 await ctx.addInitScript(()=>{localStorage.setItem('spinbreak-graphics-quality','low');localStorage.setItem('spinbreak-portrait-hint-v2','1');});
 const p=await ctx.newPage(),wire=[],sent=[];p.on('pageerror',e=>{if(!/WebGL|Error creating WebGL context/i.test(e.message))report.errors.push(String(e));});
 p.on('websocket',ws=>{ws.on('framesent',f=>{try{sent.push(JSON.parse(String(f.payload)));}catch{}});ws.on('framereceived',f=>{try{wire.push(JSON.parse(String(f.payload)));}catch{}});});
 const read=()=>p.evaluate(()=>window.SPINBREAK_3D_BRIDGE.getMeta()),wait=(f,a,t=35000)=>p.waitForFunction(f,a,{timeout:t,polling:25}),tap=id=>p.locator(id).click({timeout:10000});
 await p.goto(url);await wait(()=>window.SPINBREAK_BOOT?.state.catalog==='ready'&&!document.getElementById('btnCreate').disabled);
 await tap('#overlayPlay');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.code);
 await p.selectOption('#botCount','1');await p.selectOption('#chaosSelect','off');await p.selectOption('#arenaSelect','colosseum');await p.selectOption('#cameraMode','arena');
 await p.locator('.settings-fold summary').click();await p.locator('#combatText').uncheck();await p.locator('.settings-fold summary').click();
 await p.locator('.workshop-fold summary').click();await p.selectOption('#bladeSelect','phoenix');await p.selectOption('#ratchetSelect','wide7');await p.selectOption('#bitSelect','taper');await p.selectOption('#coreSelect','alloy');await p.locator('.workshop-fold summary').click();
 await p.locator('#duelExchange').setChecked(false);await p.locator('#launchObserve').setChecked(false);await tap('#duelRouteDock button[data-route="central"]');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.players[0]?.launch?.angle===35);
 report.defaultOff=!(await read()).room.shortMode&&!(await p.locator('#shortScoreMode').isChecked());
 await p.locator('#shortScoreMode').check();await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.shortMode===true);
 const room=(await read()).room.code;let rival=null;
 await p.evaluate(()=>{const cues=window.SPINBREAK_CUES,draw=cues.draw.bind(cues),frames=[],events=new Map();window.__qa187={frames,events,last:null};cues.draw=(s,project,w,h)=>{const ret=draw(s,project,w,h);if(s.latest&&s.room?.status==='playing'){const f=s.latest;const row={round:s.room.round,t:f.time,actors:f.fighters.map(a=>({id:a.id,top:a.top,build:a.build,launch:a.launch,x:a.x,y:a.y,vx:a.vx,vy:a.vy,alive:a.alive,rail:a.rail,ready:a.chargeAvailable,r:a.contactRadius,impulse:a.chargeImpulse,blocked:a.actionBlocked,charging:a.charging,steer:a.steer})),score:document.getElementById('shortScoreBoard').textContent,renderer:window.SPINBREAK_SPIN_DIAGNOSTICS?.renderer};frames.push(row);window.__qa187.last=row;}for(const e of cues.diagnostic()?.renderedEvents||[])if(e.kind==='hit'&&!events.has(e.seq))events.set(e.seq,{...e,round:s.room?.round,t:s.latest?.time});return ret;};});
 for(const mode of ['direct','steer']){
  const sentStart=sent.length;if(mode==='direct')await tap('#dynamicOverlayBtn');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='playing'||window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='results');
  const meta=await read(),round=meta.room.round,host=meta.ownId;assert.equal(meta.room.code,room);assert.equal(meta.room.shortMode,true);
  let decision=null,firstOpportunity=null,last=-1,heldKey=null,holdWall=0,release=null,charged=false;
  for(let i=0;i<1300&&!wire.some(m=>m.t==='result'&&m.round===round);i++){
   const row=await p.evaluate(()=>window.__qa187.last);if(row?.round===round&&row.t!==last){last=row.t;const a=row.actors.find(x=>x.id===host),b=row.actors.find(x=>x.id==='bot0');if(a&&b&&row.t>=.15&&row.t<=15&&!firstOpportunity){const choice=choose(a,b);if(choice){decision=firstOpportunity={...choice,t:row.t,me:a,bot:b};if(mode==='steer'){heldKey=choice.dir===1?'ArrowRight':'ArrowLeft';await p.keyboard.down(heldKey);holdWall=Date.now();}else{release={t:row.t,me:a,bot:b};await p.keyboard.press('Space');charged=true;}}}if(heldKey&&Date.now()-holdWall>=550){await p.keyboard.up(heldKey);heldKey=null;release={t:row.t,me:a,bot:b};await p.keyboard.press('Space');charged=true;}}
   await sleep(20);
  }
  if(heldKey)await p.keyboard.up(heldKey);
  const result=wire.find(m=>m.t==='result'&&m.round===round);assert(result?.shortScore?.outcome);await wait(()=>document.getElementById('centerOverlay')?.classList.contains('match-results')&&!document.getElementById('centerOverlay').classList.contains('hidden'));
  const frames=wire.filter(m=>m.t==='tick'&&m.round===round),events=wire.filter(m=>m.t==='event'&&m.round===round),initial=frames[0].fighters.map(brief),bot=initial.find(x=>x.id==='bot0'),load={top:bot.top,build:bot.build,launch:bot.launch};if(rival)assert.deepEqual(load,rival);else rival=load;
  const inputs=sent.slice(sentStart).filter(x=>x.t==='input'&&x.charge),acks=wire.filter(x=>x.t==='charge_ack'&&x.round===round),view=await p.evaluate(r=>({frames:window.__qa187.frames.filter(x=>x.round===r),hits:[...window.__qa187.events.values()].filter(x=>x.round===r),overlay:document.getElementById('centerOverlay').innerText,score:document.getElementById('shortScoreBoard').textContent}),round);
  const awards=result.shortScore.awards,own=awards.filter(a=>a.id===host),proof=own.map(a=>({award:a,charge:events.find(e=>e.seq===a.chargeSeq&&e.kind==='charge'),hit:events.find(e=>e.seq===a.hitSeq&&e.kind==='hit'),ack:acks.find(x=>x.requestId===a.requestId&&x.accepted),paint:view.hits.find(x=>x.seq===a.hitSeq)}));
  const steerFrames=frames.map(f=>({t:f.time,...f.fighters.find(x=>x.id===host)})).filter(x=>x.steer?.used>0),steerEnd=steerFrames.at(-1)?.steer||null;const row={mode,room,round,host,rival,initial,firstOpportunity,decision,release,charged,inputs,acks,proof,result,steerEnd,steerFrames,finishTime:frames.at(-1).time,view,events,frames};report.rounds.push(row);console.log('RC188_ROUND '+JSON.stringify({...row,steerFrames:undefined,view:{overlay:view.overlay,score:view.score},events:undefined,frames:undefined}));
  if(mode==='direct'){await tap('#dynamicOverlayBtn');await wait(r=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.round>r,round);}
 }
 const [A,B]=report.rounds,same=JSON.stringify(A.initial)===JSON.stringify(B.initial);
 const valid=B.proof.some(p=>p.ack&&p.charge&&p.hit&&p.hit.chargedIds?.length===1&&p.hit.chargedIds[0]===B.host&&p.paint&&p.award.requestId===B.inputs[0]?.requestId&&p.charge.routeObservation?.mode==='direct');
 const strategy=!!B.decision&&B.decision.direct-B.decision.miss>=25&&!!B.release&&B.steerEnd?.used>=.30&&B.steerEnd.used<=.75001&&Math.abs(B.steerEnd.turn)>=.45&&B.steerEnd.cost<=2.25001;const comparable=!!A.decision&&!!B.decision&&Math.abs(A.decision.t-B.decision.t)<.35&&Math.hypot(A.decision.me.x-B.decision.me.x,A.decision.me.y-B.decision.me.y)<40&&Math.hypot(A.decision.bot.x-B.decision.bot.x,A.decision.bot.y-B.decision.bot.y)<40;const improvement=B.proof.length>A.proof.length;
 const finish=[A,B].every(r=>r.finishTime<=20.0001&&r.result.shortScore.outcome&&(r.result.shortScore.outcome.draw?r.result.shortScore.outcome.winnerId===null:true));
 report.gate={defaultOff:report.defaultOff,same,rematch:B.round===A.round+1&&A.room===B.room,directOneInput:A.inputs.length===1,steerOneInput:B.inputs.length===1,valid,strategy,comparable,improvement,finish,pass:report.defaultOff&&same&&B.round===A.round+1&&A.inputs.length===1&&B.inputs.length===1&&valid&&strategy&&comparable&&improvement&&finish&&report.errors.length===0};
 console.log('RC188_GATE '+JSON.stringify(report.gate));
}finally{await fs.writeFile(path.join(out,'results.json'),JSON.stringify(report,null,2));await ctx?.close();await browser?.close();server.kill();}
