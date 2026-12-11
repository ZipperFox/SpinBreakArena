import {chromium} from 'playwright';
import fs from 'node:fs/promises';import path from 'node:path';import {spawn} from 'node:child_process';import assert from 'node:assert/strict';
const out=path.resolve('captures-nextgen/rc1102-crossing-floor'),url='http://127.0.0.1:31992',sleep=ms=>new Promise(r=>setTimeout(r,ms));await fs.mkdir(out,{recursive:true});
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31992',HOST:'127.0.0.1'},stdio:'inherit'});const results=[];let browser;
try{
 let ready=false;for(let i=0;i<150;i++){try{if((await(await fetch(url+'/health')).json()).version==='11.0-rc1.102'){ready=true;break;}}catch{}await sleep(150);}assert(ready);
 for(const renderer of ['2d','3d']){
  try{
   browser=await chromium.launch({headless:true,args:renderer==='2d'?['--disable-webgl']:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
   const p=await browser.newPage({viewport:{width:1280,height:800}});await p.addInitScript(()=>{localStorage.setItem('spinbreak-graphics-quality','low');localStorage.setItem('spinbreak-portrait-hint-v2','1');});
   await p.goto(url);await p.waitForFunction(()=>window.SPINBREAK_BOOT?.state.catalog==='ready'&&!document.getElementById('btnCreate').disabled);
   await p.locator('#overlayPlay').click();await p.waitForFunction(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.code);
   await p.selectOption('#botCount','1');await p.selectOption('#arenaSelect','colosseum');await p.selectOption('#cameraMode','arena');
   await p.locator('#duelExchange').setChecked(false);await p.locator('#launchObserve').setChecked(false);
   if(renderer==='3d')await p.waitForFunction(()=>window.SPIN3D_READY&&window.SPINBREAK_RENDER_DIAGNOSTICS?.crossingFloor,{},{timeout:20000});
   else await p.waitForFunction(()=>window.SPINBREAK_SPIN_DIAGNOSTICS?.renderer==='2d');
   await p.evaluate(()=>{const l=window.SPINBREAK_COLOSSEUM_LAYOUT;const draw=l.drawCrossing2D.bind(l);window.__crossingDraws=0;l.drawCrossing2D=(ctx)=>{window.__crossingDraws++;return draw(ctx);};});
   const off=await p.evaluate(()=>({visible:window.SPINBREAK_COLOSSEUM_LAYOUT.crossingVisible(window.SPINBREAK_3D_BRIDGE.getMeta().room),diag:window.SPINBREAK_RENDER_DIAGNOSTICS?.crossingFloor,draws:window.__crossingDraws}));
   await p.locator('#shortScoreMode').check();await p.waitForFunction(()=>window.SPINBREAK_COLOSSEUM_LAYOUT.crossingVisible(window.SPINBREAK_3D_BRIDGE.getMeta().room));
   if(renderer==='3d')await p.waitForFunction(()=>window.SPINBREAK_RENDER_DIAGNOSTICS?.crossingFloor?.visible);
   else await p.waitForFunction(()=>window.__crossingDraws>0);
   await sleep(500);
   const on=await p.evaluate(()=>({visible:window.SPINBREAK_COLOSSEUM_LAYOUT.crossingVisible(window.SPINBREAK_3D_BRIDGE.getMeta().room),diag:window.SPINBREAK_RENDER_DIAGNOSTICS?.crossingFloor,draws:window.__crossingDraws}));
   await p.locator('#stageFrame').screenshot({path:path.join(out,'floor-'+renderer+'-on.png')});
   await p.locator('#shortScoreMode').uncheck();await p.waitForFunction(()=>!window.SPINBREAK_COLOSSEUM_LAYOUT.crossingVisible(window.SPINBREAK_3D_BRIDGE.getMeta().room));if(renderer==='3d')await p.waitForFunction(()=>!window.SPINBREAK_RENDER_DIAGNOSTICS?.crossingFloor?.visible);
   const n=await p.evaluate(()=>window.__crossingDraws);await sleep(400);const after=await p.evaluate(()=>({visible:window.SPINBREAK_COLOSSEUM_LAYOUT.crossingVisible(window.SPINBREAK_3D_BRIDGE.getMeta().room),diag:window.SPINBREAK_RENDER_DIAGNOSTICS?.crossingFloor,draws:window.__crossingDraws}));
   await p.locator('#stageFrame').screenshot({path:path.join(out,'floor-'+renderer+'-off.png')});
   const pass=!off.visible&&on.visible&&!after.visible&&(renderer==='3d'?!off.diag?.visible&&on.diag?.visible&&on.diag.marks===4&&!after.diag?.visible:off.draws===0&&on.draws>0&&after.draws===n);
   results.push({renderer,pass,off,on,after});
  }catch(e){results.push({renderer,pass:false,error:String(e)});}finally{await browser?.close();browser=null;}
 }
 const pass=results.length===2&&results.every(r=>r.pass);console.log('RC1102_VISUAL '+JSON.stringify({pass,results}));if(!pass)process.exitCode=1;
}finally{await fs.writeFile(path.join(out,'visual.json'),JSON.stringify(results,null,2));await browser?.close();server.kill();}
