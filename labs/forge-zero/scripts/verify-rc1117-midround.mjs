import {chromium} from 'playwright';
import fs from 'node:fs/promises';import path from 'node:path';import {spawn} from 'node:child_process';import assert from 'node:assert/strict';import {cooldownAfter} from './rc1105-cooldown.mjs';
const out=path.resolve('captures-nextgen/rc1117-midround'),url='http://127.0.0.1:31991',sleep=ms=>new Promise(r=>setTimeout(r,ms));await fs.mkdir(out,{recursive:true});
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31991',HOST:'127.0.0.1'},stdio:'inherit'});
const report={rounds:[],errors:[],rule:'one ordinary room, first opponent retained, two complete rounds. After visible first close pass and separation, react to the next broad approach; bare Space when own drift broadly faces opponent, otherwise coarse compass. Opposite Space in second round; no hidden clock or fixed intercept, no rerolls.'};
const keys=[['ArrowRight'],['ArrowRight','ArrowDown'],['ArrowDown'],['ArrowDown','ArrowLeft'],['ArrowLeft'],['ArrowLeft','ArrowUp'],['ArrowUp'],['ArrowUp','ArrowRight']];
let browser,ctx;
try{
 let healthy=false;for(let i=0;i<150;i++){try{if((await(await fetch(url+'/health')).json()).version==='11.0-rc1.117'){healthy=true;break;}}catch{}await sleep(150);}assert(healthy);
 for(const mode of ['desktop']){
  try{
   browser=await chromium.launch({headless:true,args:mode==='3d'?['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']:['--disable-webgl']});
   const viewport=mode==='mobile'?{width:900,height:500}:{width:1280,height:800};
   ctx=await browser.newContext({viewport,hasTouch:mode==='mobile',isMobile:mode==='mobile',recordVideo:{dir:out,size:viewport}});
   await ctx.addInitScript(()=>{
    localStorage.setItem('spinbreak-graphics-quality','low');localStorage.setItem('spinbreak-portrait-hint-v2','1');
    // Capture the actual mixed WebAudio output without modifying gain or timing.
    const connect=AudioNode.prototype.connect;AudioNode.prototype.connect=function(dest,...args){const ret=connect.call(this,dest,...args);if(dest===this.context.destination&&!window.__audioCapture){try{const stream=this.context.createMediaStreamDestination();connect.call(this,stream);const recorder=new MediaRecorder(stream.stream),chunks=[];recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};window.__audioCapture={recorder,chunks,started:Date.now(),mime:recorder.mimeType};recorder.start();}catch(e){window.__audioError=String(e);}}return ret;};
   });
   const p=await ctx.newPage(),wire=[],sent=[];p.on('pageerror',e=>{if(!/WebGL|Error creating WebGL context/i.test(e.message))report.errors.push(mode+': '+e.message);});
   p.on('websocket',ws=>{ws.on('framesent',f=>{try{sent.push({wall:Date.now(),...JSON.parse(String(f.payload))});}catch{}});ws.on('framereceived',f=>{try{wire.push({wall:Date.now(),...JSON.parse(String(f.payload))});}catch{}});});
   const wait=(f,a,t=35000)=>p.waitForFunction(f,a,{timeout:t,polling:50}),tap=id=>p.locator(id).click({timeout:15000}),read=()=>p.evaluate(()=>window.SPINBREAK_3D_BRIDGE.getMeta());
   await p.goto(url);await wait(()=>window.SPINBREAK_BOOT?.state.catalog==='ready'&&!document.getElementById('btnCreate').disabled);await tap('#overlayPlay');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.code);
   await p.selectOption('#botCount','1');await p.selectOption('#chaosSelect','off');await p.selectOption('#arenaSelect','colosseum');await p.selectOption('#cameraMode','arena');
   await p.locator('.settings-fold summary').click();await p.locator('#combatText').uncheck();await wait(()=>!!window.SPINBREAK_FORGE_AUDIO);
   await p.evaluate(()=>{const a=window.SPINBREAK_FORGE_AUDIO,play=a.play.bind(a);window.__sound=[];a.play=(kind,d)=>{const ok=play(kind,d);window.__sound.push({kind,d,ok,wall:Date.now()});return ok;};});
   await p.locator('#musicVolume').evaluate(el=>{el.value=0;el.dispatchEvent(new Event('input'));});
   await tap('#btnSound');await wait(()=>window.SPINBREAK_FORGE_AUDIO.diagnostics.context==='running'&&window.SPINBREAK_FORGE_AUDIO.diagnostics.decoded>0);
   await p.locator('.settings-fold summary').click();
   await p.locator('.workshop-fold summary').click();await p.selectOption('#bladeSelect','phoenix');await p.selectOption('#ratchetSelect','wide7');await p.selectOption('#bitSelect','taper');await p.selectOption('#coreSelect','alloy');await p.locator('.workshop-fold summary').click();
   await p.locator('#duelExchange').setChecked(false);await p.locator('#launchObserve').setChecked(false);await tap('#duelRouteDock button[data-route="side"]');
   const defaultOff=!(await read()).room.shortMode&&!(await p.locator('#shortScoreMode').isChecked())&&await p.locator('#shortScoreBoard').isHidden();
   if(mode==='3d')await wait(()=>window.SPIN3D_READY);
   await p.evaluate(()=>{const c=window.SPINBREAK_CUES,draw=c.draw.bind(c);window.__qa={frames:[],marks:new Map(),last:null};c.draw=(s,project,w,h)=>{const ret=draw(s,project,w,h);if(!s.latest||!['playing','results'].includes(s.room?.status))return ret;const f=s.latest,me=f.fighters.find(a=>a.id===s.ownId),bot=f.fighters.find(a=>a.id!==s.ownId),d=c.diagnostic();if(!me||!bot)return ret;const a=project(me),b=project(bot);if(!a||!b)return ret;const row={round:s.room.round,wall:performance.now(),t:f.time,a:{...a,alive:me.alive,rail:me.rail},b:{...b,alive:bot.alive,rail:bot.rail},ready:!document.getElementById('touchGuard').disabled,readiness:{authoritative:window.SPINBREAK_3D_BRIDGE.getMeta().latest?.fighters.find(f=>f.id===s.ownId)?.chargeAvailable,reason:window.SPINBREAK_3D_BRIDGE.getMeta().latest?.fighters.find(f=>f.id===s.ownId)?.chargeBlock,disabled:document.getElementById('touchGuard').disabled,key:document.getElementById('chargeKeyText').textContent,label:document.getElementById('touchGuard').textContent,opacity:document.getElementById('chargeKeyText').style.opacity,preview:window.SPINBREAK_PREVIEW_2D===true},world:[{x:me.x,y:me.y},{x:bot.x,y:bot.y}],renderer:window.SPINBREAK_SPIN_DIAGNOSTICS?.renderer||'3d',text:d.textEnabled,width:w};window.__qa.last=row;window.__qa.frames.push(row);for(const e of d.renderedEvents||[]){if(e.shape==='spin-smash-recoil-tracks'){for(const path of e.paths){const key=e.seq+':'+e.outcome+':'+path.id;window.__qa.marks.set(key,{...e,paths:[path],t:f.time,round:s.room.round});}}else{const key=e.seq+':'+e.outcome,old=window.__qa.marks.get(key);if(!old||e.slash&&!old.slash)window.__qa.marks.set(key,{...e,t:f.time,round:s.room.round});}}return ret;};});
   await p.locator('#shortScoreMode').check();await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.shortMode);
   const code=(await read()).room.code;let rival=null;
   const rounds=['near','away'];
   for(const name of rounds){
    if(name==='near')await tap('#dynamicOverlayBtn');
    await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='playing');const {room,ownId}=await read(),round=room.round;assert.equal(room.code,code);
    const decisions=[];let previous=null,lastAttempt=-Infinity,closeSeen=false,separationSeen=false,blockedTried=false;
    const screen=()=>p.evaluate(r=>{const f=window.__qa.last;if(!f||f.round!==r)return null;const {a,b,wall,ready,readiness,renderer,text,width,t,world}=f;return {a,b,wall,ready,readiness,renderer,text,width,t,world};},round);
    for(let i=0;i<850&&!wire.some(x=>x.t==='result'&&x.round===round);i++){
     const f=await screen();if(f?.a.alive&&f.b.alive&&!f.a.rail&&!f.b.rail){
      const dx=f.b.x-f.a.x,dy=f.b.y-f.a.y,dist=Math.hypot(dx,dy),closing=previous?Math.hypot(previous.b.x-previous.a.x,previous.b.y-previous.a.y)-dist:0,scale=Math.max(.5,Math.min(1.2,f.width/1050));
      // Only visible positions and existing control label decide input.
      // Observe an initial close pass, then separation, then another approach.
      const gap=Math.hypot(f.world[1].x-f.world[0].x,f.world[1].y-f.world[0].y);
      if(gap<70)closeSeen=true;if(closeSeen&&gap>120)separationSeen=true;
      const mid=separationSeen&&gap>=48&&gap<=125&&closing>1;
      const ready=f.readiness.key.includes('可出手')||f.readiness.key.includes('需方向')&&!f.readiness.disabled;
      if(name==='near'&&separationSeen&&!blockedTried&&gap<130&&f.readiness.key.includes('不可出手')){blockedTried=true;decisions.push({...f,stage:'blocked',gap,requestWall:Date.now()});await p.keyboard.press('Space');}
      const away=name==='away'&&!decisions.length&&gap>=110;
      if(ready&&(away||name==='near'&&mid)&&f.wall-lastAttempt>850&&decisions.filter(d=>d.stage!=='blocked').length<(name==='away'?1:3)){
       let aim=(Math.round(Math.atan2(dy,dx)/(Math.PI/4))+8)%8;
       const vx=previous?f.world[0].x-previous.world[0].x:0,vy=previous?f.world[0].y-previous.world[0].y:0,ax=f.world[1].x-f.world[0].x,ay=f.world[1].y-f.world[0].y,dot=(vx*ax+vy*ay)/(Math.hypot(vx,vy)*gap||1);
       if(away)aim=(aim+4)%8;else if(dot>.45&&f.readiness.key.includes('可出手'))aim=null;
       const d={...f,stage:away?'away':'mid-approach',gap,dist,closing,aim,name,away,dot,requestWall:Date.now()};decisions.push(d);lastAttempt=f.wall;
       if(aim!==null)for(const k of keys[aim])await p.keyboard.down(k);await p.keyboard.press('Space');if(aim!==null)for(const k of keys[aim])await p.keyboard.up(k);
      }
      previous=f;
     }await sleep(115);
    }
    const result=wire.find(x=>x.t==='result'&&x.round===round);assert(result,'round must settle');await wait(()=>document.getElementById('centerOverlay').classList.contains('match-results')&&!document.getElementById('centerOverlay').classList.contains('hidden'),undefined,15000);
    const ticks=wire.filter(x=>x.t==='tick'&&x.round===round),events=wire.filter(x=>x.t==='event'&&x.round===round),acks=wire.filter(x=>x.t==='charge_ack'&&x.round===round);
    const load=ticks[0]?.fighters?.map(f=>({id:f.id,top:f.top,build:f.build,launch:f.launch,x:f.x,y:f.y}));
    const rivalLoad=load?.find(f=>f.id!==ownId);if(rival)assert.equal(rivalLoad?.top,rival);else rival=rivalLoad?.top;
    const view=await p.evaluate(r=>({marks:[...window.__qa.marks.values()].filter(x=>x.round===r),frames:window.__qa.frames.filter(x=>x.round===r),audio:window.__sound.slice(),diag:window.SPINBREAK_FORGE_AUDIO.diagnostics,tip:document.getElementById('battleTip').innerText,scoreHidden:document.getElementById('shortScoreBoard').hidden}),round);
    const actions=events.filter(e=>e.kind==='charge'&&e.id===ownId).map(e=>{const id=e.spinSmash?.requestId,valid=typeof id==='string'&&id.length>0,trail=valid&&view.marks.find(m=>m.seq===e.seq&&m.requestId===id&&m.shape==='spin-smash-metal-drag'&&m.points?.length>=2),hit=valid&&events.find(h=>h.kind==='hit'&&h.spinSmash?.owner===ownId&&h.spinSmash.requestId===id&&Math.abs(h.spinSmash.chargeAt-e.at)<.001),ack=valid&&acks.find(a=>a.requestId===id&&a.accepted),paint=hit&&view.marks.find(m=>m.seq===hit.seq&&m.requestId===id&&m.shape==='spin-smash-metal-fan'&&m.sparks>0),sound=hit&&view.audio.find(s=>s.ok&&s.kind==='hit'&&s.d.seq===hit.seq&&s.d.ownHeavy&&s.d.impactTier==='heavy'),onset=valid&&view.audio.find(s=>s.ok&&s.kind==='spin_smash_start'&&(s.d.requestId===e.spinSmash?.requestId||s.d.spinSmash?.requestId===e.spinSmash?.requestId)),barrier=hit&&events.find(h=>['wall','rail'].includes(h.kind)&&h.id===ownId&&h.at>=e.at&&h.at<hit.at),postRail=hit&&events.find(h=>h.kind==='rail'&&h.at>=hit.at&&h.at<=hit.at+1),cool=cooldownAfter({ticks,ack,charge:e,actor:ownId,room:code,round}),pre=ack&&ticks.filter(t=>t.seq<=ack.afterSeq&&t.time<=ack.at).at(-1)?.fighters.find(f=>f.id===ownId);return {charge:e,ack,trail,hit,paint,sound,onset,barrier,postRail,cool,pre:pre?{cd:pre.chargeCd,available:pre.chargeAvailable}:null,proof:!!(ack&&hit&&hit.force>0&&hit.contact.rebound>0&&paint&&trail&&sound&&onset&&!barrier&&cool?.pass),miss:!!(ack&&trail&&onset&&cool?.pass&&!events.some(h=>h.kind==='hit'&&h.spinSmash?.requestId===e.spinSmash?.requestId&&h.spinSmash?.owner===ownId))};});
    const normalHits=events.filter(e=>e.kind==='hit'&&!e.spinSmash),normalEvidence=normalHits.map(e=>({seq:e.seq,at:e.at,tier:e.impactTier,paint:view.marks.filter(m=>m.seq===e.seq),audio:view.audio.filter(a=>a.kind==='hit'&&a.d.seq===e.seq)}));const falseHeavy=room.shortMode&&normalEvidence.some(e=>e.paint.some(m=>m.shape==='spin-smash-metal-fan')||e.audio.some(a=>a.ok&&a.d.ownHeavy&&a.d.impactTier==='heavy'));const rejected=acks.filter(a=>!a.accepted&&!a.prepared&&typeof a.requestId==='string'&&a.requestId.length>0).map(a=>({ack:a,charge:events.find(e=>e.kind==='charge'&&e.spinSmash?.requestId===a.requestId),sound:view.audio.find(s=>s.ok&&s.kind==='spin_smash_start'&&(s.d.requestId===a.requestId||s.d.spinSmash?.requestId===a.requestId)),trail:view.marks.find(m=>m.requestId===a.requestId&&m.shape==='spin-smash-metal-drag'),post:ticks.find(t=>t.seq>a.afterSeq&&t.time>=a.at)?.fighters.find(f=>f.id===ownId)}));const row={mode,name,room:code,round,defaultOff,load,decisions,actions,result,view,events,ticks,acks,normalEvidence,falseHeavy,rejected,inputs:sent.filter(s=>s.t==='input'&&s.charge&&String(s.requestId).startsWith(round+':'))};report.rounds.push(row);
    await p.screenshot({path:path.join(out,mode+'-'+name+'-result.png')});
    console.log('RC1117_CASE '+JSON.stringify({mode,name,room:code,load,decisions,actions,result:result.shortScore?.outcome||result.results,defaultOff,rejected,normalHits:normalEvidence.length,normalAudible:normalEvidence.filter(e=>e.audio.some(a=>a.ok)).length,falseHeavy,tip:view.tip,scoreHidden:view.scoreHidden,errors:report.errors}));
    if(name==='near'){await tap('#dynamicOverlayBtn');await wait(r=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.round>r,round);}

   }
   const audio=await p.evaluate(async()=>{const a=window.__audioCapture;if(!a)return {error:window.__audioError||'not captured'};await new Promise(r=>{a.recorder.onstop=r;a.recorder.stop();});const blob=new Blob(a.chunks,{type:a.mime});const data=await new Promise(r=>{const f=new FileReader();f.onload=()=>r(f.result);f.readAsDataURL(blob);});return {started:a.started,mime:a.mime,data};});
   if(audio.data){await fs.writeFile(path.join(out,mode+'-audio.webm'),Buffer.from(audio.data.split(',')[1],'base64'));report[mode+'Audio']={started:audio.started,mime:audio.mime};}else report[mode+'Audio']=audio;
   const video=p.video();await ctx.close();ctx=null;if(video)await video.saveAs(path.join(out,mode+'-uncut.webm'));
  }catch(e){report.errors.push(mode+': '+String(e));console.log('RC1117_ERROR '+mode+' '+String(e));}finally{await ctx?.close();await browser?.close();ctx=null;browser=null;}
 }
 const A=report.rounds.find(r=>r.name==='near'),V=report.rounds.find(r=>r.name==='away'),special=m=>m.shape==='spin-smash-metal-fan'||m.shape==='spin-smash-recoil-tracks',matched=!!A&&!!V&&V.room===A.room&&V.load.every((f,i)=>f.top===A.load[i].top&&JSON.stringify(f.build)===JSON.stringify(A.load[i].build)&&JSON.stringify(f.launch)===JSON.stringify(A.load[i].launch));
 const positive=A?.actions.find(a=>a.proof&&a.charge.at>=3&&A.events.some(e=>e.kind==='hit'&&e.at<a.charge.at));
 const bare=A?.actions.filter(a=>a.ack?.aim===null&&a.charge.routeObservation?.mode==='momentum')||[],tracks=positive?A.view.marks.filter(m=>m.seq===positive.hit.seq&&m.requestId===positive.ack.requestId&&m.shape==='spin-smash-recoil-tracks').flatMap(m=>m.paths):[];
 const rejects=A?.view.frames.filter(f=>f.readiness.key.includes('未出手：'))||[],blocked=A?.decisions.find(d=>d.stage==='blocked'),rejectSpan=rejects.length>1?rejects.at(-1).wall-rejects[0].wall:0;
 const gate={sameRoom:matched,midRound:!!positive,bareSpace:!!A?.actions.some(a=>a.ack?.aim===null&&a.ack.accepted),slash:!!positive?.paint?.slash,tracks:tracks.length===2,away:!!V?.actions.some(a=>a.miss)&&!V.view.marks.some(special),readyLabels:report.rounds.every(r=>r.view.frames.some(f=>f.readiness.key.includes('可出手'))&&r.view.frames.some(f=>f.readiness.key.includes('冷卻'))),blockedFeedback:!!blocked&&rejectSpan>=450,quiet:report.rounds.every(r=>!r.falseHeavy&&r.rejected.every(a=>!a.charge&&!a.sound&&!a.trail)&&r.view.marks.filter(special).every(m=>r.actions.some(a=>a.hit?.seq===m.seq&&a.ack?.requestId===m.requestId))),defaultOff:report.rounds.every(r=>r.defaultOff),textOff:report.rounds.every(r=>r.view.frames.every(f=>f.text===false)),settled:report.rounds.length===2,errors:report.errors};gate.pass=Object.entries(gate).every(([k,v])=>k==='errors'?!v.length:v===true);report.gate=gate;report.midround={positive,tracks,blocked,rejectSpan,bare:bare.map(a=>a.ack)};console.log('RC1117_GATE '+JSON.stringify(gate));console.log('RC1117_MID '+JSON.stringify({hit:positive?.hit,ack:positive?.ack,tracks:tracks.map(t=>({id:t.id,heading:t.heading,segments:t.segments})),blocked,rejectSpan}));if(!gate.pass)process.exitCode=1;
}finally{await fs.writeFile(path.join(out,'results.json'),JSON.stringify(report,null,2));await ctx?.close();await browser?.close();server.kill();}
