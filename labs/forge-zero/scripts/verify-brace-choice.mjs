import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
const mode=process.env.QA_MODE||'desktop2d',mobile=mode==='phone2d',out=path.resolve('captures-nextgen/brace-choice',mode),url='http://127.0.0.1:31864',plans={central:{power:100,angle:35,lane:0},side:{power:100,angle:-30,lane:1}};
await fs.mkdir(out,{recursive:true});const report={mode,rounds:[],errors:[],version:'11.0-rc1.46'},sleep=ms=>new Promise(r=>setTimeout(r,ms));
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31864',HOST:'127.0.0.1'},stdio:'inherit'});let browser,ctx;
try{
 let healthy=false;for(let i=0;i<120;i++){try{if((await(await fetch(url+'/health')).json()).version===report.version){healthy=true;break;}}catch{}await sleep(150);}assert(healthy);
 browser=await chromium.launch({headless:true,args:['--disable-webgl']});ctx=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1280,height:800},deviceScaleFactor:1,isMobile:mobile,hasTouch:mobile,recordVideo:{dir:out,size:{width:1280,height:800}}});
 await ctx.addInitScript(()=>localStorage.setItem('spinbreak-graphics-quality','low'));
 const p=await ctx.newPage(),events=[],ticks=[],sent=[],results=[],acks=[];
 p.on('pageerror',e=>{if(!/WebGL|Error creating WebGL context/i.test(e.message))report.errors.push(e.message);});
 p.on('websocket',ws=>{ws.on('framesent',f=>{try{sent.push(JSON.parse(String(f.payload)))}catch{}});ws.on('framereceived',f=>{try{const m=JSON.parse(String(f.payload));if(m.t==='event')events.push(m);if(m.t==='tick')ticks.push(m);if(m.t==='result')results.push(m);if(m.t==='charge_ack')acks.push(m);}catch{}});});
 const wait=(f,a,t=35000)=>p.waitForFunction(f,a,{timeout:t,polling:50}),read=()=>p.evaluate(()=>window.SPINBREAK_3D_BRIDGE.getMeta()),tap=id=>mobile?p.locator(id).tap():p.locator(id).click();
 await p.goto(url,{waitUntil:'domcontentloaded'});await wait(()=>window.SPINBREAK_BOOT?.state.catalog==='ready'&&['ready','failed'].includes(window.SPINBREAK_BOOT?.state.renderer)&&!document.getElementById('btnCreate').disabled);await p.bringToFront();assert((await p.locator('.version').innerText()).includes('RC1.46'));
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
   const row={round:s.room.round,at:s.latest.time,wall:performance.now(),rawAt:meta.latest?.time,rawBracing:raw?.bracing??null,shownBracing:shown?.bracing??null,rim,spinTime:spin?.time,renderer:spin?.renderer,brace:d?.brace||null,action:d?.chargeAction||null,rebound:d?.rebound||null,events:d?.renderedEvents||[],text:s.combatText,overlayText:d?.textEnabled,overlayFresh:!!d,viewport:[a[1],a[2]]};
   frames.push(row);
   if(photoRound!==row.round){photoRound=row.round;lastPhoto=-1;}
   if((rim||row.brace||row.events.some(e=>e.ownCounter||e.ownHeavy))&&row.at-lastPhoto>=.10&&photos.filter(x=>x.round===row.round).length<24){
    try{const stage=document.getElementById('stage'),overlay=document.getElementById('combatCues'),img=document.createElement('canvas');img.width=stage.width;img.height=stage.height;const g=img.getContext('2d');g.drawImage(stage,0,0);g.drawImage(overlay,0,0,img.width,img.height);photos.push({round:row.round,at:row.at,rim:!!rim,strokes:row.brace?.strokes||0,photo:img.toDataURL('image/png')});lastPhoto=row.at;}catch(e){row.photoError=String(e);}
   }
  };
 });
 for(const policy of ['early-mistake','guard-then-cut','direct-cut']){
  await p.selectOption('#launchRoute','central');await tap('#btnStart');await wait(()=>{const m=window.SPINBREAK_3D_BRIDGE.getMeta();return m.room?.status==='playing'&&m.latest?.fighters?.length===4;});
  const round=(await read()).room.round,deadline=Date.now()+95000;let guard=null,pressed=null,blockedProbe=false,lastSwitch=-10;
  while(Date.now()<deadline&&!results.some(e=>e.round===round)){
   const m=await read(),s=m.latest,me=s?.fighters?.find(f=>f.id===host);if(!me?.alive||m.room?.status!=='playing'){await sleep(35);continue;}
   const foes=s.fighters.filter(f=>f.alive&&f.id!==host&&!f.rail);
   const threats=foes.filter(q=>q.charging).map(q=>{const dx=q.x-me.x,dy=q.y-me.y,vx=q.vx-me.vx,vy=q.vy-me.vy,v2=vx*vx+vy*vy,t=v2?-(dx*vx+dy*vy)/v2:9;return {id:q.id,t,closest:Math.hypot(dx+vx*t,dy+vy*t),distance:Math.hypot(dx,dy)};}).filter(q=>q.t>=.04&&q.t<=.50&&q.closest<45&&q.distance<175).sort((a,b)=>a.t-b.t);
   const ready=events.find(e=>e.round===round&&e.kind==='counter_ready'&&e.id===host&&e.brace);
   if(!guard&&policy!=='direct-cut'&&!me.rail&&!me.actionBlocked&&me.posture!=='tumbling'&&me.counterCd===0&&(policy==='early-mistake'?s.time>=.25:s.time>=2.6&&(threats.length||s.time>=6))){
    guard={at:s.time,threat:threats[0]||null,spin:me.spin,speed:Math.hypot(me.vx,me.vy)};await p.keyboard.press('k');
   }
   if(ready&&me.bracing&&!blockedProbe){blockedProbe=true;await p.keyboard.press('Space');}
   if(!pressed&&policy!=='early-mistake'&&me.chargeAvailable&&!me.rail&&!me.bracing&&s.time>=2.6&&(policy==='direct-cut'||ready&&s.time>=ready.brace.until)){
    const q=foes.sort((a,b)=>Math.hypot(a.x-me.x,a.y-me.y)-Math.hypot(b.x-me.x,b.y-me.y))[0];
    if(q&&m.targetId!==q.id&&s.time-lastSwitch>.06){await p.keyboard.press('Tab');lastSwitch=s.time;}
    else if(q&&m.targetId===q.id){const angle=Math.atan2(q.y+q.vy*.10-me.y-me.vy*.10,q.x+q.vx*.10-me.x-me.vx*.10),aim=(Math.round(angle/(Math.PI/4))+8)%8;
     for(const k of keys[aim])await p.keyboard.down(k);pressed={at:s.time,target:q.id,aim};await p.keyboard.press('Space');for(const k of keys[aim])await p.keyboard.up(k);}
   }
   await sleep(35);
  }
  const result=results.find(e=>e.round===round);assert.equal(result?.results?.length,4);assert.equal(result.practice,null);
  const ev=events.filter(e=>e.round===round),ready=ev.find(e=>e.kind==='counter_ready'&&e.id===host&&e.brace),charge=ev.find(e=>e.kind==='charge'&&e.id===host),parry=ev.filter(e=>e.kind==='hit'&&e.counterBy===host),hits=charge?ev.filter(e=>e.kind==='hit'&&[e.id,e.otherId].includes(host)&&e.at>=charge.at&&e.at-charge.at<=.75):[];
  const frame=await p.evaluate(r=>window.qaBrace.filter(f=>f.round===r),round);
  const photos=await p.evaluate(r=>window.qaBracePhotos.filter(f=>f.round===r),round);for(const [i,x] of photos.entries()){const name='round-'+round+'-frame-'+i+'.png';await fs.writeFile(path.join(out,name),Buffer.from(x.photo.split(',')[1],'base64'));x.file=name;delete x.photo;}
  const trace=ready?ticks.filter(t=>t.round===round&&t.time>=ready.at-.1&&t.time<=ready.brace.until+.3).map(t=>({t:t.time,...t.fighters.find(f=>f.id===host)})):[];
  const row={round,policy,guard,ready,blockedProbe,pressed,charge,parry,hits,acks:acks.filter(a=>a.round===round),trace,frames:frame,photos,result:result.results};
  rows.push(row);await fs.writeFile(path.join(out,'brace-evidence.json'),JSON.stringify(rows,null,2));
  console.log('RC146_BRACE '+JSON.stringify({...row,frames:frame.length,rawBracingFrames:frame.filter(f=>f.rawBracing).length,shownBracingFrames:frame.filter(f=>f.shownBracing).length,rimFrames:frame.filter(f=>f.rim?.segments===3).length,braceFrames:frame.filter(f=>f.brace).length,abrasionFrames:frame.filter(f=>f.brace?.strokes>0).length,trace:trace.map(t=>({t:t.t,bracing:t.bracing,countering:t.countering,ready:t.chargeAvailable,spin:t.spin,vx:t.vx,vy:t.vy})),recoils:frame.filter(f=>f.rebound).length}));
  // All acceptance assertions below, after every round has settled. Preserve failures in evidence.
  await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='results'&&!document.getElementById('btnAgain').disabled);
  await tap('#btnAgain');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='lobby'&&!document.getElementById('btnStart').disabled);
 }
 const [early,guard,direct]=rows,failures=[];
 const check=(label,fn)=>{try{fn();}catch(e){failures.push({label,error:String(e)});}};
 for(const row of rows){const {ready,charge,trace,frames:frame}=row;
  check(row.policy+': live draw and text',()=>{assert(frame.length>0);assert(frame.every(f=>f.text===false&&f.overlayText===false));});
  if(ready){const b=ready.brace;
   check(row.policy+': spin cost',()=>assert(Math.abs(b.spinBefore-b.spinAfter-2.1)<.001));
   check(row.policy+': speed cost',()=>assert(Math.abs(Math.hypot(...b.after)-Math.hypot(...b.before)*.82)<.001));
   check(row.policy+': charge exclusion',()=>{assert(trace.some(t=>t.bracing&&!t.chargeAvailable));assert(!trace.some(t=>t.bracing&&t.chargeAvailable));assert(!charge||charge.at>=b.until-.0001);});
   check(row.policy+': visible rim aligned with server tick',()=>assert(frame.some(f=>f.rim?.segments===3&&f.shownBracing&&trace.some(t=>t.bracing&&Math.abs(t.t-f.at)<=.034))));
   // The original abrasion assertion is unchanged and is NOT allowed to
   // prevent any other policy from reaching settlement.
   check(row.policy+': abrasion',()=>assert(frame.some(f=>f.brace?.strokes>0)));
  }
 }
 check('page errors',()=>assert.equal(report.errors.length,0));
 check('early mistake',()=>assert(early.ready&&!early.parry.length&&!early.charge,'early defense cost without successful parry not witnessed'));
 check('guard followed by manual cut',()=>{assert(guard.ready&&guard.pressed&&guard.charge&&guard.blockedProbe,'no manually committed defense-to-charge sequence');assert.equal(guard.charge.routeObservation?.requested,guard.pressed.target);assert.equal(guard.charge.routeObservation?.aim,guard.pressed.aim);});
 check('direct manual contrast',()=>assert(direct.charge&&direct.pressed&&!direct.ready,'no direct manual contrast'));
 check('actual timed counter contact',()=>assert(guard.parry.length,'no actual timed counter contact; candidate not cleared for deployment'));
 check('rendered counter contact',()=>assert(guard.frames.some(f=>f.events?.some(e=>e.ownCounter&&e.sparks>0)),'no rendered counter contact'));
 const outcome={errors:report.errors,failures,rounds:rows.map(r=>({policy:r.policy,round:r.round,guard:r.guard,ready:r.ready,pressed:r.pressed,charge:r.charge,parry:r.parry,hits:r.hits,frameCount:r.frames.length,rawBracing:r.frames.filter(f=>f.rawBracing).length,shownBracing:r.frames.filter(f=>f.shownBracing).length,rimFrames:r.frames.filter(f=>f.rim).length,abrasionFrames:r.frames.filter(f=>f.brace?.strokes>0).length,photos:r.photos,resultCount:r.result.length}))};
 await fs.writeFile(path.join(out,'acceptance.json'),JSON.stringify(outcome,null,2));console.log('RC146_ACCEPTANCE '+JSON.stringify(outcome));assert.equal(failures.length,0,JSON.stringify(failures));
}finally{await ctx?.close();await browser?.close();server.kill();}
