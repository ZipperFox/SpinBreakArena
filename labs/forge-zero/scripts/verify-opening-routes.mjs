import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
const mode=process.env.QA_MODE||'desktop2d',mobile=mode==='phone2d',out=path.resolve('captures-nextgen/opening-routes',mode),url='http://127.0.0.1:31864',plans={central:{power:100,angle:35,lane:0},side:{power:100,angle:-30,lane:1}};
await fs.mkdir(out,{recursive:true});const report={mode,rounds:[],errors:[],version:'11.0-rc1.62'},sleep=ms=>new Promise(r=>setTimeout(r,ms));
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31864',HOST:'127.0.0.1'},stdio:'inherit'});let browser,ctx;
try{
 let healthy=false;for(let i=0;i<120;i++){try{if((await(await fetch(url+'/health')).json()).version===report.version){healthy=true;break;}}catch{}await sleep(150);}assert(healthy);
 browser=await chromium.launch({headless:true,args:['--disable-webgl']});ctx=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1280,height:800},deviceScaleFactor:1,isMobile:mobile,hasTouch:mobile,recordVideo:{dir:out}});
 await ctx.addInitScript(()=>localStorage.setItem('spinbreak-graphics-quality','low'));
 const p=await ctx.newPage(),events=[],ticks=[],sent=[],results=[],scrapes=[],releases=[];
 p.on('pageerror',e=>{if(!/WebGL|Error creating WebGL context/i.test(e.message))report.errors.push(e.stack||e.message);});
 p.on('websocket',ws=>{ws.on('framesent',f=>{try{sent.push(JSON.parse(String(f.payload)))}catch{}});ws.on('framereceived',f=>{try{const m=JSON.parse(String(f.payload));if(m.t==='event')events.push(m);if(m.t==='tick')ticks.push(m);if(m.t==='result')results.push(m);}catch{}});});
 const wait=(f,a,t=35000)=>p.waitForFunction(f,a,{timeout:t,polling:50}),read=()=>p.evaluate(()=>window.SPINBREAK_3D_BRIDGE.getMeta()),tap=id=>mobile?p.locator(id).tap():p.locator(id).click();
 await p.goto(url);await wait(()=>window.SPINBREAK_BOOT?.state.catalog==='ready'&&!document.getElementById('btnCreate').disabled);assert((await p.locator('.version').innerText()).includes('RC1.62'));
 await p.exposeFunction('qaRelease',e=>releases.push(e));await p.exposeFunction('qaScrape',e=>scrapes.push(e));await p.evaluate(()=>{const layer=window.SPINBREAK_CUES,old=layer.draw.bind(layer),seen=new Set();layer.draw=(s,...args)=>{old(s,...args);for(const e of layer.diagnostic()?.renderedEvents||[]){if(!seen.has(e.seq)&&['wall','rail_exit'].includes(e.kind)){seen.add(e.seq);if(e.kind==='wall')window.qaScrape({round:s.room.round,...e});else{const stage=document.getElementById('stage'),overlay=document.getElementById('combatCues'),img=document.createElement('canvas');img.width=640;img.height=Math.round(640*stage.height/stage.width);const c=img.getContext('2d');c.drawImage(stage,0,0,img.width,img.height);c.drawImage(overlay,0,0,img.width,img.height);window.qaRelease({round:s.room.round,sim:s.latest.time,...e,photo:img.toDataURL('image/jpeg',.8)});}}}};});
 await tap('#btnCreate');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.code);
 await p.selectOption('#botCount','3');await p.selectOption('#chaosSelect','off');await p.selectOption('#arenaSelect','colosseum');
 await p.locator('.workshop-fold summary').click();await p.selectOption('#bladeSelect','phoenix');await p.selectOption('#ratchetSelect','wide7');await p.selectOption('#bitSelect','taper');await p.selectOption('#coreSelect','alloy');await p.locator('.workshop-fold summary').click();
 await p.locator('.settings-fold summary').click();await p.locator('#combatText').uncheck();await p.locator('.settings-fold summary').click();
 const initial=await read(),host=initial.ownId,code=initial.room.code,build=initial.build;
 for(const policy of (mobile?['crossing','ready']:['crossing','ready','crossing','ready'])){const route='side';
  assert(await p.locator('#launchRoute').isVisible());await p.selectOption('#launchRoute',route);
  await wait(({plan,host})=>{const m=window.SPINBREAK_3D_BRIDGE.getMeta(),l=m.room?.players.find(p=>p.id===host)?.launch;return m.room?.status==='lobby'&&m.room.bots===3&&m.room.chaos===false&&Object.keys(plan).every(k=>l?.[k]===plan[k]);},{plan:plans[route],host});
  await p.screenshot({path:path.join(out,'lobby-'+report.rounds.length+'-'+route+'.png')});
  await tap('#btnStart');await wait(()=>{const m=window.SPINBREAK_3D_BRIDGE.getMeta();return m.room?.status==='playing'&&m.latest?.fighters?.length===4;});if(mobile&&await p.locator('#continuePortrait').isVisible())await tap('#continuePortrait');
  const live=await read(),round=live.room.round;assert.equal(live.room.code,code);assert.equal(live.ownId,host);assert.deepEqual(live.build,build);
  const layout=await p.evaluate(()=>{const r=id=>document.getElementById(id).getBoundingClientRect(),a=r('stageFrame'),b=r('touchController');return {overlap:Math.max(0,Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top))*Math.max(0,Math.min(a.right,b.right)-Math.max(a.left,b.left)),stageHeight:a.height,routeVisible:!document.getElementById('launchRoutePanel').classList.contains('hidden')};});assert.equal(layout.routeVisible,false);if(mobile)assert.equal(layout.overlap,0);
  // Both policies use the same unassisted launch until a true return. Ready
  // fires at first available cooldown; crossing waits for a rival crossing
  // the observed current return tangent. Neither policy alters game code.
  const decisions=[],used=new Set(),deadline=Date.now()+110000;let lastAttempt=-Infinity,firstRelease=null,lastEmpty=null,selected=null;
  while(Date.now()<deadline&&!results.some(e=>e.round===round)){
   const m=await read(),s=m.latest,me=s?.fighters?.find(p=>p.id===host);
   if(!me?.alive||m.room?.status!=='playing'){await sleep(90);continue;}
   const exit=events.filter(e=>e.round===round&&e.kind==='rail_exit'&&e.id===host&&e.at<=s.time+.01).at(-1);
   if(exit&&!firstRelease)firstRelease=exit;
   if(!firstRelease||me.rail||me.actionBlocked||me.chargeCd>.08||me.spin<13||Date.now()-lastAttempt<500){await sleep(70);continue;}
   const n=Math.hypot(me.vx,me.vy),h=n>10?{x:me.vx/n,y:me.vy/n}:null;
   const foes=s.fighters.filter(q=>q.alive&&q.id!==host),candidates=h?foes.map(q=>{const dx=q.x-me.x,dy=q.y-me.y,along=dx*h.x+dy*h.y,lateral=-dx*h.y+dy*h.x,cross=-q.vx*h.y+q.vy*h.x,dt=Math.abs(cross)>30?-lateral/cross:Infinity;return {id:q.id,along,lateral,cross,dt,distance:Math.hypot(dx,dy)};}).filter(q=>q.along>15&&q.along<155&&Math.abs(q.cross)>30&&(Math.abs(q.lateral)<28||q.dt>=0&&q.dt<=.16&&Math.abs(q.lateral)<52)).sort((a,b)=>a.distance-b.distance):[];
   const fresh=exit&&s.time-exit.at<=1.15&&!used.has(exit.seq);
   if(policy==='crossing'&&fresh&&!candidates.length&&lastEmpty!==exit.seq){lastEmpty=exit.seq;decisions.push({kind:'hold-empty',at:s.time,release:exit.seq,heading:h,me:{x:me.x,y:me.y,vx:me.vx,vy:me.vy},foes:foes.map(({id,x,y,vx,vy})=>({id,x,y,vx,vy})),cooldown:me.chargeCd});await p.screenshot({path:path.join(out,round+'-empty.png')}).catch(()=>{});}
   const candidate=policy==='crossing'?(fresh?candidates[0]:null):foes.find(q=>q.id===m.targetId)||foes[0];
   if(candidate){
    if(m.targetId!==candidate.id){if(mobile)await tap('#touchTarget');else await p.keyboard.press('Tab');await sleep(65);continue;}
    const input={kind:'press',at:s.time,target:candidate.id,release:exit?.seq||null,route:policy,heading:h,crossing:candidates.find(q=>q.id===candidate.id)||null,actors:foes.map(({id,x,y,vx,vy})=>({id,x,y,vx,vy}))};if(mobile)await tap('#touchGuard');else await p.keyboard.press('Space');decisions.push(input);lastAttempt=Date.now();if(policy==='crossing'&&exit)used.add(exit.seq);
   }
   await sleep(75);
  }
  const result=results.find(e=>e.round===round);assert.equal(result?.results?.length,4);assert.equal(result.practice,null);
  const snapshots=ticks.filter(t=>t.round===round),ev=events.filter(e=>e.round===round),trace=snapshots.filter(t=>t.time<=8).map(t=>{const p=t.fighters.find(p=>p.id===host);return {t:t.time,x:p.x,y:p.y,r:Math.hypot(p.x,p.y)/40,rail:p.rail,alive:p.alive};});
  const first=snapshots[0];assert.equal(first.fighters.length,4);assert.deepEqual(first.fighters.find(p=>p.id===host).launch,plans[route]);
  const entered=trace.find(p=>p.rail),returned=entered&&trace.find(p=>p.t>entered.t&&!p.rail);
  const firstContact=ev.find(e=>e.kind==='hit'&&(e.id===host||e.otherId===host))||null,firstWall=ev.find(e=>e.kind==='wall'&&e.id===host)||null;
  const marks=scrapes.filter(e=>e.round===round);for(const m of marks){const e=ev.find(x=>x.seq===m.seq);assert(e?.kind==='wall'&&e.id===host&&e.contact?.tangent>=1.15&&m.sparks===0);}
  const releaseMarks=releases.filter(e=>e.round===round);for(const m of releaseMarks){const e=ev.find(x=>x.seq===m.seq),speed=Math.hypot(e?.vx,e?.vy);assert(e?.kind==='rail_exit'&&e.id===host&&e.railExit&&m.sparks===0&&Math.abs(m.heading.x-e.vx/speed)<1e-6&&Math.abs(m.heading.y-e.vy/speed)<1e-6);if(m.photo)await fs.writeFile(path.join(out,round+'-release-'+m.seq+'.jpg'),Buffer.from(m.photo.split(',')[1],'base64'));delete m.photo;}const ownCharges=ev.filter(e=>e.kind==='charge'&&e.id===host),actions=decisions.filter(d=>d.kind==='press').map(d=>{const a=ownCharges.find(e=>e.targetId===d.target&&e.at>=d.at-.04&&e.at-d.at<=.5);return {...d,accepted:a?.seq||null,atAccepted:a?.at||null,contacts:a?ev.filter(e=>e.kind==='hit'&&[e.id,e.otherId].includes(host)&&e.at>=a.at&&e.at-a.at<=.75).map(e=>({seq:e.seq,tier:e.impactTier,id:e.id===host?e.otherId:e.id})):[]};});const row={round,route,policy,decisions,actions,releaseEvents:ev.filter(e=>e.kind==='rail_exit'&&e.id===host),releaseMarks,audio:await p.evaluate(()=>window.SPINBREAK_FORGE_AUDIO?.diagnostics||null),layout,initial:first.fighters.map(({id,top,build,launch,x,y,vx,vy})=>({id,top,build,launch,x,y,vx,vy})),firstContact,firstWall,entered:entered||null,returned:returned||null,firstCentral:trace.find(p=>p.r<1.5)||null,trace,marks,results:result.results.map(({id,reason})=>({id,reason}))};report.rounds.push(row);
  console.log('RC135_ROOM '+JSON.stringify({...row,trace:trace.filter((_,i)=>i%10===0)}));
  await fs.writeFile(path.join(out,'results.json'),JSON.stringify(report,null,2));
  await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='results'&&!document.getElementById('btnAgain').disabled);await tap('#btnAgain');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='lobby'&&!document.getElementById('btnStart').disabled);assert.equal((await read()).room.code,code);
 }
 assert(!sent.some(x=>x.t==='input'&&(x.burst||x.counter)),'unexpected other player skill');assert.equal(report.errors.length,0);console.log('RC135_ROOM_DONE '+JSON.stringify({mode,rounds:report.rounds.map(r=>({round:r.round,policy:r.policy,entry:r.entered?.t??null,return:r.returned?.t??null,releases:r.releaseEvents.length,drawn:r.releaseMarks.length,audio:r.audio?.railReleasePlayed??null,holds:r.decisions.filter(x=>x.kind==='hold-empty').length,accepted:r.actions.filter(x=>x.accepted).length,contacts:r.actions.flatMap(x=>x.contacts),overlap:r.layout.overlap})),sameRoom:true}));
}finally{await fs.writeFile(path.join(out,'results.json'),JSON.stringify(report,null,2));await ctx?.close();await browser?.close();server.kill();}
