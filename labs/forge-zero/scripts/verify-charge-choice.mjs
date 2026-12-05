import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
const mode=process.env.QA_MODE||'desktop2d',mobile=mode==='phone2d',out=path.resolve('captures-nextgen/opening-routes',mode),url='http://127.0.0.1:31864',plans={central:{power:100,angle:35,lane:0},side:{power:100,angle:-30,lane:1}};
await fs.mkdir(out,{recursive:true});const report={mode,rounds:[],errors:[],version:'11.0-rc1.44'},sleep=ms=>new Promise(r=>setTimeout(r,ms));
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31864',HOST:'127.0.0.1'},stdio:'inherit'});let browser,ctx;
try{
 let healthy=false;for(let i=0;i<120;i++){try{if((await(await fetch(url+'/health')).json()).version===report.version){healthy=true;break;}}catch{}await sleep(150);}assert(healthy);
 browser=await chromium.launch({headless:true,args:['--disable-webgl']});ctx=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1280,height:800},deviceScaleFactor:1,isMobile:mobile,hasTouch:mobile});
 await ctx.addInitScript(()=>localStorage.setItem('spinbreak-graphics-quality','low'));
 const p=await ctx.newPage(),events=[],ticks=[],sent=[],results=[],acks=[];
 p.on('pageerror',e=>{if(!/WebGL|Error creating WebGL context/i.test(e.message))report.errors.push(e.message);});
 p.on('websocket',ws=>{ws.on('framesent',f=>{try{sent.push(JSON.parse(String(f.payload)))}catch{}});ws.on('framereceived',f=>{try{const m=JSON.parse(String(f.payload));if(m.t==='event')events.push(m);if(m.t==='tick')ticks.push(m);if(m.t==='result')results.push(m);if(m.t==='charge_ack')acks.push(m);}catch{}});});
 const wait=(f,a,t=35000)=>p.waitForFunction(f,a,{timeout:t,polling:50}),read=()=>p.evaluate(()=>window.SPINBREAK_3D_BRIDGE.getMeta()),tap=id=>mobile?p.locator(id).tap():p.locator(id).click();
 await p.goto(url);await wait(()=>window.SPINBREAK_BOOT?.state.catalog==='ready'&&!document.getElementById('btnCreate').disabled);assert((await p.locator('.version').innerText()).includes('RC1.44'));
 await tap('#btnCreate');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.code);
 await p.selectOption('#botCount','3');await p.selectOption('#chaosSelect','off');await p.selectOption('#arenaSelect','colosseum');
 await p.locator('.workshop-fold summary').click();await p.selectOption('#bladeSelect','phoenix');await p.selectOption('#ratchetSelect','wide7');await p.selectOption('#bitSelect','taper');await p.selectOption('#coreSelect','alloy');await p.locator('.workshop-fold summary').click();
 await p.locator('.settings-fold summary').click();await p.locator('#combatText').uncheck();await p.locator('.settings-fold summary').click();
 const initial=await read(),host=initial.ownId,code=initial.room.code,build=initial.build;
 // Only ordinary rooms; no seeded poses, altered time or direct game commands.
 // Same ordinary side launch, no forced pose or altered time.
 const keys=[['d'],['d','s'],['s'],['a','s'],['a'],['a','w'],['w'],['d','w']],shots=[];
 await p.evaluate(()=>{const layer=window.SPINBREAK_CUES,old=layer.draw.bind(layer),frames=[],seen=new Set();window.qaRailPrep=frames;layer.draw=(s,...args)=>{old(s,...args);const d=layer.diagnostic();if(s.room?.status!=='playing')return;for(const [kind,m] of [['prep',d?.railPrep],['stamp',d?.driveStamp],['release',d?.renderedEvents?.find(e=>e.kind==='rail_exit')]]){if(!m)continue;const k=s.room.round+':'+kind+':'+(m.requestId||m.seq);if(seen.has(k))continue;seen.add(k);const stage=document.getElementById('stage'),o=document.getElementById('combatCues'),c=document.createElement('canvas');c.width=stage.width;c.height=stage.height;const g=c.getContext('2d');g.drawImage(stage,0,0);g.drawImage(o,0,0,c.width,c.height);frames.push({round:s.room.round,kind,sim:s.latest.time,text:d.textEnabled,effect:m,photo:c.toDataURL('image/png')});}};});
 // QA chooses only through existing direction keys; the game never receives the estimate.
 function pick(s,me,entry,base){
  const side=Math.sign(me.x),delay=Math.max(0,(base?base.at-base.enteredAt:.8667)-(s.time-entry.at));
  const o=base?.side===side?base:{x:side*133,y:0,vx:-side*85,vy:0},choices=[];
  for(const aim of side>0?[3,4,5]:[1,0,7]){
   const vx=o.vx+Math.cos(aim*Math.PI/4)*me.chargeImpulse,vy=o.vy+Math.sin(aim*Math.PI/4)*me.chargeImpulse;
   for(const q of s.fighters.filter(f=>f.alive&&f.id!==host&&!f.rail)){
    let distance=Infinity,natural=Infinity,at=0;
    for(let t=.05;t<=.4;t+=.025){const x=o.x+vx*t,y=o.y+vy*t,qx=q.x+q.vx*(delay+t),qy=q.y+q.vy*(delay+t);if(side*x<0||Math.abs(x)>145||Math.abs(y)>112)continue;const d=Math.hypot(x-qx,y-qy);if(d<distance){distance=d;at=t;}natural=Math.min(natural,Math.hypot(o.x+o.vx*t-qx,o.y+o.vy*t-qy));}
    if(Number.isFinite(distance))choices.push({aim,rival:q.id,distance,natural,at,delay});
   }
  }
  return choices.sort((a,b)=>a.distance-b.distance)[0]||null;
 }
 for(const policy of ['natural','inward-cut','wrong-angle']){
  await p.selectOption('#launchRoute','side');await wait(({plan,host})=>{const m=window.SPINBREAK_3D_BRIDGE.getMeta(),l=m.room?.players.find(p=>p.id===host)?.launch;return m.room?.status==='lobby'&&m.room.bots===3&&Object.keys(plan).every(k=>l?.[k]===plan[k]);},{plan:plans.side,host});
  await tap('#btnStart');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().latest?.fighters?.length===4);
  const round=(await read()).room.round,deadline=Date.now()+95000;let pressed=null,decision=null;
  while(Date.now()<deadline&&!results.some(e=>e.round===round)){
   const m=await read(),s=m.latest,me=s?.fighters?.find(x=>x.id===host);
   const entered=events.find(e=>e.round===round&&e.kind==='rail'&&e.id===host&&Math.abs(e.x)>180&&Math.abs(e.y)<85);
   if(!decision&&m.room?.status==='playing'&&me?.rail&&me.railPrepAvailable&&entered&&s.time-entered.at>=.48){
    const best=pick(s,me,entered,shots[0]?.release);
    if(policy==='natural'||policy==='wrong-angle'||best?.distance<=65||s.time-entered.at>=.64){
     decision={at:s.time,side:Math.sign(me.x),best,actors:s.fighters.map(({id,x,y,vx,vy,alive})=>({id,x,y,vx,vy,alive})),reason:policy==='natural'?'retain-charge':policy==='wrong-angle'?'outward-angle-contrast':best?.distance<=65?'possible-crossing':'late-sample'};
     if(policy!=='natural'&&(best||policy==='wrong-angle')){const aim=policy==='wrong-angle'?(Math.sign(me.x)>0?0:4):best.aim;for(const k of keys[aim])await p.keyboard.down(k);pressed={at:s.time,aim,target:m.targetId,side:Math.sign(me.x),spin:me.spin,chargeCd:me.chargeCd,x:me.x,y:me.y};await p.keyboard.press('Space');for(const k of keys[aim])await p.keyboard.up(k);}
    }
   }
   await sleep(32);
  }
  const result=results.find(e=>e.round===round);assert.equal(result?.results?.length,4);assert.equal(result.practice,null);
  const ev=events.filter(e=>e.round===round),release=ev.find(e=>e.kind==='rail_exit'&&e.id===host),ownCharges=ev.filter(e=>e.kind==='charge'&&e.id===host),q=acks.filter(a=>a.round===round),prep=q.find(a=>a.prepared),executed=q.find(a=>a.accepted&&a.reason==='rail-executed'),charge=ownCharges[0],frames=await p.evaluate(r=>window.qaRailPrep.filter(x=>x.round===r),round);
  for(const [i,f] of frames.entries()){await fs.writeFile(path.join(out,round+'-'+f.kind+'-'+i+'.png'),Buffer.from(f.photo.split(',')[1],'base64'));delete f.photo;assert.equal(f.text,false);}
  const trace=ticks.filter(t=>t.round===round).map(t=>{const f=t.fighters.find(x=>x.id===host);return {t:t.time,x:f.x,y:f.y,vx:f.vx,vy:f.vy,rail:f.rail,prep:f.railPrep,spin:f.spin,cd:f.chargeCd,ready:f.chargeAvailable,alive:f.alive};});
  const window=release?trace.filter(t=>t.t>=release.at-.0334&&t.t<=release.at+.65):[];
  const route=charge?(()=>{const r=charge.routeObservation,b=r.actors.find(a=>a.id===host),after=r.after,dx=after.vx-b.vx,dy=after.vy-b.vy;return {at:charge.at,aim:r.aim,mode:r.mode,dx,dy,expected:r.impulse,origin:{x:b.x,y:b.y},target:charge.targetId,heading:{x:charge.dx,y:charge.dz}};})():null;
  const contacts=release?ev.filter(e=>e.kind==='hit'&&[e.id,e.otherId].includes(host)&&e.at>=release.at&&e.at-release.at<=.75):[];
  const mouthHits=ev.filter(e=>e.kind==='wall'&&e.mouthGuard===true),all=ticks.filter(t=>t.round===round);
  assert.equal(all[0].geometry.mouthGuards.length,20);
  const near=release?all.filter(t=>t.time>=release.at&&t.time<=release.at+.6).flatMap(t=>{const a=t.fighters.find(x=>x.id===host);return t.fighters.filter(q=>q.alive&&q.id!==host&&Math.sign(release.x)*q.x>=0&&Math.abs(q.x)<145&&Math.abs(q.y)<112).map(q=>({t:t.time,id:q.id,distance:Math.hypot(a.x-q.x,a.y-q.y),me:{x:a.x,y:a.y},rival:{x:q.x,y:q.y},closing:((a.vx-q.vx)*(q.x-a.x)+(a.vy-q.vy)*(q.y-a.y))/Math.max(1,Math.hypot(a.x-q.x,a.y-q.y))}));}).sort((a,b)=>a.distance-b.distance)[0]||null:null;
  const worthCut=!!(policy==='inward-cut'&&executed&&release&&decision?.best?.distance<=65&&(contacts.some(e=>e.chargedIds?.includes(host))||near&&near.distance<=55&&near.closing>0)&&window.some(t=>Math.abs(t.x)<Math.abs(release.x)-40));
  const row={round,policy,decision,pressed,prep,executed,acks:q,release:release||null,route,frames,window,ownCharges:ownCharges.length,contacts,mouthHits,near,worthCut,ko:ev.find(e=>e.kind==='ko'&&e.id===host)||null,queuedTrace:trace.filter(t=>t.prep)};
  if(policy==='natural'){assert.equal(ownCharges.length,0);assert(!prep&&!frames.some(f=>f.kind==='prep'));}
  if(executed){assert(prep&&pressed&&release&&route);assert.equal(ownCharges.length,1);assert.equal(executed.aim,pressed.aim);assert.equal(route.aim,pressed.aim);if(pressed.target)assert.equal(route.target,pressed.target);else assert.equal(charge.routeObservation.requested,null);assert(route.at>=release.at&&route.at-release.at<=.034);assert(Math.abs(executed.spinBefore-executed.spinAfter-3.8)<1e-6);assert.equal(executed.chargeCd,4);assert.equal(prep.chargeCd,0);assert(Math.abs(Math.hypot(route.dx,route.dy)-route.expected)<1);assert(row.queuedTrace.every(t=>t.cd===0));assert(frames.some(f=>f.kind==='prep')&&frames.some(f=>f.kind==='stamp'));}
  console.log('RC144_MOUTH '+JSON.stringify(row));shots.push(row);await fs.writeFile(path.join(out,'mouth-routes.json'),JSON.stringify(shots,null,2));
  await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='results'&&!document.getElementById('btnAgain').disabled);await tap('#btnAgain');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='lobby'&&!document.getElementById('btnStart').disabled);
 }
 assert.equal(report.errors.length,0);const natural=shots[0],cut=shots.find(r=>r.worthCut),wrong=shots.find(r=>r.policy==='wrong-angle');
 assert(natural.release&&natural.decision&&natural.window.some(t=>!t.rail&&t.ready&&t.cd===0),'no actual ready natural return');
 assert(cut,'no observed worthwhile crossing sample');
 assert(wrong?.executed&&wrong.route&&wrong.window.length>=2,'no actual wrong-angle execution');
 assert(wrong.route.dx*wrong.pressed.side>300,'wrong-angle actual outward impulse missing');
 assert(wrong.window.some(t=>wrong.pressed.side*(t.x-wrong.route.origin.x)>10)||wrong.mouthHits.some(e=>e.id===host&&e.at>=wrong.route.at&&e.at-wrong.route.at<=.75),'no observed wrong-route displacement or guard contact');
 assert(!wrong.contacts.some(e=>e.chargedIds?.length===1&&e.chargedIds[0]===host),'wrong route unexpectedly delivered exclusive strike');
 const v=natural.window.find(t=>!t.rail),w=cut.window.find(t=>!t.rail);
 assert(v&&w&&Math.hypot(v.vx-w.vx,v.vy-w.vy)>180,'return paths not clearly distinct');
 console.log('RC144_PASS '+JSON.stringify(shots.map(r=>({policy:r.policy,decision:r.decision,release:r.release?.at,route:r.route,worthCut:r.worthCut,near:r.near,contacts:r.contacts.length,mouthHits:r.mouthHits.length}))));
}finally{await ctx?.close();await browser?.close();server.kill();}
