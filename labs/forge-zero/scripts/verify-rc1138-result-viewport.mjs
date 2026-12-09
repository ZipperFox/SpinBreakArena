import {chromium} from 'playwright';
import fs from 'node:fs/promises';import {spawn} from 'node:child_process';import assert from 'node:assert/strict';
const out='captures-nextgen/rc1138',url='http://127.0.0.1:31996',sleep=ms=>new Promise(r=>setTimeout(r,ms));await fs.mkdir(out,{recursive:true});
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31996',HOST:'127.0.0.1'},stdio:'inherit'});
let browser;const report={rule:'Four normal UI rooms at fixed desktop 1348x936 and 1280x800, touch-emulated 390x844 and 844x390. Real visible graphics selection, application choice and stored value must match low. Two completed rounds with coordinate swap/same, third initial state. Desktop third round settings-focus negative control. No result scroll, locator click, focus or resize before measurement. No win selection.',cases:[]};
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
  console.log('RC1138_QUALITY '+JSON.stringify({tag,...row.qualitySetup}));
  await p.locator('#combatText').uncheck();await p.locator('.settings-fold summary').click();
  await p.locator('.workshop-fold summary').click();await p.selectOption('#bladeSelect','behemoth');await p.selectOption('#ratchetSelect','wide7');await p.selectOption('#bitSelect','taper');await p.selectOption('#coreSelect','alloy');await p.locator('.workshop-fold summary').click();
  await p.locator('#duelExchange').setChecked(false);await p.locator('#launchObserve').setChecked(false);await p.locator('#shortScoreMode').check();await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.shortMode);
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
   const first=wire.find(x=>x.t==='tick'&&x.round===round),load=first.fighters.map(f=>({id:f.id,top:f.top,build:f.build,launch:f.launch}));if(!firstLoad)firstLoad=load;assert.equal(load[0].top,index===0?'behemoth':'phoenix');assert.deepEqual(load[0].build,firstLoad[0].build);assert.deepEqual(load[0].launch,firstLoad[0].launch);assert.deepEqual(load[1],firstLoad[1]);assert.equal(first.time,0);assert(Object.values(first.shortScore.points).every(x=>x===0));assert.equal(first.fighters[0].cool,0);assert(!first.fighters[0].fortressArmed&&!first.fighters[0].fortressUsed);
   const entry=await p.evaluate(()=>{window.__layoutSnapshot('playing-entry');return {scrollY,rootMax:Math.max(0,document.scrollingElement.scrollHeight-document.scrollingElement.clientHeight),layoutScroll:document.querySelector('.layout').scrollTop,calls:window.__scrollCalls.length,traceIndex:window.__layoutTrace.length};});
   if(index===2){
    row.third={round,load,code,firstTime:first.time};
    if(tag==='desktop'){
     // An actual visible settings control is used before natural settlement.
     // This case intentionally is NOT the stage-focused first-screen case.
     await p.locator('.settings-fold summary').click();
     await p.locator('#graphicsQuality').click();
     await p.keyboard.press('Escape');
     const before=await p.evaluate(()=>({focus:document.activeElement?.id,open:document.querySelector('.settings-fold').open,calls:window.__scrollCalls.length,traceIndex:window.__layoutTrace.length,scrollY}));
     assert(before.focus==='graphicsQuality'&&before.open,'settings focus control established');
     await wait(r=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='results'&&window.SPINBREAK_3D_BRIDGE.getMeta().room?.round===r&&document.getElementById('centerOverlay').classList.contains('short-rematch')&&!document.getElementById('centerOverlay').classList.contains('hidden'),round,45000);
     const after=await p.evaluate(()=>({focus:document.activeElement?.id,open:document.querySelector('.settings-fold').open,calls:window.__scrollCalls.length,scrollY,focused:document.body.classList.contains('short-result-focus')}));
     row.otherArea={before,after};
     console.log('RC1138_OTHER_AREA '+JSON.stringify(row.otherArea));
     assert(after.focus===before.focus&&after.open&&!after.focused&&after.calls===before.calls,'no focus or programmatic scroll theft');
     await p.screenshot({path:out+'/desktop-settings-result.png'});
    }
    break;
   }
   // Normal game progression. No forced outcome or exact J timing needed
   // for a result-layout task. One ordinary J from each opening.
   await sleep(650);await p.keyboard.press('j');
   await wait(r=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='results'&&window.SPINBREAK_3D_BRIDGE.getMeta().room?.round===r&&document.getElementById('centerOverlay').classList.contains('short-rematch')&&!document.getElementById('centerOverlay').classList.contains('hidden'),round,45000);
   // Do not touch a locator, scroll, focus or resize until after measuring.
   const view=await inspect();const result=wire.find(x=>x.t==='result'&&x.round===round);
   const transitionTrace=await p.evaluate(i=>{window.__layoutSnapshot('result-measured');return window.__layoutTrace.slice(Math.max(0,i-3));},entry.traceIndex);
   row.rounds.push({round,load,outcome:result.shortScore.outcome,entry,view,transitionTrace});
   console.log('RC1138_SCROLL '+JSON.stringify({tag,round,trace:transitionTrace}));
   console.log('RC1138_VIEW '+JSON.stringify({tag,round,entry,view,outcome:result.shortScore.outcome}));
   verify(view,spec.w,spec.h);assert.equal(view.scrollCalls.length,entry.calls,'no programmatic scroll between battle and result');
   await p.screenshot({path:out+'/'+tag+'-r'+round+'.png'});
   const beforeClick=await inspect();verify(beforeClick,spec.w,spec.h);
   const id=index===0?'shortSwapBtn':'dynamicOverlayBtn',b=beforeClick.boxes[id],x=b.left+b.width/2,y=b.top+b.height/2;
   if(spec.touch)await p.touchscreen.tap(x,y);else await p.mouse.click(x,y);
   await wait(r=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='playing'&&window.SPINBREAK_3D_BRIDGE.getMeta().room?.round===r+1,round);
   const next=await read();assert.equal(next.room.code,code);assert.equal(next.room.players.find(f=>f.id===own).top,'phoenix');
   row.clicks.push({id,x,y,from:round,to:next.room.round,code});
  }
  assert.equal(sent.filter(x=>x.t==='short_again').length,2);assert.equal(sent.filter(x=>x.t==='create').length,1);assert.deepEqual(wire.filter(x=>x.t==='event'&&x.kind==='start').map(x=>x.round),[1,2,3]);assert.equal(row.errors.length,0);
  row.layoutTrace=await p.evaluate(()=>window.__layoutTrace);const v=p.video();await ctx.close();if(v)await v.saveAs(out+'/'+tag+'-uncut.webm');
  row.pass=true;console.log('RC1138_CASE_PASS '+JSON.stringify({tag,code,clicks:row.clicks,third:row.third,errors:row.errors}));
 }catch(e){row.failure=String(e.stack||e);console.error('RC1138_CASE_FAIL '+tag+' '+row.failure);await ctx.close().catch(()=>{});}
}
try{
 let healthy=false;for(let i=0;i<120;i++){try{healthy=(await(await fetch(url+'/health')).json()).version==='11.0-rc1.138';if(healthy)break;}catch{}await sleep(100);}assert(healthy);
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 // Sequential contexts avoid CPU contention between real-time rounds.
 for(const spec of [{tag:'desktop',w:1348,h:936,touch:false},{tag:'desktop1280',w:1280,h:800,touch:false},{tag:'portrait',w:390,h:844,touch:true},{tag:'landscape',w:844,h:390,touch:true}])await run(spec);
 assert(report.cases.length===4&&report.cases.every(x=>x.pass),'all requested first-screen cases must pass');
 console.log('RC1138_VIEWPORT_PASS');
}finally{await fs.writeFile(out+'/results.json',JSON.stringify(report,null,2));await browser?.close();server.kill();}
