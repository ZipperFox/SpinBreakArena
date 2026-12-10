import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import vm from 'node:vm';
const require=createRequire(import.meta.url),GATE=require('../../../short-forge-gate.cjs'),PHYSICS=require('../../../physics3d.js'),SHORT=require('../../../short-score.cjs'),{TOPS,PARTS,validBuild,validLaunch,ko,finish,publicRoom}=require('../../../server.js');
const out='captures-nextgen/rc1168',url='http://127.0.0.1:31996',sleep=ms=>new Promise(r=>setTimeout(r,ms));
await fs.mkdir(out,{recursive:true});
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31996',HOST:'127.0.0.1'},stdio:'inherit'});
let browser,ctx;const report={rule:'One normal readable 2D round, real existing swap action, same-room next start, narrow viewport layout; no reroll.',rounds:[]};
try{
 let healthy=false;for(let i=0;i<120;i++){try{healthy=(await(await fetch(url+'/health')).json()).version==='11.0-rc1.138';if(healthy)break;}catch{}await sleep(100);}assert(healthy);
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 ctx=await browser.newContext({viewport:{width:1348,height:936},recordVideo:{dir:out,size:{width:1348,height:936}}});
 const p=await ctx.newPage(),wire=[],errors=[];p.on('pageerror',e=>errors.push(e.message));
 p.on('websocket',ws=>ws.on('framereceived',f=>{try{wire.push(JSON.parse(String(f.payload)));}catch{}}));
 const wait=(f,a,t=30000)=>p.waitForFunction(f,a,{timeout:t,polling:50}),tap=id=>p.locator(id).click({timeout:20000}),read=()=>p.evaluate(()=>window.SPINBREAK_3D_BRIDGE.getMeta());
 await p.goto(url);await wait(()=>window.SPINBREAK_BOOT?.state.catalog==='ready'&&!document.getElementById('btnCreate').disabled);
 await wait(()=>window.SPIN3D_READY===true&&window.SPINBREAK_CADENCE_CONTROL?.config?.quality!==undefined,null,90000);
 await tap('#overlayPlay');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.code);
 await p.selectOption('#botCount','1');await p.selectOption('#chaosSelect','off');await p.selectOption('#arenaSelect','colosseum');await p.selectOption('#cameraMode','arena');
 await p.locator('.settings-fold summary').click();await p.locator('#graphicsQuality').selectOption({label:'流暢'});await p.locator('#combatText').uncheck();await p.locator('.settings-fold summary').click();
 await p.locator('.workshop-fold summary').click();await p.selectOption('#bladeSelect','phoenix');await p.selectOption('#ratchetSelect','wide7');await p.selectOption('#bitSelect','taper');await p.selectOption('#coreSelect','alloy');await p.locator('.workshop-fold summary').click();
 await p.locator('#duelExchange').setChecked(false);await p.locator('#launchObserve').setChecked(false);await p.locator('#shortScoreMode').check();await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.shortMode);
 assert.equal(await p.locator('#shortOpponent').inputValue(),'pursuit');assert(!await p.locator('#centerTrial').isVisible());
 assert(!await p.locator('#forgeGateTrial').isChecked());
 assert(!await p.locator('#readableTrial').isChecked());assert(!await p.locator('#survivalTrial').isChecked());
 await p.locator('.settings-fold summary').click();await p.locator('#readableTrial').check();await p.locator('.settings-fold summary').click();
 const initial=await read(),code=initial.room.code,own=initial.ownId;
 await tap('#dynamicOverlayBtn');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='playing');const round=(await read()).room.round;
 await wait(r=>{const d=window.SPINBREAK_SPIN_DIAGNOSTICS;return d?.renderer==='2d'&&d.round===r&&d.readableTrial&&d.actors?.length===2&&d.time>=.3;},round);
 await p.screenshot({path:out+'/arena-new.png'});
 const first=wire.find(e=>e.t==='tick'&&e.round===round),before=first.fighters.find(f=>f.id===own);assert.equal(before.top,'phoenix');
 await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='results',null,30000);await wait(()=>document.getElementById('centerOverlay').classList.contains('short-rematch')&&!document.getElementById('centerOverlay').classList.contains('hidden'),null,12000);
 const result=(await read()).room;
 const inspect=()=>p.evaluate(()=>{const a=document.getElementById('dynamicOverlayBtn'),b=document.getElementById('shortSwapBtn'),s=document.getElementById('stageFrame');function info(e){const r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2,hit=document.elementFromPoint(x,y);return {text:e.textContent,enabled:!e.disabled,rect:{x:r.x,y:r.y,width:r.width,height:r.height,right:r.right,bottom:r.bottom},within:r.width>0&&r.height>0&&r.x>=0&&r.y>=0&&r.right<=innerWidth+.5&&r.bottom<=innerHeight+.5,hit:!!hit&&e.contains(hit)};}return {viewport:[innerWidth,innerHeight],primary:info(a),swap:info(b),stageHeight:s.getBoundingClientRect().height,readable:document.body.classList.contains('readable-trial')};});
 const layouts=[];for(const [width,height] of [[1348,936],[390,844],[844,390]]){await p.setViewportSize({width,height});await sleep(180);const row=await inspect();layouts.push(row);console.log('RC1168_LAYOUT '+JSON.stringify(row));await p.screenshot({path:out+'/result-'+width+'x'+height+'.png'});assert(row.readable&&row.primary.enabled&&row.primary.within&&row.primary.hit&&row.swap.enabled&&row.swap.within&&row.swap.hit&&row.stageHeight>0);}
 // Compare the original controls at the same result, restore readable mode,
 // and use the actual existing button, not a direct socket or garage action.
 await p.setViewportSize({width:1348,height:936});await sleep(150);
 await p.locator('.settings-fold summary').click();await p.locator('#readableTrial').uncheck();await p.locator('.settings-fold summary').click();await sleep(100);const original=await inspect();assert(!original.readable&&original.primary.enabled&&original.swap.enabled);await p.screenshot({path:out+'/result-original.png'});
 await p.locator('.settings-fold summary').click();await p.locator('#readableTrial').check();await p.locator('.settings-fold summary').click();await sleep(100);
 await tap('#shortSwapBtn');await wait(r=>{const m=window.SPINBREAK_3D_BRIDGE.getMeta();return m.room?.status==='playing'&&m.room.round===r+1&&m.room.players.find(p=>p.id===m.ownId)?.top==='behemoth';},round);
 await wait(r=>{const m=window.SPINBREAK_3D_BRIDGE.getMeta(),d=window.SPINBREAK_SPIN_DIAGNOSTICS;return m.latest?.round===r&&m.latest.fighters.find(f=>f.id===m.ownId)?.top==='behemoth'&&d?.renderer==='2d'&&d.round===r&&d.readableTrial&&d.actors?.length===2&&d.time>=.3;},round+1);
 const end=await read(),after=end.latest.fighters.find(f=>f.id===own),actor=await p.evaluate(id=>window.SPINBREAK_SPIN_DIAGNOSTICS.actors.find(a=>a.id===id),own);
 assert.equal(end.room.code,code);assert.equal(after.top,'behemoth');assert.equal(end.room.players.find(p=>p.id===own).top,'behemoth');assert(actor);assert.deepEqual(after.build,before.build);assert.deepEqual(end.latest.fighters.find(f=>f.bot).build,first.fighters.find(f=>f.bot).build);assert.equal(end.latest.fighters.find(f=>f.bot).top,first.fighters.find(f=>f.bot).top);
 await p.screenshot({path:out+'/swap-next-round.png'});
 const summary={code,round,nextRound:end.room.round,before:{top:before.top,build:before.build},after:{top:after.top,build:after.build},actor,original,layouts,outcome:result.shortScore.outcome,points:result.shortScore.points,retainedOpponent:end.latest.fighters.find(f=>f.bot).top};report.rounds.push(summary);report.errors=errors;console.log('RC1168_RESULT '+JSON.stringify(summary));assert.deepEqual(errors.filter(e=>!/WebGL|Error creating WebGL context/i.test(e)),[]);
}finally{await fs.writeFile(out+'/results.json',JSON.stringify(report,null,2));await ctx?.close();await browser?.close();server.kill();}
