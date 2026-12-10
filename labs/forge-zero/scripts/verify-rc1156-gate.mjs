import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import vm from 'node:vm';
const require=createRequire(import.meta.url),GATE=require('../../../short-forge-gate.cjs'),PHYSICS=require('../../../physics3d.js'),SHORT=require('../../../short-score.cjs'),{TOPS,PARTS,validBuild,validLaunch,ko,finish,publicRoom}=require('../../../server.js');
const out='captures-nextgen/rc1176',url='http://127.0.0.1:31996',sleep=ms=>new Promise(r=>setTimeout(r,ms));
await fs.mkdir(out,{recursive:true});
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31996',HOST:'127.0.0.1'},stdio:'inherit'});
let browser,ctx;const report={rule:'One ordinary FFA and one team match, same naturally drawn roster; choose split engagement from a visible live ally pursuit. No fixed-time cast or reroll.',rounds:[]};
try{
 let healthy=false;for(let i=0;i<120;i++){try{healthy=(await(await fetch(url+'/health')).json()).version==='11.0-rc1.138';if(healthy)break;}catch{}await sleep(100);}assert(healthy);
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--disable-webgl']});
 ctx=await browser.newContext({viewport:{width:1348,height:936},recordVideo:{dir:out,size:{width:1348,height:936}}});
 const p=await ctx.newPage(),wire=[],sent=[],errors=[];p.on('pageerror',e=>errors.push(e.message));
 p.on('websocket',ws=>{ws.on('framereceived',f=>{try{wire.push(JSON.parse(String(f.payload)));}catch{}});ws.on('framesent',f=>{try{sent.push(JSON.parse(String(f.payload)));}catch{}});});
 const wait=(f,a,t=30000)=>p.waitForFunction(f,a,{timeout:t,polling:50}),tap=id=>p.locator(id).click({timeout:20000}),read=()=>p.evaluate(()=>window.SPINBREAK_3D_BRIDGE.getMeta());
 await p.goto(url);await wait(()=>window.SPINBREAK_BOOT?.state.catalog==='ready'&&!document.getElementById('btnCreate').disabled);
 await wait(()=>!window.SPIN3D_READY&&window.SPINBREAK_BOOT?.state.renderer==='failed',null,90000);
 await tap('#overlayPlay');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.code);
 await p.selectOption('#botCount','3');await p.selectOption('#chaosSelect','off');await p.selectOption('#arenaSelect','colosseum');
 await p.locator('.settings-fold summary').click();await p.locator('#graphicsQuality').selectOption({label:'流暢'});await p.locator('#combatText').uncheck();await p.locator('.settings-fold summary').click();
 await p.locator('.workshop-fold summary').click();await p.selectOption('#bladeSelect','phoenix');await p.selectOption('#ratchetSelect','wide7');await p.selectOption('#bitSelect','taper');await p.selectOption('#coreSelect','alloy');await p.locator('.workshop-fold summary').click();
 const initial=await read(),code=initial.room.code,own=initial.ownId;assert.equal(initial.room.bots,3);assert(!initial.room.shortMode);assert.equal(initial.room.chaos,false);assert(!await p.locator('#quadTrial').isChecked());assert(!await p.locator('#teamTrial').isChecked());
 await p.evaluate(()=>{window.__teamFrames=[];function sample(){const d=window.SPINBREAK_SPIN_DIAGNOSTICS;if(d?.renderer==='2d'&&d.actors?.some(a=>a.teamMark))window.__teamFrames.push({round:d.round,time:d.time,actors:d.actors.map(a=>({id:a.id,team:a.team,mark:a.teamMark,alive:a.alive}))});requestAnimationFrame(sample);}requestAnimationFrame(sample);});
 let roster=null;
 for(const mode of ['ffa','team']){
  if(mode==='team'){await p.locator('.settings-fold summary').click();await p.locator('#teamTrial').check();await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.teamTrial);await p.locator('.settings-fold summary').click();assert((await p.locator('#centerOverlay .overlay-sub').textContent()).includes('你＋烈焰機神'));await p.screenshot({path:out+'/team-pairing.png'});}
  await tap('#dynamicOverlayBtn');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='playing');const start=await read(),round=start.room.round;assert.equal(start.room.code,code);assert.equal(!!start.room.teamTrial,mode==='team');
  await wait(r=>{const d=window.SPINBREAK_SPIN_DIAGNOSTICS;return d?.renderer==='2d'&&d.round===r&&d.actors?.length===4;},round);
  const first=wire.find(e=>e.t==='tick'&&e.round===round),load=first.fighters.map(a=>({id:a.id,top:a.top,build:a.build,launch:a.launch,mass:a.mass,contactRadius:a.contactRadius}));if(roster)assert.deepEqual(load,roster);else roster=load;
  let choice=null;
  for(let i=0;i<1500;i++){const m=await p.evaluate(()=>{const b=window.SPINBREAK_3D_BRIDGE,meta=b.getMeta(),v=b.getState();return {room:meta.room,latest:meta.latest,visual:v.latest,draw:window.SPINBREAK_SPIN_DIAGNOSTICS};});const me=m.latest?.fighters?.find(f=>f.id===own),vm=m.visual?.fighters?.find(f=>f.id===own),bots=m.visual?.fighters?.filter(f=>f.id!==own&&f.alive)||[];if(m.room.status!=='playing')break;if(!me?.alive){await sleep(65);continue;}
   if(choice||!vm?.alive||!me.chargeAvailable||me.rail||me.actionBlocked){await sleep(65);continue;}
   const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)/40,ally=bots.find(b=>b.id==='bot0'),ev=wire.filter(e=>e.t==='event'&&e.round===round),ch=mode==='team'&&ally?ev.findLast(e=>e.kind==='charge'&&e.id===ally.id&&e.at<=m.visual.time&&m.visual.time-e.at<=.75):null,engaged=ch&&bots.find(b=>b.id===ch.targetId&&b.id!=='bot0'),other=engaged&&bots.find(b=>b.id!=='bot0'&&b.id!==engaged.id);
   const marks=m.draw?.actors||[],separated=other&&engaged&&dist(other,engaged)>1.7&&dist(other,ally)>1.6;
   const candidate=mode==='ffa'?bots.filter(b=>dist(vm,b)>=1.4&&dist(vm,b)<=3.6).sort((a,b)=>dist(vm,a)-dist(vm,b))[0]:ally?.charging&&engaged&&other&&dist(ally,engaged)<=2.8&&separated&&dist(vm,other)>=1.4&&dist(vm,other)<=3.6&&marks.some(a=>a.id===ally.id&&a.teamMark==='double-steel-notch')?other:null;
   if(candidate){choice={time:m.visual.time,rawTime:m.latest.time,owner:[vm.x,vm.y],target:candidate.id,targetPos:[candidate.x,candidate.y],distance:dist(vm,candidate),ally:ally?{id:ally.id,x:ally.x,y:ally.y}:null,allyCharge:ch||null,engaged:engaged?{id:engaged.id,x:engaged.x,y:engaged.y,distance:dist(ally,engaged)}:null,actors:bots.map(b=>({id:b.id,x:b.x,y:b.y,charging:b.charging}))};
    // Real normal canvas target click, then the existing Space action.
    const rect=await p.locator('#stage').boundingBox();await p.mouse.click(rect.x+rect.width/2+candidate.x*rect.width/1000,rect.y+rect.height/2+candidate.y*rect.width/1000);choice.selected=(await read()).targetId;await p.screenshot({path:out+'/'+mode+'-choice.png'});await p.keyboard.press('Space');
   }await sleep(65);
  }
  await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='results',null,110000);await wait(()=>!document.getElementById('centerOverlay').classList.contains('hidden'),null,15000);
  const end=await read(),ev=wire.filter(e=>e.t==='event'&&e.round===round),frames=wire.filter(e=>e.t==='tick'&&e.round===round),requests=sent.filter(e=>e.t==='input'&&e.charge===true&&e.requestId?.startsWith(round+':')),acks=wire.filter(e=>e.t==='charge_ack'&&e.round===round),charge=ev.find(e=>e.kind==='charge'&&e.id===own),hits=ev.filter(e=>e.kind==='hit'&&[e.id,e.otherId].includes(own)),ack=acks.find(a=>a.accepted&&requests.some(q=>q.requestId===a.requestId)),hit=charge&&ack&&charge.at===ack.at?hits.find(e=>e.at>=charge.at&&e.at-charge.at<=.7501):null,team=id=>id===own||id==='bot0'?0:1,aiCharges=ev.filter(e=>e.kind==='charge'&&e.id!==own),wrong=mode==='team'?aiCharges.filter(e=>team(e.id)===team(e.targetId)):[],friendly=mode==='team'?ev.filter(e=>e.kind==='hit'&&team(e.id)===team(e.otherId)):[],paint=await p.evaluate(r=>window.__teamFrames.filter(a=>a.round===r),round);
  const victim=hit&&(hit.id===own?hit.otherId:hit.id),sign=hit?.id===own?1:-1,pre=hit&&(sign===1?hit.contact?.otherBefore:hit.contact?.before),post=hit&&(sign===1?hit.contact?.otherAfter:hit.contact?.after),outward=pre&&post&&Number.isFinite(hit.dx)&&Number.isFinite(hit.dz)?sign*((post[0]-pre[0])*hit.dx+(post[1]-pre[1])*hit.dz):null;
  const tracks=hit?frames.filter(f=>f.time>=hit.at&&f.time<=hit.at+.5).filter((_,i)=>i%3===0).map(f=>({time:f.time,actors:f.fighters.map(a=>({id:a.id,x:a.x,y:a.y,vx:a.vx,vy:a.vy,alive:a.alive}))})):[],marked=paint.some(f=>[own,'bot0'].every(id=>f.actors.some(a=>a.id===id&&a.mark==='double-steel-notch'))&&['bot1','bot2'].every(id=>f.actors.some(a=>a.id===id&&a.mark==='steel-chevron')));
  assert(!wrong.length);if(mode==='team'){assert(end.room.teamOutcome);assert(end.room.results.every(x=>x.team===team(x.id)));const w=end.room.teamOutcome.winner;assert(end.room.results.every(x=>x.rank===(w===null||x.team===w?1:2)));}
  const summary={mode,code,round,roster:load,choice,requests,acks,charge:charge||null,hit:hit||null,victim,outward,tracks,marked,aiCharges:aiCharges.map(e=>({at:e.at,id:e.id,target:e.targetId})),friendlyContacts:friendly.map(e=>({at:e.at,id:e.id,other:e.otherId})),outcome:end.room.teamOutcome||null,results:end.room.results,reason:!choice?'no natural readable opportunity':!ack?'Space not accepted':!hit?'no physical contact in the accepted window':victim!==choice.target?'contact with different rotor':'selected contact observed'};
  report.rounds.push({...summary,frames,events:ev,paint});console.log('RC1176_ROUND '+JSON.stringify(summary));await p.screenshot({path:out+'/result-'+mode+'.png'});
  if(mode==='ffa'){await tap('#dynamicOverlayBtn');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='lobby');assert.equal((await read()).room.code,code);}
 }
 const [a,b]=report.rounds,gate={twoRounds:report.rounds.length===2,marked:b.marked,choice:!!b.choice?.engaged&&b.choice.selected===b.choice.target,accepted:!!b.acks.find(x=>x.accepted)&&b.charge?.targetId===b.choice?.target,actualChosenContact:!!b.hit&&b.victim===b.choice?.target&&b.hit.chargedIds?.includes(own)&&b.hit.contact?.approach>0&&b.hit.contact?.rebound>0&&b.outward>.65};report.gate=gate;report.errors=errors;console.log('RC1176_GATE '+JSON.stringify(gate));assert.deepEqual(errors.filter(e=>!/WebGL|Error creating WebGL context/i.test(e)),[]);console.log(Object.values(gate).every(Boolean)?'RC1176_CAPTURE review normal-speed video; human tactical readability unverified':'RC1176_STOP no verified natural team choice; no reroll or deploy');
}finally{await fs.writeFile(out+'/results.json',JSON.stringify(report,null,2));await ctx?.close();await browser?.close();server.kill();}
