import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
const mode=process.env.QA_MODE||'desktop2d',mobile=mode==='phone2d',out=path.resolve('captures-nextgen/windup-choice',mode),url='http://127.0.0.1:31864',plans={central:{power:100,angle:35,lane:0},side:{power:100,angle:-30,lane:1}};
await fs.mkdir(out,{recursive:true});const report={mode,rounds:[],errors:[],version:'11.0-rc1.48'},sleep=ms=>new Promise(r=>setTimeout(r,ms));
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31864',HOST:'127.0.0.1'},stdio:'inherit'});let browser,ctx;
try{
 let healthy=false;for(let i=0;i<120;i++){try{if((await(await fetch(url+'/health')).json()).version===report.version){healthy=true;break;}}catch{}await sleep(150);}assert(healthy);
 browser=await chromium.launch({headless:true,args:['--disable-webgl']});ctx=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1280,height:800},deviceScaleFactor:1,isMobile:mobile,hasTouch:mobile,recordVideo:{dir:out,size:{width:1280,height:800}}});
 await ctx.addInitScript(()=>localStorage.setItem('spinbreak-graphics-quality','low'));
 const p=await ctx.newPage(),events=[],ticks=[],sent=[],results=[],acks=[];
 p.on('pageerror',e=>{if(!/WebGL|Error creating WebGL context/i.test(e.message))report.errors.push(e.stack||e.message);});
 p.on('websocket',ws=>{ws.on('framesent',f=>{try{sent.push(JSON.parse(String(f.payload)))}catch{}});ws.on('framereceived',f=>{try{const m=JSON.parse(String(f.payload));if(m.t==='event')events.push(m);if(m.t==='tick')ticks.push(m);if(m.t==='result')results.push(m);if(m.t==='charge_ack')acks.push(m);}catch{}});});
 const wait=(f,a,t=35000)=>p.waitForFunction(f,a,{timeout:t,polling:50}),read=()=>p.evaluate(()=>window.SPINBREAK_3D_BRIDGE.getMeta()),tap=id=>mobile?p.locator(id).tap():p.locator(id).click();
 await p.goto(url,{waitUntil:'domcontentloaded'});await wait(()=>window.SPINBREAK_BOOT?.state.catalog==='ready'&&['ready','failed'].includes(window.SPINBREAK_BOOT?.state.renderer)&&!document.getElementById('btnCreate').disabled);await p.bringToFront();assert((await p.locator('.version').innerText()).includes('RC1.48'));
 await tap('#btnCreate');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.code);
 await p.selectOption('#botCount','3');await p.selectOption('#chaosSelect','off');await p.selectOption('#arenaSelect','colosseum');await p.selectOption('#cameraMode','arena');
 await p.locator('.workshop-fold summary').click();await p.selectOption('#bladeSelect','phoenix');await p.selectOption('#ratchetSelect','wide7');await p.selectOption('#bitSelect','taper');await p.selectOption('#coreSelect','alloy');await p.locator('.workshop-fold summary').click();
 await p.locator('.settings-fold summary').click();await p.locator('#combatText').uncheck();await p.locator('.settings-fold summary').click();
 const initial=await read(),host=initial.ownId,code=initial.room.code,build=initial.build;

 const keys=[['d'],['d','s'],['s'],['a','s'],['a'],['a','w'],['w'],['d','w']],rows=[];
 // Record all actual draws, not only frames with a particular effect. Keep server
 // and presented time separate (the normal timeline is delayed). Evidence
 // images are captured from the already painted canvases, not extra screenshots
 // or synthetic drawings. No paint mutation.
 await p.evaluate(()=>{const layer=window.SPINBREAK_CUES,draw=layer.draw.bind(layer),frames=[],photos=[];window.qaBrace=frames;window.qaBracePhotos=photos;let last=null,lastPhoto=-1,photoRound=null;
  layer.draw=(s,...a)=>{draw(s,...a);if(s.room?.status!=='playing'||!s.latest)return;
   const d=layer.diagnostic(),meta=window.SPINBREAK_3D_BRIDGE.getMeta(),shown=s.latest.fighters?.find(f=>f.id===s.ownId),raw=meta.latest?.fighters?.find(f=>f.id===s.ownId),spin=window.SPINBREAK_SPIN_DIAGNOSTICS,k=s.room.round+':'+s.latest.time;
   if(k===last)return;last=k;
   const rim=spin?.round===s.room.round&&Math.abs(spin.time-s.latest.time)<.001?spin.braceRims?.find(f=>f.id===s.ownId)||null:null;
   const row={round:s.room.round,windRims:spin?.windRims||[],windups:d?.windups||[],shownActors:s.latest.fighters?.map(({id,x,y,vx,vy,windup,charging,alive,rail})=>({id,x,y,vx,vy,windup,charging,alive,rail})),at:s.latest.time,wall:performance.now(),rawAt:meta.latest?.time,rawBracing:raw?.bracing??null,shownBracing:shown?.bracing??null,rim,spinTime:spin?.time,renderer:spin?.renderer,brace:d?.brace||null,action:d?.chargeAction||null,rebound:d?.rebound||null,events:d?.renderedEvents||[],text:s.combatText,overlayText:d?.textEnabled,overlayFresh:!!d,viewport:[a[1],a[2]]};
   frames.push(row);
   if(photoRound!==row.round){photoRound=row.round;lastPhoto=-1;}
   if((row.windRims.length||rim||row.brace||row.events.some(e=>e.ownCounter||e.ownHeavy))&&row.at-lastPhoto>=.10&&photos.filter(x=>x.round===row.round).length<24){
    try{const stage=document.getElementById('stage'),overlay=document.getElementById('combatCues'),img=document.createElement('canvas');img.width=stage.width;img.height=stage.height;const g=img.getContext('2d');g.drawImage(stage,0,0);g.drawImage(overlay,0,0,img.width,img.height);photos.push({round:row.round,at:row.at,rim:!!rim,strokes:row.brace?.strokes||0,photo:img.toDataURL('image/png')});lastPhoto=row.at;}catch(e){row.photoError=String(e);}
   }
  };
 });
 for(const policy of ['react-to-windup','no-defense']){
  await p.selectOption('#launchRoute','central');await tap('#btnStart');await wait(()=>{const m=window.SPINBREAK_3D_BRIDGE.getMeta();return m.room?.status==='playing'&&m.latest?.fighters?.length===4;});if(mobile&&await p.locator('#continuePortrait').isVisible())await tap('#continuePortrait');
  const round=(await read()).room.round,deadline=Date.now()+95000;let guard=null,pressed=null,lastSwitch=-10,observed=[];
  while(Date.now()<deadline&&!results.some(e=>e.round===round)){
   const m=await read(),s=m.latest,me=s?.fighters?.find(f=>f.id===host);if(!me?.alive||m.room?.status!=='playing'){await sleep(35);continue;}
   const foes=s.fighters.filter(f=>f.alive&&f.id!==host&&!f.rail);
   // React only to already-painted natural attack preparation; no fixed-time fallback.
   const frame=await p.evaluate(r=>window.qaBrace.filter(f=>f.round===r).at(-1),round);
   const visualMe=frame?.shownActors?.find(f=>f.id===host);
   const threat=visualMe&&frame.windRims.map(r=>{const q=frame.shownActors.find(f=>f.id===r.id);if(!q?.windup||q.id===host||!q.alive||q.windup.targetId!==host||r.shape!=='committed-side-rim'||r.arcRadians>1.4)return null;const w=q.windup,dx=visualMe.x-q.x,dy=visualMe.y-q.y,along=dx*w.nx+dy*w.nz,side=Math.abs(dx*w.nz-dy*w.nx);return {id:q.id,at:w.at,until:w.until,shownAt:frame.at,rawAt:s.time,along,side,distance:Math.hypot(dx,dy),heading:[w.nx,w.nz],strokes:frame.windups.find(x=>x.id===q.id)?.strokes||0};}).filter(q=>q&&q.along>0&&q.distance<175&&q.side<48&&q.strokes>0&&s.time<=q.until-.20).sort((a,b)=>a.distance-b.distance)[0];
   if(threat&&!observed.some(x=>x.id===threat.id&&x.at===threat.at))observed.push(threat);
   const ready=events.find(e=>e.round===round&&e.kind==='counter_ready'&&e.id===host&&e.brace);
   if(!guard&&policy==='react-to-windup'&&threat&&!me.rail&&!me.actionBlocked&&!me.windup&&me.posture!=='tumbling'&&me.counterCd===0){
    guard={at:s.time,threat,spin:me.spin,speed:Math.hypot(me.vx,me.vy)};await p.keyboard.press('k');
   }
   if(!pressed&&me.chargeAvailable&&!me.rail&&!me.bracing&&(policy==='no-defense'?observed.length>0:ready&&s.time>=ready.brace.until)){
    const q=foes.sort((a,b)=>Math.hypot(a.x-me.x,a.y-me.y)-Math.hypot(b.x-me.x,b.y-me.y))[0];
    if(q&&m.targetId!==q.id&&s.time-lastSwitch>.06){await p.keyboard.press('Tab');lastSwitch=s.time;}
    else if(q&&m.targetId===q.id){const angle=Math.atan2(q.y-me.y,q.x-me.x),aim=(Math.round(angle/(Math.PI/4))+8)%8;
     for(const k of keys[aim])await p.keyboard.down(k);pressed={at:s.time,target:q.id,aim};await p.keyboard.press('Space');for(const k of keys[aim])await p.keyboard.up(k);}
   }
   await sleep(35);
  }
  const result=results.find(e=>e.round===round);assert.equal(result?.results?.length,4);assert.equal(result.practice,null);
  const ev=events.filter(e=>e.round===round),ready=ev.find(e=>e.kind==='counter_ready'&&e.id===host&&e.brace),charge=ev.find(e=>e.kind==='charge'&&e.id===host),parry=ev.filter(e=>e.kind==='hit'&&e.counterBy===host),hits=charge?ev.filter(e=>e.kind==='hit'&&[e.id,e.otherId].includes(host)&&e.at>=charge.at&&e.at-charge.at<=.75):[];
  const frame=await p.evaluate(r=>window.qaBrace.filter(f=>f.round===r),round);
  const photos=await p.evaluate(r=>window.qaBracePhotos.filter(f=>f.round===r),round);for(const [i,x] of photos.entries()){const name='round-'+round+'-frame-'+i+'.png';await fs.writeFile(path.join(out,name),Buffer.from(x.photo.split(',')[1],'base64'));x.file=name;delete x.photo;}
  const trace=ready?ticks.filter(t=>t.round===round&&t.time>=ready.at-.1&&t.time<=ready.brace.until+.3).map(t=>({t:t.time,...t.fighters.find(f=>f.id===host)})):[];
  const winds=ev.filter(e=>e.kind==='charge_windup'),releases=ev.filter(e=>e.kind==='charge'&&e.windup),cancels=ev.filter(e=>e.kind==='charge_cancel');
  const chains=winds.map(w=>{const release=releases.find(e=>e.id===w.id&&e.windup.at===w.windup.at),cancel=cancels.find(e=>e.id===w.id&&e.windup.at===w.windup.at);const contact=release?ev.filter(e=>e.kind==='hit'&&[e.id,e.otherId].includes(w.id)&&e.chargedIds?.includes(w.id)&&e.at>=release.at&&e.at-release.at<=.75):[];const drawn=frame.filter(f=>f.windRims.some(r=>r.id===w.id&&r.at===w.windup.at));return {wind:w,release:release||null,cancel:cancel||null,contact,drawn:drawn.length,abrasion:drawn.filter(f=>f.windups.some(x=>x.id===w.id&&x.at===w.windup.at&&x.strokes>0)).length,visibleMs:drawn.length>1?drawn.at(-1).wall-drawn[0].wall:0};});
  const row={round,policy,guard,ready,observed,pressed,charge,parry,hits,chains,acks:acks.filter(a=>a.round===round),trace,frames:frame,photos,result:result.results};
  rows.push(row);await fs.writeFile(path.join(out,'brace-evidence.json'),JSON.stringify(rows,null,2));
  // All acceptance assertions below, after every round has settled. Preserve failures in evidence.
  await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='results'&&!document.getElementById('btnAgain').disabled);
  await tap('#btnAgain');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='lobby'&&!document.getElementById('btnStart').disabled);
 }
 const [guard,direct]=rows,failures=[];
 const check=(label,fn)=>{try{fn();}catch(e){failures.push({label,error:String(e)});}};
 check('page errors',()=>assert.equal(report.errors.length,0));
 for(const row of rows){
  check(row.policy+': complete and subtitles off',()=>{assert.equal(row.result.length,4);assert(row.frames.length>0);assert(row.frames.every(f=>f.text===false&&f.overlayText===false));});
  for(const c of row.chains.filter(c=>c.release))check(row.policy+': fixed direction and full delay '+c.wind.seq,()=>{assert(Math.abs(c.release.at-c.wind.at-.5)<=.034);assert.equal(c.release.dx,c.wind.windup.nx);assert.equal(c.release.dz,c.wind.windup.nz);assert.equal(c.release.amount,Math.round(c.wind.windup.strength*40));});
 }
 check('natural windup visibly observed before K',()=>{assert(guard.guard?.threat&&guard.ready);assert(guard.guard.threat.strokes>0);assert(guard.guard.at<=guard.guard.threat.until-.20);assert(guard.ready.at>=guard.guard.at-.005);});
 check('observed attack resolved',()=>{const t=guard.guard?.threat;assert(t);const c=guard.chains.find(x=>x.wind.id===t.id&&x.wind.windup.at===t.at);assert(c?.release&&c.wind.targetId===host&&c.drawn>0&&c.abrasion>0);});
 check('useful defensive contact, not incidental hit',()=>{const t=guard.guard?.threat;assert(t&&guard.ready);const c=guard.chains.find(x=>x.wind.id===t.id&&x.wind.windup.at===t.at);assert(c?.contact.some(h=>h.counterBy===host&&[h.id,h.otherId].includes(host)&&h.chargedIds?.includes(t.id)&&guard.frames.some(f=>f.events?.some(e=>e.seq===h.seq&&e.ownCounter&&e.sparks>0))),'no attributable successful defense; no deployment');});
 check('manual followup',()=>{assert(guard.pressed&&guard.charge?.windup);assert.equal(guard.charge.routeObservation?.aim,guard.pressed.aim);});
 check('direct contrast',()=>{assert(direct.observed.length&&direct.pressed&&direct.charge?.windup&&!direct.ready);});
 const summary={failures,errors:report.errors,rounds:rows.map(r=>({policy:r.policy,round:r.round,guard:r.guard,ready:r.ready,observed:r.observed,pressed:r.pressed,charge:r.charge,parry:r.parry,hits:r.hits,chains:r.chains.map(c=>({id:c.wind.id,seq:c.wind.seq,at:c.wind.at,until:c.wind.windup.until,heading:[c.wind.windup.nx,c.wind.windup.nz],target:c.wind.targetId,release:c.release?.at??null,cancel:c.cancel?.reason??null,drawn:c.drawn,abrasion:c.abrasion,visibleMs:c.visibleMs,contact:c.contact.map(e=>({seq:e.seq,at:e.at,id:e.id,otherId:e.otherId,chargedIds:e.chargedIds,counterBy:e.counterBy,point:[e.x,e.y],contact:e.contact,drawn:r.frames.some(f=>f.events?.some(x=>x.seq===e.seq&&x.sparks>0))}))})),frameCount:r.frames.length,resultCount:r.result.length}))};
 await fs.writeFile(path.join(out,'acceptance.json'),JSON.stringify(summary,null,2));console.log('RC148_ACCEPTANCE '+JSON.stringify(summary));assert.equal(failures.length,0,JSON.stringify(failures));
}finally{await ctx?.close();await browser?.close();server.kill();}
