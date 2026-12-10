import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import vm from 'node:vm';
const require=createRequire(import.meta.url),GATE=require('../../../short-forge-gate.cjs'),PHYSICS=require('../../../physics3d.js'),SHORT=require('../../../short-score.cjs'),{TOPS,PARTS,validBuild,validLaunch,ko,finish,publicRoom}=require('../../../server.js');
const out='captures-nextgen/rc1177',url='http://127.0.0.1:31996',sleep=ms=>new Promise(r=>setTimeout(r,ms));
await fs.mkdir(out,{recursive:true});
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31996',HOST:'127.0.0.1'},stdio:'inherit'});
let browser,ctx;const report={rule:'Two ordinary four-way rounds; adjacent-frame static scene A/B, ordinary close encounter if observed, result and landscape layout; no synthetic event.',rounds:[]};
try{
 let healthy=false;for(let i=0;i<120;i++){try{healthy=(await(await fetch(url+'/health')).json()).version==='11.0-rc1.138';if(healthy)break;}catch{}await sleep(100);}assert(healthy);
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--disable-webgl']});
 ctx=await browser.newContext({viewport:{width:1348,height:936},recordVideo:{dir:out,size:{width:1348,height:936}}});
 const p=await ctx.newPage(),wire=[],sent=[],errors=[];p.on('pageerror',e=>errors.push(e.message));
 p.on('websocket',ws=>{ws.on('framereceived',f=>{try{wire.push(JSON.parse(String(f.payload)));}catch{}});ws.on('framesent',f=>{try{sent.push(JSON.parse(String(f.payload)));}catch{}});});
 const wait=(f,a,t=30000)=>p.waitForFunction(f,a,{timeout:t,polling:50}),tap=id=>p.locator(id).click({timeout:20000}),read=()=>p.evaluate(()=>window.SPINBREAK_3D_BRIDGE.getMeta());
 await p.goto(url);await wait(()=>window.SPINBREAK_BOOT?.state.catalog==='ready'&&!document.getElementById('btnCreate').disabled);
 await wait(()=>!window.SPIN3D_READY&&window.SPINBREAK_BOOT?.state.renderer==='failed',null,90000);
 await tap('#overlayPlay');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.code);
 await p.selectOption('#botCount','3');await p.selectOption('#chaosSelect','off');await p.selectOption('#arenaSelect','colosseum');
 await p.locator('.settings-fold summary').click();await p.locator('#graphicsQuality').selectOption({label:'流暢'});await p.locator('#combatText').uncheck();await p.locator('.settings-fold summary').click();
 await p.locator('.workshop-fold summary').click();await p.selectOption('#bladeSelect','phoenix');await p.selectOption('#ratchetSelect','wide7');await p.selectOption('#bitSelect','taper');await p.selectOption('#coreSelect','alloy');await p.locator('.workshop-fold summary').click();
 const initial=await read(),code=initial.room.code,own=initial.ownId;assert.equal(initial.room.bots,3);assert(!initial.room.shortMode);assert.equal(initial.room.chaos,false);assert(!await p.locator('#quadTrial').isChecked());assert(!await p.locator('#castSteelTrial').isChecked());await p.selectOption('#cameraMode','arena');
 await p.evaluate(()=>{const e=document.getElementById('castSteelTrial'),out=window.__steel={pairs:{},perf:{},paint:[],request:null};let last=null;
 const set=b=>{if(e.checked!==b){e.checked=b;e.dispatchEvent(new Event('change'));}};
 window.__steelSet=set;
 function sample(wall){const d=window.SPINBREAK_SPIN_DIAGNOSTICS,m=window.SPINBREAK_3D_BRIDGE.getMeta(),kind=d?.castSteel?'new':'original',active=m.room?.status==='playing';
  if(d?.renderer==='2d'&&d.round===m.room?.round){const key=d.round+':'+kind,stats=out.perf[key]??=[];if(active&&last?.key===key&&wall-last.wall<1000&&!out.request)stats.push({interval:wall-last.wall,arenaMs:d.arenaMs,builds:d.castFrame?.builds??null});last={key,wall};
   if(out.request&&d.castSteel===out.request.mode&&d.round===out.request.round){const req=out.request,a=document.getElementById('stage'),b=document.getElementById('combatCues'),c=document.createElement('canvas');c.width=a.width;c.height=a.height;const g=c.getContext('2d');g.drawImage(a,0,0);g.drawImage(b,0,0,c.width,c.height);out.pairs[req.key]={time:d.time,wall,world:d.world,cache:d.castFrame,actors:d.actors,mode:kind,image:c.toDataURL('image/png')};out.request=null;}
  }requestAnimationFrame(sample);
 }requestAnimationFrame(sample);});
 const set=mode=>p.evaluate(b=>window.__steelSet(b),mode);
 const capture=async(key,round,mode)=>{await p.evaluate(({key,round,mode})=>{window.__steel.request={key,round,mode};window.__steelSet(mode);},{key,round,mode});await wait(k=>!!window.__steel.pairs[k],key,10000);};
 const pair=async(key,round,preferred)=>{await capture(key+'-'+(preferred?'new':'original'),round,preferred);await capture(key+'-'+(!preferred?'new':'original'),round,!preferred);await set(preferred);};
 for(const mode of ['original','new']){
  const preferred=mode==='new';await set(preferred);await tap('#dynamicOverlayBtn');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='playing');const start=await read(),round=start.room.round;assert.equal(start.room.code,code);
  await wait(r=>{const d=window.SPINBREAK_SPIN_DIAGNOSTICS;return d?.renderer==='2d'&&d.round===r&&d.actors?.length===4&&d.time>=.25;},round);
  await pair(mode+'-opening',round,preferred);
  let encounter=null,mobile=null,press=null;
  for(let i=0;i<1300;i++){const m=await read(),a=m.latest?.fighters?.find(f=>f.id===own),others=m.latest?.fighters?.filter(f=>f.id!==own&&f.alive)||[];if(m.room.status!=='playing')break;
   if(a?.alive&&!press&&a.chargeAvailable&&!a.rail&&!a.actionBlocked){const distance=Math.min(...others.map(b=>Math.hypot(b.x-a.x,b.y-a.y)/40));if(distance>=1.4&&distance<=3.6){press={time:m.latest.time,distance};await p.keyboard.press('Space');}}
   const live=m.latest?.fighters?.filter(f=>f.alive)||[],d=live.length===4?Math.min(...live.flatMap((a,i)=>live.slice(i+1).map(b=>Math.hypot(a.x-b.x,a.y-b.y)/40))):Infinity;
   if(!encounter&&d<=2.5){encounter={time:m.latest.time,nearest:d};await pair(mode+'-encounter',round,preferred);}
   if(preferred&&!mobile&&m.latest?.time>=4&&m.room.status==='playing'){await set(true);await p.setViewportSize({width:844,height:390});await sleep(350);
    mobile=await p.evaluate(()=>{const d=window.SPINBREAK_SPIN_DIAGNOSTICS,c=document.getElementById('stage'),r=c.getBoundingClientRect(),controller=document.getElementById('touchController').getBoundingClientRect(),w=d.world.width,h=d.world.height;const button=id=>{const e=document.getElementById(id),b=e.getBoundingClientRect(),x=b.x+b.width/2,y=b.y+b.height/2,hit=document.elementFromPoint(x,y);return {id,rect:{x:b.x,y:b.y,width:b.width,height:b.height},within:b.width>=44&&b.height>=44&&b.x>=0&&b.y>=0&&b.right<=innerWidth+.5&&b.bottom<=innerHeight+.5,uncovered:!!hit&&e.contains(hit),disabled:e.disabled};};return {viewport:[innerWidth,innerHeight],touch:document.body.classList.contains('touch-device'),world:d.world,cache:d.castFrame,stage:{x:r.x,y:r.y,width:r.width,height:r.height,bottom:r.bottom},controllerTop:controller.top,portsVisible:w/2>=287&&h/2>=266,buttons:['touchTarget','touchGuard','touchCounter','touchBurst'].map(button)};});
    console.log('RC1177_MOBILE '+JSON.stringify(mobile));await p.screenshot({path:out+'/mobile-landscape.png'});await p.setViewportSize({width:1348,height:936});await sleep(250);}
   await sleep(85);
  }
  await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='results',null,110000);await wait(()=>!document.getElementById('centerOverlay').classList.contains('hidden'),null,15000);
  await pair(mode+'-result',round,preferred);await p.screenshot({path:out+'/result-'+mode+'.png'});
  const end=await read(),ev=wire.filter(e=>e.t==='event'&&e.round===round),frames=wire.filter(e=>e.t==='tick'&&e.round===round),summary={mode,code,round,encounter,mobile,press,roster:frames[0]?.fighters.map(f=>({id:f.id,top:f.top,build:f.build})),hits:ev.filter(e=>e.kind==='hit').map(e=>({at:e.at,seq:e.seq,id:e.id,other:e.otherId,tier:e.impactTier})),exits:ev.filter(e=>e.kind==='ko'&&e.reason==='擊出場外').map(e=>({at:e.at,id:e.id,gate:e.gateConfirmed===true})),result:end.room.results};
  report.rounds.push({...summary,events:ev,frames});console.log('RC1177_ROUND '+JSON.stringify(summary));
  if(mode==='original'){await tap('#dynamicOverlayBtn');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='lobby');assert.equal((await read()).room.code,code);}
 }
 const cap=await p.evaluate(()=>window.__steel),pairs={};for(const [k,v] of Object.entries(cap.pairs)){const {image,...meta}=v;pairs[k]=meta;await fs.writeFile(out+'/'+k+'.png',Buffer.from(image.split(',')[1],'base64'));}
 const perf=Object.fromEntries(Object.entries(cap.perf).map(([k,rows])=>{const pct=(key,p)=>{const a=rows.map(x=>x[key]).filter(Number.isFinite).sort((a,b)=>a-b);return a[Math.min(a.length-1,Math.floor(a.length*p))]??null;};return [k,{frames:rows.length,medianMs:pct('interval',.5),p95Ms:pct('interval',.95),arenaMedianMs:pct('arenaMs',.5),arenaP95Ms:pct('arenaMs',.95),builds:[...new Set(rows.map(r=>r.builds).filter(x=>x!==null))]}];}));
 const paired=Object.keys(pairs).filter(k=>k.endsWith('-original')).map(k=>{const a=pairs[k],b=pairs[k.replace(/-original$/,'-new')];return {key:k,deltaMs:b?Math.abs(a.time-b.time)*1000:null,originalActors:a.actors.length,newActors:b?.actors.length,originalWorld:a.world,newWorld:b?.world,newCache:b?.cache};});
 const m=report.rounds[1].mobile;report.pairs=pairs;report.perf=perf;report.errors=errors;report.gate={twoRounds:report.rounds.length===2,openingPairs:paired.filter(x=>x.key.includes('-opening')).length===2,resultPairs:paired.filter(x=>x.key.includes('-result')).length===2,mobile:!!m&&m.portsVisible&&m.controllerTop>=m.stage.bottom-1&&m.buttons.every(b=>b.within&&b.uncovered)};console.log('RC1177_RESULT '+JSON.stringify({pairs:paired,perf,gate:report.gate}));assert.deepEqual(errors.filter(e=>!/WebGL|Error creating WebGL context/i.test(e)),[]);console.log('RC1177_CAPTURE visual and normal-speed review required; no claim of fun or automatic deployment');
}finally{await fs.writeFile(out+'/results.json',JSON.stringify(report,null,2));await ctx?.close();await browser?.close();server.kill();}
