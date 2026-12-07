import {chromium} from 'playwright';
import fs from 'node:fs/promises';import path from 'node:path';import {spawn} from 'node:child_process';import assert from 'node:assert/strict';
const out=path.resolve('captures-nextgen/hold-aim'),url='http://127.0.0.1:31884',sleep=ms=>new Promise(r=>setTimeout(r,ms));await fs.mkdir(out,{recursive:true});
const server=spawn(process.execPath,['--require',path.resolve('labs/forge-zero/scripts/rc184-timing-preload.cjs'),'server.js'],{env:{...process.env,PORT:'31884',HOST:'127.0.0.1',RC184_OUT:out},stdio:'inherit'});let browser,ctx;const report={rounds:[],errors:[],rule:'central normal start; first visible separated state after initial pair contact (or after 2s), before 6s; single 0.45s hold, actual visible angles, no retries; previous recorded mantis loadout, visible closing approach only; no capture or fixed wait between decision and keyup'};
const aim=(x,y)=>(Math.round(Math.atan2(y,x)/(Math.PI/4))+8)%8,keys=[['ArrowRight'],['ArrowRight','ArrowDown'],['ArrowDown'],['ArrowLeft','ArrowDown'],['ArrowLeft'],['ArrowLeft','ArrowUp'],['ArrowUp'],['ArrowRight','ArrowUp']];
const actor=(s,id)=>s?.fighters?.find(x=>x.id===id),brief=a=>a&&({id:a.id,x:a.x,y:a.y,vx:a.vx,vy:a.vy,alive:a.alive,rail:a.rail,blocked:a.actionBlocked,ready:a.chargeAvailable,spin:a.spin,rpm:a.rpm,charging:a.charging,contactRadius:a.contactRadius});
const sep=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
try{
 let healthy=false;for(let i=0;i<150;i++){try{if((await(await fetch(url+'/health')).json()).version==='11.0-rc1.84'){healthy=true;break;}}catch{}await sleep(150);}assert(healthy);
 browser=await chromium.launch({headless:true,args:['--disable-webgl']});ctx=await browser.newContext({viewport:{width:1280,height:800},recordVideo:{dir:out,size:{width:1280,height:800}}});
 await ctx.addInitScript(()=>{localStorage.setItem('spinbreak-graphics-quality','low');localStorage.setItem('spinbreak-portrait-hint-v2','1');window.__aimPaint=[];window.__contactPaint=[];window.__inputTiming=[];window.__lastVisible=null;
 const stamp=(kind,extra={})=>{const m=window.SPINBREAK_3D_BRIDGE?.getMeta?.();window.__inputTiming.push({kind,wall:performance.now(),round:m?.room?.round,visual:window.__lastVisible,server:m?.latest?{time:m.latest.time,seq:m.latest.seq,fighters:m.latest.fighters.map(f=>({id:f.id,x:f.x,y:f.y,vx:f.vx,vy:f.vy,alive:f.alive,rail:f.rail,ready:f.chargeAvailable}))}:null,...extra});};
 for(const type of ['keydown','keyup'])window.addEventListener(type,e=>{if(e.code==='Space'&&!e.repeat)stamp(type);},true);
 const WS=window.WebSocket,send=WS.prototype.send;WS.prototype.send=function(data){try{const m=JSON.parse(data);if(m.t==='input'&&m.charge)stamp('send',{message:m});}catch{}return send.call(this,data);};
 window.WebSocket=class extends WS{constructor(...args){super(...args);this.addEventListener('message',e=>{try{const m=JSON.parse(e.data);if(m.t==='charge_ack')stamp('ack',{message:m});}catch{}});}};
function frame(){const d=window.SPINBREAK_CUES?.diagnostic?.(),round=window.SPINBREAK_3D_BRIDGE?.getMeta()?.room?.round;if(d?.manualAim){const last=window.__aimPaint.at(-1);if(!last||last.round!==round||last.aim!==d.manualAim.aim)window.__aimPaint.push({round,...d.manualAim});}for(const e of d?.renderedEvents||[])if(!window.__contactPaint.some(x=>x.round===round&&x.seq===e.seq&&x.kind===e.kind))window.__contactPaint.push({round,...e});requestAnimationFrame(frame);}requestAnimationFrame(frame);});
 const p=await ctx.newPage();await p.bringToFront();const events=[],results=[],sent=[],ticks=[],acks=[];p.on('pageerror',e=>{if(!/WebGL|Error creating WebGL context/i.test(e.message))report.errors.push(String(e));});
 p.on('websocket',ws=>{ws.on('framesent',f=>{try{sent.push(JSON.parse(String(f.payload)));}catch{}});ws.on('framereceived',f=>{try{const m=JSON.parse(String(f.payload));if(m.t==='event')events.push(m);if(m.t==='result')results.push(m);if(m.t==='tick')ticks.push(m);if(m.t==='charge_ack')acks.push(m);}catch{}});});
 const read=()=>p.evaluate(()=>window.SPINBREAK_3D_BRIDGE.getMeta()),visual=()=>p.evaluate(()=>{const s=window.SPINBREAK_3D_BRIDGE.getState(),f=s.latest;window.__lastVisible=f?{wall:performance.now(),time:f.time,fighters:f.fighters.map(a=>({id:a.id,x:a.x,y:a.y,vx:a.vx,vy:a.vy,alive:a.alive,rail:a.rail,ready:a.chargeAvailable}))}:null;return s;}),wait=(f,a,t=35000)=>p.waitForFunction(f,a,{timeout:t,polling:25}),tap=id=>p.locator(id).click({timeout:10000});
 const setDirection=async(old,next)=>{for(const n of [old,next])if(n!==null&&(!Number.isInteger(n)||n<0||n>7))throw new RangeError('Invalid compass direction: '+String(n));if(old!==null)for(const k of keys[old])await p.keyboard.up(k);if(next!==null)for(const k of keys[next])await p.keyboard.down(k);};
 await p.goto(url);await wait(()=>window.SPINBREAK_BOOT?.state.catalog==='ready'&&!document.getElementById('btnCreate').disabled);
 await tap('#overlayPlay');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.code);
 await p.selectOption('#botCount','1');await p.selectOption('#chaosSelect','off');await p.selectOption('#arenaSelect','colosseum');await p.selectOption('#cameraMode','arena');
 await p.locator('.settings-fold summary').click();await p.locator('#combatText').uncheck();await p.locator('.settings-fold summary').click();
 await p.locator('.workshop-fold summary').click();await p.selectOption('#bladeSelect','phoenix');await p.selectOption('#ratchetSelect','wide7');await p.selectOption('#bitSelect','taper');await p.selectOption('#coreSelect','alloy');await p.locator('.workshop-fold summary').click();
 await p.locator('#duelExchange').setChecked(false);await p.locator('#launchObserve').setChecked(false);await tap('#duelRouteDock button[data-route="central"]');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.players[0]?.launch?.angle===35);
 const first=await read(),host=first.ownId,code=first.room.code,build=first.build;let rival=null;
 for(const mode of ['default','cut','space']){
  if(mode!=='default'){await p.locator('#manualAim').setChecked(true);await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.manualAim===true);}
  const sentStart=sent.length;await tap('#dynamicOverlayBtn');await wait(()=>{const m=window.SPINBREAK_3D_BRIDGE.getMeta();return m.room?.status==='playing'&&m.latest?.fighters?.length===2;});
  const meta=await read(),round=meta.room.round,q=actor(meta.latest,'bot0'),load={top:q.top,build:q.build,launch:q.launch};assert.equal(meta.room.code,code);assert.equal(meta.ownId,host);assert.deepEqual(meta.build,build);assert.equal(meta.room.players[0].launch.angle,35);assert.equal(!!meta.room.manualAim,mode!=='default');assert.equal(meta.combatText,false);if(rival)assert.deepEqual(load,rival);else rival=load;
  let decision=null,release=null,angle=null,last=-1,firstHoldWall=null,finished=false,previous=null;const samples=[],eligible=[];
  for(let i=0;i<4600&&!results.some(x=>x.round===round);i++){
   const st=await visual(),f=st.latest,t=f?.time,a=actor(f,host),b=actor(f,'bot0');if(!a||!b||!Number.isFinite(t)||t===last){await sleep(20);continue;}last=t;
   const distance=sep(a,b),row={t,me:brief(a),bot:brief(b),distance};
   if(t<=8)samples.push(row);const closing=previous&&t>previous.t?(previous.distance-distance)/(t-previous.t):null;row.closing=closing;previous=row;
   const firstHit=events.find(e=>e.round===round&&e.kind==='hit'&&[e.id,e.otherId].includes(host));
   if(t>=Math.max(2,firstHit?.at||0)&&t<=6&&a.alive&&b.alive&&!a.rail&&!a.actionBlocked&&a.chargeAvailable&&Math.hypot(a.x,a.y)<185)eligible.push({t,distance,closing});
   if(!decision&&t>=Math.max(2,firstHit?.at||0)&&t<=6&&a.alive&&b.alive&&!a.rail&&!a.actionBlocked&&a.chargeAvailable&&distance>=65&&distance<=160&&Math.hypot(a.x,a.y)<185&&closing>0){
    const toward=aim(b.x-a.x,b.y-a.y),away=aim(a.x-b.x,a.y-b.y);decision={...row,toward,away};
    if(mode==='default'){angle=toward;await setDirection(null,angle);await p.keyboard.press('Space');await setDirection(angle,null);release={...row,aim:angle};finished=true;}
    else{angle=mode==='cut'?away:toward;await setDirection(null,angle);await p.keyboard.down('Space');firstHoldWall=Date.now();}

   }
   if(decision&&!finished&&mode!=='default'){
    const elapsed=Date.now()-firstHoldWall;
    if(elapsed>=180&&elapsed<450){const desired=mode==='cut'?aim(-a.x,-a.y):aim(a.x-b.x,a.y-b.y);if(desired!==angle){await setDirection(angle,desired);angle=desired;}}
    if(elapsed>=450){const final=mode==='cut'?aim(-a.x,-a.y):aim(a.x-b.x,a.y-b.y);if(final!==angle){await setDirection(angle,final);angle=final;}release={...row,aim:angle,heldMs:Date.now()-firstHoldWall};await p.keyboard.up('Space');await setDirection(angle,null);finished=true;}
   }
   await sleep(20);
  }
  if(!finished&&decision){await p.keyboard.up('Space');await setDirection(angle,null);}
  const result=results.find(e=>e.round===round);assert.equal(result?.results?.length,2);await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='results',undefined,15000);
  const all=events.filter(e=>e.round===round),frames=ticks.filter(e=>e.round===round),inputs=sent.slice(sentStart).filter(e=>e.t==='input'&&e.charge),ack=acks.filter(e=>e.round===round),charge=all.find(e=>e.kind==='charge'&&e.id===host),genuine=charge?all.filter(e=>e.kind==='hit'&&e.chargedIds?.includes(host)&&e.at>=charge.at&&e.at<=charge.at+.7501):[];
  const paint=await p.evaluate(r=>({aim:window.__aimPaint.filter(x=>x.round===r),contact:window.__contactPaint.filter(x=>x.round===r)}),round);
  const timing=await p.evaluate(r=>window.__inputTiming.filter(x=>x.round===r),round);
  const press=timing.find(x=>x.kind==='keydown'),up=timing.find(x=>x.kind==='keyup'),wire=timing.find(x=>x.kind==='send'),reply=timing.find(x=>x.kind==='ack'&&x.message.requestId===wire?.message.requestId);const latency={press:press?.wall,release:up?.wall,send:wire?.wall,ack:reply?.wall,holdMs:up&&press?up.wall-press.wall:null,releaseToSendMs:up&&wire?wire.wall-up.wall:null,sendToAckMs:wire&&reply?reply.wall-wire.wall:null,preReleaseSends:up?timing.filter(x=>x.kind==='send'&&x.wall<up.wall).length:null};
  const noAction=decision?inputs.length?null:'hold cancelled or invalid before release':eligible.length===0?'no eligible upright on-field state in 2–6s':!eligible.some(x=>x.distance>=65&&x.distance<=160)?'never within original 65–160 distance':!eligible.some(x=>x.distance>=65&&x.distance<=160&&x.closing>0)?'no visible closing approach inside original distance':'no decision sampled';
  const ro=charge?.routeObservation,pre=ro?.actors?.find(x=>x.id===host),post=ro?.after,dir=Number.isInteger(release?.aim)?[Math.cos(release.aim*Math.PI/4),Math.sin(release.aim*Math.PI/4)]:null;
  const impulse=pre&&post&&dir?{dx:post.vx-pre.vx,dy:post.vy-pre.vy,dot:(post.vx-pre.vx)*dir[0]+(post.vy-pre.vy)*dir[1],cross:(post.vx-pre.vx)*dir[1]-(post.vy-pre.vy)*dir[0]}:null;
  const before=charge&&frames.filter(x=>x.time<=charge.at).at(-1),after=charge&&frames.find(x=>x.time>=charge.at+.35);
  const a0=actor(before,host),b0=actor(before,'bot0'),a1=actor(after,host),b1=actor(after,'bot0');
  const movement=a0&&b0&&a1&&b1?{before:sep(a0,b0),after:sep(a1,b1),delta:sep(a1,b1)-sep(a0,b0),centralBefore:Math.hypot(a0.x,a0.y),centralAfter:Math.hypot(a1.x,a1.y),along:dir?(a1.x-a0.x)*dir[0]+(a1.y-a0.y)*dir[1]:null}:null;
  const row={mode,round,code,host,rival,initial:frames[0]?.fighters?.map(brief),decision,release,inputs,ack,charge,genuine,impulse,movement,paint,timing,latency,noAction,eligible:eligible.length?{min:Math.min(...eligible.map(x=>x.distance)),max:Math.max(...eligible.map(x=>x.distance)),count:eligible.length}:null,events:all,frames,samples,result:result.results};report.rounds.push(row);
  console.log('RC184_ROUND '+JSON.stringify({...row,frames:undefined,samples:undefined,events:undefined,paint:{aim:paint.aim,contact:paint.contact.slice(0,16)}}));

  if(mode!=='space'){await p.locator('#btnAgain').scrollIntoViewIfNeeded();await tap('#btnAgain');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='lobby');}
 }
 const surfaceFile=path.join(out,'surface-contacts.ndjson');try{const data=(await fs.readFile(surfaceFile,'utf8')).trim().split('\n').filter(Boolean).map(JSON.parse);for(const row of report.rounds){const when=row.charge?.at;row.surfaceContacts=data.filter(x=>x.round===row.round&&when!==undefined&&x.age>=when&&x.age<=when+.7501);console.log('RC184_SURFACES '+JSON.stringify({mode:row.mode,contacts:row.surfaceContacts}));}}catch(e){report.surfaceError=String(e);}
 const [A,B,D]=report.rounds;assert.equal(report.errors.length,0);assert.equal(sent.filter(e=>e.t==='create').length,1);
 const accepted=r=>r.inputs.length===1&&r.ack.some(a=>a.accepted&&a.requestId===r.inputs[0].requestId&&a.aim===r.release?.aim)&&r.charge?.routeObservation?.aim===r.release?.aim&&r.impulse?.dot>200&&Math.abs(r.impulse.cross)<.1*r.impulse.dot;
 const held=r=>accepted(r)&&r.inputs[0].manualRelease===true&&r.release.heldMs>=450&&r.paint.aim.some(x=>x.aim===r.release.aim)&&new Set(r.paint.aim.map(x=>x.aim)).size>=2&&r.charge.at>=r.release.t&&r.charge.at-r.release.t<.5;
 const same=JSON.stringify(A.initial)===JSON.stringify(B.initial)&&JSON.stringify(A.initial)===JSON.stringify(D.initial);
 const similar=!!B.decision&&!!D.decision&&Math.abs(B.decision.t-D.decision.t)<.6&&sep(B.decision.me,D.decision.me)<50&&sep(B.decision.bot,D.decision.bot)<50;
 const cut=!!B.movement&&B.movement.centralAfter<B.movement.centralBefore-20&&B.movement.along>15&&(!B.genuine.length||B.genuine.some(e=>B.paint.contact.some(x=>x.seq===e.seq&&x.kind==='hit')));
 const space=!!D.movement&&D.movement.delta>25&&D.movement.along>15;
 report.gate={same,similar,default:!!accepted(A)&&!A.inputs[0]?.manualRelease&&!A.paint.aim.length,heldCut:!!held(B),heldSpace:!!held(D),cut,space,pass:same&&similar&&!!accepted(A)&&!A.inputs[0]?.manualRelease&&!A.paint.aim.length&&!!held(B)&&!!held(D)&&cut&&space};console.log('RC184_GATE '+JSON.stringify(report.gate));
}finally{await fs.writeFile(path.join(out,'results.json'),JSON.stringify(report,null,2));await ctx?.close();await browser?.close();server.kill();}
