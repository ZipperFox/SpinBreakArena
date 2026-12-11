import {chromium} from 'playwright';
import fs from 'node:fs/promises';import {spawn} from 'node:child_process';import assert from 'node:assert/strict';
const out='captures-nextgen/rc1127',url='http://127.0.0.1:31996',sleep=ms=>new Promise(r=>setTimeout(r,ms));
await fs.mkdir(out,{recursive:true});
const file='physics3d.js',original=await fs.readFile(file,'utf8');
const candidate=process.env.RC1127_CANDIDATE==='1';
function replace(src,a,b){assert.equal(src.split(a).length,2,'unique '+a);return src.replace(a,b);}
let source=original;
source=replace(source,"  endOpeningPace(r,'skill');p.cool=t.cd;p.skillCount++;",[
 "  const __observe=q=>({id:q.id,x:q.x,y:q.y,position:q.body.translation(),velocity:q.body.linvel(),energy:q.spinEnergy,cool:q.cool,posture:q.posture,alive:q.alive,skillCount:q.skillCount});",
 "  const __before={own:__observe(p),foes:foes.map(__observe)};",
 "  endOpeningPace(r,'skill');p.cool=t.cd;p.skillCount++;"
].join('\n'));
source=replace(source,"  p.spinEnergy=Math.max(0,p.spinEnergy-2.8);",
 "  p.spinEnergy=Math.max(0,p.spinEnergy-2.8);\n  if(!p.bot&&t.power==='blast')console.log('RC1127_IMPULSE '+JSON.stringify({round:r.round,at:r.age,before:__before,after:{own:__observe(p),foes:foes.map(__observe)}}));");
await fs.writeFile(file,source);
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31996',HOST:'127.0.0.1'},stdio:['ignore','pipe','inherit']});
let stdout='';server.stdout.on('data',d=>{stdout+=d;process.stdout.write(d);});
let browser,ctx;const report={mode:candidate?'candidate':'baseline',rounds:[],errors:[],rule:'one ordinary private room, same opponent and build; one J near, then one J far, no Space/K/directions, no seeded RNG or forced contact; decide only from rendered rotor spacing relative to drawn body diameter and visible cooldown; no reroll'};
try{
 let healthy=false;for(let i=0;i<120;i++){try{healthy=(await(await fetch(url+'/health')).json()).version===(candidate?'11.0-rc1.127':'11.0-rc1.117');if(healthy)break;}catch{}await sleep(100);}assert(healthy);
 browser=await chromium.launch({headless:true,args:['--disable-webgl']});
 ctx=await browser.newContext({viewport:{width:1280,height:800},recordVideo:{dir:out,size:{width:1280,height:800}}});
 await ctx.addInitScript(()=>{localStorage.setItem('spinbreak-graphics-quality','low');localStorage.setItem('spinbreak-portrait-hint-v2','1');});
 const p=await ctx.newPage(),wire=[],sent=[];
 p.on('pageerror',e=>{if(!/WebGL|Error creating WebGL context/i.test(e.message))report.errors.push(e.message);});
 p.on('websocket',ws=>{ws.on('framesent',f=>{try{sent.push(JSON.parse(String(f.payload)));}catch{}});ws.on('framereceived',f=>{try{wire.push(JSON.parse(String(f.payload)));}catch{}});});
 const wait=(f,a,t=20000)=>p.waitForFunction(f,a,{timeout:t,polling:40}),tap=id=>p.locator(id).click({timeout:15000}),read=()=>p.evaluate(()=>window.SPINBREAK_3D_BRIDGE.getMeta());
 await p.goto(url);await wait(()=>window.SPINBREAK_BOOT?.state.catalog==='ready'&&!document.getElementById('btnCreate').disabled);await tap('#overlayPlay');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.code);
 await p.selectOption('#botCount','1');await p.selectOption('#chaosSelect','off');await p.selectOption('#arenaSelect','colosseum');await p.selectOption('#cameraMode','arena');
 await p.locator('.settings-fold summary').click();await p.locator('#combatText').uncheck();await tap('#btnSound');await wait(()=>window.SPINBREAK_FORGE_AUDIO?.diagnostics.context==='running');await p.locator('.settings-fold summary').click();
 await p.locator('.workshop-fold summary').click();await p.selectOption('#bladeSelect','phoenix');await p.selectOption('#ratchetSelect','wide7');await p.selectOption('#bitSelect','taper');await p.selectOption('#coreSelect','alloy');await p.locator('.workshop-fold summary').click();
 await p.locator('#duelExchange').setChecked(false);await p.locator('#launchObserve').setChecked(false);
 report.defaultOff=!await p.locator('#shortScoreMode').isChecked();
 await p.locator('#shortScoreMode').check();await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.shortMode);
 await p.evaluate(()=>{
  const c=window.SPINBREAK_CUES,draw=c.draw.bind(c);window.__jqa={frames:[],last:null,sounds:[],shots:{}};
  const a=window.SPINBREAK_FORGE_AUDIO,play=a.play.bind(a);a.play=(kind,d)=>{const ok=play(kind,d);window.__jqa.sounds.push({kind,d,ok});return ok;};
  c.draw=(s,project,w,h)=>{const ret=draw(s,project,w,h),d=window.SPINBREAK_SPIN_DIAGNOSTICS;if(!s.latest||s.room?.status!=='playing'||d?.renderer!=='2d')return ret;
   const me=s.latest.fighters.find(f=>f.id===s.ownId),bot=s.latest.fighters.find(f=>f.id!==s.ownId);if(!me||!bot)return ret;
   const A=project(me),B=project(bot),left=project({x:me.x-22,y:me.y}),right=project({x:me.x+22,y:me.y}),button=document.getElementById('touchBurst');
   const visible={round:s.room.round,A,B,diameter:Math.hypot(right.x-left.x,right.y-left.y),alive:me.alive&&bot.alive,button:button.textContent,disabled:button.disabled||button.classList.contains('cooling')};
   window.__jqa.last=visible;
   window.__jqa.frames.push({...visible,time:s.latest.time,rendered:d.actors.map(a=>({id:a.id,alive:a.alive,posture:a.posture})),heat:d.blastHeat||null,trace:d.blastTrace||[],jKey:document.getElementById('burstKeyText')?.textContent,renderer:d.renderer,text:s.combatText});
   const heat=d.blastHeat;if(heat&&heat.front>=heat.radius-.01&&!window.__jqa.shots[s.room.round]){const stage=document.getElementById('stage');if(stage?.toDataURL)window.__jqa.shots[s.room.round]=stage.toDataURL('image/png');}
   return ret;
  };
 });
 await tap('#dynamicOverlayBtn');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='playing');
 const code=(await read()).room.code;let firstLoad;
 for(const kind of ['near','far']){
  const meta=await read(),round=meta.room.round,own=meta.ownId;assert.equal(meta.room.code,code);
  const startSent=sent.length;let decision=null;
  // Only painted centres and apparent rotor diameter (not world coordinates,
  // timers, velocities, hidden skill range or server state) enter the decision.
  for(let i=0;i<280&&!wire.some(x=>x.t==='result'&&x.round===round);i++){
   const f=await p.evaluate(()=>window.__jqa.last);
   if(!decision&&f?.round===round&&f.alive&&!f.disabled&&f.diameter>0){
    const gap=Math.hypot(f.B.x-f.A.x,f.B.y-f.A.y)/f.diameter;
    if(kind==='near'?gap<=2:gap>=3.8){decision={...f,visualGapInDiameters:gap};await p.keyboard.press('j');}
   }
   await sleep(90);
  }
  const result=wire.find(x=>x.t==='result'&&x.round===round);assert(result,'round settles');
  await wait(()=>document.getElementById('centerOverlay').classList.contains('match-results')&&!document.getElementById('centerOverlay').classList.contains('hidden'));
  const ticks=wire.filter(x=>x.t==='tick'&&x.round===round),events=wire.filter(x=>x.t==='event'&&x.round===round),load=ticks[0]?.fighters.map(f=>({id:f.id,top:f.top,build:f.build,launch:f.launch}));
  if(!firstLoad)firstLoad=load;else assert.deepEqual(load,firstLoad,'same room rival and build');
  const skill=events.find(e=>e.kind==='skill'&&e.id===own),inputs=sent.slice(startSent).filter(x=>x.t==='input'),view=await p.evaluate(round=>({frames:window.__jqa.frames.filter(x=>x.round===round),sounds:window.__jqa.sounds.filter(x=>x.d?.round===round)}),round);
  const shot=await p.evaluate(r=>window.__jqa.shots[r]||null,round);if(shot)await fs.writeFile(out+'/'+kind+'-range.png',Buffer.from(shot.split(',')[1],'base64'));const row={kind,round,code,own,load,decision,inputs,skill,events,ticks,view,result};report.rounds.push(row);
  console.log('RC1127_ROOM '+JSON.stringify({kind,round,load,decision,inputs,skill,outcome:result.shortScore?.outcome||result.results,heatFrames:view.frames.filter(x=>x.heat).length,ordinaryHits:events.filter(e=>e.kind==='hit').length}));
  if(kind==='near'){await tap('#dynamicOverlayBtn');await wait(r=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.round>r,round);}
 }
 const observed=stdout.split('\n').filter(l=>l.startsWith('RC1127_IMPULSE ')).map(l=>JSON.parse(l.slice(15)));
 report.observed=observed;
 const checks=report.rounds.map(r=>{const a=observed.find(a=>a.round===r.round),before=a?.before?.foes[0],after=a?.after?.foes[0],own=a?.before?.own;const distance=before&&own?Math.hypot(before.x-own.x,before.y-own.y)/40:null;const dv=before&&after?{x:after.velocity.x-before.velocity.x,y:after.velocity.y-before.velocity.y,z:after.velocity.z-before.velocity.z}:null;return {kind:r.kind,decision:!!r.decision,skill:!!r.skill,burstInputs:r.inputs.filter(x=>x.burst).length,otherInputs:r.inputs.filter(x=>x.counter||x.charge).length,distance,dv,radial:dv&&distance>0?(dv.x*(before.position.x-own.position.x)+dv.z*(before.position.z-own.position.z))/Math.hypot(before.position.x-own.position.x,before.position.z-own.position.z):null,energyCost:a&&a.before.own.energy-a.after.own.energy,cool:a?.after.own.cool,ownVelocityUnchanged:a&&JSON.stringify(a.before.own.velocity)===JSON.stringify(a.after.own.velocity),scoreAwards:r.events.filter(e=>e.scoreAward&&e.scoreAward.id===r.own).length,heatFrames:r.view.frames.filter(f=>f.heat).length};});
 report.checks=checks;console.log('RC1127_CHECKS '+JSON.stringify({checks,errors:report.errors,defaultOff:report.defaultOff}));
 const [n,f]=checks;assert(report.defaultOff&&report.errors.length===0);assert(n.skill&&f.skill&&n.burstInputs===1&&f.burstInputs===1&&!n.otherInputs&&!f.otherInputs&&n.distance<3.4&&f.distance>=3.4&&n.radial>5.9&&Math.abs(n.dv.y-1.5)<.001&&Math.hypot(f.dv.x,f.dv.y,f.dv.z)<.001&&checks.every(x=>Math.abs(x.energyCost-2.8)<.001&&x.cool===10&&x.ownVelocityUnchanged&&!x.scoreAwards));
 if(candidate){
  const evidence=report.rounds.map((r,i)=>{
   const b=r.skill?.blastHeat,h=r.view.frames.filter(f=>f.heat),clang=r.view.sounds.filter(s=>s.ok&&s.kind==='stance_impact'&&s.d?.blastPush===true),casts=r.view.sounds.filter(s=>s.ok&&s.kind==='skill'&&s.d?.id===r.own),a=observed.find(a=>a.round===r.round);
   const ids=b?.pushed.map(x=>x.id)||[],expected=i===0?[r.load[1].id]:[];
   const receipt=!!b&&b.radius===136&&b.x===a.before.own.x&&b.y===a.before.own.y&&JSON.stringify(ids)===JSON.stringify(expected)&&(i!==0||b.pushed[0].dv.every((v,j)=>Math.abs(v-[checks[i].dv.x,checks[i].dv.y,checks[i].dv.z][j])<.0001));
   return {kind:r.kind,receipt,heatFrames:h.length,peak:Math.max(0,...h.map(x=>x.heat.front)),maxAge:Math.max(0,...h.map(x=>x.heat.age)),allTied:h.every(f=>f.heat.seq===r.skill.seq&&JSON.stringify(f.heat.pushed)===JSON.stringify(expected)&&f.heat.layer==='floor-before-rotors'&&f.rendered.filter(x=>x.alive).length===2),castSound:casts.length,pushSound:clang.length,otherHeat:r.events.filter(e=>e.blastHeat&&e.id!==r.own).length};
  });
  report.evidence=evidence;console.log('RC1127_HEAT '+JSON.stringify(evidence));
  const traceEvidence=report.rounds.map((r,i)=>{
   const traces=r.view.frames.flatMap(f=>f.trace),pushed=r.skill.blastHeat.pushed,dir=pushed[0]?.dv,unit=dir?Math.hypot(dir[0],dir[2]):0;
   return {kind:r.kind,traceFrames:r.view.frames.filter(f=>f.trace.length).length,cooldownFrames:r.view.frames.filter(f=>/必殺 · [0-9]/.test(f.jKey||'')).length,valid:traces.every(t=>t.seq===r.skill.seq&&t.id===pushed[0]?.id&&t.age<.32&&t.start>=28&&t.layer==='floor-before-rotors'&&unit>0&&(t.heading[0]*dir[0]+t.heading[1]*dir[2])/unit>.999),textOff:r.view.frames.every(f=>!f.text)};
  });
  report.traceEvidence=traceEvidence;console.log('RC1127_TRACE '+JSON.stringify(traceEvidence));assert(traceEvidence.every((e,i)=>e.valid&&e.textOff&&e.cooldownFrames>0&&(i===0?e.traceFrames>5:e.traceFrames===0)));
  assert(evidence.every((e,i)=>e.receipt&&e.heatFrames>2&&e.peak===136&&e.maxAge<.24&&e.allTied&&e.castSound===1&&e.pushSound===(i===0?1:0)&&!e.otherHeat),'real near push vs empty far cast and visible exact range');
 }
 console.log('RC1127_BASELINE_OR_CANDIDATE_PASS');
 const v=p.video();await ctx.close();ctx=null;if(v)await v.saveAs(out+'/uncut.webm');
}finally{await fs.writeFile(out+'/results.json',JSON.stringify(report,null,2));await ctx?.close();await browser?.close();server.kill();await fs.writeFile(file,original);}
