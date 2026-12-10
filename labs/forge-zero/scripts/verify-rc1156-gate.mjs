import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),GATE=require('../../../short-forge-gate.cjs'),PHYSICS=require('../../../physics3d.js'),SHORT=require('../../../short-score.cjs'),{TOPS,PARTS,validBuild,validLaunch}=require('../../../server.js');
const out='captures-nextgen/rc1157',url='http://127.0.0.1:31996',sleep=ms=>new Promise(r=>setTimeout(r,ms));
await fs.mkdir(out,{recursive:true});
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31996',HOST:'127.0.0.1'},stdio:'inherit'});
let browser,ctx;const report={rule:'One normal-entry opening round; three actual painted phases, static floor labels and full speed recording. No reroll or new physics test.',rounds:[]};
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
 // Instrument actual canvas text calls, not an inferred label model.
 await p.evaluate(()=>{
  const layer=document.getElementById('combatCues').getContext('2d'),orig=layer.fillText;
  const L=window.SPINBREAK_COLOSSEUM_LAYOUT,old=L.draw2D;
  window.__gatePaint={labels:[],phases:[],latest:null};
  L.draw2D=function(ctx,quiet,g){const z=old.call(this,ctx,quiet,g);window.__gatePaint.latest=g?{phase:g.phase,colliders:g.colliders,progress:g.progress}:null;return z;};
  layer.fillText=function(txt,x,y,...rest){if(txt==='出界'||txt==='回場'){const d=window.SPINBREAK_SPIN_DIAGNOSTICS;window.__gatePaint.labels.push({round:d?.round,time:d?.time,gate:window.__gatePaint.latest,text:txt,x,y});}return orig.call(this,txt,x,y,...rest);};
 });
 const initial=await read(),code=initial.room.code;
 await p.locator('#forgeGateTrial').check();await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.forgeGateTrial);
 await tap('#dynamicOverlayBtn');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='playing');
 const round=(await read()).room.round;assert.equal((await read()).room.code,code);
 // Same broad opening input as the prior natural third round.
 await p.keyboard.down('ArrowRight');await sleep(550);await p.keyboard.up('ArrowRight');
 const shots=[];
 for(const phase of ['closed','warning','open']){
  await wait(phase=>{const m=window.SPINBREAK_3D_BRIDGE.getMeta(),d=window.SPINBREAK_SPIN_DIAGNOSTICS;return m.room?.status==='results'||(d?.renderer==='2d'&&d.forgeGate?.phase===phase&&window.__gatePaint.labels.some(x=>x.gate?.phase===phase));},phase,26000);
  const actual=await p.evaluate(()=>({d:window.SPINBREAK_SPIN_DIAGNOSTICS,room:window.SPINBREAK_3D_BRIDGE.getMeta().room,combatText:document.getElementById('combatText').checked,labels:window.__gatePaint.labels.slice(-4)}));
  if(actual.room.status==='results')break;
  assert.equal(actual.d.forgeGate.phase,phase);assert.equal(actual.d.renderer,'2d');assert(!actual.combatText);
  const labels=actual.labels;assert(labels.every(x=>x.gate?.phase===phase));assert.equal(labels.filter(x=>x.text==='回場').length,phase==='open'?0:2);assert.equal(labels.filter(x=>x.text==='出界').length,phase==='open'?4:2);
  await p.screenshot({path:out+'/'+phase+'.png'});shots.push({phase,time:actual.d.time,labels,colliders:actual.d.forgeGate.colliders});
  if(phase==='warning'){await p.keyboard.down('ArrowRight');await sleep(650);await p.keyboard.press('Space');await p.keyboard.up('ArrowRight');}
 }
 await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='results',null,30000);
 const end=await read(),frames=wire.filter(e=>e.t==='tick'&&e.round===round),events=wire.filter(e=>e.t==='event'&&e.round===round),labels=await p.evaluate(()=>window.__gatePaint.labels);
 report.rounds.push({round,code,frames,events,results:end.room.results,shots,labels});report.errors=errors;
 const gateEvents=events.filter(e=>e.kind.startsWith('forge_gate_'));console.log('RC1157_PHASES '+JSON.stringify({shots,gateEvents,time:end.latest?.time,results:end.room.results}));
 assert.deepEqual(errors.filter(e=>!/WebGL|Error creating WebGL context/i.test(e)),[]);
 assert.deepEqual(shots.map(s=>s.phase),['closed','warning','open'],'single natural round must reach all three phases; do not reroll');
 assert(shots[0].colliders>0&&shots[1].colliders===shots[0].colliders&&shots[2].colliders===0);
 assert(gateEvents.some(e=>e.kind==='forge_gate_warning'&&e.at===8)&&gateEvents.some(e=>e.kind==='forge_gate_open'&&e.at===10));
 await p.screenshot({path:out+'/result.png'});console.log('RC1157_LABEL_PASS actual painted labels and server phases; not human tactical acceptance');
}finally{await fs.writeFile(out+'/results.json',JSON.stringify(report,null,2));await ctx?.close();await browser?.close();server.kill();}
