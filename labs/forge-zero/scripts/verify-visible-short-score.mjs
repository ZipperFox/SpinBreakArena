import {chromium} from 'playwright';
import fs from 'node:fs/promises';import path from 'node:path';import {spawn} from 'node:child_process';import assert from 'node:assert/strict';
const out=path.resolve('captures-nextgen/visible-short-score'),url='http://127.0.0.1:31889',sleep=ms=>new Promise(r=>setTimeout(r,ms));await fs.mkdir(out,{recursive:true});
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31889',HOST:'127.0.0.1'},stdio:'inherit'});let browser,ctx;
const report={rounds:[],errors:[],rule:'first visible far separation vs first visibly approaching pair with unobstructed gap, then repeat same rule; no hidden position/speed/readiness or exact simulation-time trigger; one Space only per round; one room, natural rival, no retry'};
try{
 let healthy=false;for(let i=0;i<150;i++){try{if((await(await fetch(url+'/health')).json()).version==='11.0-rc1.87'){healthy=true;break;}}catch{}await sleep(150);}assert(healthy);
 browser=await chromium.launch({headless:true,args:['--disable-webgl']});ctx=await browser.newContext({viewport:{width:1280,height:800},recordVideo:{dir:out,size:{width:1280,height:800}}});
 await ctx.addInitScript(()=>{localStorage.setItem('spinbreak-graphics-quality','low');localStorage.setItem('spinbreak-portrait-hint-v2','1');});
 const p=await ctx.newPage(),wire=[],sent=[];p.on('pageerror',e=>{if(!/WebGL|Error creating WebGL context/i.test(e.message))report.errors.push(String(e));});
 p.on('websocket',ws=>{ws.on('framesent',f=>{try{sent.push(JSON.parse(String(f.payload)));}catch{}});ws.on('framereceived',f=>{try{wire.push(JSON.parse(String(f.payload)));}catch{}});});
 const read=()=>p.evaluate(()=>window.SPINBREAK_3D_BRIDGE.getMeta()),wait=(f,a,t=35000)=>p.waitForFunction(f,a,{timeout:t,polling:25}),tap=id=>p.locator(id).click({timeout:10000});
 await p.goto(url);await wait(()=>window.SPINBREAK_BOOT?.state.catalog==='ready'&&!document.getElementById('btnCreate').disabled);
 await tap('#overlayPlay');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.code);
 await p.selectOption('#botCount','1');await p.selectOption('#chaosSelect','off');await p.selectOption('#arenaSelect','colosseum');await p.selectOption('#cameraMode','arena');
 await p.locator('.settings-fold summary').click();await p.locator('#combatText').uncheck();await p.locator('.settings-fold summary').click();
 await p.locator('.workshop-fold summary').click();await p.selectOption('#bladeSelect','phoenix');await p.selectOption('#ratchetSelect','wide7');await p.selectOption('#bitSelect','taper');await p.selectOption('#coreSelect','alloy');await p.locator('.workshop-fold summary').click();
 await p.locator('#duelExchange').setChecked(false);await p.locator('#launchObserve').setChecked(false);await tap('#duelRouteDock button[data-route="central"]');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.players[0]?.launch?.angle===35);
 report.defaultOff=!(await read()).room.shortMode&&!(await p.locator('#shortScoreMode').isChecked())&&await p.locator('#shortScoreBoard').isHidden();
 await p.locator('#shortScoreMode').check();await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.shortMode===true);
 const room=(await read()).room.code;let rival=null;
 // Only the pixels of the already drawn 2D battlefield determine the action.
 // Map the publicly visible canvas bounds to a fixed normalized board; use
 // saturated face paint and pale metal texture, not game objects or coordinates.
 await p.evaluate(()=>{
  const canvas=document.getElementById('stage'),cx=canvas.getContext('2d'),small=document.createElement('canvas');small.width=308;small.height=290;const sc=small.getContext('2d',{willReadFrequently:true});
  const records=[],hits=new Map(),scores=[];window.__visible89={records,hits,scores,last:null};
  const cues=window.SPINBREAK_CUES,draw=cues.draw.bind(cues);cues.draw=(s,project,w,h)=>{const ret=draw(s,project,w,h);for(const e of cues.diagnostic()?.renderedEvents||[])if(e.kind==='hit'&&!hits.has(e.seq))hits.set(e.seq,{...e,round:s.room?.round,t:s.latest?.time,score:document.getElementById('shortScoreBoard').textContent});return ret;};
  let lastWall=-Infinity;function scan(){
   if(performance.now()-lastWall<35){requestAnimationFrame(scan);return;}lastWall=performance.now();
   if(document.getElementById('stageFrame').classList.contains('playing')&&canvas.width&&canvas.height){
    const k=Math.min(canvas.width/616,canvas.height/580),sw=616*k,sh=580*k;sc.drawImage(canvas,(canvas.width-sw)/2,(canvas.height-sh)/2,sw,sh,0,0,308,290);
    const d=sc.getImageData(0,0,308,290).data,pts=[];
    for(let y=37;y<253;y+=2)for(let x=46;x<262;x+=2){
     if(Math.hypot(x-154,y-145)>105)continue;
     if(Math.min(Math.hypot(x-154,y-81),Math.hypot(x-154,y-209))<15)continue;
     const i=(y*308+x)*4,r=d[i],g=d[i+1],b=d[i+2],max=Math.max(r,g,b),min=Math.min(r,g,b);
     if(max>=155&&max-min>=54)pts.push({x,y});
    }
    const peaks=[];for(const a of pts){let n=0,x=0,y=0;for(const b of pts)if((a.x-b.x)**2+(a.y-b.y)**2<=100){n++;x+=b.x;y+=b.y;}if(n>=10)peaks.push({x:x/n,y:y/n,n});}
    peaks.sort((a,b)=>b.n-a.n);const a=peaks[0],b=a&&peaks.find(v=>Math.hypot(v.x-a.x,v.y-a.y)>=25);
    const dist=a&&b?Math.hypot(a.x-b.x,a.y-b.y):null;
    const segment=(x,y)=>{const dx=b.x-a.x,dy=b.y-a.y,t=Math.max(0,Math.min(1,((x-a.x)*dx+(y-a.y)*dy)/(dx*dx+dy*dy)));return Math.hypot(x-a.x-t*dx,y-a.y-t*dy);};
    const clear=!!b&&Math.min(segment(154,81),segment(154,209))>22;
    const row={wall:lastWall,a,b,dist,clear,score:document.getElementById('shortScoreBoard').textContent,renderer:window.SPINBREAK_SPIN_DIAGNOSTICS?.renderer};records.push(row);window.__visible89.last=row;
   }else window.__visible89.last=null;
   requestAnimationFrame(scan);
  }requestAnimationFrame(scan);
 });
 for(const mode of ['early','wait','retry']){
  const sentStart=sent.length;
  if(mode==='early')await tap('#dynamicOverlayBtn');
  await wait(()=>document.getElementById('stageFrame').classList.contains('playing')||document.getElementById('centerOverlay').classList.contains('match-results'));
  const meta=await read(),round=meta.room.round,host=meta.ownId;assert.equal(meta.room.code,room);assert.equal(meta.room.shortMode,true);
  const beginning=await p.evaluate(()=>performance.now());let decision=null,last=-1,previous=null,run=[],opportunities=[];
  for(let i=0;i<1500&&!wire.some(m=>m.t==='result'&&m.round===round);i++){
   const row=await p.evaluate(()=>window.__visible89.last);
   if(row&&row.wall>=beginning&&row.wall!==last){last=row.wall;
    const approaching=previous&&row.dist!==null&&previous.dist!==null&&row.dist<previous.dist-.35;
    const eligible=row.dist!==null&&row.dist>=28&&row.dist<=55&&row.clear&&approaching;
    if(eligible){run.push(row);if(run.length>=3){opportunities.push({start:run[0],end:row,count:run.length});if(mode!=='early'&&!decision){decision={...row,windowStart:run[0].wall,windowMs:row.wall-run[0].wall};await p.keyboard.press('Space');}}}else run=[];
    if(mode==='early'&&!decision&&row.dist!==null&&row.dist>=75){decision=row;await p.keyboard.press('Space');}
    previous=row;
   }await sleep(20);
  }
  const result=wire.find(m=>m.t==='result'&&m.round===round);assert(result?.shortScore?.outcome);await wait(()=>document.getElementById('centerOverlay')?.classList.contains('match-results')&&!document.getElementById('centerOverlay').classList.contains('hidden'));
  const frames=wire.filter(m=>m.t==='tick'&&m.round===round),events=wire.filter(m=>m.t==='event'&&m.round===round),initial=frames[0].fighters.map(f=>({id:f.id,top:f.top,build:f.build,launch:f.launch,x:f.x,y:f.y,vx:f.vx,vy:f.vy})),bot=initial.find(x=>x.id==='bot0'),load={top:bot.top,build:bot.build,launch:bot.launch};if(rival)assert.deepEqual(load,rival);else rival=load;
  const inputs=sent.slice(sentStart).filter(x=>x.t==='input'&&x.charge),acks=wire.filter(x=>x.t==='charge_ack'&&x.round===round),view=await p.evaluate(({r,beginning})=>({pixels:window.__visible89.records.filter(x=>x.wall>=beginning),hits:[...window.__visible89.hits.values()].filter(x=>x.round===r),overlay:document.getElementById('centerOverlay').innerText,score:document.getElementById('shortScoreBoard').textContent}),{r:round,beginning});
  const awards=result.shortScore.awards.filter(a=>a.id===host),proof=awards.map(a=>({award:a,charge:events.find(e=>e.seq===a.chargeSeq&&e.kind==='charge'),hit:events.find(e=>e.seq===a.hitSeq&&e.kind==='hit'),ack:acks.find(x=>x.requestId===a.requestId&&x.accepted),paint:view.hits.find(x=>x.seq===a.hitSeq)}));
  const row={mode,room,round,host,rival,initial,beginning,decision,opportunities,inputs,acks,proof,result,finishTime:frames.at(-1).time,view,events,frames};report.rounds.push(row);console.log('RC189_ROUND '+JSON.stringify({...row,opportunities:opportunities.slice(0,3),view:{overlay:view.overlay,score:view.score,pixels:view.pixels.length},events:undefined,frames:undefined}));
  if(mode!=='retry'){await tap('#dynamicOverlayBtn');await wait(r=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.round>r,round);}
 }
 const [A,B,D]=report.rounds,same=[B,D].every(r=>JSON.stringify(r.initial)===JSON.stringify(A.initial)&&r.room===A.room);
 const valid=r=>r.proof.some(p=>p.ack&&p.charge&&p.hit&&p.hit.chargedIds?.length===1&&p.hit.chargedIds[0]===r.host&&p.paint?.sparks>0&&p.award.requestId===r.inputs[0]?.requestId&&p.paint.score.includes('你 1'));
 const window=r=>!!r.decision&&r.decision.clear&&r.decision.dist>=28&&r.decision.dist<=55&&r.decision.windowMs>=65;
 const finish=[A,B,D].every(r=>r.finishTime<=20.0001&&r.result.shortScore.outcome);
 report.gate={defaultOff:report.defaultOff,same,rematch:B.round===A.round+1&&D.round===B.round+1,earlyInput:A.inputs.length===1,waitInput:B.inputs.length===1,retryInput:D.inputs.length===1,earlyValid:valid(A),waitValid:valid(B),retryValid:valid(D),waitWindow:window(B),retryWindow:window(D),finish,pass:report.defaultOff&&same&&B.round===A.round+1&&D.round===B.round+1&&A.inputs.length===1&&B.inputs.length===1&&D.inputs.length===1&&!valid(A)&&(valid(B)||valid(D))&&window(B)&&window(D)&&finish&&report.errors.length===0};
 console.log('RC189_GATE '+JSON.stringify(report.gate));
}finally{await fs.writeFile(path.join(out,'results.json'),JSON.stringify(report,null,2));await ctx?.close();await browser?.close();server.kill();}
