import {chromium} from 'playwright';
import fs from 'node:fs/promises';import {spawn} from 'node:child_process';import assert from 'node:assert/strict';
const out='captures-nextgen/rc1131',url='http://127.0.0.1:31996',sleep=ms=>new Promise(r=>setTimeout(r,ms));
await fs.mkdir(out,{recursive:true});
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31996',HOST:'127.0.0.1'},stdio:'inherit'});
let browser,ctx;const report={rounds:[],errors:[],rule:'Four prespecified same-room ordinary UI A/B/A/B. Same first clear approach and coarse cardinal direction away from opponent for both, single direction+J chord. No seed, hidden physics, time trigger or reroll. Automated screen projection proxy, not human play. Authority analyzed afterward.'};
try{
 let healthy=false;for(let i=0;i<120;i++){try{healthy=(await(await fetch(url+'/health')).json()).version==='11.0-rc1.131';if(healthy)break;}catch{}await sleep(100);}assert(healthy);
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--disable-webgl']});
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
 await p.locator('#shortScoreMode').check();await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.shortMode);report.trialDefaultOff=!await p.locator('#blastSlipTrial').isChecked();assert(report.trialDefaultOff);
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
  assert.equal(meta.room.blastSlipTrial,kind==='B');const startSent=sent.length;let decision=null,prev=null;const samples=[];
  // Only painted centres and apparent rotor diameter (not world coordinates,
  // timers, velocities, hidden skill range or server state) enter the decision.
  for(let i=0;i<280&&!wire.some(x=>x.t==='result'&&x.round===round);i++){
   const f=await p.evaluate(()=>window.__jqa.last);
   if(f?.round===round&&f.diameter>0&&f.alive){
    // Screen-space proxy for a coarse visual impression, not precision timing.
    // Round to half a visible rotor width; compare consecutive visible samples.
    const d=f.diameter,bin=(a,b)=>Math.round(Math.hypot(a.x-b.x,a.y-b.y)/d*2)/2;
    const gap=bin(f.A,f.B),previousGap=prev?bin(prev.A,prev.B):null;
    const botApproach=prev?bin(prev.A,prev.B)-bin(prev.A,f.B):0;
    const approaching=prev&&gap<=3&&previousGap-gap>=.5&&botApproach>=.5;
    samples.push({visibleTime:f.time,gap,previousGap,botApproach,approaching:!!approaching,ready:!f.disabled});
    if(!decision&&approaching&&!f.disabled){
     // Record authority timestamp only AFTER deciding, not to trigger input.
     const dx=f.A.x-f.B.x,dy=f.A.y-f.B.y;
     // Four coarse cardinal choices, same rule in A and B. No angle
     // optimization, predicted collision or trajectory search.
     const key=Math.abs(dx)>=Math.abs(dy)?(dx>=0?'ArrowRight':'ArrowLeft'):(dy>=0?'ArrowDown':'ArrowUp');
     const aim={ArrowRight:0,ArrowDown:2,ArrowLeft:4,ArrowUp:6}[key];
     decision={...f,gap,previousGap,botApproach,key,aim,authorityAt:wire.filter(x=>x.t==='tick'&&x.round===round).at(-1)?.time??null};
     await p.keyboard.down(key);await p.keyboard.press('j');await p.keyboard.up(key);
    }
    prev=f;
   }else prev=null;
   await sleep(250);
  }
  const result=wire.find(x=>x.t==='result'&&x.round===round);assert(result,'round settles');
  await wait(()=>document.getElementById('centerOverlay').classList.contains('match-results')&&!document.getElementById('centerOverlay').classList.contains('hidden'));
  const ticks=wire.filter(x=>x.t==='tick'&&x.round===round),events=wire.filter(x=>x.t==='event'&&x.round===round),load=ticks[0]?.fighters.map(f=>({id:f.id,top:f.top,build:f.build,launch:f.launch}));
  if(!firstLoad)firstLoad=load;else assert.deepEqual(load,firstLoad,'same room rival and build');
  const skill=events.find(e=>e.kind==='skill'&&e.id===own),inputs=sent.slice(startSent).filter(x=>x.t==='input'),view=await p.evaluate(round=>({frames:window.__jqa.frames.filter(x=>x.round===round),sounds:window.__jqa.sounds.filter(x=>x.d?.round===round)}),round);
  const shot=await p.evaluate(r=>window.__jqa.shots[r]||null,round);if(shot)await fs.writeFile(out+'/'+kind+'-'+round+'-range.png',Buffer.from(shot.split(',')[1],'base64'));const row={kind,round,code,own,load,decision,samples,inputs,skill,events,ticks,view,result};report.rounds.push(row);
  console.log('RC1131_ROOM '+JSON.stringify({kind,round,load,decision,inputs,skill,outcome:result.shortScore?.outcome||result.results,heatFrames:view.frames.filter(x=>x.heat).length,ordinaryHits:events.filter(e=>e.kind==='hit').length}));
  if(index<3){await tap('#duelAlternate');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='lobby');const next=index%2===0;await p.locator('#blastSlipTrial').setChecked(next);await wait(v=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.blastSlipTrial===v,next);await tap('#dynamicOverlayBtn');await wait(r=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.round>r&&window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='playing',round);}
 }
 const checks=report.rounds.map(r=>{
  const t0=r.skill?.at??r.decision?.authorityAt??null,push=r.skill?.blastHeat?.pushed?.find(q=>q.id!==r.own)||null;
  const pair=e=>e.kind==='hit'&&(e.id===r.own||e.otherId===r.own);
  const beforeHits=t0===null?[]:r.events.filter(e=>pair(e)&&e.at<t0);
  const next=t0===null?null:r.events.find(e=>pair(e)&&e.at>=t0);
  const ko=t0===null?null:r.events.find(e=>e.kind==='ko'&&e.at>=t0);
  const point=t=>{
   const a=t.fighters.find(f=>f.id===r.own),b=t.fighters.find(f=>f.id!==r.own);
   if(!a||!b)return null;
   const dx=(b.x-a.x)/40,dz=(b.y-a.y)/40,gap=Math.hypot(dx,dz);
   return {at:t.time,gap,own:[a.x/40,a.y/40],bot:[b.x/40,b.y/40],ownV:[a.vx/40,a.vy/40],botV:[b.vx/40,b.vy/40],ownPosture:a.posture,botPosture:b.posture,ownReady:a.chargeAvailable===true,ownRail:a.rail,botRail:b.rail,alive:a.alive&&b.alive,ownAlive:a.alive,botAlive:b.alive,radial:gap>0?((b.vx-a.vx)*dx+(b.vy-a.vy)*dz)/40/gap:null};
  };
  const all=r.ticks.map(point).filter(Boolean),pre=t0===null?null:all.filter(p=>p.at<=t0+.0001).at(-1)||null;
  const after=t0===null?[]:all.filter(p=>p.at>=t0&&p.at<=t0+3.0001);
  const atDelta=dt=>{const p=after.find(p=>p.at>=t0+dt-.017);return p&&Math.abs(p.at-t0-dt)<.075?p:null;};
  // Descriptive post-hoc proxy only, not safety guarantee or trigger:
  // >= two nominal rendered rotor diameters (2.2m), both alive,
  // player actually able to use Space, before the next pair collision.
  const runs=[];let run=null;
  for(const p of after){
   const valid=p.alive&&p.ownReady&&!p.ownRail&&p.gap>=2.2&&(!next||p.at<next.at);
   if(valid){if(!run||p.at-run.end>.09){run={start:p.at,end:p.at,count:0};runs.push(run);}run.end=p.at;run.count++;}
   else run=null;
  }
  const window=runs.map(x=>({...x,duration:+(x.end-x.start).toFixed(3)}));
  const slip=r.skill?.blastSlip||null,aim=r.decision?.aim,axis=Number.isInteger(aim)?[Math.cos(aim*Math.PI/4),Math.sin(aim*Math.PI/4)]:null;
  const advance=dt=>{const p=atDelta(dt);return p&&pre&&axis?(p.own[0]-pre.own[0])*axis[0]+(p.own[1]-pre.own[1])*axis[1]:null;};
  const nextBotCharge=t0===null?null:r.events.find(e=>e.kind==='charge'&&e.id!==r.own&&e.at>=t0);
  const priorBotCharge=t0===null?null:r.events.filter(e=>e.kind==='charge'&&e.id!==r.own&&e.at<=t0).at(-1)||null;
  return {kind:r.kind,round:r.round,decision:r.decision?{visibleTime:r.decision.time,authorityAt:r.decision.authorityAt,gap:r.decision.gap,previousGap:r.decision.previousGap,botApproach:r.decision.botApproach,key:r.decision.key,aim:r.decision.aim}:null,load:r.load,inputs:r.inputs,skillAt:r.skill?.at??null,push,slip,chosenAdvance025:advance(.25),chosenAdvance05:advance(.5),chosenAdvance1:advance(1),pre,after025:atDelta(.25),after05:atDelta(.5),after1:atDelta(1),after2:atDelta(2),after3:atDelta(3),nextHit:next?{at:next.at,delay:+(next.at-t0).toFixed(3),force:next.force,impactTier:next.impactTier}:null,priorHit:beforeHits.at(-1)?.at??null,priorBotCharge:priorBotCharge?.at??null,nextBotCharge:nextBotCharge?.at??null,ko:ko?{at:ko.at,id:ko.id,reason:ko.reason,gateConfirmed:ko.gateConfirmed}:null,observationEnd:all.at(-1)?.at??null,spaceWindows:window,traceFrames:r.view.frames.filter(f=>f.trace.length).length,outcome:r.result.shortScore?.outcome||r.result.results,allPairHits:r.events.filter(pair).map(e=>({at:e.at,force:e.force,impactTier:e.impactTier})),textOff:r.view.frames.every(f=>!f.text)};
 });
 report.checks=checks;console.log('RC1131_SUMMARY '+JSON.stringify({checks,errors:report.errors,defaultOff:report.defaultOff}));
 assert(report.rounds.length===4&&report.defaultOff&&report.trialDefaultOff&&report.errors.length===0);
 assert(checks.every(x=>x.inputs.filter(i=>i.burst).length<=1&&!x.inputs.some(i=>i.counter||i.charge)&&x.textOff));
 assert(checks.every(x=>!x.slip||x.kind==='B'&&x.push&&x.slip.aim===x.decision.aim&&Math.abs(Math.hypot(x.slip.dv[0],x.slip.dv[2])-2.8)<.001&&Math.abs(x.slip.dv[1])<.001));
 console.log('RC1131_AUDIT_COMPLETE');
 const v=p.video();await ctx.close();ctx=null;if(v)await v.saveAs(out+'/uncut.webm');
}finally{await fs.writeFile(out+'/results.json',JSON.stringify(report,null,2));await ctx?.close();await browser?.close();server.kill();}
