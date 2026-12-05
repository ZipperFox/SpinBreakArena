import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
const mode=process.env.QA_MODE||'desktop2d',mobile=mode==='phone2d',out=path.resolve('captures-nextgen/opening-routes',mode),url='http://127.0.0.1:31864',plans={central:{power:100,angle:35,lane:0},side:{power:100,angle:-30,lane:1}};
await fs.mkdir(out,{recursive:true});const report={mode,rounds:[],errors:[],version:'11.0-rc1.42'},sleep=ms=>new Promise(r=>setTimeout(r,ms));
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31864',HOST:'127.0.0.1'},stdio:'inherit'});let browser,ctx;
try{
 let healthy=false;for(let i=0;i<120;i++){try{if((await(await fetch(url+'/health')).json()).version===report.version){healthy=true;break;}}catch{}await sleep(150);}assert(healthy);
 browser=await chromium.launch({headless:true,args:['--disable-webgl']});ctx=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1280,height:800},deviceScaleFactor:1,isMobile:mobile,hasTouch:mobile});
 await ctx.addInitScript(()=>localStorage.setItem('spinbreak-graphics-quality','low'));
 const p=await ctx.newPage(),events=[],ticks=[],sent=[],results=[],acks=[];
 p.on('pageerror',e=>{if(!/WebGL|Error creating WebGL context/i.test(e.message))report.errors.push(e.message);});
 p.on('websocket',ws=>{ws.on('framesent',f=>{try{sent.push(JSON.parse(String(f.payload)))}catch{}});ws.on('framereceived',f=>{try{const m=JSON.parse(String(f.payload));if(m.t==='event')events.push(m);if(m.t==='tick')ticks.push(m);if(m.t==='result')results.push(m);if(m.t==='charge_ack')acks.push(m);}catch{}});});
 const wait=(f,a,t=35000)=>p.waitForFunction(f,a,{timeout:t,polling:50}),read=()=>p.evaluate(()=>window.SPINBREAK_3D_BRIDGE.getMeta()),tap=id=>mobile?p.locator(id).tap():p.locator(id).click();
 await p.goto(url);await wait(()=>window.SPINBREAK_BOOT?.state.catalog==='ready'&&!document.getElementById('btnCreate').disabled);assert((await p.locator('.version').innerText()).includes('RC1.42'));
 await tap('#btnCreate');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.code);
 await p.selectOption('#botCount','3');await p.selectOption('#chaosSelect','off');await p.selectOption('#arenaSelect','colosseum');
 await p.locator('.workshop-fold summary').click();await p.selectOption('#bladeSelect','phoenix');await p.selectOption('#ratchetSelect','wide7');await p.selectOption('#bitSelect','taper');await p.selectOption('#coreSelect','alloy');await p.locator('.workshop-fold summary').click();
 await p.locator('.settings-fold summary').click();await p.locator('#combatText').uncheck();await p.locator('.settings-fold summary').click();
 const initial=await read(),host=initial.ownId,code=initial.room.code,build=initial.build;
 // Only ordinary rooms; no seeded poses, altered time or direct game commands.
 const vec=i=>({x:Math.cos(i*Math.PI/4),y:Math.sin(i*Math.PI/4)}),unit=(x,y)=>{const d=Math.hypot(x,y);return d>.01?{x:x/d,y:y/d}:null;},dot=(a,b)=>a.x*b.x+a.y*b.y,keys=[['d'],['d','s'],['s'],['a','s'],['a'],['a','w'],['w'],['d','w']];
 const shots=[];
 // Capture the actual Canvas2D composited frame on first visible stamp and
 // first visible gate seam. No screenshot blocking in the action loop.
 await p.evaluate(()=>{const layer=window.SPINBREAK_CUES,draw=layer.draw.bind(layer),frames=[],seen=new Set();window.qaEffects=frames;
  layer.draw=(s,...args)=>{draw(s,...args);const d=layer.diagnostic();if(s.room?.status!=='playing')return;
   for(const [kind,m] of [['stamp',d?.driveStamp],['gate',d?.gateDrive]]){if(!m)continue;const k=s.room.round+':'+kind+':'+(m.seq||m.hitSeq);
    if(seen.has(k))continue;seen.add(k);const stage=document.getElementById('stage'),overlay=document.getElementById('combatCues'),c=document.createElement('canvas');c.width=stage.width;c.height=stage.height;const g=c.getContext('2d');g.drawImage(stage,0,0);g.drawImage(overlay,0,0,c.width,c.height);
    frames.push({round:s.room.round,kind,sim:s.latest.time,text:d.textEnabled,effect:m,photo:c.toDataURL('image/png')});
   }
  };
 });
 function choose(s,me,q){
  const direct=unit(q.x+q.vx*.12-me.x,q.y+q.vy*.12-me.y);if(!direct)return null;
  const candidates=[];
  for(let k=0;k<8;k++){const d=vec(k);if(dot(d,direct)>Math.cos(Math.PI/8))continue;
   const rv={x:q.vx-me.vx-d.x*me.chargeImpulse,y:q.vy-me.vy-d.y*me.chargeImpulse},r={x:q.x-me.x,y:q.y-me.y},R=me.contactRadius+q.contactRadius,A=dot(rv,rv),B=dot(r,rv),C=dot(r,r)-R*R,disc=B*B-A*C;
   if(A<1||B>=0||disc<0)continue;const t=(-B-Math.sqrt(disc))/A;if(t<.015||t>.32)continue;
   const at={x:q.x+q.vx*t,y:q.y+q.vy*t},normal=unit(r.x+rv.x*t,r.y+rv.y*t),gate=unit(-at.x,Math.sign(at.y||d.y||1)*255-at.y);if(!normal||!gate)continue;
   const align=dot(normal,gate);if(align<.45||Math.abs(at.y)<55)continue;
   candidates.push({aim:k,target:q.id,d,align,t,distance:Math.hypot(r.x,r.y),direct});
  }return candidates.sort((a,b)=>b.align-a.align||a.t-b.t)[0]||null;
 }
 async function capture(){return p.evaluate(()=>{const m=window.SPINBREAK_3D_BRIDGE.getMeta(),d=window.SPINBREAK_CUES.diagnostic(),stage=document.getElementById('stage'),o=document.getElementById('combatCues'),c=document.createElement('canvas');c.width=stage.width;c.height=stage.height;const g=c.getContext('2d');g.drawImage(stage,0,0);g.drawImage(o,0,0,c.width,c.height);return {at:m.latest?.time,target:m.targetId,aim:d?.chargeAim,photo:c.toDataURL('image/jpeg',.85)};});}
 function resultFor(charge,ev){
  const r=charge.routeObservation,a=r.actors.find(x=>x.id===host),b=r.actors.find(x=>x.id===charge.targetId),direct=unit(b.x+b.vx*.12-a.x,b.y+b.vy*.12-a.y),impulse={x:r.after.vx-a.vx,y:r.after.vy-a.vy},heading=unit(impulse.x,impulse.y),delta=Math.acos(Math.max(-1,Math.min(1,dot(direct,heading))))*180/Math.PI;
  const contacts=ev.filter(e=>e.kind==='hit'&&e.at>=charge.at&&e.at-charge.at<=.7501&&(e.id===host||e.otherId===host)&&e.chargedIds?.length===1&&e.chargedIds[0]===host&&!e.counterBy).map(e=>{const victim=e.id===host?e.otherId:e.id,other=e.id===host,pre=other?e.contact.otherBefore:e.contact.before,post=other?e.contact.otherAfter:e.contact.after,g=unit(-e.x,Math.sign(e.y||1)*255-e.y),dv={x:post[0]-pre[0],y:post[1]-pre[1]},dvDir=unit(dv.x,dv.y),projection=dot(dv,g),after=dot({x:post[0],y:post[1]},g);return {seq:e.seq,at:e.at,victim,selected:victim===charge.targetId,point:[e.x,e.y],pre,post,gatewardDelta:projection,gatewardSpeed:after,alignment:dvDir?dot(dvDir,g):0,towardGap:Math.abs(e.y)>55&&Math.abs(e.x)<150&&projection>.8&&after>.8&&dvDir&&dot(dvDir,g)>.55};});
  const poses=ticks.filter(t=>t.round===charge.round&&t.time>=charge.at&&t.time<=charge.at+.25).map(t=>{const a=t.fighters.find(x=>x.id===host);return {t:t.time,x:a?.x,y:a?.y,vx:a?.vx,vy:a?.vy};});
  return {mode:r.mode,aim:r.aim,target:charge.targetId,at:charge.at,impulse,impulseMagnitude:Math.hypot(impulse.x,impulse.y),expected:r.impulse,direct,heading,angleFromDirect:delta,poses,contacts};
 }
 for(let n=0;n<3;n++){
  if(n===2&&shots.some(r=>r.route?.mode==='cut'&&r.route.contacts.some(e=>e.towardGap)&&r.effects.some(e=>e.kind==='gate'))&&shots.some(r=>r.route?.mode==='cut'&&!r.route.contacts.length&&r.effects.some(e=>e.kind==='stamp')))break;
  const policy='cut',intent=n===0?'miss':'gate';await p.selectOption('#launchRoute','side');await wait(({plan,host})=>{const m=window.SPINBREAK_3D_BRIDGE.getMeta(),l=m.room?.players.find(p=>p.id===host)?.launch;return m.room?.status==='lobby'&&m.room.bots===3&&Object.keys(plan).every(k=>l?.[k]===plan[k]);},{plan:plans.side,host});
  await tap('#btnStart');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().latest?.fighters?.length===4);
  const round=(await read()).room.round,deadline=Date.now()+95000;let pressed=null,tabAt=-1;
  while(Date.now()<deadline&&!results.some(e=>e.round===round)){
   const m=await read(),s=m.latest,me=s?.fighters?.find(x=>x.id===host),exit=events.find(e=>e.round===round&&e.kind==='rail_exit'&&e.id===host);
   if(!pressed&&m.room?.status==='playing'&&me?.alive&&me.chargeAvailable===true&&exit&&s.time-exit.at<=9){
    const foes=s.fighters.filter(q=>q.alive&&q.id!==host&&!q.rail),q=foes.find(q=>q.id===m.targetId);
    let choice=foes.map(q=>choose(s,me,q)).filter(Boolean).sort((a,b)=>b.align-a.align)[0];
    if(intent==='miss'){
     const nearest=foes.slice().sort((a,b)=>Math.hypot(a.x-me.x,a.y-me.y)-Math.hypot(b.x-me.x,b.y-me.y))[0],d=nearest&&unit(me.x-nearest.x,me.y-nearest.y);
     if(d&&Math.hypot(nearest.x-me.x,nearest.y-me.y)<155){const aim=(Math.round(Math.atan2(d.y,d.x)/(Math.PI/4))+8)%8;choice={aim,target:nearest.id,distance:Math.hypot(nearest.x-me.x,nearest.y-me.y)};}else choice=null;
    }
    if(choice&&choice.target!==m.targetId&&s.time-tabAt>.08){await p.keyboard.press('Tab');tabAt=s.time;}
    else if(choice&&q&&choice.target===q.id){
     if(policy==='cut')for(const k of keys[choice.aim])await p.keyboard.down(k);
     await sleep(22);const preview=await capture();
     if(preview.aim?.mode===policy&&preview.target===q.id&&(policy==='direct'||preview.aim.aim===choice.aim)){
      pressed={...preview,choice,returnAt:exit.at};await p.keyboard.press('Space');
     }
     if(policy==='cut')for(const k of keys[choice.aim])await p.keyboard.up(k);
    }
   }
   await sleep(35);
  }
  const result=results.find(e=>e.round===round);assert.equal(result?.results?.length,4);assert.equal(result.practice,null);
  const ev=events.filter(e=>e.round===round),charge=ev.find(e=>e.kind==='charge'&&e.id===host),ack=acks.find(a=>a.round===round&&a.accepted);
  if(pressed?.photo){await fs.writeFile(path.join(out,round+'-'+policy+'-before.jpg'),Buffer.from(pressed.photo.split(',')[1],'base64'));delete pressed.photo;}
  const effects=await p.evaluate(r=>window.qaEffects.filter(x=>x.round===r),round);
  for(const [i,v] of effects.entries()){await fs.writeFile(path.join(out,round+'-'+v.kind+'-'+i+'.png'),Buffer.from(v.photo.split(',')[1],'base64'));delete v.photo;assert.equal(v.text,false);}
  const row={round,policy,intent,pressed,ack:ack||null,route:charge?resultFor(charge,ev):null,effects,returnAt:ev.find(e=>e.kind==='rail_exit'&&e.id===host)?.at??null};
  if(charge){const stamp=effects.find(e=>e.kind==='stamp'&&e.effect.seq===charge.seq);assert(stamp,'accepted impulse print not rendered');assert(Math.abs(stamp.effect.heading.x-charge.dx)<.0001&&Math.abs(stamp.effect.heading.y-charge.dz)<.0001);assert(effects.filter(e=>e.kind==='gate').every(e=>e.effect.chargeSeq===charge.seq&&row.route.contacts.some(c=>c.seq===e.effect.hitSeq&&c.towardGap)),'unattributed gate illumination');}
  if(charge){assert(ack&&pressed);assert.equal(row.route.mode,policy);assert(Math.abs(row.route.impulseMagnitude-row.route.expected)<1);assert(row.route.poses.length>=2);if(policy==='cut')assert.equal(row.route.aim,pressed.choice.aim);}
  shots.push(row);console.log('RC142_ROUTE '+JSON.stringify(row));await fs.writeFile(path.join(out,'routes.json'),JSON.stringify(shots,null,2));
  await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='results'&&!document.getElementById('btnAgain').disabled);await tap('#btnAgain');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='lobby'&&!document.getElementById('btnStart').disabled);
 }
 assert.equal(report.errors.length,0);
 assert(shots.some(r=>r.route?.mode==='cut'&&!r.route.contacts.length&&r.effects.some(e=>e.kind==='stamp')&&!r.effects.some(e=>e.kind==='gate')),'no real cut miss contrast');
 assert(shots.some(r=>r.route?.mode==='cut'&&r.route.contacts.some(c=>c.towardGap&&r.effects.some(e=>e.kind==='gate'&&e.effect.hitSeq===c.seq))),'no real gateward impact seam');
 console.log('RC142_PASS '+JSON.stringify(shots.map(r=>({round:r.round,intent:r.intent,route:r.route,effects:r.effects}))));
}finally{await ctx?.close();await browser?.close();server.kill();}
