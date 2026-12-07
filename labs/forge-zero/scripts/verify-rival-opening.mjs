import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
const out=path.resolve('captures-nextgen/rival-opening'),url='http://127.0.0.1:31877',sleep=ms=>new Promise(r=>setTimeout(r,ms));await fs.mkdir(out,{recursive:true});
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31877',HOST:'127.0.0.1'},stdio:'inherit'});let browser,ctx;const report={rounds:[],errors:[]};
const len=Math.hypot;
function observation(prev,now,host){
 const dt=now.t-prev.t,a=now.a,b=now.b;if(!(dt>.012&&dt<.2)||!a.alive||!b.alive)return null;
 const av={x:(a.x-prev.a.x)/dt,y:(a.y-prev.a.y)/dt},bv={x:(b.x-prev.b.x)/dt,y:(b.y-prev.b.y)/dt},dx=b.x-a.x,dy=b.y-a.y,d=len(dx,dy),as=len(av.x,av.y),bs=len(bv.x,bv.y);
 if(d<1||as<1||bs<1)return null;
 const af=(dx*av.x+dy*av.y)/(d*as),bf=(-dx*bv.x-dy*bv.y)/(d*bs),closing=(dx*(av.x-bv.x)+dy*(av.y-bv.y))/d;
 return {t:now.t,d,af,bf,closing,me:{x:a.x,y:a.y,vx:av.x,vy:av.y},rival:{x:b.x,y:b.y,vx:bv.x,vy:bv.y},ready:a.chargeAvailable,rail:a.rail,otherRail:b.rail,blocked:a.actionBlocked};
}
try{
 let healthy=false;for(let i=0;i<150;i++){try{if((await(await fetch(url+'/health')).json()).version==='11.0-rc1.77'){healthy=true;break;}}catch{}await sleep(150);}assert(healthy);
 browser=await chromium.launch({headless:true,args:['--disable-webgl']});ctx=await browser.newContext({viewport:{width:1280,height:800},recordVideo:{dir:out,size:{width:1280,height:800}}});await ctx.addInitScript(()=>{localStorage.setItem('spinbreak-graphics-quality','low');localStorage.setItem('spinbreak-portrait-hint-v2','1');});
 const p=await ctx.newPage(),events=[],results=[],sent=[],ticks=[];
 p.on('pageerror',e=>{if(!/WebGL|Error creating WebGL context/i.test(e.message))report.errors.push(String(e));});
 p.on('websocket',ws=>{ws.on('framesent',f=>{try{sent.push(JSON.parse(String(f.payload)));}catch{}});ws.on('framereceived',f=>{try{const m=JSON.parse(String(f.payload));if(m.t==='event')events.push(m);if(m.t==='result')results.push(m);if(m.t==='tick')ticks.push(m);}catch{}});});
 const read=()=>p.evaluate(()=>window.SPINBREAK_3D_BRIDGE.getMeta()),visual=()=>p.evaluate(()=>window.SPINBREAK_3D_BRIDGE.getState()),wait=(f,a,t=35000)=>p.waitForFunction(f,a,{timeout:t,polling:25}),tap=id=>p.locator(id).click({timeout:10000});
 await p.goto(url);await wait(()=>window.SPINBREAK_BOOT?.state.catalog==='ready'&&!document.getElementById('btnCreate').disabled);
 await tap('#overlayPlay');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.code);
 await p.selectOption('#botCount','1');await p.selectOption('#chaosSelect','off');await p.selectOption('#arenaSelect','colosseum');await p.selectOption('#cameraMode','arena');
 await p.locator('.settings-fold summary').click();await p.locator('#combatText').uncheck();await p.locator('.settings-fold summary').click();
 await p.locator('.workshop-fold summary').click();await p.selectOption('#bladeSelect','phoenix');await p.selectOption('#ratchetSelect','wide7');await p.selectOption('#bitSelect','taper');await p.selectOption('#coreSelect','alloy');await p.locator('.workshop-fold summary').click();
 await p.locator('#duelExchange').setChecked(false);await tap('#duelRouteDock button[data-route="central"]');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.players[0]?.launch?.angle===35);
 const first=await read(),code=first.room.code,host=first.ownId,build=first.build,start=first.room.rivalStart;assert(start);await p.screenshot({path:path.join(out,'central-lobby.png')});let rival=null;
 await tap('#dynamicOverlayBtn');
 for(const mode of ['central','side']){
  const angle=mode==='central'?35:-30;await wait(a=>{const s=window.SPINBREAK_3D_BRIDGE.getMeta();return s.room?.status==='playing'&&s.latest?.fighters?.length===2&&s.room.players[0].launch.angle===a;},angle);
  const s=await read(),round=s.room.round,q=s.latest.fighters.find(f=>f.id==='bot0'),load={top:q.top,build:q.build,launch:q.launch};assert.equal(s.room.code,code);assert.equal(s.ownId,host);assert.deepEqual(s.build,build);assert.equal(s.combatText,false);assert.equal(s.room.duelExchange,false);if(rival)assert.deepEqual(load,rival);else rival=load;
  let prev=null,last=-1,risk=null,choice=null,streak=null,returnShot=false,firstShot=false;const observations=[];
  for(let i=0;i<4200&&!results.some(e=>e.round===round);i++){
   const st=await visual(),t=st.latest?.time,a=st.latest?.fighters?.find(f=>f.id===host),b=st.latest?.fighters?.find(f=>f.id==='bot0');
   if(!a||!b||!Number.isFinite(t)||t===last){await sleep(25);continue;}last=t;const now={t,a,b},o=prev&&observation(prev,now,host);prev=now;if(!o){await sleep(25);continue;}if(observations.length<3000)observations.push(o);
   const all=events.filter(e=>e.round===round),ret=all.find(e=>e.kind==='rail_exit'&&e.id===host&&e.railExit),hit=all.find(e=>e.kind==='hit'&&[e.id,e.otherId].includes(host));
   if(!risk&&!hit&&o.af>.45&&o.bf>.45&&o.closing>55&&o.d<155){risk=o;await p.screenshot({path:path.join(out,mode+'-frontal.png')});}
   if(hit&&!firstShot){firstShot=true;await p.screenshot({path:path.join(out,mode+'-first-contact.png')});}
   if(ret&&!returnShot){returnShot=true;await p.screenshot({path:path.join(out,mode+'-return.png')});}
   // An automated proxy for a visible side-on approach: after actual east
   // return, two moving rotors, not head-on, close enough for an existing
   // charge, with the rival moving across or toward the player, not escaping.
   // No scheduled time, aim correction, future hit prediction or extra retry.
   if(mode==='side'&&ret&&!choice&&t>=ret.at&&t-ret.at<=2.5&&a.chargeAvailable&&!o.rail&&!o.otherRail&&!o.blocked&&o.d>=55&&o.d<=128&&o.bf>=-.30&&o.bf<.65&&o.closing>=-12&&o.af>-.15){
    if(!streak)streak={start:t,first:o};
    if(t-streak.start>=.16){choice={first:streak.first,decision:o,reason:'side-on rival near after actual return; use available direct Space'};await p.keyboard.press('Space');await p.screenshot({path:path.join(out,'side-choice.png')});}
   }else if(!choice)streak=null;
   await sleep(25);
  }
  const result=results.find(e=>e.round===round);assert.equal(result?.results?.length,2);
  await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='results'&&!document.getElementById('dynamicOverlayBtn')?.disabled,undefined,15000);await p.locator('#dynamicOverlayBtn').waitFor({state:'visible',timeout:12000});await p.locator('#dynamicOverlayBtn').scrollIntoViewIfNeeded();
  const all=events.filter(e=>e.round===round),frames=ticks.filter(e=>e.round===round),initial=frames.find(f=>f.time===0)||frames[0],firstContact=all.find(e=>e.kind==='hit'&&[e.id,e.otherId].includes(host)),firstRail=all.find(e=>e.kind==='rail_exit'&&e.id===host&&e.railExit),charge=choice&&all.find(e=>e.kind==='charge'&&e.id===host&&e.at>=choice.decision.t-.15),ownHit=charge&&all.find(e=>e.kind==='hit'&&e.chargedIds?.includes(host)&&e.at>=charge.at&&e.at-charge.at<=.7501);
  const after=charge&&frames.find(f=>f.time>=charge.at+.35);
  const row={mode,round,code,host,rival,start,initial:initial?.fighters,firstContact,firstRail,risk,choice,charge,ownHit,after:after?.fighters,observations,result:result.results,primary:await p.locator('#dynamicOverlayBtn').innerText()};report.rounds.push(row);console.log('RC177_ROUND '+JSON.stringify({...row,observations:undefined}));
  await p.screenshot({path:path.join(out,mode+'-result.png')});
  if(mode==='central'){assert(row.primary.includes('側槽')&&row.primary.includes('換線再戰'));await tap('#dynamicOverlayBtn');}
 }
 assert.equal(report.errors.length,0);assert.equal(report.rounds.length,2);const [A,B]=report.rounds;
 assert.equal(B.round,A.round+1);assert.equal(sent.filter(e=>e.t==='create').length,1);assert(sent.some(e=>e.t==='again'&&e.immediate===true&&e.route==='side'));
 for(const r of [A,B]){const b=r.initial?.find(f=>f.id==='bot0');assert(b&&len(b.x-start.x*40,b.y-start.z*40)<1,'rival start does not match preview');assert(Math.abs(Math.atan2(Math.sin(Math.atan2(b.vy,b.vx)-start.heading),Math.cos(Math.atan2(b.vy,b.vx)-start.heading)))<.03,'rival heading does not match preview');}
 assert(A.risk&&A.firstContact&&A.risk.t<A.firstContact.at&&A.firstContact.at<3,'no observable early frontal encounter');assert(B.firstRail?.side===1,'no true east return');assert(!B.firstContact||B.firstContact.at>=B.firstRail.at,'side did not avoid initial direct encounter');assert(!B.risk||B.risk.t>=B.firstRail.at,'side still had frontal encounter before return');
 // A triggered button alone is not a useful decision. Require an actual
 // player charge and a measured charged contact; never infer player KO.
 assert(B.choice,'no sustained side-on actionable opportunity after return');assert(B.charge&&B.ownHit,'side opportunity did not yield an actual player charged contact');
 console.log('RC177_DONE '+JSON.stringify({code,centralRisk:A.risk.t,centralContact:A.firstContact.at,sideReturn:B.firstRail.at,sideChoice:B.choice.decision.t,sideCharge:B.charge.at,sideContact:B.ownHit.at,results:[A.result.length,B.result.length]}));
}finally{await fs.writeFile(path.join(out,'results.json'),JSON.stringify(report,null,2));await ctx?.close();await browser?.close();server.kill();}
