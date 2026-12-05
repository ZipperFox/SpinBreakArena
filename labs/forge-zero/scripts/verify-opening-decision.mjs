import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
const mode=process.env.QA_MODE||'desktop2d',mobile=mode==='phone2d',out=path.resolve('captures-nextgen/opening-routes',mode),url='http://127.0.0.1:31864',plans={central:{power:100,angle:35,lane:0},side:{power:100,angle:-30,lane:1}};
await fs.mkdir(out,{recursive:true});const report={mode,rounds:[],errors:[],version:'11.0-rc1.38'},sleep=ms=>new Promise(r=>setTimeout(r,ms));
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31864',HOST:'127.0.0.1'},stdio:'inherit'});let browser,ctx;
try{
 let healthy=false;for(let i=0;i<120;i++){try{if((await(await fetch(url+'/health')).json()).version===report.version){healthy=true;break;}}catch{}await sleep(150);}assert(healthy);
 browser=await chromium.launch({headless:true,args:['--disable-webgl']});ctx=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1280,height:800},deviceScaleFactor:1,isMobile:mobile,hasTouch:mobile});
 await ctx.addInitScript(()=>localStorage.setItem('spinbreak-graphics-quality','low'));
 const p=await ctx.newPage(),events=[],ticks=[],sent=[],results=[],scrapes=[],releases=[];
 p.on('pageerror',e=>{if(!/WebGL|Error creating WebGL context/i.test(e.message))report.errors.push(e.message);});
 p.on('websocket',ws=>{ws.on('framesent',f=>{try{sent.push(JSON.parse(String(f.payload)))}catch{}});ws.on('framereceived',f=>{try{const m=JSON.parse(String(f.payload));if(m.t==='event')events.push(m);if(m.t==='tick')ticks.push(m);if(m.t==='result')results.push(m);}catch{}});});
 const wait=(f,a,t=35000)=>p.waitForFunction(f,a,{timeout:t,polling:50}),read=()=>p.evaluate(()=>window.SPINBREAK_3D_BRIDGE.getMeta()),tap=id=>mobile?p.locator(id).tap():p.locator(id).click();
 await p.goto(url);await wait(()=>window.SPINBREAK_BOOT?.state.catalog==='ready'&&!document.getElementById('btnCreate').disabled);assert((await p.locator('.version').innerText()).includes('RC1.38'));
 await tap('#btnCreate');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.code);
 await p.selectOption('#botCount','3');await p.selectOption('#chaosSelect','off');await p.selectOption('#arenaSelect','colosseum');
 await p.locator('.workshop-fold summary').click();await p.selectOption('#bladeSelect','phoenix');await p.selectOption('#ratchetSelect','wide7');await p.selectOption('#bitSelect','taper');await p.selectOption('#coreSelect','alloy');await p.locator('.workshop-fold summary').click();
 await p.locator('.settings-fold summary').click();await p.locator('#combatText').uncheck();await p.locator('.settings-fold summary').click();
 const initial=await read(),host=initial.ownId,code=initial.room.code,build=initial.build;
 const draws=[];await p.exposeFunction('qaDecisionDraw',d=>draws.push(d));await p.evaluate(()=>{const layer=window.SPINBREAK_CUES,old=layer.draw.bind(layer),seen=new Set();layer.draw=(s,...args)=>{old(s,...args);for(const e of layer.diagnostic()?.renderedEvents||[]){if(!seen.has(e.seq)&&(['wall','rail_exit','charge'].includes(e.kind)||e.ownCounter||e.ownHeavy)){seen.add(e.seq);window.qaDecisionDraw({round:s.room.round,sim:s.latest.time,...e});}}};});
 const baseline=process.env.QA_BASELINE==='1',rounds=[];
 for(const route of ['central','side']){
  await p.selectOption('#launchRoute',route);await wait(({plan,host})=>{const m=window.SPINBREAK_3D_BRIDGE.getMeta(),l=m.room?.players.find(p=>p.id===host)?.launch;return m.room?.status==='lobby'&&m.room.bots===3&&Object.keys(plan).every(k=>l?.[k]===plan[k]);},{plan:plans[route],host});
  await tap('#btnStart');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().latest?.fighters?.length===4);
  const round=(await read()).room.round,deadline=Date.now()+100000;let pressed=null;const drawSamples=[];
  while(Date.now()<deadline&&!results.some(e=>e.round===round)){
   const m=await read(),s=m.latest,me=s?.fighters?.find(x=>x.id===host);
   if(!baseline&&!pressed&&m.room?.status==='playing'&&me?.alive&&!me.actionBlocked&&!me.rail&&s.time>=.8){
    const foes=s.fighters.filter(x=>x.alive&&x.id!==host).map(q=>{const x=q.x-me.x,y=q.y-me.y,d=Math.hypot(x,y),approach=((me.vx-q.vx)*x+(me.vy-q.vy)*y)/Math.max(1,d);return {...q,d,approach};}).sort((a,b)=>a.d-b.d),q=foes[0];
    if(route==='central'&&Math.hypot(me.x,me.y)<175&&me.counterCd<=.08&&q&&q.charging&&q.d<115&&q.approach>30){pressed={at:s.time,type:'counter',target:q.id,dist:q.d,approach:q.approach,own:{x:me.x,y:me.y,posture:me.posture},targetPose:{x:q.x,y:q.y,charging:q.charging,posture:q.posture}};await p.keyboard.press('k');}
    if(route==='side'&&me.chargeCd<=.08&&me.spin>=13&&q&&q.d<145&&events.some(e=>e.round===round&&e.kind==='rail_exit'&&e.id===host)){if(m.targetId!==q.id)await p.keyboard.press('Tab');else{pressed={at:s.time,type:'charge',target:q.id,dist:q.d,approach:q.approach,own:{x:me.x,y:me.y,posture:me.posture},targetPose:{x:q.x,y:q.y,posture:q.posture}};await p.keyboard.press('Space');}}
   }
   await sleep(65);
  }
  const result=results.find(e=>e.round===round);assert.equal(result?.results?.length,4);
  const ev=events.filter(e=>e.round===round),trace=ticks.filter(t=>t.round===round).map(t=>{const x=t.fighters.find(f=>f.id===host);return {t:t.time,x:x.x,y:x.y,vx:x.vx,vy:x.vy,rail:x.rail,alive:x.alive,blocked:x.actionBlocked,posture:x.posture,spin:x.spin,chargeCd:x.chargeCd,counterCd:x.counterCd};});
  const ready=x=>x.alive&&!x.blocked&&!x.rail&&x.chargeCd<=.08&&x.spin>=13,contact=ev.find(e=>e.kind==='hit'&&(e.id===host||e.otherId===host)),ko=ev.find(e=>e.kind==='ko'&&e.id===host),unstable=trace.find(x=>x.blocked||x.posture==='tumbling'),entry=trace.find(x=>x.rail),exit=ev.find(e=>e.kind==='rail_exit'&&e.id===host),first=trace.find(ready),stopAt=unstable?.t??ko?.at??Infinity;
  const readySec=trace.slice(1).reduce((s,x,i)=>s+(ready(trace[i])&&x.t<=stopAt?x.t-trace[i].t:0),0);
  const rendered=draws.filter(d=>d.round===round);const row={route,round,baseline,rendered,firstInput:first?.t??null,firstContact:contact??null,firstUnstable:unstable??null,ko:ko??null,entry:entry??null,exit:exit??null,readySec,pressed,accepted:pressed?ev.find(e=>e.id===host&&e.kind===(pressed.type==='counter'?'counter_ready':'charge')&&e.at>=pressed.at-.05)??null:null,ownEvents:ev.filter(e=>e.id===host||e.otherId===host),trace:trace.filter((_,i)=>i%6===0),results:result.results};
  console.log('RC138_DECISION '+JSON.stringify({...row,trace:row.trace.filter(t=>t.t<=8),ownEvents:row.ownEvents.filter(e=>e.at<=8||['ko','counter_success','charge','counter_ready'].includes(e.kind))}));rounds.push(row);await fs.writeFile(path.join(out,'decision.json'),JSON.stringify(rounds,null,2));
  await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='results'&&!document.getElementById('btnAgain').disabled);await tap('#btnAgain');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='lobby'&&!document.getElementById('btnStart').disabled);
 }
 assert.equal(report.errors.length,0);
}finally{await ctx?.close();await browser?.close();server.kill();}
