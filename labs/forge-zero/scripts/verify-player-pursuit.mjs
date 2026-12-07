import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
const out=path.resolve('captures-nextgen/player-pursuit'),url='http://127.0.0.1:31873',sleep=ms=>new Promise(r=>setTimeout(r,ms));await fs.mkdir(out,{recursive:true});
// Fix only the randomized rival identity in a temporary QA copy, as in RC1.71.
// Neither its physics, AI behavior, nor random post-opening decisions is changed.
const source=await fs.readFile('server.js','utf8'),anchor=' if(rivalDuel(r)){if(r.duelRival)';assert.equal(source.split(anchor).length,2);const qaServer='.rc173-qa-server.cjs';await fs.writeFile(qaServer,source.replace(anchor," if(rivalDuel(r)&&!r.duelRival)members[1].top='unicorn';\n"+anchor));
const server=spawn(process.execPath,[qaServer],{env:{...process.env,PORT:'31873',HOST:'127.0.0.1'},stdio:'inherit'});let browser,ctx;const report={rounds:[],errors:[],gameVersion:'11.0-rc1.71',baseline:true};
const keys=[['ArrowRight'],['ArrowRight','ArrowDown'],['ArrowDown'],['ArrowDown','ArrowLeft'],['ArrowLeft'],['ArrowLeft','ArrowUp'],['ArrowUp'],['ArrowUp','ArrowRight']];
const compass=(x,y)=>(Math.round(Math.atan2(y,x)/(Math.PI/4))+8)%8;
const norm=(x,y)=>Math.hypot(x,y);
const sample=(a,b,t)=>({t,me:{x:a.x,y:a.y,vx:a.vx,vy:a.vy,ready:a.chargeAvailable,cd:a.chargeCd,kcd:a.counterCd,rail:a.rail,alive:a.alive},bot:{x:b.x,y:b.y,vx:b.vx,vy:b.vy,rail:b.rail,alive:b.alive},distance:norm(b.x-a.x,b.y-a.y)});
async function cut(p,aim){for(const k of keys[aim])await p.keyboard.down(k);await p.keyboard.press('Space');for(const k of keys[aim])await p.keyboard.up(k);}
try{
 let healthy=false;for(let i=0;i<150;i++){try{if((await(await fetch(url+'/health')).json()).version===report.gameVersion){healthy=true;break;}}catch{}await sleep(150);}assert(healthy);
 browser=await chromium.launch({headless:true,args:['--disable-webgl']});ctx=await browser.newContext({viewport:{width:1280,height:800},recordVideo:{dir:out,size:{width:1280,height:800}}});await ctx.addInitScript(()=>localStorage.setItem('spinbreak-graphics-quality','low'));
 const p=await ctx.newPage(),events=[],results=[],sent=[],ticks=[];
 p.on('pageerror',e=>{if(!/WebGL|Error creating WebGL context/i.test(e.message))report.errors.push(String(e));});
 p.on('websocket',ws=>{ws.on('framesent',f=>{try{sent.push(JSON.parse(String(f.payload)));}catch{}});ws.on('framereceived',f=>{try{const m=JSON.parse(String(f.payload));if(m.t==='event')events.push(m);if(m.t==='result')results.push(m);if(m.t==='tick')ticks.push(m);}catch{}});});
 const read=()=>p.evaluate(()=>window.SPINBREAK_3D_BRIDGE.getMeta()),visual=()=>p.evaluate(()=>window.SPINBREAK_3D_BRIDGE.getState()),wait=(f,a,t=35000)=>p.waitForFunction(f,a,{timeout:t,polling:25}),tap=id=>p.locator(id).click({timeout:10000});
 await p.goto(url);await wait(()=>window.SPINBREAK_BOOT?.state.catalog==='ready'&&!document.getElementById('btnCreate').disabled);
 await tap('#btnCreate');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.code);
 await p.selectOption('#botCount','1');await p.selectOption('#chaosSelect','off');await p.selectOption('#arenaSelect','colosseum');await p.selectOption('#cameraMode','arena');
 await p.locator('.settings-fold summary').click();await p.locator('#combatText').uncheck();await p.locator('.settings-fold summary').click();
 await p.locator('.workshop-fold summary').click();await p.selectOption('#bladeSelect','phoenix');await p.selectOption('#ratchetSelect','wide7');await p.selectOption('#bitSelect','taper');await p.selectOption('#coreSelect','alloy');await p.locator('.workshop-fold summary').click();
 await p.locator('#duelExchange').setChecked(true);await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.duelExchange===true);
 await tap('#duelOpeningChoices button[data-route="central"]');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.players[0]?.launch?.angle===35);
 const first=await read(),code=first.room.code,host=first.ownId,build=first.build;let rival=null;
 for(const mode of ['chase','wait']){
  const offset=sent.length;await tap('#btnStart');await wait(()=>{const s=window.SPINBREAK_3D_BRIDGE.getMeta();return s.room?.status==='playing'&&s.latest?.fighters?.length===2;});
  const s=await read(),round=s.room.round,q=s.latest.fighters.find(f=>f.id==='bot0'),load={top:q.top,build:q.build,launch:q.launch};assert.equal(s.room.code,code);assert.equal(s.ownId,host);assert.deepEqual(s.build,build);assert.equal(s.combatText,false);assert.equal(s.room.duelExchange,true);if(rival)assert.deepEqual(load,rival);else rival=load;
  // Establish the already-validated opening, not a new timing experiment.
  // Both rounds use the same automated K receipt; this is not human reaction.
  await wait(()=>{const d=window.SPINBREAK_SPIN_DIAGNOSTICS,f=d?.actors?.find(f=>f.id==='bot0');return !!f?.windupVisible&&d.time-f.windupVisible.start>=.56;},undefined,18000);await p.keyboard.press('k');
  let decision=null,later=null,opening=null,firstVisible=null,previous=null,last=-Infinity,initialSaved=null,blocker=null;const samples=[];
  for(let i=0;i<4200&&!results.some(e=>e.round===round);i++){
   const st=await visual(),t=st.latest?.time,a=st.latest?.fighters?.find(f=>f.id===host),b=st.latest?.fighters?.find(f=>f.id==='bot0');
   if(!a||!b||!Number.isFinite(t)||t===last){await sleep(25);continue;}const prev=previous,dt=prev?t-prev.t:0;last=t;previous={t,a:{x:a.x,y:a.y},b:{x:b.x,y:b.y}};
   if(!opening)opening=events.find(e=>e.round===round&&e.kind==='hit'&&[e.id,e.otherId].includes(host)&&e.chargedIds?.includes('bot0'));
   if(!opening||t<opening.at||!prev||dt<.012||dt>.2){await sleep(25);continue;}
   // Two consecutive rendered positions, not authoritative velocity, determine
   // visible separation and compass choice. No future collision simulation.
   const av={x:(a.x-prev.a.x)/dt,y:(a.y-prev.a.y)/dt},bv={x:(b.x-prev.b.x)/dt,y:(b.y-prev.b.y)/dt},dx=b.x-a.x,dy=b.y-a.y,d=norm(dx,dy),speed=norm(bv.x,bv.y),away=d>0?(dx*bv.x+dy*bv.y)/d:0,sep=d>0?(dx*(bv.x-av.x)+dy*(bv.y-av.y))/d:0;
   const pose=sample(a,b,t),visible={...pose,meVelocity:av,botVelocity:bv,away,separation:sep};
   if(samples.length<1600)samples.push(visible);
   const radius=(a.contactRadius||22)+(b.contactRadius||22);
   // Wait for actual visible separation, not simply the first input receipt.
   // Pursuit aims a short distance along the opponent's observed motion.
   // The selected compass direction is not recomputed after key release.
   if(!decision&&a.alive&&b.alive&&d>radius+3&&speed>24&&away>12&&sep>15){
    if(!firstVisible)firstVisible=visible;
    if(!a.chargeAvailable||a.rail){if(!blocker)blocker={time:t,reason:'charge-unavailable',pose:visible};}
    else{
     const aim=compass(dx+bv.x*.16,dy+bv.y*.16);
     decision={kind:mode==='chase'?'pursue':'save',aim,pose:visible,at:t};
     if(mode==='chase')await cut(p,aim);else initialSaved=visible;
     await p.screenshot({path:path.join(out,mode+'-decision.png')});
    }
   }
   // The wait policy may use the preserved charge at a distinct, observable
   // return toward the player after the opponent's outbound line reverses.
   // No prescribed match time and no additional input if this never happens.
   if(mode==='wait'&&decision&&!later&&a.alive&&b.alive&&a.chargeAvailable&&!a.rail&&!b.rail&&d>radius+3&&speed>24&&away<-18&&sep<-12){
    const aim=compass(dx+bv.x*.12,dy+bv.y*.12);
    later={kind:'return-cut',at:t,aim,pose:visible};await cut(p,aim);await p.screenshot({path:path.join(out,'wait-return-decision.png')});
   }
   await sleep(25);
  }
  const all=events.filter(e=>e.round===round),result=results.find(e=>e.round===round),wind=all.find(e=>e.kind==='duel_windup'),counter=all.find(e=>e.kind==='counter_success'&&e.id===host),charge=all.find(e=>e.kind==='charge'&&e.id===host&&decision&&e.at>=decision.at-.12);
  const next=opening&&all.find(e=>e.kind==='hit'&&[e.id,e.otherId].includes(host)&&e.at>opening.at+.08);
  const ownHit=charge&&all.find(e=>e.kind==='hit'&&[e.id,e.otherId].includes(host)&&e.at>=charge.at&&e.at-charge.at<=.7501&&e.chargedIds?.includes(host));
  const common=ticks.filter(x=>x.round===round),nearest=t=>common.reduce((best,x)=>!best||Math.abs(x.time-t)<Math.abs(best.time-t)?x:best,null);
  const at=(t)=>{const x=nearest(t),a=x?.fighters?.find(f=>f.id===host),b=x?.fighters?.find(f=>f.id==='bot0');return a&&b?sample(a,b,x.time):null;};
  const compare=decision?Array.from({length:5},(_,i)=>at(decision.at+i*.20)):[],afterCharge=charge?at(charge.at+.35):null;
  const row={mode,round,code,host,rival,wind,opening,counter,firstVisible,blocker,decision,later,initialSaved,charge,next,ownHit,compare,afterCharge,exits:all.filter(e=>e.kind==='rail_exit'),inputs:sent.slice(offset).filter(e=>e.t==='input'),result:result?.results||null,samples};report.rounds.push(row);console.log('RC173_ROUND '+JSON.stringify({...row,samples:undefined}));
  if(!result)break;
  await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='results'&&!document.getElementById('btnAgain').disabled);await p.screenshot({path:path.join(out,mode+'-result.png')});await tap('#btnAgain');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='lobby'&&!document.getElementById('btnStart').disabled);assert.equal((await read()).room.code,code);
 }
 assert.equal(report.errors.length,0);assert.equal(report.rounds.length,2);const [A,B]=report.rounds;
 for(const r of report.rounds){assert.equal(r.result?.length,2,'normal round did not settle');assert(r.opening,'no first real contact');assert(r.decision,'no visible legal pursuit decision');assert.equal(r.inputs.filter(e=>e.burst).length,0);}
 assert(A.counter||B.counter,'opening K never actually countered');
 assert(A.charge?.routeObservation?.mode==='cut'&&A.charge.routeObservation.aim===A.decision.aim,'existing direction+Space did not commit the chosen route');
 assert(B.initialSaved?.me.ready===true&&B.inputs.filter(e=>e.charge).length<=1,'waiting did not retain the available charge');
 assert(B.later&&B.charge&&B.charge.at>A.charge.at+.2&&B.charge.routeObservation?.aim===B.later.aim,'no distinct retained return opportunity');
 const startGap=norm(A.decision.pose.me.x-B.decision.pose.me.x,A.decision.pose.me.y-B.decision.pose.me.y)+norm(A.decision.pose.bot.x-B.decision.pose.bot.x,A.decision.pose.bot.y-B.decision.pose.bot.y);
 assert(startGap<35,'initial trajectories not comparable');
 const a=A.compare[2],b=B.compare[2],positionGap=a&&b?norm(a.me.x-b.me.x,a.me.y-b.me.y):0,contactDifferent=!!A.ownHit!==!!B.ownHit||A.next&&B.next&&Math.abs(A.next.at-B.next.at)>.25;
 console.log('RC173_ROUTE '+JSON.stringify({startGap,positionGap,contactDifferent,pursueHit:A.ownHit?.at??null,waitHit:B.ownHit?.at??null,waitOpportunity:B.later.at}));
 assert((A.ownHit||B.ownHit)&& (contactDifferent||positionGap>35),'direction choice has no verified contact/position consequence');
 console.log('RC173_DONE '+JSON.stringify({code,baseline:true,rounds:report.rounds.map(r=>({mode:r.mode,decision:r.decision.at,charge:r.charge.at,next:r.next?.at,ownHit:r.ownHit?.at,result:r.result.length}))}));
}finally{await fs.writeFile(path.join(out,'results.json'),JSON.stringify(report,null,2));await ctx?.close();await browser?.close();server.kill();await fs.unlink(qaServer).catch(()=>{});}
