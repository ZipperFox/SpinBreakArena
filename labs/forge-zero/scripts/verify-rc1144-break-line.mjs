import {chromium} from 'playwright';
import fs from 'node:fs/promises';import {spawn} from 'node:child_process';import assert from 'node:assert/strict';
const out='captures-nextgen/rc1144',url='http://127.0.0.1:31996',sleep=ms=>new Promise(r=>setTimeout(r,ms));await fs.mkdir(out,{recursive:true});
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31996',HOST:'127.0.0.1'},stdio:'inherit'});
let browser;const report={rule:'One normal private short room, four predeclared Behemoth rounds A-right/B-right/A-left/B-left. Ordinary keyboard movement and one broad displayed-position J decision, no seed or reroll; B first tries J from stationary spawn. Automated technical evidence, not human play.',cases:[]};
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
  console.log('RC1144_QUALITY '+JSON.stringify({tag,...row.qualitySetup}));
  await p.locator('#combatText').uncheck();await p.locator('.settings-fold summary').click();
  await p.locator('.workshop-fold summary').click();await p.selectOption('#bladeSelect','behemoth');await p.selectOption('#ratchetSelect','wide7');await p.selectOption('#bitSelect','taper');await p.selectOption('#coreSelect','alloy');await p.locator('.workshop-fold summary').click();
  await p.locator('#duelExchange').setChecked(false);await p.locator('#launchObserve').setChecked(false);await p.locator('#shortScoreMode').check();await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.shortMode);assert(!await p.locator('#breakLineTrial').isChecked());
  await p.evaluate(()=>{
   const a=window.__syncAudit={frames:[],events:[],audio:[]};
   const c=window.SPINBREAK_CUES,draw=c.draw.bind(c);
   c.draw=(s,project,w,h)=>{const ret=draw(s,project,w,h),d=window.SPINBREAK_SPIN_DIAGNOSTICS,latest=window.SPINBREAK_3D_BRIDGE.getMeta().latest;
    if(['playing','results'].includes(s.room?.status)&&s.room.shortMode&&d?.renderer==='2d'&&latest?.round===s.room.round&&s.latest)a.frames.push({round:s.room.round,paint:d.time,visual:s.latest.time,latest:latest.time,wall:performance.now(),gateScore:d.gateScore||null,breakLine:d.breakLine||null,actors:s.latest.fighters.map(f=>({id:f.id,x:f.x,y:f.y,alive:f.alive,top:f.top})),outcome:s.room.shortScore?.outcome,combatText:s.combatText});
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
  for(let index=0;index<4;index++){
   const m=await read(),round=m.room.round;assert.equal(m.room.code,code);
   await wait(r=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.round===r&&window.SPINBREAK_SPIN_DIAGNOSTICS?.renderer==='2d',round);
   const first=wire.find(x=>x.t==='tick'&&x.round===round),load=first.fighters.map(f=>({id:f.id,top:f.top,build:f.build,launch:f.launch}));if(!firstLoad)firstLoad=load;assert.equal(load[0].top,'behemoth');assert.equal(m.room.breakLineTrial,index%2===1);assert.deepEqual(load[0].build,firstLoad[0].build);assert.deepEqual(load[0].launch,firstLoad[0].launch);assert.deepEqual(load[1],firstLoad[1]);assert.equal(first.time,0);assert(Object.values(first.shortScore.points).every(x=>x===0));assert.equal(first.fighters[0].cool,0);assert(!first.fighters[0].fortressArmed&&!first.fighters[0].fortressUsed);
   const entry=await p.evaluate(()=>{window.__layoutSnapshot('playing-entry');return {scrollY,rootMax:Math.max(0,document.scrollingElement.scrollHeight-document.scrollingElement.clientHeight),layoutScroll:document.querySelector('.layout').scrollTop,calls:window.__scrollCalls.length,traceIndex:window.__layoutTrace.length};});
   const mode=index%2?'B':'A',side=index<2?'d':'a';let decision=null,previous=null,rejectedPress=false,holding=false;
   if(mode==='B'){await p.keyboard.press('j');rejectedPress=true;}
   // Move in a broad outward direction using the real normal keyboard drive,
   // then release it. Decide J from displayed centres, never server velocity.
   await p.keyboard.down(side);holding=true;
   for(let k=0;k<160;k++){
    const f=await p.evaluate(()=>window.__syncAudit.frames.at(-1));if(f?.round===round&&f.status!=='results'&&f.actors[0].alive){
     const ownActor=f.actors.find(x=>x.id===own),r=Math.hypot(ownActor.x,ownActor.y)/40,dt=previous?f.paint-previous.paint:0;
     if(dt>.01){const old=previous.actors.find(x=>x.id===own),vx=(ownActor.x-old.x)/40/dt,vy=(ownActor.y-old.y)/40/dt,v=Math.hypot(vx,vy),rad=(vx*ownActor.x+vy*ownActor.y)/Math.max(1,Math.hypot(ownActor.x,ownActor.y));
      if(holding&&v>2.7&&rad>1.15&&r>1.55){await p.keyboard.up(side);holding=false;}
      if(!holding&&r>=1.6&&r<=4.15&&rad>1.05&&v>=2.3){decision={paint:f.paint,wall:f.wall,x:ownActor.x,y:ownActor.y,r,v,rad,side};await p.keyboard.press('j');break;}
     }
     if(!previous||f.paint>previous.paint)previous=f;
    }
    if(wire.some(x=>x.t==='result'&&x.round===round))break;
    await sleep(100);
   }
   if(holding)await p.keyboard.up(side);
   await wait(r=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='results'&&window.SPINBREAK_3D_BRIDGE.getMeta().room?.round===r&&document.getElementById('centerOverlay').classList.contains('short-rematch')&&!document.getElementById('centerOverlay').classList.contains('hidden'),round,45000);
   // Do not touch a locator, scroll, focus or resize until after measuring.
   const view=await inspect();const result=wire.find(x=>x.t==='result'&&x.round===round);
   const transitionTrace=await p.evaluate(i=>{window.__layoutSnapshot('result-measured');return window.__layoutTrace.slice(Math.max(0,i-3));},entry.traceIndex);
   row.rounds.push({round,mode,side,decision,rejectedPress,load,outcome:result.shortScore.outcome,entry,view,transitionTrace});
   console.log('RC1144_SCROLL '+JSON.stringify({tag,round,trace:transitionTrace}));
   console.log('RC1144_VIEW '+JSON.stringify({tag,round,entry,view,outcome:result.shortScore.outcome}));
   verify(view,spec.w,spec.h);assert.equal(view.scrollCalls.length,entry.calls,'no programmatic scroll between battle and result');
   await p.screenshot({path:out+'/'+tag+'-r'+round+'.png'});
   if(index===3)break;
   await tap('#btnAgain');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='lobby');
   await p.locator('#breakLineTrial').setChecked(index%2===0);await wait(v=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.breakLineTrial===v,index%2===0);
   await tap('#dynamicOverlayBtn');await wait(r=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='playing'&&window.SPINBREAK_3D_BRIDGE.getMeta().room?.round===r+1,round);
   const next=await read();assert.equal(next.room.code,code);assert.equal(next.room.players.find(f=>f.id===own).top,'behemoth');row.clicks.push({from:round,to:next.room.round,code});
  }
  row.layoutTrace=await p.evaluate(()=>window.__layoutTrace);
  row.audit=await p.evaluate(()=>window.__syncAudit);row.wire=wire;row.sent=sent;
  assert.equal(sent.filter(x=>x.t==='again').length,3);assert.equal(sent.filter(x=>x.t==='create').length,1);assert.deepEqual(wire.filter(x=>x.t==='event'&&x.kind==='start').map(x=>x.round),[1,2,3,4]);assert.equal(row.errors.length,0);
  const checks=row.rounds.map(r=>{
   const events=wire.filter(e=>e.t==='event'&&e.round===r.round),cast=events.find(e=>e.id===own&&e.breakLine),ticks=wire.filter(e=>e.t==='tick'&&e.round===r.round),frames=row.audit.frames.filter(f=>f.round===r.round),marks=frames.filter(f=>f.breakLine?.points>1),cut=ticks.flatMap(t=>t.fighters.filter(f=>f.id===own&&f.breakLine).map(f=>({at:t.time,x:f.x,y:f.y,...f.breakLine}))).at(-1)||null;
   const radial=cut?(()=>{const t=ticks.filter(t=>t.time>=cast.at&&t.time<=cast.at+.55),last=t.find(t=>t.fighters.some(f=>f.id===own&&f.breakLine?.turned>=.9));return last?last.fighters.find(f=>f.id===own):null;})():null;
   const result={round:r.round,mode:r.mode,side:r.side,decision:r.decision,cast:cast||null,cut,radial,marks:marks.length,frames:frames.length,guard:events.filter(e=>e.fortressHit&&e.fortressHit.owner===own).length,skills:events.filter(e=>e.kind==='skill'&&e.id===own).length,actualTrail:marks.every(f=>f.breakLine.path.every(a=>a[2]<=f.paint+.005))};
   if(r.mode==='A')assert(!cast&&!marks.length);
   if(cast){assert(cast.breakLine.radius>=1.5&&cast.breakLine.radius<=4.55&&cast.breakLine.out>=.8&&cut.maxSpeedGain<1e-5&&cut.turned<=125*Math.PI/180+1e-5);assert(result.skills===1&&result.actualTrail);}
   return result;
  });
  row.checks=checks;console.log('RC1144_NORMAL '+JSON.stringify(checks));
  const pass=checks.filter(c=>c.mode==='B').every(c=>c.cast&&c.cut?.turned>=1.0&&c.marks>=2&&c.decision&&c.skills===1)&&checks.filter(c=>c.mode==='A').every(c=>c.decision&&c.skills===1);
  const v=p.video();await ctx.close();if(v)await v.saveAs(out+'/'+tag+'-uncut.webm');
  assert(pass,'both distinct visible outward scenarios must turn and show actual path, both A controls required');row.pass=true;console.log('RC1144_CASE_PASS '+JSON.stringify({tag,code,clicks:row.clicks,third:row.third,errors:row.errors}));
 }catch(e){row.failure=String(e.stack||e);console.error('RC1144_CASE_FAIL '+tag+' '+row.failure);await ctx.close().catch(()=>{});}
}
try{
 let healthy=false;for(let i=0;i<120;i++){try{healthy=(await(await fetch(url+'/health')).json()).version==='11.0-rc1.138';if(healthy)break;}catch{}await sleep(100);}assert(healthy);
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 // Sequential contexts avoid CPU contention between real-time rounds.
 await run({tag:'desktop',w:1348,h:936,touch:false});
 assert(report.cases.length===1&&report.cases.every(x=>x.pass),'all requested first-screen cases must pass');
 console.log('RC1144_VIEWPORT_PASS');
}finally{await fs.writeFile(out+'/results.json',JSON.stringify(report,null,2));await browser?.close();server.kill();}
