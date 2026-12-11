import {chromium} from 'playwright';
import fs from 'node:fs/promises';import path from 'node:path';import {spawn} from 'node:child_process';import assert from 'node:assert/strict';
const out=path.resolve('captures-nextgen/duel-timeline'),url='http://127.0.0.1:31885',sleep=ms=>new Promise(r=>setTimeout(r,ms));await fs.mkdir(out,{recursive:true});
const oldSync=await fs.readFile('/tmp/rc185-original-sync.js','utf8'),oldClient=await fs.readFile('/tmp/rc185-original-client.js','utf8'),newSync=await fs.readFile('public/sync.js','utf8');
const server=spawn(process.execPath,['--require',path.resolve('labs/forge-zero/scripts/rc185-replay-preload.cjs'),'server.js'],{env:{...process.env,PORT:'31885',HOST:'127.0.0.1'},stdio:'inherit'});let browser,ctx;const report={rounds:[],errors:[],rule:'normal central +35, same recorded mantis, one ordinary input each; baseline original files and candidate; no retries or prediction'};
const hook=`;(()=>{const api=window.SPINBREAK_SYNC,T=api.Timeline,shadow=new window.__oldSync.Timeline(160);window.__shadow=shadow;api.Timeline=class extends T{receive(s,n=Date.now()){shadow.receive(s,n);return super.receive(s,n)}pong(p,n=Date.now()){shadow.pong(p,n);return super.pong(p,n)}reset(){super.reset();shadow.reset()}sample(n=Date.now()){const s=super.sample(n);window.__timelineDiagnostics=this.diagnostics?.()||{lowLatency:false,targetDelay:160};return s;}};})();`;
const actor=(s,id)=>s?.fighters?.find(x=>x.id===id),xy=a=>a&&({id:a.id,x:a.x,y:a.y,vx:a.vx,vy:a.vy,alive:a.alive,rail:a.rail,ready:a.chargeAvailable,r:a.contactRadius});
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const qtile=(a,p)=>{if(!a.length)return null;const v=[...a].sort((x,y)=>x-y);return v[Math.floor((v.length-1)*p)];};
try{
 let healthy=false;for(let i=0;i<150;i++){try{if((await(await fetch(url+'/health')).json()).version==='11.0-rc1.85'){healthy=true;break;}}catch{}await sleep(150);}assert(healthy);
 browser=await chromium.launch({headless:true,args:['--disable-webgl']});
 for(const mode of ['baseline','candidate']){
  const dir=path.join(out,mode);await fs.mkdir(dir,{recursive:true});ctx=await browser.newContext({viewport:{width:1280,height:800},recordVideo:{dir,size:{width:1280,height:800}}});
  await ctx.addInitScript({content:oldSync+';window.__oldSync=window.SPINBREAK_SYNC;localStorage.setItem("spinbreak-graphics-quality","low");localStorage.setItem("spinbreak-portrait-hint-v2","1");'});
  await ctx.route('**/sync.js?*',r=>r.fulfill({contentType:'application/javascript',body:(mode==='baseline'?oldSync:newSync)+hook}));
  if(mode==='baseline')await ctx.route('**/client.js?*',r=>r.fulfill({contentType:'application/javascript',body:oldClient}));
  const p=await ctx.newPage(),events=[],ticks=[],acks=[],inputs=[],results=[];
  p.on('pageerror',e=>{if(!/WebGL|Error creating WebGL context/i.test(e.message))report.errors.push({mode,error:String(e)});});
  p.on('websocket',ws=>{ws.on('framesent',f=>{try{const m=JSON.parse(String(f.payload));if(m.t==='input'&&m.charge)inputs.push(m);}catch{}});ws.on('framereceived',f=>{try{const m=JSON.parse(String(f.payload));if(m.t==='event')events.push(m);if(m.t==='tick')ticks.push(m);if(m.t==='charge_ack')acks.push(m);if(m.t==='result')results.push(m);}catch{}});});
  const read=()=>p.evaluate(()=>window.SPINBREAK_3D_BRIDGE.getMeta()),wait=(f,a,t=35000)=>p.waitForFunction(f,a,{timeout:t,polling:25}),tap=id=>p.locator(id).click({timeout:10000});
  await p.goto(url);await wait(()=>window.SPINBREAK_BOOT?.state.catalog==='ready'&&!document.getElementById('btnCreate').disabled);
  await tap('#overlayPlay');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.code);
  await p.selectOption('#botCount','1');await p.selectOption('#chaosSelect','off');await p.selectOption('#arenaSelect','colosseum');await p.selectOption('#cameraMode','arena');
  await p.locator('.settings-fold summary').click();await p.locator('#combatText').uncheck();await p.locator('.settings-fold summary').click();
  await p.locator('.workshop-fold summary').click();await p.selectOption('#bladeSelect','phoenix');await p.selectOption('#ratchetSelect','wide7');await p.selectOption('#bitSelect','taper');await p.selectOption('#coreSelect','alloy');await p.locator('.workshop-fold summary').click();
  await p.locator('#duelExchange').setChecked(false);await p.locator('#launchObserve').setChecked(false);await tap('#duelRouteDock button[data-route="central"]');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.players[0]?.launch?.angle===35);
  await p.evaluate(()=>{
   const cues=window.SPINBREAK_CUES,draw=cues.draw.bind(cues),rows=[],paint=[],dispatched=[],actions=[];window.__qa185={rows,paint,dispatched,actions,last:null};
   const actor=(s,id)=>s?.fighters?.find(a=>a.id===id),take=a=>a&&({id:a.id,x:a.x,y:a.y,vx:a.vx,vy:a.vy,alive:a.alive,rail:a.rail,ready:a.chargeAvailable,r:a.contactRadius});
   const pair=(f,own)=>[take(actor(f,own)),take(actor(f,'bot0'))],error=(a,b)=>a.every(Boolean)&&b.every(Boolean)?Math.hypot((a[0].x-a[1].x)-(b[0].x-b[1].x),(a[0].y-a[1].y)-(b[0].y-b[1].y)):null;
   window.addEventListener('spinbreak-impact',e=>dispatched.push({event:e.detail,wall:performance.now()}));
   window.addEventListener('keydown',e=>{if(e.code==='Space'&&!e.repeat){const m=window.SPINBREAK_3D_BRIDGE.getMeta(),r=window.__qa185.last;actions.push({wall:performance.now(),row:r,latest:m.latest?{t:m.latest.time,pair:pair(m.latest,m.ownId)}:null});}},true);
   cues.draw=(s,project,w,h)=>{const raw=window.SPINBREAK_3D_BRIDGE.getMeta(),f=s.latest;
    if(f&&['playing','results'].includes(s.room?.status)&&raw.latest?.round===f.round&&f.fighters?.length===2){
     const old=window.__shadow.sample(Date.now()),a=pair(f,s.ownId),b=pair(raw.latest,s.ownId),o=pair(old,s.ownId);
     const row={wall:performance.now(),t:f.time,raw:raw.latest.time,old:old?.time,pair:a,rawPair:b,oldPair:o,err:error(a,b),oldErr:error(o,b),diag:window.__timelineDiagnostics};
     rows.push(row);window.__qa185.last=row;
     const ret=draw(s,project,w,h),d=cues.diagnostic();
     for(const e of d?.renderedEvents||[]){if(!paint.some(x=>x.seq===e.seq&&x.kind===e.kind)){const ev=dispatched.find(x=>x.event.seq===e.seq)?.event;paint.push({draw:e,source:ev,t:f.time,wall:row.wall,actors:a,projection:ev?project(ev):null});}}return ret;
    }return draw(s,project,w,h);
   };
  });
  await tap('#dynamicOverlayBtn');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='playing'&&window.SPINBREAK_3D_BRIDGE.getMeta().latest?.fighters?.length===2);
  const m=await read(),host=m.ownId,round=m.room.round,bot=actor(m.latest,'bot0'),rival={top:bot.top,build:bot.build,launch:bot.launch};assert.equal(rival.top,'mantis');assert.equal(m.combatText,false);assert.equal(m.room.players[0].launch.angle,35);let action=null,prev=null;
  const compass=(x,y)=>(Math.round(Math.atan2(y,x)/(Math.PI/4))+8)%8,keys=[['ArrowRight'],['ArrowRight','ArrowDown'],['ArrowDown'],['ArrowLeft','ArrowDown'],['ArrowLeft'],['ArrowLeft','ArrowUp'],['ArrowUp'],['ArrowRight','ArrowUp']];
  for(let i=0;i<4800&&!results.some(r=>r.round===round);i++){
   const row=await p.evaluate(()=>window.__qa185.last);if(row?.pair?.every(Boolean)&&!action){const [a,b]=row.pair,d=dist(a,b);if(row.t>=2&&row.t<=6&&a.alive&&b.alive&&a.ready&&!a.rail&&d>=65&&d<=160&&prev&&row.t>prev.t&&d<prev.distance){
      const angle=compass(b.x-a.x,b.y-a.y);action={t:row.t,angle,pair:row.pair,distance:d};for(const k of keys[angle])await p.keyboard.down(k);await p.keyboard.press('Space');for(const k of keys[angle])await p.keyboard.up(k);
    }prev={t:row.t,distance:d};}await sleep(20);
  }
  const result=results.find(r=>r.round===round);assert.equal(result?.results?.length,2);await sleep(750);
  const data=await p.evaluate(()=>window.__qa185);const rows=data.rows.filter(r=>r.t>=1&&r.t<=Math.min(12,ticks.at(-1)?.time||0)&&r.pair.every(a=>a?.alive));
  const moving=rows.filter(r=>r.raw>r.t&&Number.isFinite(r.err)&&Number.isFinite(r.oldErr));
  const intervals=[];let maxBackward=0,maxAdvance=0,stallMs=0;for(let i=1;i<rows.length;i++){const dt=rows[i].wall-rows[i-1].wall,advance=rows[i].t-rows[i-1].t;if(dt>0&&dt<75){intervals.push(dt);maxBackward=Math.max(maxBackward,-advance);maxAdvance=Math.max(maxAdvance,advance);if(advance<1e-8)stallMs+=dt;}}
  const impact=events.filter(e=>e.kind==='hit'),gate=events.filter(e=>e.kind==='ko'&&e.gateConfirmed===true);
  const receipts=data.paint.filter(x=>x.draw.kind==='hit'||x.draw.kind==='ko'&&x.draw.gate);
  const hitReceipts=receipts.filter(x=>x.draw.kind==='hit'&&x.source?.kind==='hit'&&x.source.otherId&&x.draw.sparks>0&&x.projection&&dist(x.draw.contact,x.projection)<1&&x.t>=x.source.at-.005&&x.t-x.source.at<=.075);
  const gateReceipts=receipts.filter(x=>x.draw.kind==='ko'&&x.source?.kind==='ko'&&x.source.gateConfirmed&&x.draw.sign===Math.sign(x.source.y)&&x.t>=x.source.at-.005&&x.t-x.source.at<=.075&&x.actors.some(a=>a.id===x.source.id&&Math.sign(a.y)===Math.sign(x.source.y)));
  const atAction=data.actions[0],act=atAction?.row;
  const row={mode,host,round,rival,action,inputs,acks,atAction,initial:ticks[0]?.fighters?.map(xy),result:result.results,metrics:{count:moving.length,medianLagMs:qtile(moving.map(x=>(x.raw-x.t)*1000),.5),oldLagMs:qtile(moving.map(x=>(x.raw-x.old)*1000),.5),medianErr:qtile(moving.map(x=>x.err),.5),oldErr:qtile(moving.map(x=>x.oldErr),.5),p95Err:qtile(moving.map(x=>x.err),.95),p95RafMs:qtile(intervals,.95),maxBackward,maxAdvance,stallMs},impact,gate,hitReceipts,gateReceipts,allReceipts:receipts,rows:data.rows,ticks,events};
  report.rounds.push(row);console.log('RC185_ROUND '+JSON.stringify({...row,rows:undefined,ticks:undefined,events:undefined,allReceipts:undefined,impact:impact.slice(0,6),hitReceipts:hitReceipts.slice(0,6)}));
  await ctx.close();ctx=null;
 }
 const [A,B]=report.rounds,am=A.atAction?.row,bm=B.atAction?.row;
 const same=JSON.stringify(A.initial)===JSON.stringify(B.initial)&&JSON.stringify(A.rival)===JSON.stringify(B.rival);
 const accepted=r=>r.inputs.length===1&&r.acks.some(a=>a.accepted===true&&a.requestId===r.inputs[0].requestId);
 const improved=!!bm&&Number.isFinite(bm.oldErr)&&bm.oldErr-bm.err>=15&&(bm.raw-bm.old)-(bm.raw-bm.t)>=.045&&B.metrics.oldLagMs-B.metrics.medianLagMs>=45&&B.metrics.medianErr<B.metrics.oldErr*.8;
 const smooth=B.metrics.maxBackward<1e-8&&B.metrics.maxAdvance<=.065&&B.metrics.p95RafMs<=Math.max(34,A.metrics.p95RafMs+8)&&B.metrics.stallMs<=A.metrics.stallMs+300;
 const hits=B.impact.length>0&&B.hitReceipts.length===B.impact.length;
 const gates=B.gate.length>0&&B.gateReceipts.length===B.gate.length;
 report.gate={same,acceptedBaseline:!!accepted(A),acceptedCandidate:!!accepted(B),improved,smooth,hits,gates,pass:same&&!!accepted(A)&&!!accepted(B)&&!!improved&&smooth&&hits&&gates&&report.errors.length===0};
 console.log('RC185_GATE '+JSON.stringify(report.gate));
}finally{await fs.writeFile(path.join(out,'results.json'),JSON.stringify(report,null,2));await ctx?.close();await browser?.close();server.kill();}
