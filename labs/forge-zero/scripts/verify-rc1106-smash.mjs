import {chromium} from 'playwright';
import fs from 'node:fs/promises';import path from 'node:path';import {spawn} from 'node:child_process';import assert from 'node:assert/strict';import {cooldownAfter} from './rc1105-cooldown.mjs';
const out=path.resolve('captures-nextgen/rc1106-smash'),url='http://127.0.0.1:31991',sleep=ms=>new Promise(r=>setTimeout(r,ms));await fs.mkdir(out,{recursive:true});
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31991',HOST:'127.0.0.1'},stdio:'inherit'});
const report={rounds:[],errors:[],rule:'normal browser entrance, normal speed, displayed positions only; first and second approach use distinct distance bands, coarse direction from two visible rotors; intentional away attempt; no timing/seed manipulation'};
const keys=[['ArrowRight'],['ArrowRight','ArrowDown'],['ArrowDown'],['ArrowDown','ArrowLeft'],['ArrowLeft'],['ArrowLeft','ArrowUp'],['ArrowUp'],['ArrowUp','ArrowRight']];
let browser,ctx;
try{
 let healthy=false;for(let i=0;i<150;i++){try{if((await(await fetch(url+'/health')).json()).version==='11.0-rc1.106'){healthy=true;break;}}catch{}await sleep(150);}assert(healthy);
 for(const mode of ['desktop','mobile']){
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
   await p.evaluate(()=>{const c=window.SPINBREAK_CUES,draw=c.draw.bind(c);window.__qa={frames:[],marks:new Map(),last:null};c.draw=(s,project,w,h)=>{const ret=draw(s,project,w,h);if(!s.latest||!['playing','results'].includes(s.room?.status))return ret;const f=s.latest,me=f.fighters.find(a=>a.id===s.ownId),bot=f.fighters.find(a=>a.id!==s.ownId),d=c.diagnostic();if(!me||!bot)return ret;const a=project(me),b=project(bot);if(!a||!b)return ret;const row={round:s.room.round,wall:performance.now(),t:f.time,a:{...a,alive:me.alive,rail:me.rail},b:{...b,alive:bot.alive,rail:bot.rail},ready:(window.SPINBREAK_3D_BRIDGE.getMeta().latest?.fighters.find(f=>f.id===s.ownId)?.chargeAvailable===true)&&!document.getElementById('touchGuard').disabled,readiness:{authoritative:window.SPINBREAK_3D_BRIDGE.getMeta().latest?.fighters.find(f=>f.id===s.ownId)?.chargeAvailable,reason:window.SPINBREAK_3D_BRIDGE.getMeta().latest?.fighters.find(f=>f.id===s.ownId)?.chargeBlock,disabled:document.getElementById('touchGuard').disabled,key:document.getElementById('chargeKeyText').textContent,label:document.getElementById('touchGuard').textContent,opacity:document.getElementById('chargeKeyText').style.opacity,preview:window.SPINBREAK_PREVIEW_2D===true},world:[{x:me.x,y:me.y},{x:bot.x,y:bot.y}],renderer:window.SPINBREAK_SPIN_DIAGNOSTICS?.renderer||'3d',text:d.textEnabled,width:w};window.__qa.last=row;window.__qa.frames.push(row);for(const e of d.renderedEvents||[])if(!window.__qa.marks.has(e.seq+':'+e.outcome))window.__qa.marks.set(e.seq+':'+e.outcome,{...e,t:f.time,round:s.room.round});return ret;};});
   await p.locator('#shortScoreMode').check();await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.shortMode);
   const code=(await read()).room.code;let rival=null;
   const rounds=mode==='desktop'?['near','closer','away','ordinary']:mode==='mobile'?['touch']:['3d'];
   for(const name of rounds){
    if(name==='near'||name==='touch'||name==='3d'||name==='ordinary')await tap('#dynamicOverlayBtn');
    await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='playing');const {room,ownId}=await read(),round=room.round;assert.equal(room.code,code);
    const decisions=[];let previous=null,lastAttempt=-Infinity;
    const screen=()=>p.evaluate(r=>{const f=window.__qa.last;if(!f||f.round!==r)return null;const {a,b,wall,ready,renderer,text,width}=f;return {a,b,wall,ready,renderer,text,width};},round);
    for(let i=0;i<850&&!wire.some(x=>x.t==='result'&&x.round===round);i++){
     const f=await screen();if(f?.a.alive&&f.b.alive&&!f.a.rail&&!f.b.rail){
      const dx=f.b.x-f.a.x,dy=f.b.y-f.a.y,dist=Math.hypot(dx,dy),closing=previous?Math.hypot(previous.b.x-previous.a.x,previous.b.y-previous.a.y)-dist:0,scale=Math.max(.5,Math.min(1.2,f.width/1050));
      const near=name==='closer'?dist>=48*scale&&dist<=98*scale:dist>=52*scale&&dist<=106*scale;
      const away=name==='away'&&!decisions.length&&dist>=70*scale;
      const can=name==='ordinary'?dist>=65*scale&&dist<=130*scale:away||near&&closing>1;
      if(f.ready&&can&&f.wall-lastAttempt>850&&decisions.length<(name==='away'||name==='ordinary'?1:4)){
       let aim=(Math.round(Math.atan2(dy,dx)/(Math.PI/4))+8)%8;if(away)aim=(aim+4)%8;
       const d={...f,dist,closing,aim,name,away,requestWall:Date.now()};decisions.push(d);lastAttempt=f.wall;
       if(name==='touch'){
        const box=await p.locator('#touchGuard').boundingBox();assert(box);const cdp=await ctx.newCDPSession(p),x=box.x+box.width/2,y=box.y+box.height/2,ex=x+Math.cos(aim*Math.PI/4)*38,ey=y+Math.sin(aim*Math.PI/4)*38;
        await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:ex,y:ey}]});await sleep(90);await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await cdp.detach();
       }else{if(name!=='ordinary')for(const k of keys[aim])await p.keyboard.down(k);await sleep(90);await p.keyboard.press('Space');if(name!=='ordinary')for(const k of keys[aim])await p.keyboard.up(k);}
      }
      previous=f;
     }await sleep(115);
    }
    const result=wire.find(x=>x.t==='result'&&x.round===round);assert(result,'round must settle');await wait(()=>document.getElementById('centerOverlay').classList.contains('match-results')&&!document.getElementById('centerOverlay').classList.contains('hidden'),undefined,15000);
    const ticks=wire.filter(x=>x.t==='tick'&&x.round===round),events=wire.filter(x=>x.t==='event'&&x.round===round),acks=wire.filter(x=>x.t==='charge_ack'&&x.round===round);
    const load=ticks[0]?.fighters?.map(f=>({id:f.id,top:f.top,build:f.build,launch:f.launch,x:f.x,y:f.y}));
    const rivalLoad=load?.find(f=>f.id!==ownId);if(rival)assert.equal(rivalLoad?.top,rival);else rival=rivalLoad?.top;
    const view=await p.evaluate(r=>({marks:[...window.__qa.marks.values()].filter(x=>x.round===r),frames:window.__qa.frames.filter(x=>x.round===r),audio:window.__sound.slice(),diag:window.SPINBREAK_FORGE_AUDIO.diagnostics,tip:document.getElementById('battleTip').innerText,scoreHidden:document.getElementById('shortScoreBoard').hidden}),round);
    const actions=events.filter(e=>e.kind==='charge'&&e.id===ownId).map(e=>{const hit=events.find(h=>h.kind==='hit'&&h.spinSmash?.owner===ownId&&h.spinSmash.requestId===e.spinSmash?.requestId&&Math.abs(h.spinSmash.chargeAt-e.at)<.001),ack=acks.find(a=>a.requestId===e.spinSmash?.requestId&&a.accepted),paint=hit&&view.marks.find(m=>m.seq===hit.seq&&m.shape==='spin-smash-metal-chips'&&m.sparks>0),sound=hit&&view.audio.find(s=>s.ok&&s.kind==='hit'&&s.d.seq===hit.seq&&s.d.ownHeavy&&s.d.impactTier==='heavy'),onset=view.audio.find(s=>s.ok&&s.kind==='spin_smash_start'&&(s.d.requestId===e.spinSmash?.requestId||s.d.spinSmash?.requestId===e.spinSmash?.requestId)),barrier=hit&&events.find(h=>['wall','rail'].includes(h.kind)&&h.id===ownId&&h.at>=e.at&&h.at<hit.at),postRail=hit&&events.find(h=>h.kind==='rail'&&h.at>=hit.at&&h.at<=hit.at+1),cool=cooldownAfter({ticks,ack,charge:e,actor:ownId,room:code,round}),pre=ack&&ticks.filter(t=>t.seq<=ack.afterSeq&&t.time<=ack.at).at(-1)?.fighters.find(f=>f.id===ownId);return {charge:e,ack,hit,paint,sound,onset,barrier,postRail,cool,pre:pre?{cd:pre.chargeCd,available:pre.chargeAvailable}:null,proof:!!(ack&&hit&&hit.force>0&&hit.contact.rebound>0&&paint&&sound&&onset&&!barrier&&cool?.pass),miss:!!(ack&&onset&&cool?.pass&&!events.some(h=>h.kind==='hit'&&h.spinSmash?.requestId===e.spinSmash?.requestId&&h.spinSmash?.owner===ownId))};});
    const normalHits=events.filter(e=>e.kind==='hit'&&!e.spinSmash),normalEvidence=normalHits.map(e=>({seq:e.seq,at:e.at,tier:e.impactTier,paint:view.marks.filter(m=>m.seq===e.seq),audio:view.audio.filter(a=>a.kind==='hit'&&a.d.seq===e.seq)}));const falseHeavy=room.shortMode&&normalEvidence.some(e=>e.paint.some(m=>m.shape==='spin-smash-metal-chips')||e.audio.some(a=>a.ok&&a.d.ownHeavy&&a.d.impactTier==='heavy'));const rejected=acks.filter(a=>!a.accepted&&!a.prepared).map(a=>({ack:a,charge:events.find(e=>e.kind==='charge'&&e.spinSmash?.requestId===a.requestId),sound:view.audio.find(s=>s.ok&&s.kind==='spin_smash_start'&&(s.d.requestId===a.requestId||s.d.spinSmash?.requestId===a.requestId))}));const row={mode,name,room:code,round,defaultOff,load,decisions,actions,result,view,events,ticks,acks,normalEvidence,falseHeavy,rejected,inputs:sent.filter(s=>s.t==='input'&&s.charge&&String(s.requestId).startsWith(round+':'))};report.rounds.push(row);
    await p.screenshot({path:path.join(out,mode+'-'+name+'-result.png')});
    console.log('RC1106_CASE '+JSON.stringify({mode,name,room:code,load,decisions,actions,result:result.shortScore?.outcome||result.results,defaultOff,rejected,normalHits:normalEvidence.length,normalAudible:normalEvidence.filter(e=>e.audio.some(a=>a.ok)).length,falseHeavy,tip:view.tip,scoreHidden:view.scoreHidden,errors:report.errors}));
    if(name==='near'||name==='closer'){await tap('#dynamicOverlayBtn');await wait(r=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.round>r,round);}
    if(name==='away'){await tap('#btnAgain');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='lobby');await p.locator('#shortScoreMode').uncheck();await wait(()=>!window.SPINBREAK_3D_BRIDGE.getMeta().room?.shortMode);}
   }
   const audio=await p.evaluate(async()=>{const a=window.__audioCapture;if(!a)return {error:window.__audioError||'not captured'};await new Promise(r=>{a.recorder.onstop=r;a.recorder.stop();});const blob=new Blob(a.chunks,{type:a.mime});const data=await new Promise(r=>{const f=new FileReader();f.onload=()=>r(f.result);f.readAsDataURL(blob);});return {started:a.started,mime:a.mime,data};});
   if(audio.data){await fs.writeFile(path.join(out,mode+'-audio.webm'),Buffer.from(audio.data.split(',')[1],'base64'));report[mode+'Audio']={started:audio.started,mime:audio.mime};}else report[mode+'Audio']=audio;
   const video=p.video();await ctx.close();ctx=null;if(video)await video.saveAs(path.join(out,mode+'-uncut.webm'));
  }catch(e){report.errors.push(mode+': '+String(e));console.log('RC1106_ERROR '+mode+' '+String(e));}finally{await ctx?.close();await browser?.close();ctx=null;browser=null;}
 }
 const find=n=>report.rounds.find(r=>r.name===n),A=find('near'),B=find('closer'),V=find('away'),O=find('ordinary'),M=find('touch'),D=find('3d'),a=A?.actions.find(x=>x.proof),b=B?.actions.find(x=>x.proof);
 const separated=!!(a&&b&&Math.hypot(a.charge.x-b.charge.x,a.charge.y-b.charge.y)>=15);
 const ordinary=!!(O&&!O.result.shortScore&&O.view.scoreHidden&&O.acks.some(a=>a.accepted)&&O.actions.some(a=>!a.charge.spinSmash&&a.charge.routeObservation?.mode==='direct')&&O.view.tip.startsWith('SPACE 直追')&&!O.events.some(e=>e.spinSmash));
 const mobile=!!M?.actions.some(x=>x.ack&&x.onset&&x.charge.spinSmash&&x.cool?.pass);
 const wrong=!!V?.actions.some(x=>x.miss&&x.cool?.pass)&&V.decisions.some(d=>d.away)&&!V.events.some(e=>e.kind==='hit'&&e.spinSmash?.owner===V.load[0].id);
 const short=report.rounds.filter(r=>r.name!=='ordinary'),normalCollision=short.some(r=>r.normalEvidence.some(e=>e.audio.some(a=>a.ok)))&&short.every(r=>!r.falseHeavy),cooldowns=short.length===4&&short.every(r=>r.actions.length&&r.actions.every(x=>x.cool?.pass)),preAvailable=short.some(r=>r.actions.some(x=>x.pre?.available&&x.pre.cd===0&&x.cool?.pass));
 const rejectionQuiet=short.every(r=>r.rejected.every(a=>!a.charge&&!a.sound)),blockedFrames=short.flatMap(r=>r.view.frames.filter(f=>f.readiness.reason==='rebound'&&f.readiness.authoritative===false)),readyFrames=short.flatMap(r=>r.view.frames.filter(f=>f.readiness.authoritative===true)),ui=blockedFrames.length>0&&blockedFrames.every(f=>f.readiness.disabled&&f.readiness.key.includes('反彈')&&f.readiness.label.includes('反彈')&&f.readiness.opacity==='0.55')&&readyFrames.some(f=>!f.readiness.disabled&&f.readiness.key==='爆旋重擊'&&f.readiness.opacity===''),isolation=short.every(r=>r.view.frames.every(f=>f.readiness.preview&&f.renderer==='2d'))&&O?.view.frames.every(f=>!f.readiness.preview);
 const gate={two:!!(a&&b),separated,wrong,ordinary,mobile,normalCollision,cooldowns,preAvailable,rejectionQuiet,ui,isolation,blockedFrames:blockedFrames.length,readyFrames:readyFrames.length,defaultOff:report.rounds.length>0&&report.rounds.every(r=>r.defaultOff),textOff:report.rounds.every(r=>r.decisions.every(d=>d.text===false)),settled:report.rounds.length===5,errors:report.errors};
 gate.pass=gate.two&&gate.separated&&gate.wrong&&gate.ordinary&&gate.mobile&&gate.normalCollision&&gate.cooldowns&&gate.preAvailable&&gate.rejectionQuiet&&gate.ui&&gate.isolation&&gate.defaultOff&&gate.textOff&&gate.settled&&!gate.errors.length;report.gate=gate;console.log('RC1106_GATE '+JSON.stringify(gate));if(!gate.pass)process.exitCode=1;
}finally{await fs.writeFile(path.join(out,'results.json'),JSON.stringify(report,null,2));await ctx?.close();await browser?.close();server.kill();}
