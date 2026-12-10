import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';

const require=createRequire(import.meta.url),BOWL=require('../../../public/colosseum-layout.js');
const out='captures-nextgen/rc1160',url='http://127.0.0.1:31996',sleep=ms=>new Promise(r=>setTimeout(r,ms));
await fs.mkdir(out,{recursive:true});
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31996',HOST:'127.0.0.1'},stdio:'inherit'});
let browser,ctx;const report={rule:'Two normal-entry same-room rounds, matched start and one coarse inward direction after first separation. No seed, reroll, forced contacts or player preference claim.',rounds:[]};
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
 assert(!await p.locator('#bowlTrial').isChecked());
 const init=await read(),code=init.room.code,own=init.ownId;
 let load=null;
 for(const on of [false,true]){
  await p.locator('#bowlTrial').setChecked(on);await wait(on=>!!window.SPINBREAK_3D_BRIDGE.getMeta().room?.bowlTrial===on,on);await tap('#dynamicOverlayBtn');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='playing');
  const m=await read(),round=m.room.round;assert.equal(m.room.code,code);await wait(r=>window.SPINBREAK_3D_BRIDGE.getMeta().latest?.round===r,round);
  const ticks=()=>wire.filter(e=>e.t==='tick'&&e.round===round),events=()=>wire.filter(e=>e.t==='event'&&e.round===round),qual=e=>e.kind==='hit'&&[e.id,e.otherId].includes(own)&&[e.id,e.otherId].includes('bot0')&&e.contact?.approach>=1.5&&e.contact?.alignment>=.5&&e.force>=38;
  const first=ticks()[0],roster=first.fighters.map(f=>({id:f.id,top:f.top,build:f.build,launch:f.launch}));
  if(load)assert.deepEqual(roster,load);else load=roster;assert.equal(roster.find(f=>f.id==='bot0').build.paint,'#72bde8');
  assert.equal(!!first.geometry.bowl,on);assert(!first.forgeGate);assert.equal(await p.locator('#combatText').isChecked(),false);
  await p.screenshot({path:out+'/start-'+round+'.png'});
  // One same coarse inward choice after a real separation, without Space/J/K
  // or targeting. A 250ms screen-centre quadrant proxy; not a human test.
  let input=null;
  for(let i=0;i<90;i++){
   const state=await read();if(state.room.status==='results')break;
   const hit=events().find(qual),d=state.latest;
   const me=d?.fighters?.find(f=>f.id===own),bot=d?.fighters?.find(f=>f.id==='bot0');
   if(hit&&me?.alive&&bot?.alive&&d.time>hit.at+.5&&Math.hypot(me.x-bot.x,me.y-bot.y)>96&&Math.hypot(me.x,me.y)>132){
    const dir=Math.abs(me.x)>Math.abs(me.y)?(me.x>0?'ArrowLeft':'ArrowRight'):(me.y>0?'ArrowUp':'ArrowDown');
    input={at:d.time,dir,x:me.x,y:me.y};await p.keyboard.down(dir);await sleep(800);await p.keyboard.up(dir);break;
   }
   await sleep(250);
  }
  await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='results',null,30000);
  await wait(()=>!document.getElementById('centerOverlay').classList.contains('hidden')&&document.getElementById('centerOverlay').classList.contains('short-rematch'),null,12000);
  const frames=ticks(),ev=events(),hits=ev.filter(qual),end=await read(),firstHit=hits[0],independent=[];
  // Require actual re-separation by >2.4m between distinct qualifying hits,
  // not the 190ms per-pair event debounce or continuous rubbing.
  let previous=firstHit;
  for(const h of hits.slice(1)){
   if(h.at-previous.at>.5&&frames.some(f=>f.time>previous.at&&f.time<h.at&&f.fighters.length===2&&f.fighters.every(p=>p.alive)&&Math.hypot(f.fighters[0].x-f.fighters[1].x,f.fighters[0].y-f.fighters[1].y)>96)){independent.push({at:h.at,after:previous.at,seq:h.seq});}
   previous=h;
  }
  // Observational slope turns only, away from contacts/walls and away from
  // the applied direction interval. Not proof of player choice or causality.
  const returns=[];
  for(const id of [own,'bot0'])for(let i=1;i<frames.length;i++){
   const a=frames[i-1],b=frames[i],p=a.fighters.find(f=>f.id===id),q=b.fighters.find(f=>f.id===id);
   if(!p?.alive||!q?.alive||!firstHit||b.time<=firstHit.at||p.rail||q.rail)continue;
   const rad=f=>Math.hypot(f.x,f.y),out=f=>(f.x*f.vx+f.y*f.vy)/Math.max(1,rad(f))/40;
   if(BOWL.bowlHeight(p.x/40,p.y/40)>.06&&BOWL.bowlHeight(q.x/40,q.y/40)>.06&&out(p)>0&&out(q)<=0&&!ev.some(e=>['hit','wall','rail','return','rail_exit','charge','skill'].includes(e.kind)&&[e.id,e.otherId].includes(id)&&Math.abs(e.at-b.time)<.25)&&!(input&&id===own&&b.time>=input.at-.1&&b.time<=input.at+1.1))returns.push({id,time:b.time,radius:rad(q)/40,outBefore:out(p),outAfter:out(q)});
  }
  const exits=ev.filter(e=>e.kind==='ko'&&e.reason==='擊出場外'),row={on,round,code,roster,input,firstHit:firstHit?.at??null,hits:hits.map(h=>({at:h.at,seq:h.seq,approach:h.contact.approach})),independent,returns,exits,finish:frames.at(-1)?.time,results:end.room.results,frames,events:ev};
  report.rounds.push(row);console.log('RC1160_ROUND '+JSON.stringify({on,round,input,firstHit:row.firstHit,hits:row.hits,independent,returns,exits,finish:row.finish,results:row.results}));
  await p.screenshot({path:out+'/result-'+round+'.png'});
  if(!on){await tap('#btnAgain');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='lobby');}
 }
 const [off,on]=report.rounds;const gate={twoRounds:report.rounds.length===2,sameSetup:true,moreSeparateContacts:on.independent.length>off.independent.length,actualSlopeTurn:on.returns.length>0,coarseInput:!!off.input&&!!on.input};
 report.gate=gate;report.errors=errors;console.log('RC1160_GATE '+JSON.stringify(gate));assert.deepEqual(errors.filter(e=>!/WebGL|Error creating WebGL context/i.test(e)),[]);assert(gate.twoRounds);if(!Object.values(gate).every(Boolean))console.log('RC1160_STOP no evidence of improved natural return; no reroll or deploy');else console.log('RC1160_CANDIDATE technical improvement only; no human preference or deployment');
}finally{await fs.writeFile(out+'/results.json',JSON.stringify(report,null,2));await ctx?.close();await browser?.close();server.kill();}
