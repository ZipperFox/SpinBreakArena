import {chromium} from 'playwright';
import fs from 'node:fs/promises';import path from 'node:path';import {spawn} from 'node:child_process';import assert from 'node:assert/strict';
const out=path.resolve('captures-nextgen/short-score'),url='http://127.0.0.1:31887',sleep=ms=>new Promise(r=>setTimeout(r,ms));await fs.mkdir(out,{recursive:true});
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31887',HOST:'127.0.0.1'},stdio:'inherit'});let browser,ctx;
const report={rounds:[],errors:[],rule:'normal randomized rival once, same room rematch, central +35; passive then one visible geometry chosen compass charge; no fixture, no reroll, no speed change'};
const keys=[['ArrowRight'],['ArrowRight','ArrowDown'],['ArrowDown'],['ArrowLeft','ArrowDown'],['ArrowLeft'],['ArrowLeft','ArrowUp'],['ArrowUp'],['ArrowRight','ArrowUp']];
const actor=(s,id)=>s?.fighters?.find(x=>x.id===id),brief=a=>a&&({id:a.id,top:a.top,build:a.build,launch:a.launch,x:a.x,y:a.y,vx:a.vx,vy:a.vy,alive:a.alive,rail:a.rail,ready:a.chargeAvailable,r:a.contactRadius,impulse:a.chargeImpulse,blocked:a.actionBlocked,charging:a.charging});
function choose(a,b){const dx=b.x-a.x,dy=b.y-a.y,vx=b.vx-a.vx,vy=b.vy-a.vy,d=Math.hypot(dx,dy);
 if(d<65||d>180||!a.ready||a.rail||a.blocked||!a.alive||!b.alive||b.charging||Math.hypot(a.x,a.y)>170||!Number.isFinite(a.impulse))return null;
 const times=[.12,.18,.24,.30,.36,.42],base=Math.min(...times.map(t=>Math.hypot(dx+vx*t,dy+vy*t)));
 const radius=(a.r||24)+(b.r||24);
 const candidates=keys.map((_,i)=>{const nx=Math.cos(i*Math.PI/4),ny=Math.sin(i*Math.PI/4);let best=null;for(const t of times){const x=a.x+(a.vx+a.impulse*nx)*t,y=a.y+(a.vy+a.impulse*ny)*t,miss=Math.hypot(dx+(vx-a.impulse*nx)*t,dy+(vy-a.impulse*ny)*t);if(Math.hypot(x,y)>200||nx*dx+ny*dy<=0)continue;if(!best||miss<best.miss)best={aim:i,t,miss};}return best;}).filter(Boolean).sort((a,b)=>a.miss-b.miss);
 const best=candidates[0];return best&&base>radius+15&&best.miss<radius&&base-best.miss>=25?{...best,base,radius,distance:d}:null;
}
try{
 let healthy=false;for(let i=0;i<150;i++){try{if((await(await fetch(url+'/health')).json()).version==='11.0-rc1.87'){healthy=true;break;}}catch{}await sleep(150);}assert(healthy);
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
 await p.evaluate(()=>{const cues=window.SPINBREAK_CUES,draw=cues.draw.bind(cues),frames=[],events=new Map();window.__qa187={frames,events,last:null};cues.draw=(s,project,w,h)=>{const ret=draw(s,project,w,h);if(s.latest&&s.room?.status==='playing'){const f=s.latest;const row={round:s.room.round,t:f.time,actors:f.fighters.map(a=>({id:a.id,top:a.top,build:a.build,launch:a.launch,x:a.x,y:a.y,vx:a.vx,vy:a.vy,alive:a.alive,rail:a.rail,ready:a.chargeAvailable,r:a.contactRadius,impulse:a.chargeImpulse,blocked:a.actionBlocked,charging:a.charging})),score:document.getElementById('shortScoreBoard').textContent,renderer:window.SPINBREAK_SPIN_DIAGNOSTICS?.renderer};frames.push(row);window.__qa187.last=row;}for(const e of cues.diagnostic()?.renderedEvents||[])if(e.kind==='hit'&&!events.has(e.seq))events.set(e.seq,{...e,round:s.room?.round,t:s.latest?.time});return ret;};});
 for(const mode of ['passive','active']){
  const sentStart=sent.length;if(mode==='passive')await tap('#dynamicOverlayBtn');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='playing'||window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='results');
  const meta=await read(),round=meta.room.round,host=meta.ownId;assert.equal(meta.room.code,room);assert.equal(meta.room.shortMode,true);
  let decision=null,firstOpportunity=null,last=-1;
  for(let i=0;i<1300&&!wire.some(m=>m.t==='result'&&m.round===round);i++){
   const row=await p.evaluate(()=>window.__qa187.last);if(row?.round===round&&row.t!==last){last=row.t;const a=row.actors.find(x=>x.id===host),b=row.actors.find(x=>x.id==='bot0');if(a&&b&&row.t>=.15&&row.t<=15&&!firstOpportunity){const choice=choose(a,b);if(choice){firstOpportunity={...choice,t:row.t,me:a,bot:b};if(mode==='active'){decision=firstOpportunity;for(const k of keys[choice.aim])await p.keyboard.down(k);await p.keyboard.press('Space');for(const k of keys[choice.aim])await p.keyboard.up(k);}}}}
   await sleep(20);
  }
  const result=wire.find(m=>m.t==='result'&&m.round===round);assert(result?.shortScore?.outcome);await wait(()=>document.getElementById('centerOverlay')?.classList.contains('match-results')&&!document.getElementById('centerOverlay').classList.contains('hidden'));
  const frames=wire.filter(m=>m.t==='tick'&&m.round===round),events=wire.filter(m=>m.t==='event'&&m.round===round),initial=frames[0].fighters.map(brief),bot=initial.find(x=>x.id==='bot0'),load={top:bot.top,build:bot.build,launch:bot.launch};if(rival)assert.deepEqual(load,rival);else rival=load;
  const inputs=sent.slice(sentStart).filter(x=>x.t==='input'&&x.charge),acks=wire.filter(x=>x.t==='charge_ack'&&x.round===round),view=await p.evaluate(r=>({frames:window.__qa187.frames.filter(x=>x.round===r),hits:[...window.__qa187.events.values()].filter(x=>x.round===r),overlay:document.getElementById('centerOverlay').innerText,score:document.getElementById('shortScoreBoard').textContent}),round);
  const awards=result.shortScore.awards,own=awards.filter(a=>a.id===host),proof=own.map(a=>({award:a,charge:events.find(e=>e.seq===a.chargeSeq&&e.kind==='charge'),hit:events.find(e=>e.seq===a.hitSeq&&e.kind==='hit'),ack:acks.find(x=>x.requestId===a.requestId&&x.accepted),paint:view.hits.find(x=>x.seq===a.hitSeq)}));
  const row={mode,room,round,host,rival,initial,firstOpportunity,decision,inputs,acks,proof,result,finishTime:frames.at(-1).time,view,events,frames};report.rounds.push(row);console.log('RC187_ROUND '+JSON.stringify({...row,view:{overlay:view.overlay,score:view.score},events:undefined,frames:undefined}));
  if(mode==='passive'){await tap('#dynamicOverlayBtn');await wait(r=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.round>r,round);}
 }
 const [A,B]=report.rounds,same=JSON.stringify(A.initial)===JSON.stringify(B.initial);
 const valid=B.proof.some(p=>p.ack&&p.charge&&p.hit&&p.hit.chargedIds?.length===1&&p.hit.chargedIds[0]===B.host&&p.paint&&p.award.requestId===B.inputs[0]?.requestId&&p.charge.routeObservation?.aim===B.decision?.aim);
 const strategy=!!B.decision&&B.decision.base-B.decision.miss>=25&&B.decision.miss<B.decision.radius;
 const finish=[A,B].every(r=>r.finishTime<=20.0001&&r.result.shortScore.outcome&&(r.result.shortScore.outcome.draw?r.result.shortScore.outcome.winnerId===null:true));
 report.gate={defaultOff:report.defaultOff,same,rematch:B.round===A.round+1&&A.room===B.room,passiveNoInput:A.inputs.length===0,activeOneInput:B.inputs.length===1,valid,strategy,finish,pass:report.defaultOff&&same&&B.round===A.round+1&&A.inputs.length===0&&B.inputs.length===1&&valid&&strategy&&finish&&report.errors.length===0};
 console.log('RC187_GATE '+JSON.stringify(report.gate));
}finally{await fs.writeFile(path.join(out,'results.json'),JSON.stringify(report,null,2));await ctx?.close();await browser?.close();server.kill();}
