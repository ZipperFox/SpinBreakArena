import {chromium} from 'playwright';
import fs from 'node:fs/promises';import path from 'node:path';import {spawn} from 'node:child_process';import assert from 'node:assert/strict';
const out=path.resolve('captures-nextgen/short-stabilize'),sleep=ms=>new Promise(r=>setTimeout(r,ms));await fs.mkdir(out,{recursive:true});
let browser,ctx,server;const report={controlled:[],natural:[],errors:[],rule:'controlled identical near-south start twice, K through original engine at first tick; natural first randomized rival, no input then one K from visible approach, then ordinary round; no retry/reroll; actual contact events only'};
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
function clear(a,b){const dx=b.x-a.x,dy=b.y-a.y,l=dx*dx+dy*dy;if(l<1)return false;return [-128,128].every(y=>{const u=Math.max(0,Math.min(1,(-a.x*dx+(y-a.y)*dy)/l));return Math.hypot(a.x+u*dx,a.y+u*dy-y)>34;});}
async function run(fixed){
 const url='http://127.0.0.1:'+(fixed?31921:31922),dir=path.join(out,fixed?'controlled':'natural');await fs.mkdir(dir,{recursive:true});
 server=spawn(process.execPath,[...(fixed?['--require',path.resolve('labs/forge-zero/scripts/rc192-stabilize-fixture.cjs')]:[]),'server.js'],{env:{...process.env,PORT:fixed?'31921':'31922',HOST:'127.0.0.1',RC192_OUT:out},stdio:'inherit'});
 let healthy=false;for(let i=0;i<150;i++){try{if((await(await fetch(url+'/health')).json()).version==='11.0-rc1.92'){healthy=true;break;}}catch{}await sleep(150);}assert(healthy);
 ctx=await browser.newContext({viewport:{width:1280,height:800},recordVideo:{dir,size:{width:1280,height:800}}});await ctx.addInitScript(()=>{localStorage.setItem('spinbreak-graphics-quality','low');localStorage.setItem('spinbreak-portrait-hint-v2','1');});
 const p=await ctx.newPage(),wire=[],sent=[];p.on('pageerror',e=>{if(!/WebGL|Error creating WebGL context/i.test(e.message))report.errors.push(String(e));});p.on('websocket',ws=>{ws.on('framesent',f=>{try{sent.push(JSON.parse(String(f.payload)));}catch{}});ws.on('framereceived',f=>{try{wire.push(JSON.parse(String(f.payload)));}catch{}});});
 const wait=(f,a,t=35000)=>p.waitForFunction(f,a,{timeout:t,polling:35}),tap=id=>p.locator(id).click({timeout:10000}),read=()=>p.evaluate(()=>window.SPINBREAK_3D_BRIDGE.getMeta());
 await p.goto(url);await wait(()=>window.SPINBREAK_BOOT?.state.catalog==='ready'&&!document.getElementById('btnCreate').disabled);await tap('#overlayPlay');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.code);
 await p.selectOption('#botCount','1');await p.selectOption('#chaosSelect','off');await p.selectOption('#arenaSelect','colosseum');await p.selectOption('#cameraMode','arena');
 await p.locator('.settings-fold summary').click();await p.locator('#combatText').uncheck();await p.locator('.settings-fold summary').click();
 await p.locator('.workshop-fold summary').click();await p.selectOption('#bladeSelect','phoenix');await p.selectOption('#ratchetSelect','wide7');await p.selectOption('#bitSelect','taper');await p.selectOption('#coreSelect','alloy');await p.locator('.workshop-fold summary').click();
 await p.locator('#duelExchange').setChecked(false);await p.locator('#launchObserve').setChecked(false);await tap('#duelRouteDock button[data-route="central"]');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.players[0]?.launch?.angle===35);
 const defaultOff=!(await read()).room.shortMode&&!(await p.locator('#shortScoreMode').isChecked())&&await p.locator('#shortScoreBoard').isHidden();assert(defaultOff);
 await p.evaluate(()=>{const cues=window.SPINBREAK_CUES,draw=cues.draw.bind(cues),frames=[],hits=new Map();window.__qa192={frames,hits,last:null};cues.draw=(s,project,w,h)=>{const ret=draw(s,project,w,h),f=s.latest;if(!f||!['playing','results'].includes(s.room?.status))return ret;const d=cues.diagnostic(),row={round:s.room.round,t:f.time,wall:performance.now(),actors:f.fighters.map(a=>({id:a.id,x:a.x,y:a.y,alive:a.alive,rail:a.rail,axis:a.axis,project:project(a)})),renderer:window.SPINBREAK_SPIN_DIAGNOSTICS?.renderer};frames.push(row);window.__qa192.last=row;for(const e of d?.renderedEvents||[])if(e.kind==='hit'&&!hits.has(e.seq))hits.set(e.seq,{...e,t:f.time,round:s.room.round});return ret;};});
 await p.locator('#shortScoreMode').check();await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.shortMode===true);
 const code=(await read()).room.code;let firstLoad=null;
 for(const mode of fixed?['control','stabilize']:['control','stabilize','ordinary']){
  const sentStart=sent.length;if(mode==='control'||mode==='ordinary')await tap('#dynamicOverlayBtn');await wait(()=>['playing','results'].includes(window.SPINBREAK_3D_BRIDGE.getMeta().room?.status));
  const m=await read(),round=m.room.round,host=m.ownId;assert.equal(m.room.code,code);let decision=null,previous=null,last=-1;
  if(!fixed&&mode!=='ordinary'){
   for(let i=0;i<1500&&!wire.some(x=>x.t==='result'&&x.round===round);i++){
    const f=await p.evaluate(()=>window.__qa192.last);
    if(f?.round===round&&f.t!==last){last=f.t;const a=f.actors.find(x=>x.id===host),b=f.actors.find(x=>x.id==='bot0');if(a?.alive&&b?.alive&&!a.rail&&previous&&f.t>previous.t){const d=dist(a,b),close=(previous.d-d)/(f.t-previous.t),gate=Math.abs(a.x)<100&&Math.abs(a.y)>110&&Math.sign(a.y)===Math.sign(b.y);if(!decision&&gate&&d>=52&&d<=118&&close>120&&clear(a,b)){decision={t:f.t,wall:f.wall,a,b,d,close,previous,reason:'visibly closing pair near gate, clear route'};if(mode==='stabilize')await p.keyboard.press('k');}previous={t:f.t,d};}else if(a&&b)previous={t:f.t,d:dist(a,b)};}
    await sleep(20);
   }
  }
  await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='results',undefined,mode==='ordinary'?110000:35000);
  await wait(()=>{const e=document.getElementById('centerOverlay');return e.classList.contains('match-results')&&!e.classList.contains('hidden');},undefined,12000);
  const result=wire.find(x=>x.t==='result'&&x.round===round);assert(result);const events=wire.filter(x=>x.t==='event'&&x.round===round),ticks=wire.filter(x=>x.t==='tick'&&x.round===round),inputs=sent.slice(sentStart).filter(x=>x.t==='input'&&(x.counter||x.charge));
  const load=ticks[0].fighters.map(f=>({id:f.id,top:f.top,build:f.build,launch:f.launch,x:f.x,y:f.y,vx:f.vx,vy:f.vy}));if(firstLoad)assert.deepEqual(load,firstLoad);else firstLoad=load;
  const view=await p.evaluate(r=>({frames:window.__qa192.frames.filter(x=>x.round===r),hits:[...window.__qa192.hits.values()].filter(x=>x.round===r),overlay:document.getElementById('centerOverlay').innerText,scoreHidden:document.getElementById('shortScoreBoard').hidden}),round);
  const ready=events.find(e=>e.kind==='counter_ready'&&e.id===host&&e.shortDefense),heavy=events.find(e=>e.kind==='hit'&&e.impactTier==='heavy'&&(e.id===host||e.otherId===host)),hit=events.find(e=>e.kind==='hit'&&e.shortDefense?.id===host);
  const contact=fixed?heavy:decision&&events.find(e=>e.kind==='hit'&&e.impactTier==='heavy'&&e.at>=decision.t&&e.at-decision.t<=.8);
  const used=events.filter(e=>e.kind==='hit'&&e.shortDefense?.id===host),paint=hit&&view.hits.find(x=>x.seq===hit.seq),actual=ready&&hit&&hit.at>=ready.at&&hit.at<=ready.until+.0001&&used.length===1&&hit.amount>=160&&hit.force>0&&hit.shortDefense.absorbed>0&&hit.shortDefense.absorbed<=1.500001&&!hit.scoreAward&&paint?.sparks>0;
  const ordinaryOK=mode==='ordinary'&&!result.shortScore&&view.scoreHidden&&!events.some(e=>e.shortDefense)&&!view.overlay.includes('搶分短局');
  const row={mode,fixed,round,room:code,host,defaultOff,decision,inputs,ready,heavy,hit,contact,actual:!!actual,ordinaryOK,result,finishTime:ticks.at(-1)?.time,view,events,ticks,load};(fixed?report.controlled:report.natural).push(row);
  console.log('RC192_CASE '+JSON.stringify({...row,view:{overlay:view.overlay,hits:view.hits.length},events:undefined,ticks:undefined}));
  if(mode==='control'){await tap('#dynamicOverlayBtn');await wait(r=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.round>r,round);}
  if(!fixed&&mode==='stabilize'){await tap('#btnAgain');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='lobby');await p.locator('#shortScoreMode').uncheck();await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.shortMode===false);}
 }
 await ctx.close();ctx=null;server.kill();server=null;
}
try{
 browser=await chromium.launch({headless:true,args:['--disable-webgl']});await run(true);await run(false);
 const [A,B]=report.controlled,[N,D,O]=report.natural,phys=JSON.parse(await fs.readFile(path.join(out,'controlled-physics.json'),'utf8'));report.physics=phys;
 const x=A.heavy,y=B.hit;const equal=!!(x&&y&&x.at===y.at&&x.amount===y.amount&&x.force===y.force&&Math.hypot(x.x-y.x,x.y-y.y)<.001&&JSON.stringify(x.contact.before)===JSON.stringify(y.contact.before)&&JSON.stringify(x.contact.otherBefore)===JSON.stringify(y.contact.otherBefore));
 const vel=(h,id)=>h.id===id?h.contact.after:h.contact.otherAfter;const other=(h,id)=>h.id===id?h.contact.otherAfter:h.contact.after;
 const direction=y?{x:(y.id===B.host?-1:1)*y.dx,y:(y.id===B.host?-1:1)*y.dz}:null;
 const v0=x&&vel(x,A.host),v1=y&&vel(y,B.host),difference=direction&&v0&&v1?(v0[0]-v1[0])*direction.x+(v0[1]-v1[1])*direction.y:0;
 const opponentSame=!!(x&&y&&JSON.stringify(other(x,A.host))===JSON.stringify(other(y,B.host)));
 const manifold=phys.length===2&&JSON.stringify(phys[0].initial)===JSON.stringify(phys[1].initial)&&phys.every(r=>r.contacts.some(c=>c.kind==='rival'&&c.points.some(p=>p.impulse>0))&&!r.contacts.some(c=>c.kind==='pillar'&&c.age<=x?.at));
 const controlled=!!(equal&&B.actual&&opponentSame&&manifold&&difference>=.3&&Math.abs(difference-y.shortDefense.absorbed)<.04&&!x.scoreAward);
 const natural=!!(D.actual&&D.decision&&D.inputs.length===1&&D.inputs[0].counter&&D.ready.at-D.decision.t<=.25&&D.hit.chargedIds?.length===0&&D.hit.at-D.ready.at>=0&&D.hit.at-D.ready.at<=.55);
 report.gate={equal,opponentSame,manifold,difference,controlled,natural,ordinary:O.ordinaryOK,pass:controlled&&natural&&O.ordinaryOK&&report.errors.length===0};console.log('RC192_GATE '+JSON.stringify(report.gate));
}finally{await fs.writeFile(path.join(out,'results.json'),JSON.stringify(report,null,2));await ctx?.close();await browser?.close();server?.kill();}
