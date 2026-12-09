import {chromium} from 'playwright';
import fs from 'node:fs/promises';import {spawn} from 'node:child_process';import assert from 'node:assert/strict';
const out='captures-nextgen/rc1146',url='http://127.0.0.1:31996',sleep=ms=>new Promise(r=>setTimeout(r,ms));await fs.mkdir(out,{recursive:true});
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31996',HOST:'127.0.0.1'},stdio:'inherit'});
let browser;const report={rule:'One normal private short room: A Behemoth, B same Behemoth, B Phoenix via existing swap, then same-build restart. No seeds or reroll. Automated ordinary input, not a human preference test.',cases:[]};
async function run(spec){
 const tag=spec.tag,ctx=await browser.newContext({viewport:{width:spec.w,height:spec.h},hasTouch:spec.touch,isMobile:spec.touch,deviceScaleFactor:1,recordVideo:{dir:out,size:{width:spec.w,height:spec.h}}});
 const row={...spec,rounds:[],errors:[],clicks:[]};report.cases.push(row);
 try{
  await ctx.addInitScript(()=>{
   localStorage.setItem('spinbreak-portrait-hint-v2','1');
   window.__scrollCalls=[];window.__layoutTrace=[];
   const snapshot=(reason,extra={})=>{const root=document.scrollingElement,layout=document.querySelector('.layout'),stage=document.getElementById('stageFrame'),r=stage?.getBoundingClientRect();window.__layoutTrace.push({reason,at:performance.now(),scrollY,rootMax:root?Math.max(0,root.scrollHeight-root.clientHeight):null,rootHeight:root?.scrollHeight,layoutScroll:layout?.scrollTop,layoutPosition:layout?getComputedStyle(layout).position:null,bodyClass:document.body?.className,active:document.activeElement?.id||document.activeElement?.tagName,stage:r?{top:r.top,bottom:r.bottom}:null,...extra});};
   window.__layoutSnapshot=snapshot;
   for(const key of ['scrollTo','scrollBy','scroll']){const f=window[key];if(typeof f==='function')window[key]=function(...a){window.__scrollCalls.push({key,at:performance.now(),args:a});return f.apply(this,a);};}
   for(const key of ['scrollIntoView','scrollTo','scrollBy','scroll']){const f=Element.prototype[key];if(typeof f==='function')Element.prototype[key]=function(...a){window.__scrollCalls.push({key,id:this.id,at:performance.now(),args:a});return f.apply(this,a);};}
   const f=HTMLElement.prototype.focus;HTMLElement.prototype.focus=function(...a){snapshot('focus-call',{id:this.id,options:a[0]||null});return f.apply(this,a);};
   window.addEventListener('scroll',e=>snapshot('scroll-event',{target:e.target===document?'document':e.target?.id||e.target?.className}),true);
   document.addEventListener('DOMContentLoaded',()=>{new MutationObserver(()=>snapshot('body-class')).observe(document.body,{attributes:true,attributeFilter:['class']});snapshot('loaded');});
  });
  const p=await ctx.newPage(),wire=[],sent=[];
  p.on('pageerror',e=>{if(!/WebGL|Error creating WebGL context/i.test(e.message))row.errors.push(e.message);});
  p.on('websocket',ws=>{ws.on('framesent',f=>{try{sent.push(JSON.parse(String(f.payload)));}catch{}});ws.on('framereceived',f=>{try{wire.push(JSON.parse(String(f.payload)));}catch{}});});
  const wait=(f,a,t=30000)=>p.waitForFunction(f,a,{timeout:t,polling:50}),tap=id=>p.locator(id).click({timeout:20000}),read=()=>p.evaluate(()=>window.SPINBREAK_3D_BRIDGE.getMeta());
  await p.goto(url);await wait(()=>window.SPINBREAK_BOOT?.state.catalog==='ready'&&!document.getElementById('btnCreate').disabled);
  await wait(()=>window.SPIN3D_READY===true&&window.SPINBREAK_CADENCE_CONTROL?.config?.quality!==undefined,null,90000);
  await tap('#overlayPlay');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.code);
  await p.selectOption('#botCount','1');await p.selectOption('#chaosSelect','off');await p.selectOption('#arenaSelect','colosseum');await p.selectOption('#cameraMode','arena');
  await p.locator('.settings-fold summary').click();
  assert(await p.locator('#graphicsQuality').isVisible());
  await p.locator('#graphicsQuality').selectOption({label:'流暢'});
  await wait(()=>document.getElementById('graphicsQuality').value==='low'&&window.SPINBREAK_CADENCE_CONTROL?.config?.quality==='low'&&window.SPINBREAK_CADENCE_CONTROL?.config?.tier==='low'&&localStorage.getItem('spinbreak-graphics-quality')==='low');
  row.qualitySetup=await p.evaluate(()=>({value:document.getElementById('graphicsQuality').value,label:document.getElementById('graphicsQuality').selectedOptions[0].textContent,stored:localStorage.getItem('spinbreak-graphics-quality'),applied:window.SPINBREAK_CADENCE_CONTROL.config.quality,tier:window.SPINBREAK_CADENCE_CONTROL.config.tier,ready:window.SPIN3D_READY}));
  console.log('RC1146_QUALITY '+JSON.stringify({tag,...row.qualitySetup}));
  await p.locator('#combatText').uncheck();await p.locator('.settings-fold summary').click();
  await p.locator('.workshop-fold summary').click();await p.selectOption('#bladeSelect','behemoth');await p.selectOption('#ratchetSelect','wide7');await p.selectOption('#bitSelect','taper');await p.selectOption('#coreSelect','alloy');await p.locator('.workshop-fold summary').click();
  await p.locator('#duelExchange').setChecked(false);await p.locator('#launchObserve').setChecked(false);await p.locator('#shortScoreMode').check();await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.shortMode);assert.equal(await p.locator('#shortOpponent').inputValue(),'pursuit');
  await p.evaluate(()=>{
   const a=window.__syncAudit={frames:[],events:[],audio:[]};
   const c=window.SPINBREAK_CUES,draw=c.draw.bind(c);
   c.draw=(s,project,w,h)=>{const ret=draw(s,project,w,h),d=window.SPINBREAK_SPIN_DIAGNOSTICS,latest=window.SPINBREAK_3D_BRIDGE.getMeta().latest;
    if(['playing','results'].includes(s.room?.status)&&s.room.shortMode&&d?.renderer==='2d'&&latest?.round===s.room.round&&s.latest)a.frames.push({round:s.room.round,paint:d.time,visual:s.latest.time,latest:latest.time,wall:performance.now(),gateScore:d.gateScore||null,actors:s.latest.fighters.map(f=>({id:f.id,x:f.x,y:f.y,alive:f.alive,top:f.top,paint:f.build?.paint,mode:f.sentinelAI?.mode})),hint:document.getElementById('eventToast').classList.contains('show')?document.getElementById('eventToast').textContent:null,outcome:s.room.shortScore?.outcome,combatText:s.combatText});
    return ret;};
   window.addEventListener('spinbreak-impact',e=>{const m=e.detail;a.events.push({round:m.round,seq:m.seq,kind:m.kind,at:m.at});});
   const audio=window.SPINBREAK_FORGE_AUDIO,play=audio.play.bind(audio);audio.play=(kind,d)=>{const ret=play(kind,d);if(d?.seq)a.audio.push({round:d.round,seq:d.seq,kind,played:ret});return ret;};
  });
  await p.locator('.settings-fold summary').click();await tap('#btnSound');await wait(()=>window.SPINBREAK_FORGE_AUDIO?.diagnostics.context==='running');await p.locator('.settings-fold summary').click();
  await p.evaluate(()=>window.__layoutSnapshot('before-start-click'));await tap('#dynamicOverlayBtn');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='playing');
  const meta=await read(),code=meta.room.code,own=meta.ownId;row.code=code;let firstLoad=null;
  const inspect=()=>p.evaluate(()=>{
   const rect=e=>{const r=e.getBoundingClientRect();return {left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height};};
   const ids=['centerOverlay','dynamicOverlayBtn','shortSwapBtn','stageFrame','shortScoreBoard'];
   const boxes=Object.fromEntries(ids.map(id=>[id,rect(document.getElementById(id))]));
   const resultRows=[...document.querySelectorAll('#centerOverlay .result-row')].map(e=>({text:e.innerText,rect:rect(e)}));
   const hit=id=>{const b=document.getElementById(id),r=rect(b);return [ [.5,.5],[.15,.2],[.85,.8] ].every(([x,y])=>b.contains(document.elementFromPoint(r.left+r.width*x,r.top+r.height*y)));};
   const el=document.getElementById('centerOverlay'),a=document.getElementById('dynamicOverlayBtn'),b=document.getElementById('shortSwapBtn');
   return {viewport:[innerWidth,innerHeight],visualViewport:[visualViewport.width,visualViewport.height],scrollY,layoutScroll:document.querySelector('.layout').scrollTop,scrollCalls:[...window.__scrollCalls],focus:document.activeElement?.id,focused:document.body.classList.contains('short-result-focus'),touch:document.body.classList.contains('touch-device'),boxes,resultRows,labels:[a.innerText,b.innerText],hit:[hit('dynamicOverlayBtn'),hit('shortSwapBtn')],disabled:[a.disabled,b.disabled],renderer:window.SPINBREAK_SPIN_DIAGNOSTICS?.renderer,text:document.getElementById('combatText').checked,quality:document.getElementById('graphicsQuality').value,qualityApplied:window.SPINBREAK_CADENCE_CONTROL?.config?.quality,tier:window.SPINBREAK_CADENCE_CONTROL?.config?.tier,qualityStored:localStorage.getItem('spinbreak-graphics-quality'),camera:document.getElementById('cameraMode').value,buttonCount:el.querySelectorAll('button').length};
  });
  function verify(view,w,h){
   assert.deepEqual(view.viewport,[w,h]);assert(view.focused&&view.touch===spec.touch);assert(view.renderer==='2d'&&!view.text&&view.quality==='low'&&view.qualityApplied==='low'&&view.tier==='low'&&view.qualityStored==='low'&&view.camera==='arena');assert(view.buttonCount===2);assert.deepEqual(view.hit,[true,true]);assert.deepEqual(view.disabled,[false,false]);
   const inside=r=>r.left>=-1&&r.top>=-1&&r.right<=w+1&&r.bottom<=h+1&&r.width>0&&r.height>0;
   const overlap=(a,b)=>!(a.right<=b.left+.5||b.right<=a.left+.5||a.bottom<=b.top+.5||b.bottom<=a.top+.5);
   for(const id of ['centerOverlay','dynamicOverlayBtn','shortSwapBtn','stageFrame'])assert(inside(view.boxes[id]),tag+' outside first viewport '+id+' '+JSON.stringify(view.boxes[id]));
   assert(view.resultRows.length===2&&view.resultRows.every(x=>inside(x.rect)));
   const a=view.boxes.dynamicOverlayBtn,b=view.boxes.shortSwapBtn,stage=view.boxes.stageFrame;
   assert(a.width>=100&&b.width>=100&&a.height>=44&&b.height>=44&&!overlap(a,b));assert(!overlap(view.boxes.centerOverlay,stage));assert(stage.width>=180&&stage.height>=160);
   assert(view.layoutScroll===0,'no result scroll');
  }
  for(let index=0;index<3;index++){
   const m=await read(),round=m.room.round;assert.equal(m.room.code,code);
   await wait(r=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.round===r&&window.SPINBREAK_SPIN_DIAGNOSTICS?.renderer==='2d',round);
   const first=wire.find(x=>x.t==='tick'&&x.round===round),load=first.fighters.map(f=>({id:f.id,top:f.top,build:f.build,launch:f.launch}));if(!firstLoad)firstLoad=load;assert.equal(load[0].top,index<2?'behemoth':'phoenix');assert.equal(m.room.shortOpponent,index===0?'pursuit':'sentinel');assert.deepEqual(load[0].build,firstLoad[0].build);assert.deepEqual(load[0].launch,firstLoad[0].launch);if(index===1){assert.notEqual(load[1].top,firstLoad[1].top);row.sentinelLoad=load[1];}if(index===2)assert.deepEqual(load[1],row.sentinelLoad);assert.equal(first.time,0);assert(Object.values(first.shortScore.points).every(x=>x===0));assert.equal(first.fighters[0].cool,0);assert(!first.fighters[0].fortressArmed&&!first.fighters[0].fortressUsed);
   const entry=await p.evaluate(()=>{window.__layoutSnapshot('playing-entry');return {scrollY,rootMax:Math.max(0,document.scrollingElement.scrollHeight-document.scrollingElement.clientHeight),layoutScroll:document.querySelector('.layout').scrollTop,calls:window.__scrollCalls.length,traceIndex:window.__layoutTrace.length};});
   // Same opening guard input for A/B, then let the opponent act naturally.
   if(index<2){await sleep(450);await p.keyboard.press('j');}
   else{
    // A broad ordinary approach from the normal spawn, not an aim solver.
    // No force/position injection or outcome-dependent input.
    await p.keyboard.down('w');await p.keyboard.down('d');await sleep(850);
    await p.keyboard.up('w');await p.keyboard.up('d');await p.keyboard.press('j');
   }
   await wait(r=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='results'&&window.SPINBREAK_3D_BRIDGE.getMeta().room?.round===r&&document.getElementById('centerOverlay').classList.contains('short-rematch')&&!document.getElementById('centerOverlay').classList.contains('hidden'),round,45000);
   // Do not touch a locator, scroll, focus or resize until after measuring.
   const view=await inspect();const result=wire.find(x=>x.t==='result'&&x.round===round);
   const transitionTrace=await p.evaluate(i=>{window.__layoutSnapshot('result-measured');return window.__layoutTrace.slice(Math.max(0,i-3));},entry.traceIndex);
   row.rounds.push({round,opponent:m.room.shortOpponent,load,outcome:result.shortScore.outcome,entry,view,transitionTrace});
   console.log('RC1146_SCROLL '+JSON.stringify({tag,round,trace:transitionTrace}));
   console.log('RC1146_VIEW '+JSON.stringify({tag,round,entry,view,outcome:result.shortScore.outcome}));
   verify(view,spec.w,spec.h);assert.equal(view.scrollCalls.length,entry.calls,'no programmatic scroll between battle and result');
   await p.screenshot({path:out+'/'+tag+'-r'+round+'.png'});
   if(index===0){
    await tap('#btnAgain');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='lobby');
    await p.selectOption('#shortOpponent','sentinel');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.shortOpponent==='sentinel');
    await tap('#dynamicOverlayBtn');await wait(r=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.round===r+1&&window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='playing',round);
    row.clicks.push({id:'opponent-lobby',from:round,to:round+1,code});
   }else{
    const id=index===1?'shortSwapBtn':'dynamicOverlayBtn',b=view.boxes[id],x=b.left+b.width/2,y=b.top+b.height/2;
    await p.mouse.click(x,y);
    await wait(r=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='playing'&&window.SPINBREAK_3D_BRIDGE.getMeta().room?.round===r+1,round);
    row.clicks.push({id,x,y,from:round,to:round+1,code});
   }
   const next=await read();assert.equal(next.room.code,code);assert.equal(next.room.shortOpponent,'sentinel');assert.equal(next.room.players.find(f=>f.id===own).top,index===0?'behemoth':'phoenix');

  }
  row.layoutTrace=await p.evaluate(()=>window.__layoutTrace);
  row.audit=await p.evaluate(()=>window.__syncAudit);row.wire=wire;row.sent=sent;
  assert.equal(sent.filter(x=>x.t==='short_again').length,2);assert.equal(sent.filter(x=>x.t==='again').length,1);assert.equal(sent.filter(x=>x.t==='create').length,1);assert.deepEqual(wire.filter(x=>x.t==='event'&&x.kind==='start').map(x=>x.round),[1,2,3,4]);assert.equal(row.errors.length,0);
  const checks=row.rounds.map(r=>{
   const ticks=wire.filter(t=>t.t==='tick'&&t.round===r.round),ev=wire.filter(t=>t.t==='event'&&t.round===r.round),frames=row.audit.frames.filter(f=>f.round===r.round),first=ticks[0],bot=first.fighters.find(f=>f.bot);
   const samples=ticks.map(t=>{const a=t.fighters.find(f=>f.bot),b=t.fighters.find(f=>!f.bot);return {at:t.time,x:a.x,y:a.y,rad:Math.hypot(a.x,a.y)/40,gap:Math.hypot(a.x-b.x,a.y-b.y)/40,alive:a.alive&&b.alive,policy:a.sentinelAI};});
   const firstHit=ev.find(e=>e.kind==='hit'&&[e.id,e.otherId].includes(bot.id));
   const before=samples.filter(t=>t.at<Math.min(3,firstHit?.at??3)&&t.alive);
   const earlyTravel=before.slice(1).reduce((n,x,i)=>n+Math.hypot(x.x-before[i].x,x.y-before[i].y)/40,0),firstGap=before[0]?.gap,minGap=before.length?Math.min(...before.map(x=>x.gap)):null;
   const policy=samples.filter(t=>t.policy).at(-1)?.policy,near=policy?.encounters||[],patrol=samples.filter(t=>t.policy?.mode==='patrol'&&t.alive),centred=patrol.filter(t=>t.rad<3.1).length/Math.max(1,patrol.length);
   const hits=ev.filter(e=>e.kind==='hit'&&[e.id,e.otherId].includes(bot.id)),hint=frames.find(f=>f.hint?.includes(r.opponent==='pursuit'?'烈焰機神':'堡壘機神'))?.hint;
   const summary={round:r.round,opponent:r.opponent,top:r.load[0].top,bot:bot.top,paint:bot.build?.paint,firstGap,minGap,earlyTravel,firstHit:firstHit?{at:firstHit.at,seq:firstHit.seq}:null,near,centred,patrolCount:patrol.length,policy,hitCount:hits.length,hint,renderFrames:frames.length,skill:ev.find(e=>e.kind==='skill'&&e.id===own)||null,fortress:ev.find(e=>e.fortressHit?.owner===own)?.fortressHit||null};
   assert(frames.every(f=>!f.combatText));assert(hint);if(r.opponent==='sentinel'){assert(policy&&policy.patrolSteps>0&&policy.driveDistance>1&&near.every(e=>e.distance<=1.85&&Math.hypot(...e.own)<2.6));assert(!ev.some(e=>e.id===bot.id&&['charge','skill','counter_ready'].includes(e.kind)));}else assert(!policy);
   return summary;
  });
  row.checks=checks;console.log('RC1146_NORMAL '+JSON.stringify(checks));const [a,b,c]=checks;
  // Distinct behavior evidence, not score or win-rate. A approaches by
  // itself; B moves around centre, commits only when near. At least one
  // actual B close encounter and actual contact in these predeclared rounds.
  const pass=a.firstGap-a.minGap>.7&&a.earlyTravel>.7&&b.earlyTravel>.5&&b.centred>.65&&c.centred>.65&&b.patrolCount>3&&c.patrolCount>3&&[b,c].some(x=>x.near.length>0&&x.hitCount>0);
  const v=p.video();await ctx.close();if(v)await v.saveAs(out+'/'+tag+'-uncut.webm');
  assert(pass,'pursuit vs central patrol and nearby real encounter must be distinct');row.pass=true;console.log('RC1146_CASE_PASS '+JSON.stringify({tag,code,clicks:row.clicks,third:row.third,errors:row.errors}));
 }catch(e){row.failure=String(e.stack||e);console.error('RC1146_CASE_FAIL '+tag+' '+row.failure);await ctx.close().catch(()=>{});}
}
try{
 let healthy=false;for(let i=0;i<120;i++){try{healthy=(await(await fetch(url+'/health')).json()).version==='11.0-rc1.138';if(healthy)break;}catch{}await sleep(100);}assert(healthy);
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 // Sequential contexts avoid CPU contention between real-time rounds.
 await run({tag:'desktop',w:1348,h:936,touch:false});
 assert(report.cases.length===1&&report.cases.every(x=>x.pass),'all requested first-screen cases must pass');
 console.log('RC1146_VIEWPORT_PASS');
}finally{await fs.writeFile(out+'/results.json',JSON.stringify(report,null,2));await browser?.close();server.kill();}
