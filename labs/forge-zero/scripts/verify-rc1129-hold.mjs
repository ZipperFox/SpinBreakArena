import {chromium} from 'playwright';
import fs from 'node:fs/promises';import {spawn} from 'node:child_process';import assert from 'node:assert/strict';
const out='captures-nextgen/rc1129',url='http://127.0.0.1:31996',sleep=ms=>new Promise(r=>setTimeout(r,ms));
await fs.mkdir(out,{recursive:true});
const file='physics3d.js',original=await fs.readFile(file,'utf8');
const candidate=true;
function replace(src,a,b){assert.equal(src.split(a).length,2,'unique '+a);return src.replace(a,b);}
let source=original;
source=replace(source,"  endOpeningPace(r,'skill');p.cool=t.cd;p.skillCount++;",[
 "  const __observe=q=>({id:q.id,x:q.x,y:q.y,position:q.body.translation(),velocity:q.body.linvel(),energy:q.spinEnergy,cool:q.cool,posture:q.posture,alive:q.alive,skillCount:q.skillCount,lastHitAt:q.lastHitAt,lastHitSpeed:q.lastHitSpeed,gateEligible:gateImpact(r,q),blastGate:q.blastGate?{...q.blastGate}:null});",
 "  const __before={own:__observe(p),foes:foes.map(__observe)};",
 "  endOpeningPace(r,'skill');p.cool=t.cd;p.skillCount++;"
].join('\n'));
source=replace(source,"  p.spinEnergy=Math.max(0,p.spinEnergy-2.8);",
 "  p.spinEnergy=Math.max(0,p.spinEnergy-2.8);\n  if(!p.bot&&t.power==='blast')console.log('RC1129_IMPULSE '+JSON.stringify({round:r.round,at:r.age,before:__before,after:{own:__observe(p),foes:foes.map(__observe)}}));");
source=replace(source,"     const outward=v.z*sign;", "     const outward=v.z*sign;\n     if(r.shortScore)console.log('RC1129_GATE '+JSON.stringify({round:r.round,at:r.age,id:p.id,side:sign>0?'south':'north',pos:nowPos,velocity:v,outward,lastHitAt:p.lastHitAt,lastHitSpeed:p.lastHitSpeed,eligible:gateImpact(r,p),confirmed:gateImpact(r,p)&&outward>EXIT_MIN_OUTWARD_SPEED,blastGate:p.blastGate?{...p.blastGate}:null}));");
await fs.writeFile(file,source);
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31996',HOST:'127.0.0.1'},stdio:['ignore','pipe','inherit']});
let stdout='';server.stdout.on('data',d=>{stdout+=d;process.stdout.write(d);});
let browser,ctx;const report={mode:candidate?'candidate':'baseline',rounds:[],errors:[],rule:'four predeclared rounds same normal UI private room A/B/A/B; hold J for a visible broad gate-side opportunity sustained through 3 samples 250ms apart, no directions, no seed, no retries; automated screen-position proxy not human play'};
try{
 let healthy=false;for(let i=0;i<120;i++){try{healthy=(await(await fetch(url+'/health')).json()).version===(candidate?'11.0-rc1.129':'11.0-rc1.117');if(healthy)break;}catch{}await sleep(100);}assert(healthy);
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
 await p.locator('#shortScoreMode').check();await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.shortMode);report.trialDefaultOff=!await p.locator('#blastGateTrial').isChecked();assert(report.trialDefaultOff);
 await p.evaluate(()=>{
  const c=window.SPINBREAK_CUES,draw=c.draw.bind(c);window.__jqa={frames:[],last:null,sounds:[],shots:{}};
  const a=window.SPINBREAK_FORGE_AUDIO,play=a.play.bind(a);a.play=(kind,d)=>{const ok=play(kind,d);window.__jqa.sounds.push({kind,d,ok});return ok;};
  c.draw=(s,project,w,h)=>{const ret=draw(s,project,w,h),d=window.SPINBREAK_SPIN_DIAGNOSTICS;if(!s.latest||s.room?.status!=='playing'||d?.renderer!=='2d')return ret;
   const me=s.latest.fighters.find(f=>f.id===s.ownId),bot=s.latest.fighters.find(f=>f.id!==s.ownId);if(!me||!bot)return ret;
   const A=project(me),B=project(bot),left=project({x:me.x-22,y:me.y}),right=project({x:me.x+22,y:me.y}),button=document.getElementById('touchBurst'),center=project({x:0,y:0}),rim=project({x:0,y:230});
   const visible={round:s.room.round,A,B,center,rim,diameter:Math.hypot(right.x-left.x,right.y-left.y),alive:me.alive&&bot.alive,button:button.textContent,disabled:button.disabled||button.classList.contains('cooling')};
   window.__jqa.last=visible;
   window.__jqa.frames.push({...visible,time:s.latest.time,rendered:d.actors.map(a=>({id:a.id,alive:a.alive,posture:a.posture})),heat:d.blastHeat||null,trace:d.blastTrace||[],jKey:document.getElementById('burstKeyText')?.textContent,renderer:d.renderer,text:s.combatText});
   const heat=d.blastHeat;if(heat&&heat.front>=heat.radius-.01&&!window.__jqa.shots[s.room.round]){const stage=document.getElementById('stage');if(stage?.toDataURL)window.__jqa.shots[s.room.round]=stage.toDataURL('image/png');}
   return ret;
  };
 });
 await tap('#dynamicOverlayBtn');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='playing');
 const code=(await read()).room.code;let firstLoad;
 for(const [index,kind] of ['A','B','A','B'].entries()){
  const meta=await read(),round=meta.room.round,own=meta.ownId;assert.equal(meta.room.code,code);
  assert.equal(meta.room.blastGateTrial,kind==='B');const startSent=sent.length;let decision=null,streak=0;const samples=[];
  // Only painted centres and apparent rotor diameter (not world coordinates,
  // timers, velocities, hidden skill range or server state) enter the decision.
  for(let i=0;i<280&&!wire.some(x=>x.t==='result'&&x.round===round);i++){
   const f=await p.evaluate(()=>window.__jqa.last);
   if(f?.round===round&&f.diameter>0){
    // Qualitative, wide visible zones: first approach, or opponent by either
    // gate with player clearly on its inner side. No heading/velocity/time test.
    const d=f.diameter,dx=f.B.x-f.center.x,dy=f.B.y-f.center.y,sign=Math.sign(dy),rim=Math.abs(f.rim.y-f.center.y);
    const close=Math.hypot(f.B.x-f.A.x,f.B.y-f.A.y)<=2.5*d;
    const nearGate=Math.abs(dx)<=1.5*d&&Math.abs(dy)>=rim-1.7*d&&Math.abs(dy)<=rim+d;
    const inside=sign*(f.B.y-f.A.y)>=.5*d;
    const gate=nearGate&&inside&&close,ready=f.alive&&!f.disabled;
    samples.push({wall:Date.now(),close,nearGate,inside,gate,ready,side:sign>0?'south':'north'});
    streak=ready&&gate?streak+1:0;
    if(!decision&&streak>=3){decision={...f,close,nearGate,inside,gate,side:sign>0?'south':'north',streak};await p.keyboard.press('j');}
   }
   await sleep(250);
  }
  const result=wire.find(x=>x.t==='result'&&x.round===round);assert(result,'round settles');
  await wait(()=>document.getElementById('centerOverlay').classList.contains('match-results')&&!document.getElementById('centerOverlay').classList.contains('hidden'));
  const ticks=wire.filter(x=>x.t==='tick'&&x.round===round),events=wire.filter(x=>x.t==='event'&&x.round===round),load=ticks[0]?.fighters.map(f=>({id:f.id,top:f.top,build:f.build,launch:f.launch}));
  if(!firstLoad)firstLoad=load;else assert.deepEqual(load,firstLoad,'same room rival and build');
  const skill=events.find(e=>e.kind==='skill'&&e.id===own),inputs=sent.slice(startSent).filter(x=>x.t==='input'),view=await p.evaluate(round=>({frames:window.__jqa.frames.filter(x=>x.round===round),sounds:window.__jqa.sounds.filter(x=>x.d?.round===round)}),round);
  const shot=await p.evaluate(r=>window.__jqa.shots[r]||null,round);if(shot)await fs.writeFile(out+'/'+kind+'-'+round+'-range.png',Buffer.from(shot.split(',')[1],'base64'));const row={kind,round,code,own,load,decision,samples,inputs,skill,events,ticks,view,result};report.rounds.push(row);
  console.log('RC1129_ROOM '+JSON.stringify({kind,round,load,decision,inputs,skill,outcome:result.shortScore?.outcome||result.results,heatFrames:view.frames.filter(x=>x.heat).length,ordinaryHits:events.filter(e=>e.kind==='hit').length}));
  if(index<3){await tap('#duelAlternate');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='lobby');const next=index%2===0;await p.locator('#blastGateTrial').setChecked(next);await wait(v=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.blastGateTrial===v,next);await tap('#dynamicOverlayBtn');await wait(r=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.round>r&&window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='playing',round);}
 }
 const observed=stdout.split('\n').filter(l=>l.startsWith('RC1129_IMPULSE ')).map(l=>JSON.parse(l.slice(15)));
 report.observed=observed;
 const gates=stdout.split('\n').filter(l=>l.startsWith('RC1129_GATE ')).map(l=>JSON.parse(l.slice(12)));report.gates=gates;
 const checks=report.rounds.map(r=>{
  const a=observed.find(a=>a.round===r.round),b=a?.before?.foes[0],after=a?.after?.foes[0],own=a?.before?.own,sign=b?Math.sign(b.position.z):0;
  const dv=b&&after?{x:after.velocity.x-b.velocity.x,y:after.velocity.y-b.velocity.y,z:after.velocity.z-b.velocity.z}:null;
  const distance=b&&own?Math.hypot(b.position.x-own.position.x,b.position.z-own.position.z):null;
  const side=sign>0?'south':'north';
  const windowFrames=r.view.frames.filter(f=>{const d=f.diameter,dx=f.B.x-f.center.x,dy=f.B.y-f.center.y,rim=Math.abs(f.rim.y-f.center.y);return f.alive&&!f.disabled&&Math.abs(dx)<=1.5*d&&Math.abs(dy)>=rim-1.7*d&&Math.abs(dy)<=rim+d&&Math.sign(dy)*(f.B.y-f.A.y)>=.5*d&&Math.hypot(f.B.x-f.A.x,f.B.y-f.A.y)<=2.5*d;});
  const runs=[];for(const f of windowFrames){const t=f.time,last=runs.at(-1);if(last&&t-last.end<=.07)last.end=t;else runs.push({start:t,end:t});}
  const gateEvents=gates.filter(g=>g.round===r.round),ko=r.events.filter(e=>e.kind==='ko').map(e=>({at:e.at,id:e.id,reason:e.reason,gateConfirmed:e.gateConfirmed,gate:e.shortGate,lastContact:e.lastContact,blastGate:e.blastGate||null}));
  const subsequent=r.events.filter(e=>e.kind==='hit'&&a&&e.at>a.at).map(e=>({at:e.at,id:e.id,otherId:e.otherId,force:e.force}));
  const preTicks=a?r.ticks.filter(t=>t.time<=a.at&&t.time>=a.at-.30).map(t=>{const f=t.fighters.find(f=>f.id===b.id);return {time:t.time,x:f.x/40,z:f.y/40,vx:f.vx/40,vz:f.vy/40};}):[];
  const crossed=gateEvents.filter(g=>g.id===r.load[1].id),firstGate=crossed.find(g=>!a||g.at>=a.at);
  return {kind:r.kind,round:r.round,decision:!!r.decision,skill:!!r.skill,skillAt:r.skill?.at??null,inputs:r.inputs,load:r.load,gateSamples:r.samples.filter(s=>s.gate&&s.ready).length,gateWindows:runs.map(x=>({...x,duration:+(x.end-x.start).toFixed(3)})),distance,side,pre:b||null,post:after||null,preTicks,dv,outwardBefore:b?b.velocity.z*sign:null,outwardAfter:after?after.velocity.z*sign:null,gateEligibilityAtCast:b?.gateEligible??null,pushed:r.skill?.blastHeat?.pushed||[],traceFrames:r.view.frames.filter(f=>f.trace.length).length,ko,firstGate:firstGate||null,allGateCrossings:crossed.length,confirmedGates:crossed.filter(g=>g.confirmed),subsequentHits:subsequent,outcome:r.result.shortScore?.outcome||r.result.results};
 });
 report.checks=checks;console.log('RC1129_SUMMARY '+JSON.stringify({checks,errors:report.errors,defaultOff:report.defaultOff}));
 assert(report.rounds.length===4&&report.defaultOff&&report.trialDefaultOff&&report.errors.length===0);assert(checks.filter(x=>x.kind==='A').every(x=>!x.ko.some(k=>k.blastGate)));
 assert(checks.every(x=>x.inputs.filter(i=>i.burst).length<=1&&!x.inputs.some(i=>i.counter||i.charge)));
 console.log('RC1129_AUDIT_COMPLETE');
 const v=p.video();await ctx.close();ctx=null;if(v)await v.saveAs(out+'/uncut.webm');
}finally{await fs.writeFile(out+'/results.json',JSON.stringify(report,null,2));await ctx?.close();await browser?.close();server.kill();await fs.writeFile(file,original);}
