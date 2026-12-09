import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
const out='captures-nextgen/rc1149',url='http://127.0.0.1:31996',sleep=ms=>new Promise(r=>setTimeout(r,ms));
await fs.mkdir(out,{recursive:true});
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31996',HOST:'127.0.0.1'},stdio:'inherit'});
let browser,ctx;const report={rule:'Four predeclared ordinary rounds, no seed/reroll, no position-based input or opening cast. A/B alternated; normal real-time video, not subjective acceptance.',rounds:[]};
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
 assert.equal(await p.locator('#shortOpponent').inputValue(),'pursuit');assert(!await p.locator('#pushTraceTrial').isVisible());
 await p.selectOption('#shortOpponent','dual');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.shortOpponent==='dual');
 assert(await p.locator('#pushTraceTrial').isChecked());
 await p.evaluate(()=>{window.__pushFrames=[];const c=window.SPINBREAK_CUES,draw=c.draw.bind(c);c.draw=(s,...args)=>{const v=draw(s,...args),d=window.SPINBREAK_SPIN_DIAGNOSTICS;if(s.room?.status==='playing'&&d?.renderer==='2d'&&s.room.shortOpponent==='dual'){window.__pushFrames.push({round:s.room.round,time:d.time,wall:performance.now(),heat:d.blastHeat,marks:d.blastTrace||[],actors:d.actors});}return v;};});
 const init=await read(),code=init.room.code,own=init.ownId;
 for(const spec of [{on:false,at:4.3,dir:'ArrowRight'},{on:true,at:4.3,dir:'ArrowRight'},{on:false,at:6.2,dir:'ArrowLeft'},{on:true,at:6.2,dir:'ArrowLeft'}]){
  await p.locator('#pushTraceTrial').setChecked(spec.on);
  await tap('#dynamicOverlayBtn');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='playing');
  const meta=await read(),round=meta.room.round;
  await wait(round=>window.SPINBREAK_3D_BRIDGE.getMeta().latest?.round===round,round);
  assert.equal(meta.room.code,code);assert.equal((await read()).latest.fighters.length,3);
  // No opening hit and no game-state timing advice. All rounds use the
  // same predeclared ordinary hold, release and delayed J input.
  await p.keyboard.down(spec.dir);await sleep(550);await p.keyboard.up(spec.dir);
  await sleep(Math.max(0,(spec.at-.55)*1000));
  await p.keyboard.press('j');
  await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='results',null,30000);
  await wait(()=>!document.getElementById('centerOverlay').classList.contains('hidden')&&document.querySelectorAll('#centerOverlay .result-row').length===3,null,10000);
  const end=await read(),frames=await p.evaluate(round=>window.__pushFrames.filter(f=>f.round===round),round);
  const events=wire.filter(e=>e.t==='event'&&e.round===round),skills=events.filter(e=>e.kind==='skill'&&e.id===own&&e.blastHeat),aiHits=events.filter(e=>e.kind==='hit'&&e.id!==own&&e.otherId!==own&&e.id?.startsWith('bot')&&e.otherId?.startsWith('bot'));
  const row={...spec,round,code,time:end.latest?.time,skills,aiHits,frames,results:end.room.results};report.rounds.push(row);
  const receipts=new Map(skills.map(e=>[e.seq,e]));let invalid=0;const seen=new Set();
  for(const f of frames)for(const m of f.marks){
   const e=receipts.get(m.seq),q=e?.blastHeat.pushed.find(q=>q.id===m.id),n=q?Math.hypot(q.dv[0],q.dv[2]):0;
   if(!q||n<=.01||Math.abs(m.heading[0]-q.dv[0]/n)>1e-6||Math.abs(m.heading[1]-q.dv[2]/n)>1e-6||spec.on!==!!m.anchored||spec.on&&(m.center.x!==q.x||m.center.y!==q.y||m.age>=.26))invalid++;
   seen.add(m.seq+':'+m.id);
  }
  row.invalid=invalid;row.shown=[...seen];console.log('RC1149_ROUND '+JSON.stringify({on:spec.on,at:spec.at,round,time:row.time,skills,aiHits:aiHits.length,shown:row.shown,invalid,frames:frames.length}));
  await p.screenshot({path:out+'/result-'+round+'.png'});
  if(report.rounds.length<4){await tap('#btnAgain');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='lobby');}
 }
 const valid=r=>r.skills.filter(e=>e.at>=3&&e.blastHeat.pushed.some(q=>Math.hypot(q.dv[0],q.dv[2])>.01));
 const on=report.rounds.filter(r=>r.on),off=report.rounds.filter(r=>!r.on);
 const shown=r=>valid(r).some(e=>e.blastHeat.pushed.filter(q=>Math.hypot(q.dv[0],q.dv[2])>.01).every(q=>r.shown.includes(e.seq+':'+q.id)));
 const summary={onMid:on.some(shown),offMid:off.some(shown),miss:report.rounds.some(r=>r.skills.some(e=>e.at>=3&&e.blastHeat.pushed.length===0)),aiCollision:report.rounds.some(r=>r.aiHits.length>0),invalid:report.rounds.reduce((n,r)=>n+r.invalid,0)};
 report.summary=summary;report.errors=errors;console.log('RC1149_GATE '+JSON.stringify(summary));
 assert.deepEqual(errors.filter(e=>!/WebGL|Error creating WebGL context/i.test(e)),[]);
 assert(summary.invalid===0&&summary.onMid&&summary.offMid&&summary.miss&&summary.aiCollision,'No complete natural midround comparison; do not deploy or reroll');
 console.log('RC1149_TECH_PASS not a readability or fun claim');
}finally{await fs.writeFile(out+'/results.json',JSON.stringify(report,null,2));await ctx?.close();await browser?.close();server.kill();}
