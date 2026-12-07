import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
const out=path.resolve('captures-nextgen/return-exchange'),url='http://127.0.0.1:31872',sleep=ms=>new Promise(r=>setTimeout(r,ms));await fs.mkdir(out,{recursive:true});
const source=await fs.readFile('server.js','utf8'),anchor=' if(rivalDuel(r)){if(r.duelRival)';assert.equal(source.split(anchor).length,2);const qaServer='.rc172-qa-server.cjs';await fs.writeFile(qaServer,source.replace(anchor," if(rivalDuel(r)&&!r.duelRival)members[1].top='unicorn';\n"+anchor));
const server=spawn(process.execPath,[qaServer],{env:{...process.env,PORT:'31872',HOST:'127.0.0.1'},stdio:'inherit'});let browser,ctx;const report={rounds:[],errors:[]};
// Project visible relative movement, not an event timestamp, cooldown
// schedule, hidden attack aim, or engine prediction. No in-game overlays.
function observedLine(a,b){
 if(!a||!b)return null;const dx=a.x-b.x,dy=a.y-b.y,d=Math.hypot(dx,dy);
 const vx=b.vx-a.vx,vy=b.vy-a.vy,s2=vx*vx+vy*vy,closing=d>0?(dx*vx+dy*vy)/d:0;
 const t=s2>1?(dx*vx+dy*vy)/s2:Infinity,miss=Number.isFinite(t)?Math.hypot(dx-vx*t,dy-vy*t):d;
 return {d,closing,t:Number.isFinite(t)?t:null,miss,me:{x:a.x,y:a.y,vx:a.vx,vy:a.vy},bot:{x:b.x,y:b.y,vx:b.vx,vy:b.vy}};
}
try{
 let healthy=false;for(let i=0;i<150;i++){try{if((await(await fetch(url+'/health')).json()).version==='11.0-rc1.72'){healthy=true;break;}}catch{}await sleep(150);}assert(healthy);
 browser=await chromium.launch({headless:true,args:['--disable-webgl']});ctx=await browser.newContext({viewport:{width:1280,height:800},recordVideo:{dir:out,size:{width:1280,height:800}}});await ctx.addInitScript(()=>localStorage.setItem('spinbreak-graphics-quality','low'));
 const p=await ctx.newPage(),events=[],results=[],sent=[];
 p.on('pageerror',e=>{if(!/WebGL|Error creating WebGL context/i.test(e.message))report.errors.push(String(e));});
 p.on('websocket',ws=>{ws.on('framesent',f=>{try{sent.push(JSON.parse(String(f.payload)));}catch{}});ws.on('framereceived',f=>{try{const m=JSON.parse(String(f.payload));if(m.t==='event')events.push(m);if(m.t==='result')results.push(m);}catch{}});});
 const read=()=>p.evaluate(()=>window.SPINBREAK_3D_BRIDGE.getMeta()),visual=()=>p.evaluate(()=>window.SPINBREAK_3D_BRIDGE.getState()),wait=(f,a,t=35000)=>p.waitForFunction(f,a,{timeout:t,polling:25}),tap=id=>p.locator(id).click({timeout:10000});
 await p.goto(url);await wait(()=>window.SPINBREAK_BOOT?.state.catalog==='ready'&&!document.getElementById('btnCreate').disabled);
 await tap('#btnCreate');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.code);
 await p.selectOption('#botCount','1');await p.selectOption('#chaosSelect','off');await p.selectOption('#arenaSelect','colosseum');await p.selectOption('#cameraMode','arena');
 await p.locator('.settings-fold summary').click();await p.locator('#combatText').uncheck();await p.locator('.settings-fold summary').click();
 await p.locator('.workshop-fold summary').click();await p.selectOption('#bladeSelect','phoenix');await p.selectOption('#ratchetSelect','wide7');await p.selectOption('#bitSelect','taper');await p.selectOption('#coreSelect','alloy');await p.locator('.workshop-fold summary').click();
 await p.locator('#duelExchange').setChecked(true);await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.duelExchange===true);
 await tap('#duelOpeningChoices button[data-route="central"]');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.players[0]?.launch?.angle===35);
 const first=await read(),code=first.room.code,host=first.ownId,build=first.build;let rival=null;
 for(const mode of ['on-line','off-line']){
  const offset=sent.length;await tap('#btnStart');await wait(()=>{const s=window.SPINBREAK_3D_BRIDGE.getMeta();return s.room?.status==='playing'&&s.latest?.fighters?.length===2;});
  const s=await read(),round=s.room.round,q=s.latest.fighters.find(f=>f.id==='bot0'),load={top:q.top,build:q.build,launch:q.launch};assert.equal(s.room.code,code);assert.equal(s.ownId,host);assert.deepEqual(s.build,build);assert.equal(s.combatText,false);assert.equal(s.room.duelExchange,true);if(rival)assert.deepEqual(load,rival);else rival=load;
  let decision=null,seenReturn=null,firstVisible=false,samples=[],lastSample=-Infinity,previous=null,returnCaptured=false;
  // No fixed time input. Both opening exchanges are left alone. Poll only
  // normal rendered positions; a visible second lean near the return mouth
  // is followed by observed approach or separation. If the line is not
  // readable in time, the round is allowed to finish and fails the gate.
  for(let i=0;i<4100&&!results.some(e=>e.round===round);i++){
   const st=await visual(),t=st.latest?.time,a=st.latest?.fighters?.find(f=>f.id===host),b=st.latest?.fighters?.find(f=>f.id==='bot0');if(!a||!b||!Number.isFinite(t)||t===lastSample){await sleep(25);continue;}
   const prev=previous,dt=prev?t-prev.t:0;lastSample=t;previous={t,a:{x:a.x,y:a.y},b:{x:b.x,y:b.y}};
   if(!prev||dt<.012||dt>.2){await sleep(25);continue;}
   const me={x:a.x,y:a.y,vx:(a.x-prev.a.x)/dt,vy:(a.y-prev.a.y)/dt},bot={x:b.x,y:b.y,vx:(b.x-prev.b.x)/dt,vy:(b.y-prev.b.y)/dt},line=observedLine(me,bot);
   const pose=b.windup&&t>=b.windup.start&&t<b.windup.until;
   if(pose&&!firstVisible){firstVisible=true;}
   const announced=events.find(e=>e.round===round&&e.kind==='duel_windup'&&e.exchange==='return');
   // Existing event identifies the second tell for QA, but does not select
   // a time or determine the player's input. Only visible movement does.
   if(announced&&(pose||b.charging)&&t>=announced.at&&!seenReturn){seenReturn={time:t,line,returnSide:announced.returnSide};}
   if(seenReturn&&t>=seenReturn.time&&(pose||b.charging)){
    if(samples.length<180)samples.push({t,pose:!!pose,charging:b.charging,line});
    if(!returnCaptured&&pose){returnCaptured=true;await p.screenshot({path:path.join(out,mode+'-return-windup.png')});}
    if(!decision&&b.charging&&line&&line.closing>20&&line.t!==null&&line.t>=0&&line.t<.42&&line.miss<=a.contactRadius+b.contactRadius&&line.d>a.contactRadius+b.contactRadius&&a.counterCd<=.08&&!a.rail){
     if(mode==='on-line'){decision={kind:'counter',time:t,line};await p.keyboard.press('k');await p.screenshot({path:path.join(out,mode+'-decision.png')});}
     else{decision={kind:'on-line-not-off-line',time:t,line};}
    }else if(!decision&&mode==='off-line'&&b.charging&&line&&(line.closing<=0||line.t!==null&&line.miss>a.contactRadius+b.contactRadius)){decision={kind:'save',time:t,line};await p.screenshot({path:path.join(out,mode+'-decision.png')});}
   }
   await sleep(25);
  }
  const result=results.find(e=>e.round===round),all=events.filter(e=>e.round===round),wind=all.filter(e=>e.kind==='duel_windup'),second=wind.find(e=>e.exchange==='return'),firstWind=wind.find(e=>e.exchange!=='return');
  const charge=second&&all.find(e=>e.kind==='charge'&&e.id==='bot0'&&e.targetId===host&&e.at>=second.until-.04&&e.at<=second.until+.10);
  const contact=charge&&all.find(e=>e.kind==='hit'&&[e.id,e.otherId].includes(host)&&e.chargedIds?.includes('bot0')&&e.at>=charge.at&&e.at-charge.at<=.7501);
  const accepted=second&&all.find(e=>e.kind==='counter_ready'&&e.id===host&&e.at>=second.at),success=second&&all.find(e=>e.kind==='counter_success'&&e.id===host&&e.at>=second.at);
  const row={mode,round,code,host,rival,firstWind,firstContact:all.find(e=>e.kind==='hit'&&[e.id,e.otherId].includes(host)&&e.chargedIds?.includes('bot0')),exits:all.filter(e=>e.kind==='rail_exit'),second,charge,contact,decision,accepted,success,seenReturn,samples,inputs:sent.slice(offset).filter(e=>e.t==='input'),result:result?.results||null};report.rounds.push(row);console.log('RC172_ROUND '+JSON.stringify({...row,samples:samples.slice(-8)}));
  if(!result)break;
  await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='results'&&!document.getElementById('btnAgain').disabled);await p.screenshot({path:path.join(out,mode+'-result.png')});await tap('#btnAgain');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='lobby'&&!document.getElementById('btnStart').disabled);assert.equal((await read()).room.code,code);
 }
 assert.equal(report.errors.length,0);assert.equal(report.rounds.length,2);const [A,B]=report.rounds;
 for(const row of report.rounds){assert.equal(row.result?.length,2,'normal round did not settle');assert(row.firstWind&&row.firstContact,'first exchange absent');assert(row.second,'no actual return-crossing windup');assert(row.exits.some(e=>e.id===row.second.returnActor&&e.side===row.second.returnSide&&Math.abs(e.at-row.second.returnAt)<.001),'no genuine prior return');assert(row.charge&&row.seenReturn,'return attack not visible/released');}
 assert.equal(A.decision?.kind,'counter','no readable on-line choice');assert(A.accepted&&A.success&&A.contact?.counterBy===host&&A.contact.contact.rebound>0,'on-line choice did not create a true counter');assert.equal(B.decision?.kind,'save','no readable off-line choice');assert(!B.accepted&&!B.success&&!B.contact,'saved counter must be on a true miss, not a hit');assert.equal(B.inputs.filter(e=>e.counter).length,0);
 console.log('RC172_DONE '+JSON.stringify({code,rounds:report.rounds.map(r=>({mode:r.mode,returnAt:r.second.returnAt,windup:r.second.at,charge:r.charge.at,decision:r.decision,contact:r.contact?.at,success:r.success?.at,results:r.result.length}))}));
}finally{await fs.writeFile(path.join(out,'results.json'),JSON.stringify(report,null,2));await ctx?.close();await browser?.close();server.kill();await fs.unlink(qaServer).catch(()=>{});}
