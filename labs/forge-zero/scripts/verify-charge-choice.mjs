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
 // Observational projection from this round's actual post-release state.
 // Independently sample both paths for the SAME rival. Straight-line forecasts
 // are screening estimates, not counterfactual Rapier simulations or hit proof.
 function project(s,me,q,aim){
  const vx=me.vx+(aim===null?0:Math.cos(aim*Math.PI/4)*me.chargeImpulse),vy=me.vy+(aim===null?0:Math.sin(aim*Math.PI/4)*me.chargeImpulse);
  const obstacles=[...(s.geometry?.mouthGuards||[]),...(s.geometry?.pillars||[])],radius=me.contactRadius||20;
  let best=null;
  for(let t=.025;t<=.4001;t+=.025){
   const x=me.x+vx*t,y=me.y+vy*t,qx=q.x+q.vx*t,qy=q.y+q.vy*t;
   // Stop at the first uncertain wall/obstacle encounter; don't extrapolate through it.
   if(Math.hypot(x,y)+radius>Math.min(s.radius,5.35*40)||obstacles.some(o=>Math.hypot(x-o.x,y-o.y)<o.r+radius))break;
   if(Math.hypot(qx,qy)+(q.contactRadius||20)>Math.min(s.radius,5.35*40)||obstacles.some(o=>Math.hypot(qx-o.x,qy-o.y)<o.r+(q.contactRadius||20)))break;
   const distance=Math.hypot(x-qx,y-qy);
   if(!best||distance<best.distance)best={distance,t,x,y,qx,qy};
  }
  return best;
 }
 function compare(s,me,entry,locked=null){
  const side=entry.side,choices=[];
  for(const q of s.fighters.filter(q=>q.alive&&q.id!==host&&!q.rail&&(!locked||q.id===locked))){
   const natural=project(s,me,q,null);
   if(!natural)continue;
   const cuts=(side>0?[3,4,5]:[1,0,7]).map(aim=>({aim,route:project(s,me,q,aim)})).filter(c=>c.route).sort((a,b)=>a.route.distance-b.route.distance);
   if(!cuts.length)continue;
   const cut=cuts[0],reach=me.contactRadius+q.contactRadius;
   choices.push({rival:q.id,aim:cut.aim,natural:natural.distance,distance:cut.route.distance,naturalRoute:natural,cutRoute:cut.route,reach,gain:natural.distance-cut.route.distance});
  }
  return choices;
 }
 for(const policy of ['natural','inward-cut','prep-probe']){
  await p.selectOption('#launchRoute','side');await wait(({plan,host})=>{const m=window.SPINBREAK_3D_BRIDGE.getMeta(),l=m.room?.players.find(p=>p.id===host)?.launch;return m.room?.status==='lobby'&&m.room.bots===3&&Object.keys(plan).every(k=>l?.[k]===plan[k]);},{plan:plans.side,host});
  await tap('#btnStart');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().latest?.fighters?.length===4);
  const round=(await read()).room.round,deadline=Date.now()+95000;let pressed=null,decision=null,lockAttempt=null;const comparisons=[];
  while(Date.now()<deadline&&!results.some(e=>e.round===round)){
   const m=await read(),s=m.latest,me=s?.fighters?.find(x=>x.id===host);
   if(m.room?.status==='playing'&&me?.alive&&!decision){
    const entered=events.filter(e=>e.round===round&&e.kind==='rail'&&e.id===host&&Math.abs(e.x)>180&&Math.abs(e.y)<85).at(-1);
    if(policy==='prep-probe'&&me.rail&&me.railPrepAvailable&&entered&&s.time-entered.at>=.63){
     const aim=Math.sign(me.x)>0?4:0;
     decision={at:s.time,side:Math.sign(me.x),reason:'diagnostic-unchanged-eligibility',snapshot:me};
     for(const k of keys[aim])await p.keyboard.down(k);
     pressed={at:s.time,aim,target:m.targetId,side:Math.sign(me.x),spin:me.spin,chargeCd:me.chargeCd,x:me.x,y:me.y};
     await p.keyboard.press('Space');for(const k of keys[aim])await p.keyboard.up(k);
    }else if(policy!=='prep-probe'&&!me.rail&&me.chargeAvailable&&entered){
     const release=events.filter(e=>e.round===round&&e.kind==='rail_exit'&&e.id===host&&e.enteredAt>=entered.at-.034).at(-1);
     if(release&&s.time>=release.at&&s.time-release.at<=.30){
      const candidates=compare(s,me,release);
      if(comparisons.at(-1)?.at!==s.time)comparisons.push({at:s.time,release:release.seq,candidates});
      if(policy==='natural'){
       const best=candidates.filter(c=>c.natural<=c.reach&&c.gain<0).sort((a,b)=>a.gain-b.gain)[0];
       if(best)decision={at:s.time,release:release.seq,side:release.side,best,reason:'natural-closer-retain-charge'};
      }else{
       const eligible=candidates.filter(c=>c.distance<=c.reach&&c.gain>0).sort((a,b)=>b.gain-a.gain);
       const best=eligible.find(c=>c.rival===m.targetId);
       if(!best&&eligible.length&&lockAttempt!==s.time){lockAttempt=s.time;await p.keyboard.press('Tab');}
       if(best){
        const aim=best.aim;for(const k of keys[aim])await p.keyboard.down(k);
        const fresh=await read(),fs=fresh.latest,fm=fs?.fighters?.find(x=>x.id===host);
        const current=fm?.chargeAvailable&&!fm.rail&&fresh.targetId===best.rival&&fs.time-release.at<=.30?compare(fs,fm,release,best.rival).find(c=>c.aim===aim&&c.distance<=c.reach&&c.gain>0):null;
        if(current){decision={at:fs.time,release:release.seq,side:release.side,best:current,reason:'locked-inward-advantage'};pressed={at:fs.time,aim,target:fresh.targetId,side:release.side,spin:fm.spin,chargeCd:fm.chargeCd,x:fm.x,y:fm.y};await p.keyboard.press('Space');}
        for(const k of keys[aim])await p.keyboard.up(k);
       }
      }
     }
    }
   }
   await sleep(32);
  }
  const result=results.find(e=>e.round===round);assert.equal(result?.results?.length,4);assert.equal(result.practice,null);
  const ev=events.filter(e=>e.round===round),release=ev.find(e=>e.kind==='rail_exit'&&e.id===host&&(!decision?.release||e.seq===decision.release)),ownCharges=ev.filter(e=>e.kind==='charge'&&e.id===host),q=acks.filter(a=>a.round===round),prep=q.find(a=>a.prepared),executed=q.find(a=>a.accepted),charge=ownCharges[0],frames=await p.evaluate(r=>window.qaRailPrep.filter(x=>x.round===r),round);
  for(const [i,f] of frames.entries()){await fs.writeFile(path.join(out,round+'-'+f.kind+'-'+i+'.png'),Buffer.from(f.photo.split(',')[1],'base64'));delete f.photo;assert.equal(f.text,false);}
  const trace=ticks.filter(t=>t.round===round).map(t=>{const f=t.fighters.find(x=>x.id===host);return {t:t.time,x:f.x,y:f.y,vx:f.vx,vy:f.vy,rail:f.rail,prep:f.railPrep,spin:f.spin,cd:f.chargeCd,ready:f.chargeAvailable,alive:f.alive,posture:f.posture,grounded:f.bodyGrounded};});
  const window=release?trace.filter(t=>t.t>=release.at-.0334&&t.t<=release.at+.65):[];
  const route=charge?(()=>{const r=charge.routeObservation,b=r.actors.find(a=>a.id===host),after=r.after,dx=after.vx-b.vx,dy=after.vy-b.vy;return {at:charge.at,aim:r.aim,mode:r.mode,dx,dy,expected:r.impulse,origin:{x:b.x,y:b.y},target:charge.targetId,requested:r.requested,heading:{x:charge.dx,y:charge.dz}};})():null;
  const contacts=release?ev.filter(e=>e.kind==='hit'&&[e.id,e.otherId].includes(host)&&e.at>=(charge?.at??release.at)&&e.at-(charge?.at??release.at)<=.75):[];
  const mouthHits=ev.filter(e=>e.kind==='wall'&&e.mouthGuard===true),all=ticks.filter(t=>t.round===round);
  assert.equal(all[0].geometry.mouthGuards.length,20);
  const selected=contacts.filter(e=>pressed?.target&&[e.id,e.otherId].includes(pressed.target)&&e.chargedIds?.includes(host)).map(e=>{
   const c=e.contact,first=e.id===pressed.target,before=first?c?.before:c?.otherBefore,after=first?c?.after:c?.otherAfter,sign=first?-1:1;
   const away=before&&after?sign*((after[0]-before[0])*e.dx+(after[1]-before[1])*e.dz):null;
   return {seq:e.seq,at:e.at,tier:e.impactTier,exclusive:e.chargedIds.length===1,away,approach:c?.approach,rebound:c?.rebound,before,after};
  });
  const worthCut=!!(policy==='inward-cut'&&executed&&route&&pressed?.target&&route.requested===pressed.target&&route.target===pressed.target&&decision.best.gain>0&&selected.some(e=>e.exclusive&&e.away>0&&e.approach>0&&e.rebound>0));
  const row={round,policy,decision,comparisons,pressed,prep,executed,acks:q,release:release||null,route,frames,window,ownCharges:ownCharges.length,contacts,selected,mouthHits,worthCut,ko:ev.find(e=>e.kind==='ko'&&e.id===host)||null,queuedTrace:trace.filter(t=>t.prep),rejectedTrace:trace.filter(t=>q.some(a=>a.reason==='rail-prep-unavailable'&&Math.abs(a.at-t.t)<=.07))};
  if(policy==='natural'){assert.equal(ownCharges.length,0);assert(!prep&&!frames.some(f=>f.kind==='prep'));}
  if(executed){assert(pressed&&route);assert.equal(ownCharges.length,1);assert.equal(route.aim,pressed.aim);assert.equal(route.requested,pressed.target??null);if(pressed.target)assert.equal(route.target,pressed.target);assert(Math.abs(Math.hypot(route.dx,route.dy)-route.expected)<1);if(prep){assert.equal(executed.reason,'rail-executed');assert.equal(executed.aim,pressed.aim);assert(release&&route.at>=release.at&&route.at-release.at<=.034);assert(Math.abs(executed.spinBefore-executed.spinAfter-3.8)<1e-6);assert.equal(executed.chargeCd,4);assert.equal(prep.chargeCd,0);assert(row.queuedTrace.every(t=>t.cd===0));assert(frames.some(f=>f.kind==='prep')&&frames.some(f=>f.kind==='stamp'));}}
  for(const ack of q.filter(a=>a.reason==='rail-prep-unavailable'))assert(ack.diagnostic?.blockers?.length,'unclassified preparation rejection');
  console.log('RC144_MOUTH '+JSON.stringify(row));shots.push(row);await fs.writeFile(path.join(out,'mouth-routes.json'),JSON.stringify(shots,null,2));
  await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='results'&&!document.getElementById('btnAgain').disabled);await tap('#btnAgain');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='lobby'&&!document.getElementById('btnStart').disabled);
 }
 assert.equal(report.errors.length,0);const natural=shots.find(r=>r.policy==='natural'),cut=shots.find(r=>r.policy==='inward-cut'),probe=shots.find(r=>r.policy==='prep-probe');
 assert(natural?.release&&natural.decision?.best?.gain<0&&natural.window.some(t=>!t.rail&&t.ready&&t.cd===0),'no observed natural-favorable return');
 assert(cut?.worthCut,'no selected-target exclusive contact with real recoil after advantageous manual cut');
 assert(probe?.pressed&&probe.acks.length,'no ordinary-room preparation probe');
 assert(probe.executed||probe.acks.some(a=>a.reason==='rail-prep-unavailable'&&a.diagnostic?.blockers?.length)||probe.acks.some(a=>a.cancelled),'no classified preparation outcome');
 console.log('RC144_PASS '+JSON.stringify(shots.map(r=>({policy:r.policy,decision:r.decision,release:r.release?.at,route:r.route,worthCut:r.worthCut,selected:r.selected,acks:r.acks}))));
}finally{await ctx?.close();await browser?.close();server.kill();}
