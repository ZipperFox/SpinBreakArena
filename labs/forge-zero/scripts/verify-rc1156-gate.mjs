import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import vm from 'node:vm';
const require=createRequire(import.meta.url),GATE=require('../../../short-forge-gate.cjs'),PHYSICS=require('../../../physics3d.js'),SHORT=require('../../../short-score.cjs'),{TOPS,PARTS,validBuild,validLaunch,ko,finish,publicRoom}=require('../../../server.js');
const out='captures-nextgen/rc1165',url='http://127.0.0.1:31996',sleep=ms=>new Promise(r=>setTimeout(r,ms));
await fs.mkdir(out,{recursive:true});
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31996',HOST:'127.0.0.1'},stdio:'inherit'});
let browser,ctx;const report={rule:'Three ordinary same-room exchange rounds: no ring, first approach, second approach. No reroll.',rounds:[]};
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
 assert(!await p.locator('#exchangeTrial').isChecked());await p.locator('#exchangeTrial').check();await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.exchangeTrial);
 const initial=await read(),code=initial.room.code,own=initial.ownId;let roster=null;
 await p.evaluate(()=>{window.__exchangePaint=[];function sample(){const d=window.SPINBREAK_SPIN_DIAGNOSTICS,q=window.SPINBREAK_CUES?.diagnostic?.();if(d?.renderer==='2d'&&(d.actors?.some(x=>x.exchangeRing||x.windupVisible)||q?.renderedEvents?.length||q?.chargeAim))window.__exchangePaint.push({round:d.round,time:d.time,actors:d.actors?.map(x=>({id:x.id,ring:x.exchangeRing,windup:!!x.windupVisible})),marks:q?.renderedEvents||[],arrow:!!q?.chargeAim});requestAnimationFrame(sample);}requestAnimationFrame(sample);});
 for(const choice of [0,1,2]){
  await tap('#dynamicOverlayBtn');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='playing');const start=await read(),round=start.room.round;assert.equal(start.room.code,code);assert(start.room.exchangeTrial);
  await wait(r=>window.SPINBREAK_3D_BRIDGE.getMeta().latest?.round===r,round);
  const first=wire.find(e=>e.t==='tick'&&e.round===round),load=first.fighters.map(f=>({id:f.id,top:f.top,build:f.build,launch:f.launch}));if(roster)assert.deepEqual(load,roster);else roster=load;
  const events=()=>wire.filter(e=>e.t==='event'&&e.round===round),frames=()=>wire.filter(e=>e.t==='tick'&&e.round===round);
  let press=null;
  if(choice)for(let i=0;i<190;i++){const m=await read(),a=m.latest?.fighters?.find(x=>x.id===own),b=m.latest?.fighters?.find(x=>x.id==='bot0');if(m.room.status!=='playing'||!a?.alive||!b?.alive)break;
   const dx=b.x-a.x,dz=b.y-a.y,dist=Math.hypot(dx,dz)/40,closing=-(dx*(b.vx-a.vx)+dz*(b.vy-a.vy))/Math.max(1,Math.hypot(dx,dz))/40;
   if(b.exchangePlan?.phase==='attack'&&b.exchangePlan.number===choice&&a.exchangeRing==='ready'&&a.chargeAvailable&&dist>=1.1&&dist<=2.7&&closing>=1.2){press={time:m.latest.time,number:choice,dist,closing};await p.keyboard.press('Space');break;}await sleep(90);
  }
  await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='results',null,30000);await wait(()=>!document.getElementById('centerOverlay').classList.contains('hidden'),null,12000);
  const end=await read(),ev=events(),fs0=frames(),paint=await p.evaluate(r=>window.__exchangePaint.filter(x=>x.round===r),round),attacks=ev.filter(e=>e.kind==='exchange_attack'),passes=ev.filter(e=>e.kind==='exchange_pass'),separations=ev.filter(e=>e.kind==='exchange_separated'),arms=ev.filter(e=>e.kind==='exchange_ring'&&e.id===own),hits=ev.filter(e=>e.kind==='hit'&&[e.id,e.otherId].includes(own)),ringHits=hits.filter(e=>e.ringHit?.owner===own),acks=wire.filter(e=>e.t==='charge_ack'&&e.round===round),painted=ringHits.filter(e=>paint.some(p=>p.marks.some(m=>m.seq===e.seq&&m.shape==='exchange-ring-metal-fan'&&m.sparks>0)));
  const opportunities=attacks.map(a=>{const pass=passes.find(p=>p.exchange.number===a.exchange.number),next=attacks.find(p=>p.exchange.number===a.exchange.number+1);const approach=fs0.filter(f=>f.time>=a.at&&f.time<=(pass?.at??(next?.at??20))).map(f=>{const p=f.fighters.find(p=>p.id===own),q=f.fighters.find(p=>p.id==='bot0');return p?.alive&&q?.alive?Math.hypot(p.x-q.x,p.y-q.y)/40:Infinity;});return {number:a.exchange.number,at:a.at,minDistance:Math.min(a.exchange.distance,...approach),pass:pass?.exchange||null,contact:hits.filter(h=>h.at>=a.at&&h.at<=(pass?.at??(next?.at??20))).map(h=>({at:h.at,seq:h.seq,force:h.force})),separated:separations.some(s=>s.exchange.number===a.exchange.number)};});
  assert(arms.length<=1&&ringHits.length<=1);if(!choice)assert(!arms.length&&!ringHits.length);assert(!paint.some(x=>x.arrow));
  for(const h of ringHits){const q=h.ringHit,n=q.normal,project=(x,y)=>(x[0]-y[0])*n[0]+(x[1]-y[1])*n[1];assert(project(q.afterOther,q.beforeOther)>1&&project(q.afterOwner,q.beforeOwner)<-1);assert(arms.some(a=>a.ring.requestId===q.requestId&&h.at>=a.at&&h.at-a.at<=.9501));}
  const miss=!!(arms.length&&!ringHits.length&&fs0.at(-1)?.time>=arms[0].at+.95),ringPaint=paint.some(x=>x.actors?.some(a=>a.id===own&&a.ring==='armed')),row={choice,round,code,press,opportunities,arms,ringHits,painted:painted.map(e=>e.seq),ringPaint,miss,acks,hits,results:end.room.results,frames:fs0,events:ev,paint};report.rounds.push(row);console.log('RC1165_ROUND '+JSON.stringify({choice,round,code,press,opportunities,arms,ringHits,painted:row.painted,ringPaint,miss,results:row.results}));await p.screenshot({path:out+'/result-'+round+'.png'});
  if(choice<2){await tap('#btnAgain');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='lobby');assert.equal((await read()).room.code,code);}
 }
 const [none,first,second]=report.rounds;const two=x=>x.opportunities.some(o=>o.number===1&&o.minDistance<=2.3&&o.separated)&&x.opportunities.some(o=>o.number===2&&o.minDistance<=2.3);
 const gate={threeRounds:report.rounds.length===3,baselineTwo:two(none),firstChoice:!!first.press&&first.arms.length===1,secondChoice:!!second.press&&second.arms.length===1&&two(second),actualRingHit:report.rounds.some(x=>x.painted.length>0&&x.ringPaint),explicitMiss:report.rounds.some(x=>x.miss)};
 report.gate=gate;report.errors=errors;console.log('RC1165_GATE '+JSON.stringify(gate));assert.deepEqual(errors.filter(e=>!/WebGL|Error creating WebGL context/i.test(e)),[]);if(!Object.values(gate).every(Boolean))console.log('RC1165_STOP natural exchange choices not demonstrated; no reroll or deploy');else console.log('RC1165_CANDIDATE technical exchange comparison; human readability and replay desire unverified');
}finally{await fs.writeFile(out+'/results.json',JSON.stringify(report,null,2));await ctx?.close();await browser?.close();server.kill();}
