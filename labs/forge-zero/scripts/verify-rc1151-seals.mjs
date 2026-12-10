import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
const out='captures-nextgen/rc1151',url='http://127.0.0.1:31996',sleep=ms=>new Promise(r=>setTimeout(r,ms));
await fs.mkdir(out,{recursive:true});
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31996',HOST:'127.0.0.1'},stdio:'inherit'});
let browser,ctx;const report={rule:'Three predeclared normal-entry center rounds: seconds / seals / seals. Same room and build, ordinary inputs only. No seed/reroll. Real-time recording; not subjective acceptance.',rounds:[]};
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
 await p.selectOption('#shortOpponent','dual');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.shortOpponent==='dual');assert(!await p.locator('#centerTrial').isChecked());
 await p.locator('#centerTrial').check();await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.centerTrial);assert(!await p.locator('#forgeTrial').isChecked());
 const initial=await read(),code=initial.room.code,own=initial.ownId;
 for(const spec of [{on:false,dir:'ArrowUp'},{on:true,dir:'ArrowUp'},{on:true,dir:'ArrowUp'}]){
  await p.locator('#forgeTrial').setChecked(spec.on);await wait(on=>!!window.SPINBREAK_3D_BRIDGE.getMeta().room?.forgeTrial===on,spec.on);
  await tap('#dynamicOverlayBtn');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='playing');
  const meta=await read(),round=meta.room.round;await wait(round=>window.SPINBREAK_3D_BRIDGE.getMeta().latest?.round===round,round);
  assert.equal(meta.room.code,code);assert.equal((await read()).latest.fighters.length,3);
  await p.keyboard.down(spec.dir);await sleep(1600);await p.keyboard.up(spec.dir);
  // Predeclared second ordinary entry attempt, not conditional on score.
  await sleep(2300);await p.keyboard.down('ArrowUp');await sleep(1400);await p.keyboard.up('ArrowUp');
  await p.screenshot({path:out+'/early-'+round+'.png'});
  await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='results',null,30000);
  await wait(()=>!document.getElementById('centerOverlay').classList.contains('hidden')&&document.querySelectorAll('#centerOverlay .result-row').length===3,null,10000);
  const end=await read(),frames=wire.filter(e=>e.t==='tick'&&e.round===round),events=wire.filter(e=>e.t==='event'&&e.round===round),row={...spec,round,code,time:end.latest?.time,results:end.room.results,frames,events};
  report.rounds.push(row);assert.equal(row.results.length,3);assert(row.time<=20.1);
  assert(frames.every(f=>f.centerControl));
  const receipts=events.filter(e=>e.kind==='forge_seal'),lastFrame=frames.at(-1),s=lastFrame.centerControl;
  if(!spec.on){assert.equal(receipts.length,0);assert(row.results.every(x=>x.forgeSeals===undefined));assert(frames.every(f=>!f.centerControl.forge));}
  else{
   assert(frames.every(f=>f.centerControl.forge===true));
   const receiptKeys=new Set(),invalid=[];let last=null,ownedBefore=false,exited=false,reentry=false,interruptions=[];
   for(const e of receipts){
    const key=e.id+':'+e.forgeSeal;if(receiptKeys.has(key))invalid.push('duplicate:'+key);receiptKeys.add(key);
    const tick=frames.find(f=>f.time===e.at);if(!tick||tick.centerControl.owner!==e.id||tick.centerControl.ticks[e.id]!==e.forgeSeal*30)invalid.push('wrong receipt:'+key);
   }
   for(const f of frames){const v=f.centerControl,me=f.fighters.find(p=>p.id===own);
    for(const id of Object.keys(v.ticks)){if(v.seals[id]!==Math.floor(v.ticks[id]/30))invalid.push('count mismatch');if(last){const delta=v.ticks[id]-last.ticks[id];if(delta<0||delta>1||delta===1&&v.owner!==id)invalid.push('bad sample');}}
    if(v.owner===own)ownedBefore=true;
    if(ownedBefore&&me?.alive&&!v.inside.includes(own))exited=true;
    if(exited&&me?.alive&&v.inside.includes(own))reentry=true;
    if(last?.owner==='bot1'&&v.inside.includes('bot1')&&v.inside.includes(own)&&!v.owner)interruptions.push(f.time);
    last=v;
   }
   for(const [id,n] of Object.entries(s.seals))for(let k=1;k<=n;k++)assert(receiptKeys.has(id+':'+k));
   assert.deepEqual(invalid,[]);assert.deepEqual(row.results.map(x=>x.rank),[1,2,3]);
   for(const r of row.results)assert.equal(r.forgeSeals,s.seals[r.id]);
   const ordered=row.results.map(r=>({r,actor:lastFrame.fighters.find(x=>x.id===r.id)}));for(let i=1;i<ordered.length;i++){const a=ordered[i-1],b=ordered[i];assert(Number(a.actor.alive)>=Number(b.actor.alive));if(a.actor.alive&&b.actor.alive){assert(a.r.forgeSeals>=b.r.forgeSeals);if(a.r.forgeSeals===b.r.forgeSeals)assert(a.actor.spin>=b.actor.spin);}}
   row.reentry=reentry;row.interruptions=interruptions;row.receipts=receipts;
  }
  console.log('RC1151_ROUND '+JSON.stringify({on:spec.on,round,time:row.time,results:row.results,receipts:row.receipts,reentry:row.reentry,interruptions:row.interruptions}));
  await p.screenshot({path:out+'/result-'+round+'.png'});
  if(report.rounds.length<3){await tap('#btnAgain');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='lobby');}
 }
 const on=report.rounds.filter(r=>r.on);const gate={ownSeal:on.some(r=>r.receipts.some(e=>e.id===own)),rivalSeal:on.some(r=>r.receipts.some(e=>e.id!==own)),reentry:on.some(r=>r.reentry),interrupt:on.some(r=>r.interruptions.length>0)};
 report.gate=gate;report.errors=errors;console.log('RC1151_GATE '+JSON.stringify(gate));
 assert.deepEqual(errors.filter(e=>!/WebGL|Error creating WebGL context/i.test(e)),[]);
 assert(Object.values(gate).every(Boolean),'Natural seal opportunity not demonstrated; do not deploy or reroll');console.log('RC1151_TECH_PASS not human play or visual acceptance');
}finally{await fs.writeFile(out+'/results.json',JSON.stringify(report,null,2));await ctx?.close();await browser?.close();server.kill();}
