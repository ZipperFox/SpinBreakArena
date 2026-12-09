import {chromium} from 'playwright';
import fs from 'node:fs/promises';import {spawn} from 'node:child_process';import assert from 'node:assert/strict';
const out='captures-nextgen/rc1136',url='http://127.0.0.1:31996',sleep=ms=>new Promise(r=>setTimeout(r,ms));
await fs.mkdir(out,{recursive:true});
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31996',HOST:'127.0.0.1'},stdio:'inherit'});
let browser,ctx;const report={rounds:[],errors:[],rule:'Three predeclared same-room rounds no J, A guard, B return; same first coarse visible approach, no direction, seed or reroll. Automated screen-space proxy, not human play.'};
try{
 let healthy=false;for(let i=0;i<120;i++){try{healthy=(await(await fetch(url+'/health')).json()).version==='11.0-rc1.136';if(healthy)break;}catch{}await sleep(100);}assert(healthy);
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
 await p.locator('.workshop-fold summary').click();await p.selectOption('#bladeSelect','behemoth');await p.selectOption('#ratchetSelect','wide7');await p.selectOption('#bitSelect','taper');await p.selectOption('#coreSelect','alloy');await p.locator('.workshop-fold summary').click();
 await p.locator('#duelExchange').setChecked(false);await p.locator('#launchObserve').setChecked(false);
 report.defaultOff=!await p.locator('#shortScoreMode').isChecked();
 await p.locator('#shortScoreMode').check();await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.shortMode);report.trialDefaultOff=!await p.locator('#fortressReturnTrial').isChecked();assert(report.trialDefaultOff);
 await p.evaluate(()=>{
  const c=window.SPINBREAK_CUES,draw=c.draw.bind(c);window.__jqa={frames:[],last:null,sounds:[],shots:{}};
  const a=window.SPINBREAK_FORGE_AUDIO,play=a.play.bind(a);a.play=(kind,d)=>{const ok=play(kind,d);window.__jqa.sounds.push({kind,d,ok});return ok;};
  c.draw=(s,project,w,h)=>{const ret=draw(s,project,w,h),d=window.SPINBREAK_SPIN_DIAGNOSTICS;if(!s.latest||s.room?.status!=='playing'||d?.renderer!=='2d')return ret;
   const me=s.latest.fighters.find(f=>f.id===s.ownId),bot=s.latest.fighters.find(f=>f.id!==s.ownId);if(!me||!bot)return ret;
   const A=project(me),B=project(bot),left=project({x:me.x-22,y:me.y}),right=project({x:me.x+22,y:me.y}),button=document.getElementById('touchBurst'),center=project({x:0,y:0}),rim=project({x:0,y:230});
   const visible={round:s.room.round,A,B,center,rim,diameter:Math.hypot(right.x-left.x,right.y-left.y),alive:me.alive&&bot.alive,button:button.textContent,disabled:button.disabled||button.classList.contains('cooling')};
   window.__jqa.last=visible;
   window.__jqa.frames.push({...visible,time:s.latest.time,rendered:d.actors.map(a=>({id:a.id,alive:a.alive,posture:a.posture})),heat:d.blastHeat||null,trace:d.blastTrace||[],fortressHit:d.fortressHit||null,shield:!!d.actors.find(a=>a.id===s.ownId)?.fortressLatch,armed:me.fortressArmed,used:me.fortressUsed,jKey:document.getElementById('burstKeyText')?.textContent,renderer:d.renderer,text:s.combatText});
   const frame=window.__jqa.frames.at(-1),stage=document.getElementById('stage');for(const [name,on] of [['latch',frame.shield],['break',!!frame.fortressHit]]){const key=s.room.round+'-'+name;if(on&&stage?.toDataURL&&!window.__jqa.shots[key])window.__jqa.shots[key]=stage.toDataURL('image/png');}
   return ret;
  };
 });
 await tap('#dynamicOverlayBtn');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='playing');
 const code=(await read()).room.code;let firstLoad;
 for(const [index,kind] of ['no-J','A','B'].entries()){
  const meta=await read(),round=meta.room.round,own=meta.ownId;assert.equal(meta.room.code,code);assert.equal(meta.room.fortressReturnTrial,kind==='B');
  const startSent=sent.length;let decision=null,prev=null;const samples=[];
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
     decision={...f,gap,previousGap,botApproach,authorityAt:wire.filter(x=>x.t==='tick'&&x.round===round).at(-1)?.time??null};
     if(kind!=='no-J')await p.keyboard.press('j');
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
  const shots=await p.evaluate(r=>Object.entries(window.__jqa.shots).filter(([k])=>k.startsWith(r+'-')),round);for(const [key,shot] of shots)await fs.writeFile(out+'/'+key+'.png',Buffer.from(shot.split(',')[1],'base64'));const row={kind,round,code,own,load,decision,samples,inputs,skill,events,ticks,view,result};report.rounds.push(row);
  console.log('RC1136_ROOM '+JSON.stringify({kind,round,load,decision,inputs,skill,outcome:result.shortScore?.outcome||result.results,heatFrames:view.frames.filter(x=>x.heat).length,ordinaryHits:events.filter(e=>e.kind==='hit').length}));
  if(index<2){await tap('#duelAlternate');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='lobby');const next=index===1;await p.locator('#fortressReturnTrial').setChecked(next);await wait(v=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.fortressReturnTrial===v,next);await tap('#dynamicOverlayBtn');await wait(r=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.round>r&&window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='playing',round);}
 }
 const checks=report.rounds.map(r=>{
 const t0=r.skill?.at??r.decision?.authorityAt??null,hit=t0===null?null:r.events.find(e=>e.kind==='hit'&&e.at>=t0&&(e.id===r.own||e.otherId===r.own)),guard=r.events.find(e=>e.fortressHit?.owner===r.own);
 const contact=hit?.contact,sign=hit?.id===r.own?-1:1,dir=hit?[sign*hit.dx,sign*hit.dz]:null,after=hit?.id===r.own?contact?.after:contact?.otherAfter,before=hit?.id===r.own?contact?.before:contact?.otherBefore;
 const retreat=after&&dir?after[0]*dir[0]+after[1]*dir[1]:null;
 const marks=r.view.frames.filter(f=>f.fortressHit),shield=r.view.frames.filter(f=>f.shield);
 return {kind:r.kind,round:r.round,load:r.load,decision:r.decision,inputs:r.inputs,skillAt:r.skill?.at??null,firstHit:hit||null,retreat,preRetreat:before&&dir?before[0]*dir[0]+before[1]*dir[1]:null,guard:guard||null,shieldFrames:shield.length,markFrames:marks.length,returnFrames:marks.filter(f=>f.fortressHit.returnTarget).length,returnValid:marks.filter(f=>f.fortressHit.returnTarget).every(f=>guard?.fortressHit?.returnPush?.target===f.fortressHit.returnTarget&&f.fortressHit.age<.20),returnReceipt:guard?.fortressHit?.returnPush||null,guardCount:r.events.filter(e=>e.fortressHit?.owner===r.own).length,guardDelay:guard&&r.skill?guard.at-r.skill.at:null,firstArmed:shield[0]?.time??null,lastArmed:shield.at(-1)?.time??null,breakWithoutLatch:marks.every(f=>!f.shield),lastTickArmed:r.ticks.at(-1)?.fighters.find(f=>f.id===r.own)?.fortressArmed,markValid:marks.every(f=>guard&&f.fortressHit.seq===guard.seq&&f.fortressHit.owner===r.own&&f.fortressHit.age<.36),textOff:r.view.frames.every(f=>!f.text),outcome:r.result.shortScore?.outcome};
 });
 report.checks=checks;console.log('RC1136_NORMAL '+JSON.stringify({checks,errors:report.errors,defaultOff:report.defaultOff}));
 assert(report.rounds.length===3&&report.errors.length===0&&report.defaultOff&&report.trialDefaultOff&&checks.every(x=>x.textOff&&x.markValid&&x.inputs.filter(i=>i.burst).length<=(x.kind==='no-J'?0:1)&&!x.inputs.some(i=>i.counter||i.charge)));
 assert(!checks[0].guard&&!checks[0].markFrames&&!checks[0].shieldFrames);
 assert(checks.every(x=>x.guardCount<=1&&x.breakWithoutLatch));assert(checks.every(x=>x.returnValid));assert(checks.slice(0,2).every(x=>!x.returnReceipt&&!x.returnFrames));if(checks[2].returnReceipt)assert(checks[2].returnFrames>0&&checks[2].markFrames>0);
 console.log('RC1136_NORMAL_COMPLETE');
 const v=p.video();await ctx.close();ctx=null;if(v)await v.saveAs(out+'/uncut.webm');
}finally{await fs.writeFile(out+'/results.json',JSON.stringify(report,null,2));await ctx?.close();await browser?.close();server.kill();}
