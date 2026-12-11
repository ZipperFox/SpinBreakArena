import {chromium} from 'playwright';
import fs from 'node:fs/promises';import path from 'node:path';import {spawn} from 'node:child_process';import assert from 'node:assert/strict';
const out=path.resolve('captures-nextgen/short-manual-intercept'),url='http://127.0.0.1:31961',sleep=ms=>new Promise(r=>setTimeout(r,ms));await fs.mkdir(out,{recursive:true});
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31961',HOST:'127.0.0.1'},stdio:'inherit'});let browser,ctx;
const report={rounds:[],errors:[],rule:'natural first random rival, same room side -30, same visible return/cut and approach; wrong direction, forward interception, repeat once. No hidden physics coordinates for decisions, no fixture/reroll. Ordinary Space regression separately.'};
const keys=[['ArrowRight'],['ArrowRight','ArrowDown'],['ArrowDown'],['ArrowDown','ArrowLeft'],['ArrowLeft'],['ArrowLeft','ArrowUp'],['ArrowUp'],['ArrowUp','ArrowRight']];
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y),mag=a=>Math.hypot(a.x,a.y),dot=(a,b)=>a.x*b.x+a.y*b.y,normal=a=>{let m=mag(a);return m>.001?{x:a.x/m,y:a.y/m}:null;},angle=a=>(Math.round(Math.atan2(a.y,a.x)/(Math.PI/4))+8)%8,dir=i=>({x:Math.cos(i*Math.PI/4),y:Math.sin(i*Math.PI/4)});
function clear(a,b){const dx=b.x-a.x,dy=b.y-a.y,l=dx*dx+dy*dy;if(l<1)return false;return [-128,128].every(y=>{const u=Math.max(0,Math.min(1,(-a.x*dx+(y-a.y)*dy)/l));return Math.hypot(a.x+u*dx,a.y+u*dy-y)>34;});}
try{
 let healthy=false;for(let i=0;i<150;i++){try{if((await(await fetch(url+'/health')).json()).version==='11.0-rc1.96'){healthy=true;break;}}catch{}await sleep(150);}assert(healthy);
 browser=await chromium.launch({headless:true,args:['--disable-webgl']});ctx=await browser.newContext({viewport:{width:1280,height:800},recordVideo:{dir:out,size:{width:1280,height:800}}});
 await ctx.addInitScript(()=>{localStorage.setItem('spinbreak-graphics-quality','low');localStorage.setItem('spinbreak-portrait-hint-v2','1');});
 const p=await ctx.newPage(),wire=[],sent=[];p.on('pageerror',e=>{if(!/WebGL|Error creating WebGL context/i.test(e.message))report.errors.push(String(e));});p.on('websocket',ws=>{ws.on('framesent',f=>{try{sent.push(JSON.parse(String(f.payload)));}catch{}});ws.on('framereceived',f=>{try{wire.push(JSON.parse(String(f.payload)));}catch{}});});
 const read=()=>p.evaluate(()=>window.SPINBREAK_3D_BRIDGE.getMeta()),wait=(f,a,t=35000)=>p.waitForFunction(f,a,{timeout:t,polling:35}),tap=id=>p.locator(id).click({timeout:10000});
 await p.goto(url);await wait(()=>window.SPINBREAK_BOOT?.state.catalog==='ready'&&!document.getElementById('btnCreate').disabled);await tap('#overlayPlay');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.code);
 await p.selectOption('#botCount','1');await p.selectOption('#chaosSelect','off');await p.selectOption('#arenaSelect','colosseum');await p.selectOption('#cameraMode','arena');
 await p.locator('.settings-fold summary').click();await p.locator('#combatText').uncheck();await p.locator('.settings-fold summary').click();
 await p.locator('.workshop-fold summary').click();await p.selectOption('#bladeSelect','phoenix');await p.selectOption('#ratchetSelect','wide7');await p.selectOption('#bitSelect','taper');await p.selectOption('#coreSelect','alloy');await p.locator('.workshop-fold summary').click();
 await p.locator('#duelExchange').setChecked(false);await p.locator('#launchObserve').setChecked(false);await tap('#duelRouteDock button[data-route="side"]');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.players[0]?.launch?.angle===-30);
 report.defaultOff=!(await read()).room.shortMode&&!(await p.locator('#shortScoreMode').isChecked())&&await p.locator('#shortScoreBoard').isHidden();assert(report.defaultOff);
 await p.evaluate(()=>{const cues=window.SPINBREAK_CUES,draw=cues.draw.bind(cues),frames=[],hits=new Map();window.__qa196={frames,hits,last:null};cues.draw=(s,project,w,h)=>{const ret=draw(s,project,w,h),f=s.latest;if(!f||!['playing','results'].includes(s.room?.status))return ret;const d=cues.diagnostic(),row={round:s.room.round,t:f.time,wall:performance.now(),actors:f.fighters.map(a=>({id:a.id,x:a.x,y:a.y,alive:a.alive,rail:a.rail,project:project(a)})),aim:d.chargeAim,renderer:window.SPINBREAK_SPIN_DIAGNOSTICS?.renderer};frames.push(row);window.__qa196.last=row;for(const e of d.renderedEvents||[])if(e.kind==='hit'&&!hits.has(e.seq))hits.set(e.seq,{...e,t:f.time,round:s.room.round});return ret;};});
 await p.locator('#shortScoreMode').check();await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.shortMode===true);
 const code=(await read()).room.code;let initial=null;
 for(const mode of ['wrong','intercept','repeat','ordinary']){
  const sentStart=sent.length;if(mode==='wrong'||mode==='ordinary')await tap('#dynamicOverlayBtn');await wait(()=>['playing','results'].includes(window.SPINBREAK_3D_BRIDGE.getMeta().room?.status));const meta=await read(),round=meta.room.round,host=meta.ownId;assert.equal(meta.room.code,code);
  let sawRail=false,cut=null,release=null,key=null,decision=null,last=-1,previous=null;
  for(let i=0;i<5500&&!wire.some(x=>x.t==='result'&&x.round===round);i++){
   const f=await p.evaluate(()=>window.__qa196.last);if(f?.round===round&&f.t!==last){last=f.t;const a=f.actors.find(x=>x.id===host),b=f.actors.find(x=>x.id==='bot0');if(a?.rail)sawRail=true;
    if(!cut&&sawRail&&a?.alive&&!a.rail&&Math.abs(a.x)>115&&Math.abs(a.x)<212&&mag(a)<214){cut={t:f.t,wall:f.wall,a,b};key=a.x>0?'ArrowLeft':'ArrowRight';await p.keyboard.down(key);}
    if(key&&a&&(Math.abs(a.x)<=80||f.wall-cut.wall>=1800||!a.alive||a.rail)){await p.keyboard.up(key);key=null;release={t:f.t,wall:f.wall,a,b};}
    if(!decision&&release&&a?.alive&&b?.alive&&!key&&!a.rail&&!b.rail&&previous&&f.t>previous.t){
     const d=dist(a,b),dt=f.t-previous.t,travel={x:b.x-previous.b.x,y:b.y-previous.b.y},heading=normal(travel),close=(previous.d-d)/dt;
     // Only observed visible movement. Pick an empty point about one rotor
     // width ahead of the moving rival; not a solved collision prediction.
     if(heading&&d>=65&&d<=135&&close>35&&mag(a)<175&&mag(b)<175){
      const point={x:b.x+heading.x*32,y:b.y+heading.y*32},toward={x:point.x-a.x,y:point.y-a.y},good=angle(toward),aim=mode==='wrong'?(good+2)%8:good;
      if(mag(point)<205&&clear(a,point)&&dot(dir(good),normal(toward))>.92){
       decision={t:f.t,wall:f.wall,a,b,previous,point,good,aim,close,d};
       if(mode==='ordinary')await p.keyboard.press('Space');else{
        for(const k of keys[aim])await p.keyboard.down(k);
        // A single visible render for the direction notch, not an exact
        // millisecond collision trigger.
        await p.waitForFunction(i=>window.__qa196.last?.aim?.aim===i,aim,{timeout:350,polling:25}).catch(()=>{});
        await p.keyboard.press('Space');
        for(const k of keys[aim])await p.keyboard.up(k);
       }
      }
     }
    }
    if(a&&b)previous={t:f.t,a,b,d:dist(a,b)};
   }await sleep(20);
  }
  if(key)await p.keyboard.up(key);
  const result=wire.find(x=>x.t==='result'&&x.round===round);assert(result);await wait(()=>{const e=document.getElementById('centerOverlay');return e.classList.contains('match-results')&&!e.classList.contains('hidden');},undefined,12000);
  const events=wire.filter(x=>x.t==='event'&&x.round===round),ticks=wire.filter(x=>x.t==='tick'&&x.round===round),inputs=sent.slice(sentStart).filter(x=>x.t==='input'&&x.charge||x.t==='light_control'),acks=wire.filter(x=>x.t==='charge_ack'&&x.round===round);
  const load=ticks[0].fighters.map(f=>({id:f.id,top:f.top,build:f.build,launch:f.launch,x:f.x,y:f.y,vx:f.vx,vy:f.vy}));if(initial)assert.deepEqual(load,initial);else initial=load;
  const view=await p.evaluate(r=>({frames:window.__qa196.frames.filter(x=>x.round===r),hits:[...window.__qa196.hits.values()].filter(x=>x.round===r),overlay:document.getElementById('centerOverlay').innerText,scoreHidden:document.getElementById('shortScoreBoard').hidden}),round);
  const charge=events.find(e=>e.kind==='charge'&&e.id===host),obs=charge?.routeObservation,ack=acks.find(a=>a.accepted),input=inputs.find(x=>x.t==='input'&&x.charge);
  const award=result.shortScore?.awards.find(a=>a.id===host),hit=award&&events.find(e=>e.kind==='hit'&&e.seq===award.hitSeq),paint=hit&&view.hits.find(e=>e.seq===hit.seq&&e.sparks>0),aimPaint=decision&&view.frames.find(f=>f.t>=decision.t&&f.t<= (charge?.at??decision.t+.6)+.05&&f.aim?.aim===decision.aim&&f.aim.target===null);
  const actualDir=!!(decision&&charge&&ack&&input&&obs?.manualDirection&&obs.leadSeconds===0&&input.chargeAim===decision.aim&&dot(dir(decision.aim),{x:charge.dx,y:charge.dz})>.999999&&input.targetId===null);
  const proof=!!(actualDir&&aimPaint&&hit&&paint&&award.requestId===ack.requestId&&award.chargeSeq===charge.seq&&hit.chargedIds?.length===1&&hit.at>=charge.at&&hit.at-charge.at<=.7501);
  const contact=charge&&events.find(e=>e.kind==='hit'&&(e.id===host||e.otherId===host)&&e.at>=charge.at&&e.at-charge.at<=.75);
  const row={mode,room:code,round,host,load,cut,release,decision,charge,ack,input,award,hit,paint,aimPaint,actualDir,proof,contact,result,finishTime:ticks.at(-1)?.time,view,events,ticks};report.rounds.push(row);console.log('RC196_CASE '+JSON.stringify({...row,view:{overlay:view.overlay,scoreHidden:view.scoreHidden},events:undefined,ticks:undefined}));
  if(mode==='wrong'||mode==='intercept'){await tap('#dynamicOverlayBtn');await wait(r=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.round>r,round);}
  if(mode==='repeat'){await tap('#btnAgain');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='lobby');await p.locator('#shortScoreMode').uncheck();await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.shortMode===false);}
 }
 const [W,A,B,O]=report.rounds;
 const comparable=(x,y)=>!!(x.decision&&y.decision&&dist(x.decision.a,y.decision.a)<65&&dist(x.decision.b,y.decision.b)<75&&Math.abs(x.decision.d-y.decision.d)<40);
 const matched=[A,B].find(x=>x.proof&&comparable(W,x)),wrong=!!(W.actualDir&&W.aimPaint&&!W.contact&&!W.award);
 const ordinary=!!(!O.result.shortScore&&O.view.scoreHidden&&O.ack?.accepted&&O.charge?.routeObservation?.mode==='direct'&&!O.charge.routeObservation.manualDirection);
 report.gate={defaultOff:report.defaultOff,wrong,first:A.proof,repeat:B.proof,comparable:!!matched,ordinary,pass:report.defaultOff&&wrong&&!!matched&&ordinary&&report.errors.length===0};console.log('RC196_GATE '+JSON.stringify(report.gate));
}finally{await fs.writeFile(path.join(out,'results.json'),JSON.stringify(report,null,2));await ctx?.close();await browser?.close();server.kill();}
