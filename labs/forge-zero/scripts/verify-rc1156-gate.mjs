import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import vm from 'node:vm';
const require=createRequire(import.meta.url),GATE=require('../../../short-forge-gate.cjs'),PHYSICS=require('../../../physics3d.js'),SHORT=require('../../../short-score.cjs'),{TOPS,PARTS,validBuild,validLaunch,ko,finish,publicRoom}=require('../../../server.js');
const out='captures-nextgen/rc1166',url='http://127.0.0.1:31996',sleep=ms=>new Promise(r=>setTimeout(r,ms));
await fs.mkdir(out,{recursive:true});
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31996',HOST:'127.0.0.1'},stdio:'inherit'});
let browser,ctx;const report={rule:'Three normal entry same-side launches: original face, early flip, avoid. No reroll, injected pose or new target.',rounds:[]};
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
 assert(!await p.locator('#boardTrial').isChecked());await p.locator('#boardTrial').check();await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.boardTrial);
 await tap('#duelOpeningChoices button[data-route="side"]');await wait(()=>{const m=window.SPINBREAK_3D_BRIDGE.getMeta(),a=m.room.players.find(p=>p.id===m.ownId);return a.launch.power===100&&a.launch.angle===-30&&a.launch.lane===1;});
 const initial=await read(),code=initial.room.code,own=initial.ownId;let roster=null,spawn=null;
 await p.evaluate(()=>{window.__boardPaint=[];function sample(){const d=window.SPINBREAK_SPIN_DIAGNOSTICS;if(d?.renderer==='2d'&&d.guideBoard)window.__boardPaint.push({round:d.round,time:d.time,...d.guideBoard});requestAnimationFrame(sample);}requestAnimationFrame(sample);});
 for(const mode of ['original','flipped','avoid']){
  await tap('#dynamicOverlayBtn');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='playing');const start=await read(),round=start.room.round;assert.equal(start.room.code,code);assert(start.room.boardTrial);
  await wait(r=>window.SPINBREAK_3D_BRIDGE.getMeta().latest?.round===r,round);
  const first=wire.find(e=>e.t==='tick'&&e.round===round),load=first.fighters.map(f=>({id:f.id,top:f.top,build:f.build,launch:f.launch})),positions=first.fighters.map(f=>({id:f.id,x:f.x,y:f.y,vx:f.vx,vy:f.vy}));if(roster){assert.deepEqual(load,roster);assert.deepEqual(positions,spawn);}else{roster=load;spawn=positions;}assert.equal(load.find(f=>f.id===own).launch.angle,-30);assert.equal(first.geometry.guideBoard.face,0);
  let input=null;
  if(mode!=='original'){await p.keyboard.press('Space');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().latest?.geometry?.guideBoard?.face===1,null,5000);}
  if(mode==='avoid'){const m=await read();input={at:m.latest.time,direction:'left',duration:2200};await p.keyboard.down('ArrowLeft');await sleep(2200);await p.keyboard.up('ArrowLeft');}
  await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='results',null,30000);await wait(()=>!document.getElementById('centerOverlay').classList.contains('hidden'),null,12000);
  const end=await read(),ev=wire.filter(e=>e.t==='event'&&e.round===round),frames=wire.filter(e=>e.t==='tick'&&e.round===round),paint=await p.evaluate(r=>window.__boardPaint.filter(x=>x.round===r),round),acks=wire.filter(e=>e.t==='board_ack'&&e.round===round),flips=ev.filter(e=>e.kind==='guide_flip'),contacts=ev.filter(e=>e.kind==='guide_contact').map(e=>e.guideContact),ownContacts=contacts.filter(c=>c.id===own),c=ownContacts[0],hits=ev.filter(e=>e.kind==='hit'&&[e.id,e.otherId].includes(own)),lane=ev.filter(e=>e.id===own&&e.kind==='rail_exit');
  const after=c?frames.filter(f=>f.time>=c.at+.15&&f.time<=c.at+.55).map(f=>{const p=f.fighters.find(a=>a.id===own),b=f.fighters.find(a=>a.id==='bot0');return {time:f.time,x:p.x,y:p.y,vx:p.vx,vy:p.vy,alive:p.alive,enemyDistance:Math.hypot(p.x-b.x,p.y-b.y)/40};}):[],nextHit=c?hits.find(h=>h.at>c.at+.15&&h.at<=c.at+4&&h.contact?.approach>=1.5&&h.contact?.alignment>=.5):null;
  const row={mode,round,code,positions,input,acks,flips,contacts,ownContacts,lane,hits,nextHit,after,boardSparks:!!c&&paint.some(p=>p.contactSeq===c.seq&&p.sparks>0),facePaint:paint.some(p=>p.face===(mode==='original'?0:1)),results:end.room.results,frames,events:ev,paint};report.rounds.push(row);console.log('RC1166_ROUND '+JSON.stringify({mode,round,code,positions,input,acks,flips:flips.length,contacts,lane:lane.map(e=>({at:e.at,side:e.side})),after:after.filter((_,i)=>i%4===0),nextHit:nextHit?{at:nextHit.at,seq:nextHit.seq}:null,boardSparks:row.boardSparks,facePaint:row.facePaint,results:row.results}));await p.screenshot({path:out+'/result-'+round+'.png'});
  if(mode!=='avoid'){await tap('#btnAgain');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='lobby');assert.equal((await read()).room.code,code);}
 }
 const [a,b,c]=report.rounds,A=a.ownContacts[0],B=b.ownContacts[0],angle=(v,w)=>Math.acos(Math.max(-1,Math.min(1,(v[0]*w[0]+v[1]*w[1])/Math.max(.00001,Math.hypot(...v)*Math.hypot(...w)))))*180/Math.PI;
 const incomingAngle=A&&B?angle(A.before,B.before):null,exitAngle=A&&B?angle(A.after,B.after):null,gate={threeRounds:report.rounds.length===3,realRepeatContact:!!A&&!!B,incomingComparable:incomingAngle!==null&&incomingAngle<=25,visibleDifference:exitAngle!==null&&exitAngle>=25,boardPaint:a.facePaint&&b.facePaint&&a.boardSparks&&b.boardSparks,avoid:!c.ownContacts.length,actualReengage:!!b.nextHit};
 report.gate=gate;report.angles={incomingAngle,exitAngle};report.errors=errors;console.log('RC1166_GATE '+JSON.stringify({gate,incomingAngle,exitAngle}));assert.deepEqual(errors.filter(e=>!/WebGL|Error creating WebGL context/i.test(e)),[]);if(!Object.values(gate).every(Boolean))console.log('RC1166_STOP natural routing choice not demonstrated; no reroll or deploy');else console.log('RC1166_CANDIDATE physical route comparison only, human playability unverified');
}finally{await fs.writeFile(out+'/results.json',JSON.stringify(report,null,2));await ctx?.close();await browser?.close();server.kill();}
