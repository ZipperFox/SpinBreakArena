import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
const mode=process.env.QA_MODE||'desktop2d',mobile=mode==='phone2d',out=path.resolve('captures-nextgen/intercept-read',mode),url='http://127.0.0.1:31864',plans={central:{power:100,angle:35,lane:0},side:{power:100,angle:-30,lane:1}};
await fs.mkdir(out,{recursive:true});const report={mode,rounds:[],errors:[],version:'11.0-rc1.45'},sleep=ms=>new Promise(r=>setTimeout(r,ms));
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31864',HOST:'127.0.0.1'},stdio:'inherit'});let browser,ctx;
try{
 let healthy=false;for(let i=0;i<120;i++){try{if((await(await fetch(url+'/health')).json()).version===report.version){healthy=true;break;}}catch{}await sleep(150);}assert(healthy);
 browser=await chromium.launch({headless:true,args:['--disable-webgl']});ctx=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1280,height:800},deviceScaleFactor:1,isMobile:mobile,hasTouch:mobile,recordVideo:{dir:out,size:{width:1280,height:800}}});
 await ctx.addInitScript(()=>localStorage.setItem('spinbreak-graphics-quality','low'));
 const p=await ctx.newPage(),events=[],ticks=[],sent=[],results=[],acks=[];
 p.on('pageerror',e=>{if(!/WebGL|Error creating WebGL context/i.test(e.message))report.errors.push(e.message);});
 p.on('websocket',ws=>{ws.on('framesent',f=>{try{sent.push(JSON.parse(String(f.payload)))}catch{}});ws.on('framereceived',f=>{try{const m=JSON.parse(String(f.payload));if(m.t==='event')events.push(m);if(m.t==='tick')ticks.push(m);if(m.t==='result')results.push(m);if(m.t==='charge_ack')acks.push(m);}catch{}});});
 const wait=(f,a,t=35000)=>p.waitForFunction(f,a,{timeout:t,polling:50}),read=()=>p.evaluate(()=>window.SPINBREAK_3D_BRIDGE.getMeta()),tap=id=>mobile?p.locator(id).tap():p.locator(id).click();
 await p.goto(url);await wait(()=>window.SPINBREAK_BOOT?.state.catalog==='ready'&&!document.getElementById('btnCreate').disabled);assert((await p.locator('.version').innerText()).includes('RC1.45'));
 await tap('#btnCreate');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.code);
 await p.selectOption('#botCount','3');await p.selectOption('#chaosSelect','off');await p.selectOption('#arenaSelect','colosseum');
 await p.locator('.workshop-fold summary').click();await p.selectOption('#bladeSelect','phoenix');await p.selectOption('#ratchetSelect','wide7');await p.selectOption('#bitSelect','taper');await p.selectOption('#coreSelect','alloy');await p.locator('.workshop-fold summary').click();
 await p.locator('.settings-fold summary').click();await p.locator('#combatText').uncheck();await p.locator('.settings-fold summary').click();
 const initial=await read(),host=initial.ownId,code=initial.room.code,build=initial.build;

 const keys=[['d'],['d','s'],['s'],['a','s'],['a'],['a','w'],['w'],['d','w']],evidence=[],dwell=.40;
 await p.evaluate(()=>{const layer=window.SPINBREAK_CUES,original=layer.draw.bind(layer);let last=null;window.interceptFrames=[];layer.draw=(s,...args)=>{original(s,...args);const d=layer.diagnostic();if(s.room?.status!=='playing'||!d)return;const at=s.latest?.time,k=s.room.round+':'+at;if(k===last)return;last=k;window.interceptFrames.push({round:s.room.round,at,wall:performance.now(),read:d.interceptRead,aim:d.chargeAim,action:d.chargeAction,lock:d.targetMark,events:d.renderedEvents,rebound:d.rebound,text:d.textEnabled});};});
 // QA-only short linear screening; not a prediction shown in the game.
 function choice(s,me,q){
  const reach=me.contactRadius+q.contactRadius,options=[];
  for(let aim=0;aim<8;aim++){const nx=Math.cos(aim*Math.PI/4),ny=Math.sin(aim*Math.PI/4);let minimum=Infinity,at=null;
   for(let t=.075;t<=.3501;t+=.025){const x=me.x+(me.vx+nx*me.chargeImpulse)*t,y=me.y+(me.vy+ny*me.chargeImpulse)*t;
    if(Math.hypot(x,y)+me.contactRadius>210||(s.geometry?.pillars||[]).some(o=>Math.hypot(x-o.x,y-o.y)<o.r+me.contactRadius))break;
    const qx=q.x+q.vx*t,qy=q.y+q.vy*t;if(Math.hypot(qx,qy)+q.contactRadius>210||(s.geometry?.pillars||[]).some(o=>Math.hypot(qx-o.x,qy-o.y)<o.r+q.contactRadius))break;
    const d=Math.hypot(x-qx,y-qy);if(d<minimum){minimum=d;at=t;}}
   if(reach-minimum>=10)options.push({aim,margin:reach-minimum,at});}
  return options.sort((a,b)=>b.margin-a.margin)[0]||null;
 }
 for(const policy of ['intercept','hold']){
  await p.selectOption('#launchRoute','central');await tap('#btnStart');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().latest?.fighters?.length===4);
  const round=(await read()).room.round,deadline=Date.now()+95000;let active=null,decision=null,lastLockAt=-10,lastSample=-1;
  while(Date.now()<deadline&&!results.some(e=>e.round===round)){
   const m=await read(),s=m.latest,me=s?.fighters?.find(x=>x.id===host),q=s?.fighters?.find(x=>x.id===m.targetId);
   if(m.room?.status==='playing'&&me?.alive&&!decision&&s.time!==lastSample){
    lastSample=s.time;const d=await p.evaluate(()=>window.SPINBREAK_CUES.diagnostic());
    const r=d?.interceptRead,observed=r?.id===m.targetId&&r.eligible&&r.vane&&s.time-r.sampleTime<=.10&&!d.textEnabled;
    const valid=observed&&(policy==='intercept'?r.kind==='crossing':r.stop&&['blocked','passing'].includes(r.kind));
    if(valid){
     if(!active||active.id!==q?.id||active.kind!==r.kind||r.sampleTime-active.last>.10||r.sampleTime<active.last)active={id:q.id,kind:r.kind,start:r.sampleTime,last:r.sampleTime,wall:Date.now(),samples:1};
     else if(r.sampleTime>active.last){active.last=r.sampleTime;active.samples++;}
     if(active.last-active.start>=dwell&&Date.now()-active.wall>=400&&active.samples>=8){
      if(policy==='hold'){decision={...active,at:s.time,read:r,chargeCd:me.chargeCd};await p.screenshot({path:path.join(out,'hold.png')});}
      else{const pick=choice(s,me,q);if(pick){
       for(const k of keys[pick.aim])await p.keyboard.down(k);
       const fresh=await read(),fm=fresh.latest?.fighters?.find(x=>x.id===host),fq=fresh.latest?.fighters?.find(x=>x.id===active.id),freshPick=fm?.chargeAvailable&&!fm.rail&&fq?.alive&&fresh.targetId===active.id?choice(fresh.latest,fm,fq):null;
       if(freshPick?.aim===pick.aim){decision={...active,aim:pick.aim,at:fresh.latest.time,read:r,margin:freshPick.margin,target:active.id};await p.keyboard.press('Space');}
       for(const k of keys[pick.aim])await p.keyboard.up(k);
      }}
     }
    }else{active=null;if(s.time-lastLockAt>=1.0&&(!q?.alive||!r||r.kind==='moving'||r.kind==='passing'&&policy==='intercept'||r.kind==='crossing'&&policy==='hold')){await p.keyboard.press('Tab');lastLockAt=s.time;}}
   }
   await sleep(32);
  }
  const result=results.find(e=>e.round===round);assert.equal(result?.results?.length,4);assert.equal(result.practice,null);
  const ev=events.filter(e=>e.round===round),charges=ev.filter(e=>e.kind==='charge'&&e.id===host),charge=charges[0],hits=charge?ev.filter(e=>e.kind==='hit'&&[e.id,e.otherId].includes(host)&&e.at>=charge.at&&e.at-charge.at<=.75):[];
  const targetHits=hits.filter(e=>decision?.target&&[e.id,e.otherId].includes(decision.target)&&e.chargedIds?.includes(host));
  const frames=await p.evaluate(r=>window.interceptFrames.filter(f=>f.round===r),round);
  const holdTick=decision&&policy==='hold'?ticks.find(t=>t.round===round&&t.time>=decision.at+.40&&t.fighters.some(f=>f.id===host&&f.alive&&f.chargeAvailable&&f.chargeCd===0)):null;
  const eventFeedback=frames.flatMap(f=>f.events||[]).filter(e=>e.kind==='hit'&&targetHits.some(h=>h.seq===e.seq));
  const recoil=frames.filter(f=>targetHits.some(h=>h.seq===f.rebound?.seq)).map(f=>f.rebound);
  const row={round,policy,decision,charge:charge||null,ack:acks.filter(a=>a.round===round),hits,targetHits,eventFeedback,recoil,holdVerified:!!holdTick,visibleFrames:decision?frames.filter(f=>f.read?.id===decision.id&&f.at>=decision.start-.15&&f.at<=decision.at+.75):[],renderedFrames:frames.length,result:result.results};
  evidence.push(row);await fs.writeFile(path.join(out,'decision-evidence.json'),JSON.stringify(evidence,null,2));await fs.writeFile(path.join(out,'frames-'+round+'.json'),JSON.stringify(frames,null,2));
  console.log('RC145_INTERCEPT '+JSON.stringify({...row,visibleFrames:row.visibleFrames.length,eventFeedback:eventFeedback.slice(0,3),recoil:recoil.slice(0,3)}));
  assert(frames.every(f=>f.text===false));if(policy==='hold')assert.equal(charges.length,0);
  await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='results'&&!document.getElementById('btnAgain').disabled);
  await tap('#btnAgain');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='lobby'&&!document.getElementById('btnStart').disabled);
 }
 assert.equal(report.errors.length,0);
 const attack=evidence[0],hold=evidence[1];
 assert(attack.decision&&attack.charge&&attack.decision.last-attack.decision.start>=dwell,'no human-time manual intercept');
 assert.equal(attack.charge.routeObservation?.requested,attack.decision.target);assert.equal(attack.charge.routeObservation?.aim,attack.decision.aim);
 assert(attack.targetHits.length&&attack.eventFeedback.some(e=>e.sparks>0),'no observed selected-target contact with real effect; miss remains in evidence');
 assert(hold.decision&&hold.holdVerified&&hold.decision.last-hold.decision.start>=dwell,'no observed blocked/passing hold with charge retained');
 assert(attack.visibleFrames.length>=8&&hold.visibleFrames.length>=8,'insufficient actually displayed choice frames');
 console.log('RC145_PASS '+JSON.stringify({attack:attack.decision,hold:hold.decision,hit:attack.targetHits[0],recoil:attack.recoil.length}));
}finally{await ctx?.close();await browser?.close();server.kill();}
