import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
const out='captures-nextgen/rc1150',url='http://127.0.0.1:31996',sleep=ms=>new Promise(r=>setTimeout(r,ms));
await fs.mkdir(out,{recursive:true});
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31996',HOST:'127.0.0.1'},stdio:'inherit'});
let browser,ctx;const report={rule:'Three predeclared normal-entry rounds, ordinary direction only. Baseline outward, center outward, center inward. Same room and build, no seed/reroll, no AI changes or state-based input. Technical evidence only.',rounds:[]};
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
 const initial=await read(),code=initial.room.code,own=initial.ownId;
 for(const spec of [{on:false,dir:'ArrowDown'},{on:true,dir:'ArrowDown'},{on:true,dir:'ArrowUp'}]){
  await p.locator('#centerTrial').setChecked(spec.on);await wait(on=>!!window.SPINBREAK_3D_BRIDGE.getMeta().room?.centerTrial===on,spec.on);
  await tap('#dynamicOverlayBtn');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='playing');
  const meta=await read(),round=meta.room.round;await wait(round=>window.SPINBREAK_3D_BRIDGE.getMeta().latest?.round===round,round);
  assert.equal(meta.room.code,code);assert.equal((await read()).latest.fighters.length,3);
  await p.keyboard.down(spec.dir);await sleep(1600);await p.keyboard.up(spec.dir);
  await p.screenshot({path:out+'/early-'+round+'.png'});
  await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='results',null,30000);
  await wait(()=>!document.getElementById('centerOverlay').classList.contains('hidden')&&document.querySelectorAll('#centerOverlay .result-row').length===3,null,10000);
  const end=await read(),frames=wire.filter(e=>e.t==='tick'&&e.round===round),events=wire.filter(e=>e.t==='event'&&e.round===round),row={...spec,round,code,time:end.latest?.time,results:end.room.results,frames,events};
  report.rounds.push(row);assert.equal(row.results.length,3);assert(row.time<=20.1);
  if(!spec.on){assert(frames.every(f=>!f.centerControl));assert(row.results.every(x=>x.controlTicks===undefined));}
  else{
   assert(frames.every(f=>f.centerControl));const seq=frames.map(f=>({time:f.time,...f.centerControl,actors:f.fighters.map(p=>({id:p.id,alive:p.alive,x:p.x,y:p.y,spin:p.spin}))}));
   let invalid=0,interrupts=[],changes=[],last=null;
   for(const v of seq){
    if(v.inside.length!==1&&v.owner!==null||v.inside.length===1&&v.owner!==v.inside[0])invalid++;
    if(last){for(const id of Object.keys(v.ticks)){const diff=v.ticks[id]-last.ticks[id];if(diff<0||diff>1||diff===1&&v.owner!==id)invalid++;}
     if(last.owner==='bot1'&&v.inside.includes('bot1')&&v.inside.includes(own)&&!v.owner)interrupts.push(v.time);
     if(last.owner!==v.owner||JSON.stringify(last.inside)!==JSON.stringify(v.inside))changes.push({time:v.time,inside:v.inside,owner:v.owner,ticks:v.ticks});
    }last=v;
   }
   assert.equal(invalid,0);assert.deepEqual(row.results.map(x=>x.rank),[1,2,3]);
   const lastFrame=frames.at(-1);for(const r of row.results)assert.equal(r.controlTicks,lastFrame.centerControl.ticks[r.id]);
   const ordered=row.results.map(r=>({r,actor:lastFrame.fighters.find(x=>x.id===r.id)}));for(let i=1;i<ordered.length;i++){const a=ordered[i-1],b=ordered[i];assert(Number(a.actor.alive)>=Number(b.actor.alive));if(a.actor.alive&&b.actor.alive)assert(a.r.controlTicks>=b.r.controlTicks);}
   row.interrupts=interrupts;row.changes=changes;row.contestedSamples=seq.filter(x=>x.inside.length>1).length;row.ownSamples=seq.filter(x=>x.owner===own).length;row.firstTwoSeconds=seq.filter(x=>x.time<=2.1).at(-1)?.ticks;row.earlyInside=seq.filter(x=>x.time<=2.1&&x.inside.includes(own)).length;
  }
  console.log('RC1150_ROUND '+JSON.stringify({on:row.on,dir:row.dir,round,time:row.time,results:row.results,interrupts:row.interrupts,contestedSamples:row.contestedSamples,ownSamples:row.ownSamples,firstTwoSeconds:row.firstTwoSeconds,earlyInside:row.earlyInside,changes:row.changes}));
  await p.screenshot({path:out+'/result-'+round+'.png'});
  if(report.rounds.length<3){await tap('#btnAgain');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='lobby');}
 }
 const [,outer,inner]=report.rounds;const gate={interruption:outer.interrupts.length+inner.interrupts.length>0,choice:inner.earlyInside>outer.earlyInside&&inner.earlyInside-outer.earlyInside>=9,ownOccupation:inner.ownSamples>0,notAlwaysContested:[outer,inner].every(r=>r.contestedSamples<r.frames.length*.9)};
 report.gate=gate;report.errors=errors;console.log('RC1150_GATE '+JSON.stringify(gate));
 assert.deepEqual(errors.filter(e=>!/WebGL|Error creating WebGL context/i.test(e)),[]);
 assert(Object.values(gate).every(Boolean),'Natural choice not demonstrated; do not deploy or reroll');console.log('RC1150_TECH_PASS not human play or visual acceptance');
}finally{await fs.writeFile(out+'/results.json',JSON.stringify(report,null,2));await ctx?.close();await browser?.close();server.kill();}
