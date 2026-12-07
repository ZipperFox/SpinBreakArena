import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
const out=path.resolve('captures-nextgen/inner-line'),url='http://127.0.0.1:31874',sleep=ms=>new Promise(r=>setTimeout(r,ms));await fs.mkdir(out,{recursive:true});
const source=await fs.readFile('server.js','utf8'),anchor=' if(rivalDuel(r)){if(r.duelRival)';assert.equal(source.split(anchor).length,2);const qaServer='.rc174-qa-server.cjs';await fs.writeFile(qaServer,source.replace(anchor," if(rivalDuel(r)&&!r.duelRival)members[1].top='unicorn';\n"+anchor));
const server=spawn(process.execPath,[qaServer],{env:{...process.env,PORT:'31874',HOST:'127.0.0.1'},stdio:'inherit'});let browser,ctx;const report={rounds:[],errors:[]};
const keymap=[['ArrowRight'],['ArrowRight','ArrowDown'],['ArrowDown'],['ArrowDown','ArrowLeft'],['ArrowLeft'],['ArrowLeft','ArrowUp'],['ArrowUp'],['ArrowUp','ArrowRight']],compass=(x,y)=>(Math.round(Math.atan2(y,x)/(Math.PI/4))+8)%8;
const radius=a=>Math.hypot(a.x,a.y)/40;
const pack=(t,a,b)=>({t,me:{x:a.x,y:a.y,r:radius(a),rail:a.rail,alive:a.alive,blocked:a.actionBlocked,posture:a.posture,steerAvailable:a.steerAvailable,steer:a.steer,chargeCd:a.chargeCd,counterCd:a.counterCd,chargeAvailable:a.chargeAvailable,spin:a.spin},bot:{x:b.x,y:b.y,r:radius(b),rail:b.rail,alive:b.alive}});
try{
 let healthy=false;for(let i=0;i<150;i++){try{if((await(await fetch(url+'/health')).json()).version==='11.0-rc1.74'){healthy=true;break;}}catch{}await sleep(150);}assert(healthy);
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
 for(const mode of ['inner','coast']){
  const offset=sent.length;await tap('#btnStart');await wait(()=>{const s=window.SPINBREAK_3D_BRIDGE.getMeta();return s.room?.status==='playing'&&s.latest?.fighters?.length===2;});
  const s=await read(),round=s.room.round,q=s.latest.fighters.find(f=>f.id==='bot0'),load={top:q.top,build:q.build,launch:q.launch};assert.equal(s.room.code,code);assert.equal(s.ownId,host);assert.deepEqual(s.build,build);assert.equal(s.combatText,false);assert.equal(s.room.duelExchange,true);if(rival)assert.deepEqual(load,rival);else rival=load;
  // Both openings are hands-off. Hold one physical direction only after the
  // rendered outbound line becomes visible; no clocked opening input or auto-aim.
  let previous=null,opening=null,decision=null,release=null,held=[],last=-Infinity;const samples=[];
  for(let i=0;i<4200&&!results.some(e=>e.round===round);i++){
   const st=await visual(),t=st.latest?.time,a=st.latest?.fighters?.find(f=>f.id===host),b=st.latest?.fighters?.find(f=>f.id==='bot0');
   if(!a||!b||!Number.isFinite(t)||t===last){await sleep(25);continue;}
   const prev=previous,dt=prev?t-prev.t:0;last=t;previous={t,x:a.x,y:a.y};const row=pack(t,a,b);samples.push(row);
   if(!opening)opening=events.find(e=>e.round===round&&e.kind==='hit'&&[e.id,e.otherId].includes(host));
   if(!opening||t<opening.at||!prev||dt<.012||dt>.2){await sleep(25);continue;}
   const vx=(a.x-prev.x)/dt,vy=(a.y-prev.y)/dt,speed=Math.hypot(vx,vy),radial=(a.x*vx+a.y*vy)/Math.max(1,Math.hypot(a.x,a.y)),nx=-vy/Math.max(1,speed),ny=vx/Math.max(1,speed),inward=-(a.x*nx+a.y*ny)/Math.max(1,Math.hypot(a.x,a.y)),sign=Math.sign(inward)||1;
   if(!decision&&a.alive&&b.alive&&a.steerAvailable&&row.me.r>1.7&&row.me.r<4.5&&radial>18&&Math.abs(inward)>.18){
    const aim=compass(nx*sign,ny*sign);decision={t,aim,row,vx,vy,radial,inward};
    if(mode==='inner'){held=keymap[aim];for(const k of held)await p.keyboard.down(k);}
    await p.screenshot({path:path.join(out,mode+'-decision.png')});
   }
   // Release on the first achieved inward line, blocked state, or after the
   // limited observation window. No follow-up key or additional attacks.
   if(held.length&&decision&&!release&&(t-decision.t>=1.4||!a.alive||a.rail||a.actionBlocked||radial<-25&&row.me.r<3.4)){
    for(const k of held)await p.keyboard.up(k);held=[];release={t,row,radial};await p.screenshot({path:path.join(out,mode+'-release.png')});
   }
   await sleep(25);
  }
  for(const k of held)await p.keyboard.up(k);
  const result=results.find(e=>e.round===round),all=events.filter(e=>e.round===round);
  const row={mode,round,code,rival,opening,decision,release,result:result?.results||null,inputs:sent.slice(offset).filter(e=>e.t==='input'||e.t==='steer'),exits:all.filter(e=>e.kind==='rail_exit'),samples};report.rounds.push(row);
  console.log('RC174_ROUND '+JSON.stringify({...row,samples:undefined,inputs:row.inputs.filter(e=>e.t==='input'||e.aim!==null).slice(0,20),applied:samples.filter(s=>s.me.steer).length,firstApplied:samples.find(s=>s.me.steer)||null}));
  if(!result)break;
  await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='results'&&!document.getElementById('btnAgain').disabled);await p.screenshot({path:path.join(out,mode+'-result.png')});await tap('#btnAgain');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='lobby'&&!document.getElementById('btnStart').disabled);assert.equal((await read()).room.code,code);
 }
 assert.equal(report.errors.length,0);assert.equal(report.rounds.length,2);const [A,B]=report.rounds;
 for(const r of report.rounds){assert.equal(r.result?.length,2,'normal settlement failed');assert(r.opening&&r.decision,'no visible grounded outbound decision');assert(!r.inputs.some(e=>e.t==='input'&&(e.charge||e.counter||e.burst)),'unexpected skill input');assert(!r.samples.some(s=>s.me.steer&&(s.t<r.opening.at||s.me.rail||s.me.blocked||!s.me.alive)),'force outside legal state');assert(!r.samples.some(s=>s.me.chargeCd>0||s.me.counterCd>0),'steering consumed a skill');}
 assert(A.samples.some(s=>s.me.steer)&&!B.samples.some(s=>s.me.steer),'hold/coast did not differ in actual force');assert(A.release,'no controlled release');assert(!A.samples.some(s=>s.t>A.release.t+.35&&s.me.steer),'force persisted after release');
 const pick=(r,dt)=>{const time=r.decision.t+dt;let a=null;for(const s of r.samples)if(!a||Math.abs(s.t-time)<Math.abs(a.t-time))a=s;return a&&Math.abs(a.t-time)<.10?a:null;};
 const startGap=Math.hypot(A.decision.row.me.x-B.decision.row.me.x,A.decision.row.me.y-B.decision.row.me.y)+Math.hypot(A.decision.row.bot.x-B.decision.row.bot.x,A.decision.row.bot.y-B.decision.row.bot.y);
 const pairs=Array.from({length:14},(_,i)=>{const dt=.2+i*.1,a=pick(A,dt),b=pick(B,dt);return {dt,a,b,gap:a&&b?b.me.r-a.me.r:null};});
 let streak=0,longest=0;for(const v of pairs){const a=v.a?.me,b=v.b?.me;if(a?.alive&&b?.alive&&!a.rail&&a.r<=3.65&&v.gap>=.85&&a.chargeAvailable){streak++;longest=Math.max(longest,streak);}else streak=0;}
 console.log('RC174_POSITION '+JSON.stringify({startGap,longestSeconds:longest*.1,pairs}));
 assert(startGap<=30,'different initial positions: not comparable');assert(longest>=6,'no sustained useful inner-line position for at least 0.6s');
 console.log('RC174_DONE '+JSON.stringify({code,startGap,longestSeconds:longest*.1,results:report.rounds.map(r=>r.result.length)}));
}finally{await fs.writeFile(path.join(out,'results.json'),JSON.stringify(report,null,2));await ctx?.close();await browser?.close();server.kill();await fs.unlink(qaServer).catch(()=>{});}
