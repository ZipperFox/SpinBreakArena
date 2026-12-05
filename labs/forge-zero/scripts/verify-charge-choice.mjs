import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
const mode=process.env.QA_MODE||'desktop2d',mobile=mode==='phone2d',out=path.resolve('captures-nextgen/opening-routes',mode),url='http://127.0.0.1:31864',plans={central:{power:100,angle:35,lane:0},side:{power:100,angle:-30,lane:1}};
await fs.mkdir(out,{recursive:true});const report={mode,rounds:[],errors:[],version:'11.0-rc1.43'},sleep=ms=>new Promise(r=>setTimeout(r,ms));
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31864',HOST:'127.0.0.1'},stdio:'inherit'});let browser,ctx;
try{
 let healthy=false;for(let i=0;i<120;i++){try{if((await(await fetch(url+'/health')).json()).version===report.version){healthy=true;break;}}catch{}await sleep(150);}assert(healthy);
 browser=await chromium.launch({headless:true,args:['--disable-webgl']});ctx=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1280,height:800},deviceScaleFactor:1,isMobile:mobile,hasTouch:mobile});
 await ctx.addInitScript(()=>localStorage.setItem('spinbreak-graphics-quality','low'));
 const p=await ctx.newPage(),events=[],ticks=[],sent=[],results=[],acks=[];
 p.on('pageerror',e=>{if(!/WebGL|Error creating WebGL context/i.test(e.message))report.errors.push(e.message);});
 p.on('websocket',ws=>{ws.on('framesent',f=>{try{sent.push(JSON.parse(String(f.payload)))}catch{}});ws.on('framereceived',f=>{try{const m=JSON.parse(String(f.payload));if(m.t==='event')events.push(m);if(m.t==='tick')ticks.push(m);if(m.t==='result')results.push(m);if(m.t==='charge_ack')acks.push(m);}catch{}});});
 const wait=(f,a,t=35000)=>p.waitForFunction(f,a,{timeout:t,polling:50}),read=()=>p.evaluate(()=>window.SPINBREAK_3D_BRIDGE.getMeta()),tap=id=>mobile?p.locator(id).tap():p.locator(id).click();
 await p.goto(url);await wait(()=>window.SPINBREAK_BOOT?.state.catalog==='ready'&&!document.getElementById('btnCreate').disabled);assert((await p.locator('.version').innerText()).includes('RC1.43'));
 await tap('#btnCreate');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.code);
 await p.selectOption('#botCount','3');await p.selectOption('#chaosSelect','off');await p.selectOption('#arenaSelect','colosseum');
 await p.locator('.workshop-fold summary').click();await p.selectOption('#bladeSelect','phoenix');await p.selectOption('#ratchetSelect','wide7');await p.selectOption('#bitSelect','taper');await p.selectOption('#coreSelect','alloy');await p.locator('.workshop-fold summary').click();
 await p.locator('.settings-fold summary').click();await p.locator('#combatText').uncheck();await p.locator('.settings-fold summary').click();
 const initial=await read(),host=initial.ownId,code=initial.room.code,build=initial.build;
 // Only ordinary rooms; no seeded poses, altered time or direct game commands.
 // Same ordinary side launch, no forced pose or altered time.
 const keys=[['d'],['d','s'],['s'],['a','s'],['a'],['a','w'],['w'],['d','w']],shots=[];
 await p.evaluate(()=>{const layer=window.SPINBREAK_CUES,old=layer.draw.bind(layer),frames=[],seen=new Set();window.qaRailPrep=frames;layer.draw=(s,...args)=>{old(s,...args);const d=layer.diagnostic();if(s.room?.status!=='playing')return;for(const [kind,m] of [['prep',d?.railPrep],['stamp',d?.driveStamp]]){if(!m)continue;const k=s.room.round+':'+kind+':'+(m.requestId||m.seq);if(seen.has(k))continue;seen.add(k);const stage=document.getElementById('stage'),o=document.getElementById('combatCues'),c=document.createElement('canvas');c.width=stage.width;c.height=stage.height;const g=c.getContext('2d');g.drawImage(stage,0,0);g.drawImage(o,0,0,c.width,c.height);frames.push({round:s.room.round,kind,sim:s.latest.time,text:d.textEnabled,effect:m,photo:c.toDataURL('image/png')});}};});
 for(const policy of ['natural','inward-cut','outward-mistake']){
  await p.selectOption('#launchRoute','side');await wait(({plan,host})=>{const m=window.SPINBREAK_3D_BRIDGE.getMeta(),l=m.room?.players.find(p=>p.id===host)?.launch;return m.room?.status==='lobby'&&m.room.bots===3&&Object.keys(plan).every(k=>l?.[k]===plan[k]);},{plan:plans.side,host});
  await tap('#btnStart');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().latest?.fighters?.length===4);
  const round=(await read()).room.round,deadline=Date.now()+95000;let pressed=null;
  while(Date.now()<deadline&&!results.some(e=>e.round===round)){
   const m=await read(),s=m.latest,me=s?.fighters?.find(x=>x.id===host);
   if(policy==='inward-cut'&&!pressed&&!m.targetId&&m.room?.status==='playing'&&me?.alive&&!me.rail){await p.keyboard.press('Tab');}
   if(policy!=='natural'&&!pressed&&m.room?.status==='playing'&&me?.rail&&me.railPrepAvailable){
    const side=Math.sign(me.x),aim=policy==='inward-cut'?(side>0?3:1):(side>0?0:4);
    for(const k of keys[aim])await p.keyboard.down(k);
    pressed={at:s.time,aim,target:m.targetId,side,spin:me.spin,chargeCd:me.chargeCd,x:me.x,y:me.y};await p.keyboard.press('Space');
    for(const k of keys[aim])await p.keyboard.up(k);
   }
   await sleep(32);
  }
  const result=results.find(e=>e.round===round);assert.equal(result?.results?.length,4);assert.equal(result.practice,null);
  const ev=events.filter(e=>e.round===round),release=ev.find(e=>e.kind==='rail_exit'&&e.id===host),ownCharges=ev.filter(e=>e.kind==='charge'&&e.id===host),q=acks.filter(a=>a.round===round),prep=q.find(a=>a.prepared),executed=q.find(a=>a.accepted&&a.reason==='rail-executed'),charge=ownCharges[0],frames=await p.evaluate(r=>window.qaRailPrep.filter(x=>x.round===r),round);
  for(const [i,f] of frames.entries()){await fs.writeFile(path.join(out,round+'-'+f.kind+'-'+i+'.png'),Buffer.from(f.photo.split(',')[1],'base64'));delete f.photo;assert.equal(f.text,false);}
  const trace=ticks.filter(t=>t.round===round).map(t=>{const f=t.fighters.find(x=>x.id===host);return {t:t.time,x:f.x,y:f.y,vx:f.vx,vy:f.vy,rail:f.rail,prep:f.railPrep,spin:f.spin,cd:f.chargeCd,alive:f.alive};});
  const window=release?trace.filter(t=>t.t>=release.at-.0334&&t.t<=release.at+.25):[];
  const route=charge?(()=>{const r=charge.routeObservation,b=r.actors.find(a=>a.id===host),after=r.after,dx=after.vx-b.vx,dy=after.vy-b.vy;return {at:charge.at,aim:r.aim,mode:r.mode,dx,dy,expected:r.impulse,origin:{x:b.x,y:b.y},target:charge.targetId,heading:{x:charge.dx,y:charge.dz}};})():null;
  const row={round,policy,pressed,prep,executed,acks:q,release:release||null,route,frames,window,ownCharges:ownCharges.length,contacts:charge?ev.filter(e=>e.kind==='hit'&&[e.id,e.otherId].includes(host)&&e.at>=charge.at&&e.at-charge.at<=.75):[],ko:ev.find(e=>e.kind==='ko'&&e.id===host)||null,queuedTrace:trace.filter(t=>t.prep)};
  if(policy==='natural'){assert.equal(ownCharges.length,0);assert(!prep&&!frames.some(f=>f.kind==='prep'));}
  if(executed){assert(prep&&pressed&&release&&route);assert.equal(ownCharges.length,1);assert.equal(executed.aim,pressed.aim);assert.equal(route.aim,pressed.aim);if(pressed.target)assert.equal(route.target,pressed.target);else assert.equal(charge.routeObservation.requested,null);assert(route.at>=release.at&&route.at-release.at<=.034);assert(Math.abs(executed.spinBefore-executed.spinAfter-3.8)<1e-6);assert.equal(executed.chargeCd,4);assert.equal(prep.chargeCd,0);assert(Math.abs(Math.hypot(route.dx,route.dy)-route.expected)<1);assert(row.queuedTrace.every(t=>t.cd===0));assert(frames.some(f=>f.kind==='prep')&&frames.some(f=>f.kind==='stamp'));}
  console.log('RC143_RAIL '+JSON.stringify(row));shots.push(row);await fs.writeFile(path.join(out,'rail-prep.json'),JSON.stringify(shots,null,2));
  await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='results'&&!document.getElementById('btnAgain').disabled);await tap('#btnAgain');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='lobby'&&!document.getElementById('btnStart').disabled);
 }
 assert.equal(report.errors.length,0);const natural=shots.find(r=>r.policy==='natural'),cut=shots.find(r=>r.policy==='inward-cut'),wrong=shots.find(r=>r.policy==='outward-mistake');
 assert(natural.release&&natural.window.length>=2,'no natural return');assert(cut.executed&&cut.window.length>=2,'no actual prepared return cut');assert(wrong.executed&&wrong.window.length>=2,'no actual wrong-angle return cut');
 assert(cut.route.dy>200&&wrong.route.dx*wrong.pressed.side>300,'distinct actual direction required');assert(!wrong.contacts.some(e=>[e.id,e.otherId].includes(wrong.route.target)&&e.chargedIds?.length===1&&e.chargedIds[0]===host),'wrong angle did not miss selected opponent in this sample');
 console.log('RC143_PASS '+JSON.stringify(shots.map(r=>({policy:r.policy,release:r.release?.at,route:r.route,executed:r.executed,window:r.window,contacts:r.contacts.length}))));
}finally{await ctx?.close();await browser?.close();server.kill();}
