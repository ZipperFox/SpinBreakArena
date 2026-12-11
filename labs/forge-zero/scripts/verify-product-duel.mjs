import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
const out=path.resolve('captures-nextgen/product-duel'),url='http://127.0.0.1:31875',sleep=ms=>new Promise(r=>setTimeout(r,ms));await fs.mkdir(out,{recursive:true});
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31875',HOST:'127.0.0.1'},stdio:'inherit'});let browser,ctx;const report={rounds:[],errors:[],layouts:[]};
try{
 let healthy=false;for(let i=0;i<150;i++){try{if((await(await fetch(url+'/health')).json()).version==='11.0-rc1.75'){healthy=true;break;}}catch{}await sleep(150);}assert(healthy);
 browser=await chromium.launch({headless:true,args:['--disable-webgl']});ctx=await browser.newContext({viewport:{width:1280,height:800},recordVideo:{dir:out,size:{width:1280,height:800}}});await ctx.addInitScript(()=>{localStorage.setItem('spinbreak-graphics-quality','low');localStorage.setItem('spinbreak-portrait-hint-v2','1');});
 const p=await ctx.newPage(),events=[],results=[],sent=[],ticks=[];
 p.on('pageerror',e=>{if(!/WebGL|Error creating WebGL context/i.test(e.message))report.errors.push(String(e));});
 p.on('websocket',ws=>{ws.on('framesent',f=>{try{sent.push(JSON.parse(String(f.payload)));}catch{}});ws.on('framereceived',f=>{try{const m=JSON.parse(String(f.payload));if(m.t==='event')events.push(m);if(m.t==='result')results.push(m);if(m.t==='tick')ticks.push(m);}catch{}});});
 const read=()=>p.evaluate(()=>window.SPINBREAK_3D_BRIDGE.getMeta()),wait=(f,a,t=35000)=>p.waitForFunction(f,a,{timeout:t,polling:25}),tap=id=>p.locator(id).click({timeout:10000});
 const layout=async(name)=>{const l=await p.evaluate(()=>{const b=s=>{const e=document.querySelector(s),r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,visible:!!(r.width&&r.height&&getComputedStyle(e).display!=='none')};};return {viewport:[innerWidth,innerHeight],touch:document.body.classList.contains('touch-device'),stage:b('#stageFrame'),hud:b('#fightHud'),controls:b('#touchController'),right:b('.right-col'),match:b('#centerOverlay'),renderer:window.SPIN3D_READY?'3d':'2d'};});report.layouts.push({name,...l});console.log('RC175_LAYOUT '+JSON.stringify({name,...l}));const s=l.stage;assert(s.visible&&s.x>=-2&&s.y>=-2&&s.x+s.w<=l.viewport[0]+2&&s.y+s.h<=l.viewport[1]+2,'arena clipped');assert(l.hud.y+l.hud.h<=s.y+2,'HUD covers arena');if(l.touch){assert(l.controls.visible&&l.controls.y>=s.y+s.h-2&&l.controls.y+l.controls.h<=l.viewport[1]+2,'touch controls cover/leave arena');}else assert(!l.right.visible,'workshop still visible in battle');await p.screenshot({path:path.join(out,name+'.png')});};
 await p.goto(url);await wait(()=>window.SPINBREAK_BOOT?.state.catalog==='ready'&&!document.getElementById('btnCreate').disabled);
 await tap('#overlayPlay');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.code);
 await p.selectOption('#botCount','1');await p.selectOption('#chaosSelect','off');await p.selectOption('#arenaSelect','colosseum');await p.selectOption('#cameraMode','arena');
 await p.locator('.settings-fold summary').click();await p.locator('#combatText').check();await p.locator('.settings-fold summary').click();
 await p.locator('.workshop-fold summary').click();await p.selectOption('#bladeSelect','phoenix');await p.selectOption('#ratchetSelect','wide7');await p.selectOption('#bitSelect','taper');await p.selectOption('#coreSelect','alloy');await p.locator('.workshop-fold summary').click();
 await p.locator('#duelExchange').setChecked(true);
 await tap('#duelRouteDock button[data-route="central"]');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.players[0]?.launch?.angle===35);
 await p.screenshot({path:path.join(out,'central-lobby.png'),fullPage:true});
 const first=await read(),code=first.room.code,host=first.ownId,build=first.build;let rival=null;
 await tap('#dynamicOverlayBtn');
 for(const mode of ['central','side']){
  const angle=mode==='central'?35:-30;
  await wait(a=>{const s=window.SPINBREAK_3D_BRIDGE.getMeta();return s.room?.status==='playing'&&s.latest?.fighters?.length===2&&s.room.players[0].launch.angle===a;},angle);
  const s=await read(),round=s.room.round,q=s.latest.fighters.find(f=>f.id==='bot0'),load={top:q.top,build:q.build,launch:q.launch};assert.equal(s.room.code,code);assert.equal(s.ownId,host);assert.deepEqual(s.build,build);assert.equal(s.room.chaos,false);assert.equal(s.room.duelExchange,true);if(rival)assert.deepEqual(load,rival);else rival=load;
  await layout(mode+'-battle-'+(mode==='central'?'desktop':'portrait'));
  const captured=new Set();let landscape=false;
  for(let i=0;i<4200&&!results.some(e=>e.round===round);i++){
   const evs=events.filter(e=>e.round===round&&[e.id,e.otherId].includes(host));
   for(const [kind,ev] of [['contact',evs.find(e=>e.kind==='hit')],['heavy',evs.find(e=>e.kind==='hit'&&e.impactTier==='heavy')],['return',evs.find(e=>e.kind==='rail_exit'&&e.railExit)],['exit',evs.find(e=>e.kind==='ko')]]){
    if(ev&&!captured.has(kind)){captured.add(kind);await p.screenshot({path:path.join(out,mode+'-'+kind+'.png')});}
   }
   if(mode==='side'&&!landscape&&evs.some(e=>e.kind==='hit'||e.kind==='rail_exit')){landscape=true;await p.setViewportSize({width:844,height:390});await sleep(150);if((await read()).room.status==='playing')await layout('side-battle-landscape');}
   await sleep(35);
  }
  const result=results.find(e=>e.round===round);assert.equal(result?.results?.length,2);
  await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='results'&&!document.getElementById('dynamicOverlayBtn')?.disabled,undefined,15000);
  await p.locator('#dynamicOverlayBtn').waitFor({state:'visible',timeout:12000});await p.locator('#dynamicOverlayBtn').scrollIntoViewIfNeeded();
  const all=events.filter(e=>e.round===round),frames=ticks.filter(e=>e.round===round),pathSamples=frames.filter(e=>e.time<=5).filter((_,i)=>i%3===0).map(e=>({t:e.time,actors:e.fighters.map(f=>({id:f.id,x:f.x,y:f.y,rail:f.rail,alive:f.alive}))}));
  const row={mode,round,code,host,rival,launch:s.room.players[0].launch,firstContact:all.find(e=>e.kind==='hit'&&[e.id,e.otherId].includes(host)),firstRail:all.find(e=>e.kind==='rail_exit'&&e.id===host&&e.railExit),exit:all.find(e=>e.kind==='ko'),heavy:all.find(e=>e.kind==='hit'&&e.impactTier==='heavy'),path:pathSamples,result:result.results,recap:await p.locator('.duel-recap').innerText().catch(()=>''),primary:await p.locator('#dynamicOverlayBtn').innerText()};report.rounds.push(row);console.log('RC175_ROUND '+JSON.stringify(row));
  await p.screenshot({path:path.join(out,mode+'-result.png')});
  if(mode==='central'){assert(row.primary.includes('側槽')&&row.primary.includes('換線再戰'),'alternate route is not primary');await p.setViewportSize({width:390,height:844});await p.locator('#dynamicOverlayBtn').scrollIntoViewIfNeeded();await p.screenshot({path:path.join(out,'central-result-phone.png')});await tap('#dynamicOverlayBtn');}
 }
 assert.equal(report.errors.length,0);assert.equal(report.rounds.length,2);const [A,B]=report.rounds;assert.equal(B.round,A.round+1);assert.equal(sent.filter(e=>e.t==='create').length,1);assert(sent.some(e=>e.t==='again'&&e.immediate===true&&e.route==='side'));assert(A.firstContact,'central never contacted');assert(B.firstRail,'side never actually returned through guide lane');assert(A.path.length&&B.path.length,'no observed trajectory');assert(report.layouts.some(x=>x.name==='side-battle-portrait'));assert(report.layouts.some(x=>x.name==='side-battle-landscape'),'landscape not observed while playing');
 const a=A.path[0].actors.find(f=>f.id===host),b=B.path[0].actors.find(f=>f.id===host);assert(Math.hypot(a.x-b.x,a.y-b.y)>40,'starting lines did not differ');
 console.log('RC175_DONE '+JSON.stringify({code,centralContact:A.firstContact.at,sideReturn:B.firstRail.at,sideContact:B.firstContact?.at,results:report.rounds.map(r=>r.result.length),sameRival:true,renderer:'2d'}));
}finally{await fs.writeFile(path.join(out,'results.json'),JSON.stringify(report,null,2));await ctx?.close();await browser?.close();server.kill();}
