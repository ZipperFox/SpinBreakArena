import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
const out=path.resolve('captures-nextgen/pillar-damping'),url='http://127.0.0.1:31882',sleep=ms=>new Promise(r=>setTimeout(r,ms));await fs.mkdir(out,{recursive:true});
const server=spawn(process.execPath,['--require',path.resolve('labs/forge-zero/scripts/rc182-replay-preload.cjs'),'server.js'],{env:{...process.env,PORT:'31882',HOST:'127.0.0.1',RC182_OUT:out},stdio:'inherit'});
let browser,ctx;const report={historical:{room:'R5B9P',firstHit:1.3333,amount:149,contact:[10.291771590709686,-27.33550250530243],prePosition:[-.1760251373052597,.3364662230014801,-2.279871940612793],preVelocity:[-2.0345537662506104,-.47270843386650085,-8.105467796325684],preAngular:[-14.387995719909668,72.9360580444336,-13.090173721313477],postVelocity:[3.031902551651001,1.1985502243041992,14.377754211425781],postAngular:[-3.4971916675567627,-43.075157165527344,-12.081879615783691],impulse:11.955684661865234,gate:2.1667},directControl:{verified:false,reason:'Archived MM55J and PSX44 records do not retain complete manifold/RNG provenance for a no-pillar direct knockout; no synthetic eligibility or new seed search.'},errors:[]};
try{
 let healthy=false;for(let i=0;i<150;i++){try{if((await(await fetch(url+'/health')).json()).version==='11.0-rc1.82'){healthy=true;break;}}catch{}await sleep(150);}assert(healthy);
 browser=await chromium.launch({headless:true,args:['--disable-webgl']});ctx=await browser.newContext({viewport:{width:1280,height:800},recordVideo:{dir:out,size:{width:1280,height:800}}});
 await ctx.addInitScript(()=>{localStorage.setItem('spinbreak-graphics-quality','low');localStorage.setItem('spinbreak-portrait-hint-v2','1');});
 const p=await ctx.newPage(),events=[],ticks=[],sent=[];
 p.on('pageerror',e=>{if(!/WebGL|Error creating WebGL context/i.test(e.message))report.errors.push(String(e));});
 p.on('websocket',ws=>{ws.on('framesent',f=>{try{sent.push(JSON.parse(String(f.payload)));}catch{}});ws.on('framereceived',f=>{try{const m=JSON.parse(String(f.payload));if(m.t==='event')events.push(m);if(m.t==='tick')ticks.push(m);}catch{}});});
 const read=()=>p.evaluate(()=>window.SPINBREAK_3D_BRIDGE.getMeta()),wait=(f,a,t=20000)=>p.waitForFunction(f,a,{timeout:t,polling:25}),tap=id=>p.locator(id).click({timeout:10000});
 await p.goto(url);await wait(()=>window.SPINBREAK_BOOT?.state.catalog==='ready'&&!document.getElementById('btnCreate').disabled);
 await tap('#overlayPlay');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.code);
 await p.selectOption('#botCount','1');await p.selectOption('#chaosSelect','off');await p.selectOption('#arenaSelect','colosseum');await p.selectOption('#cameraMode','arena');
 await p.locator('.settings-fold summary').click();await p.locator('#combatText').uncheck();await p.locator('.settings-fold summary').click();
 await p.locator('.workshop-fold summary').click();await p.selectOption('#bladeSelect','phoenix');await p.selectOption('#ratchetSelect','wide7');await p.selectOption('#bitSelect','taper');await p.selectOption('#coreSelect','alloy');await p.locator('.workshop-fold summary').click();
 await p.locator('#duelExchange').setChecked(false);await p.locator('#launchObserve').setChecked(false);await tap('#duelRouteDock button[data-route="central"]');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.players[0]?.launch?.angle===35);
 await tap('#dynamicOverlayBtn');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='playing');
 const meta=await read();report.room={code:meta.room.code,host:meta.ownId,round:meta.room.round,combatText:meta.combatText};
 // A single normal-speed live session; no input, no replay retry.
 for(let i=0;i<200;i++){const m=await read();if(m.latest?.time>=2.5||m.room?.status==='results')break;await sleep(20);}
 await p.screenshot({path:path.join(out,'after-pillar.png')});
 report.events=events;report.ticks=ticks;report.sent=sent.filter(x=>['input','start','recover'].includes(x.t));
 const raw=await fs.readFile(path.join(out,'trace.ndjson'),'utf8'),records=raw.trim().split('\n').map(JSON.parse);report.records=records;
 const setup=records.find(x=>x.kind==='setup'),ownId=setup.host;
 const pre=records.find(x=>x.kind==='stage'&&x.step===133&&x.stage==='pre-solver'),post=records.find(x=>x.kind==='stage'&&x.step===133&&x.stage==='post-solver'),actor=x=>x?.actors?.find(a=>a.id===ownId);
 const A=actor(pre),B=actor(post),P=report.historical;
 const pair=post?.pairs?.find(x=>x.a==='P1:blade-1'&&x.b==='north-pillar'),impulse=pair?.manifolds?.flatMap(m=>m.contacts).reduce((s,c)=>s+c.impulse,0);
 const first=events.find(x=>x.kind==='hit'&&[x.id,x.otherId].includes(ownId));
 const dist=(a,b)=>a&&b?Math.hypot(...a.map((x,i)=>x-b[i])):Infinity;
 const states=ticks.filter(x=>x.time>=1.5&&x.time<=2.5).map(x=>({t:x.time,p:x.fighters.find(f=>f.id===ownId)})).filter(x=>x.p);
 const maxHeight=states.length?Math.max(...states.map(x=>x.p.h/40)):null;
 const southGate=records.find(x=>x.kind==='gate'&&x.side==='south'&&x.confirmed&&x.roomAge<=2.5)||null;
 const ko=events.find(x=>x.kind==='ko'&&x.id===ownId)||null;
 const materials=records.filter(x=>x.kind==='pillar-material'||x.kind==='rotor-material');
 const materialOK=materials.filter(x=>x.kind==='pillar-material').length===2&&materials.filter(x=>x.kind==='pillar-material').every(x=>Math.abs(x.restitution-.1)<1e-6&&Math.abs(x.friction-.27)<1e-6&&x.rule===x.min)&&materials.filter(x=>x.kind==='rotor-material').length===2&&materials.filter(x=>x.kind==='rotor-material').every(x=>x.rule===x.average&&Math.abs(x.blade-.95)<1e-6);
 const preMatch=!!A&&dist(A.position,P.prePosition)<.0001&&dist(A.velocity,P.preVelocity)<.0001&&dist(A.angular,P.preAngular)<.0001;
 const firstMatch=!!first&&Math.abs(first.at-P.firstHit)<.0001&&first.amount===P.amount&&dist([first.x,first.y],P.contact)<.001;
 const localPass=materialOK&&preMatch&&firstMatch&&!!B&&Number.isFinite(impulse)&&impulse<P.impulse&&B.velocity[2]>0&&B.velocity[2]<=Math.abs(A.velocity[2])&&maxHeight!==null&&maxHeight<1.0&&!southGate&&!ko&&report.errors.length===0&&report.sent.filter(x=>x.t==='input'||x.t==='recover').length===0;
 report.comparison={materialOK,materials,preMatch,firstMatch,first,pre:A,post:B,impulse,baselineImpulse:P.impulse,maxHeight,southGate,ko,localPass,deployGate:false};
 console.log('RC182_COMPARE '+JSON.stringify(report.comparison));console.log('RC182_GATE '+JSON.stringify({pass:false,localPass,reason:report.directControl.reason}));
 // Do not label an incomplete direct-KO regression a passed release gate.
 assert(localPass,'R5B9P damped-pillar local acceptance failed');
}finally{await fs.writeFile(path.join(out,'results.json'),JSON.stringify(report,null,2));await ctx?.close();await browser?.close();server.kill();}
