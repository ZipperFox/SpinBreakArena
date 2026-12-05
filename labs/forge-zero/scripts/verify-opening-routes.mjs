import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
const mode=process.env.QA_MODE||'desktop2d',mobile=mode==='phone2d',out=path.resolve('captures-nextgen/opening-routes',mode),url='http://127.0.0.1:31864',plans={central:{power:100,angle:35,lane:0},side:{power:100,angle:-30,lane:1}};
await fs.mkdir(out,{recursive:true});const report={mode,rounds:[],errors:[],version:'11.0-rc1.34'},sleep=ms=>new Promise(r=>setTimeout(r,ms));
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31864',HOST:'127.0.0.1'},stdio:'inherit'});let browser,ctx;
try{
 let healthy=false;for(let i=0;i<120;i++){try{if((await(await fetch(url+'/health')).json()).version===report.version){healthy=true;break;}}catch{}await sleep(150);}assert(healthy);
 browser=await chromium.launch({headless:true,args:['--disable-webgl']});ctx=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1280,height:800},deviceScaleFactor:1,isMobile:mobile,hasTouch:mobile,recordVideo:{dir:out}});
 await ctx.addInitScript(()=>localStorage.setItem('spinbreak-graphics-quality','low'));
 const p=await ctx.newPage(),events=[],ticks=[],sent=[],results=[],scrapes=[];
 p.on('pageerror',e=>{if(!/WebGL|Error creating WebGL context/i.test(e.message))report.errors.push(e.message);});
 p.on('websocket',ws=>{ws.on('framesent',f=>{try{sent.push(JSON.parse(String(f.payload)))}catch{}});ws.on('framereceived',f=>{try{const m=JSON.parse(String(f.payload));if(m.t==='event')events.push(m);if(m.t==='tick')ticks.push(m);if(m.t==='result')results.push(m);}catch{}});});
 const wait=(f,a,t=35000)=>p.waitForFunction(f,a,{timeout:t,polling:50}),read=()=>p.evaluate(()=>window.SPINBREAK_3D_BRIDGE.getMeta()),tap=id=>mobile?p.locator(id).tap():p.locator(id).click();
 await p.goto(url);await wait(()=>window.SPINBREAK_BOOT?.state.catalog==='ready'&&!document.getElementById('btnCreate').disabled);assert((await p.locator('.version').innerText()).includes('RC1.34'));
 await p.exposeFunction('qaScrape',e=>scrapes.push(e));await p.evaluate(()=>{const layer=window.SPINBREAK_CUES,old=layer.draw.bind(layer),seen=new Set();layer.draw=(s,...args)=>{old(s,...args);for(const e of layer.diagnostic()?.renderedEvents||[]){if(e.kind==='wall'&&!seen.has(e.seq)){seen.add(e.seq);window.qaScrape({round:s.room.round,...e});}}};});
 await tap('#btnCreate');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.code);
 await p.selectOption('#botCount','3');await p.selectOption('#chaosSelect','off');await p.selectOption('#arenaSelect','colosseum');
 await p.locator('.workshop-fold summary').click();await p.selectOption('#bladeSelect','phoenix');await p.selectOption('#ratchetSelect','wide7');await p.selectOption('#bitSelect','taper');await p.selectOption('#coreSelect','alloy');await p.locator('.workshop-fold summary').click();
 await p.locator('.settings-fold summary').click();await p.locator('#combatText').uncheck();await p.locator('.settings-fold summary').click();
 const initial=await read(),host=initial.ownId,code=initial.room.code,build=initial.build;
 for(const route of ['central','side','central','side']){
  assert(await p.locator('#launchRoute').isVisible());await p.selectOption('#launchRoute',route);
  await wait(({plan,host})=>{const m=window.SPINBREAK_3D_BRIDGE.getMeta(),l=m.room?.players.find(p=>p.id===host)?.launch;return m.room?.status==='lobby'&&m.room.bots===3&&m.room.chaos===false&&Object.keys(plan).every(k=>l?.[k]===plan[k]);},{plan:plans[route],host});
  await p.screenshot({path:path.join(out,'lobby-'+report.rounds.length+'-'+route+'.png')});
  await tap('#btnStart');await wait(()=>{const m=window.SPINBREAK_3D_BRIDGE.getMeta();return m.room?.status==='playing'&&m.latest?.fighters?.length===4;});if(mobile&&await p.locator('#continuePortrait').isVisible())await tap('#continuePortrait');
  const live=await read(),round=live.room.round;assert.equal(live.room.code,code);assert.equal(live.ownId,host);assert.deepEqual(live.build,build);
  const layout=await p.evaluate(()=>{const r=id=>document.getElementById(id).getBoundingClientRect(),a=r('stageFrame'),b=r('touchController');return {overlap:Math.max(0,Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top))*Math.max(0,Math.min(a.right,b.right)-Math.max(a.left,b.left)),stageHeight:a.height,routeVisible:!document.getElementById('launchRoutePanel').classList.contains('hidden')};});assert.equal(layout.routeVisible,false);if(mobile)assert.equal(layout.overlap,0);
  for(const t of [1,3,5]){await wait(t=>{const m=window.SPINBREAK_3D_BRIDGE.getMeta();return m.room?.status==='results'||m.latest?.time>=t;},t);await p.screenshot({path:path.join(out,round+'-'+route+'-'+t+'s.png')}).catch(e=>report.errors.push(String(e)));}
  const deadline=Date.now()+110000;while(Date.now()<deadline&&!results.some(e=>e.round===round))await sleep(250);
  const result=results.find(e=>e.round===round);assert.equal(result?.results?.length,4);assert.equal(result.practice,null);
  const snapshots=ticks.filter(t=>t.round===round),ev=events.filter(e=>e.round===round),trace=snapshots.filter(t=>t.time<=8).map(t=>{const p=t.fighters.find(p=>p.id===host);return {t:t.time,x:p.x,y:p.y,r:Math.hypot(p.x,p.y)/40,rail:p.rail,alive:p.alive};});
  const first=snapshots[0];assert.equal(first.fighters.length,4);assert.deepEqual(first.fighters.find(p=>p.id===host).launch,plans[route]);
  const entered=trace.find(p=>p.rail),returned=entered&&trace.find(p=>p.t>entered.t&&!p.rail);
  const firstContact=ev.find(e=>e.kind==='hit'&&(e.id===host||e.otherId===host))||null,firstWall=ev.find(e=>e.kind==='wall'&&e.id===host)||null;
  const marks=scrapes.filter(e=>e.round===round);for(const m of marks){const e=ev.find(x=>x.seq===m.seq);assert(e?.kind==='wall'&&e.id===host&&e.contact?.tangent>=1.15&&m.sparks===0);}
  const row={round,route,layout,initial:first.fighters.map(({id,top,build,launch,x,y,vx,vy})=>({id,top,build,launch,x,y,vx,vy})),firstContact,firstWall,entered:entered||null,returned:returned||null,firstCentral:trace.find(p=>p.r<1.5)||null,trace,marks,results:result.results.map(({id,reason})=>({id,reason}))};report.rounds.push(row);
  console.log('RC134_ROOM '+JSON.stringify({...row,trace:trace.filter((_,i)=>i%10===0)}));
  await fs.writeFile(path.join(out,'results.json'),JSON.stringify(report,null,2));
  await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='results'&&!document.getElementById('btnAgain').disabled);await tap('#btnAgain');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='lobby'&&!document.getElementById('btnStart').disabled);assert.equal((await read()).room.code,code);
 }
 assert(!sent.some(x=>x.t==='input'&&(x.charge||x.skill||x.counter)),'unexpected player action');assert.equal(report.errors.length,0);console.log('RC134_ROOM_DONE '+JSON.stringify({mode,rounds:report.rounds.map(r=>({round:r.round,route:r.route,contact:r.firstContact?.at??null,entry:r.entered?.t??null,return:r.returned?.t??null,center:r.firstCentral?.t??null,wall:r.firstWall?.at??null,scrapes:r.marks.length,overlap:r.layout.overlap})),sameRoom:true,noPlayerSkills:true}));
}finally{await fs.writeFile(path.join(out,'results.json'),JSON.stringify(report,null,2));await ctx?.close();await browser?.close();server.kill();}
