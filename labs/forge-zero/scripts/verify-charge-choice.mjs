import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
const mode=process.env.QA_MODE||'desktop2d',mobile=mode==='phone2d',out=path.resolve('captures-nextgen/opening-routes',mode),url='http://127.0.0.1:31864',plans={central:{power:100,angle:35,lane:0},side:{power:100,angle:-30,lane:1}};
await fs.mkdir(out,{recursive:true});const report={mode,rounds:[],errors:[],version:'11.0-rc1.39'},sleep=ms=>new Promise(r=>setTimeout(r,ms));
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31864',HOST:'127.0.0.1'},stdio:'inherit'});let browser,ctx;
try{
 let healthy=false;for(let i=0;i<120;i++){try{if((await(await fetch(url+'/health')).json()).version===report.version){healthy=true;break;}}catch{}await sleep(150);}assert(healthy);
 browser=await chromium.launch({headless:true,args:['--disable-webgl']});ctx=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1280,height:800},deviceScaleFactor:1,isMobile:mobile,hasTouch:mobile});
 await ctx.addInitScript(()=>localStorage.setItem('spinbreak-graphics-quality','low'));
 const p=await ctx.newPage(),events=[],ticks=[],sent=[],results=[],acks=[];
 p.on('pageerror',e=>{if(!/WebGL|Error creating WebGL context/i.test(e.message))report.errors.push(e.message);});
 p.on('websocket',ws=>{ws.on('framesent',f=>{try{sent.push(JSON.parse(String(f.payload)))}catch{}});ws.on('framereceived',f=>{try{const m=JSON.parse(String(f.payload));if(m.t==='event')events.push(m);if(m.t==='tick')ticks.push(m);if(m.t==='result')results.push(m);if(m.t==='charge_ack')acks.push(m);}catch{}});});
 const wait=(f,a,t=35000)=>p.waitForFunction(f,a,{timeout:t,polling:50}),read=()=>p.evaluate(()=>window.SPINBREAK_3D_BRIDGE.getMeta()),tap=id=>mobile?p.locator(id).tap():p.locator(id).click();
 await p.goto(url);await wait(()=>window.SPINBREAK_BOOT?.state.catalog==='ready'&&!document.getElementById('btnCreate').disabled);assert((await p.locator('.version').innerText()).includes('RC1.39'));
 await tap('#btnCreate');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.code);
 await p.selectOption('#botCount','3');await p.selectOption('#chaosSelect','off');await p.selectOption('#arenaSelect','colosseum');
 await p.locator('.workshop-fold summary').click();await p.selectOption('#bladeSelect','phoenix');await p.selectOption('#ratchetSelect','wide7');await p.selectOption('#bitSelect','taper');await p.selectOption('#coreSelect','alloy');await p.locator('.workshop-fold summary').click();
 await p.locator('.settings-fold summary').click();await p.locator('#combatText').uncheck();await p.locator('.settings-fold summary').click();
 const initial=await read(),host=initial.ownId,code=initial.room.code,build=initial.build;
 const samples=[],held=[],receipts=[],rounds=[];
 await p.exposeFunction('qaChoice',v=>samples.push(v));await p.exposeFunction('qaHold',v=>held.push(v));await p.exposeFunction('qaReceipt',v=>receipts.push(v));
 await p.evaluate(()=>{const layer=window.SPINBREAK_CUES,old=layer.draw.bind(layer),seen=new Set(),choices=new Set(),holds=new Set();
  const photo=()=>{const stage=document.getElementById('stage'),o=document.getElementById('combatCues'),c=document.createElement('canvas');c.width=stage.width;c.height=stage.height;const g=c.getContext('2d');g.drawImage(stage,0,0);g.drawImage(o,0,0,c.width,c.height);return c.toDataURL('image/jpeg',.85);};
  layer.draw=(s,...args)=>{old(s,...args);if(s.room?.status!=='playing')return;const d=layer.diagnostic(),m=window.SPINBREAK_3D_BRIDGE.getMeta(),raw=m.latest,me=raw?.fighters.find(x=>x.id===m.ownId);if(!me?.alive)return;
   const k=s.room.round+':'+m.targetId,dir=d?.chargeDirection,a=d?.chargeAction;
   if(dir&&dir.id===m.targetId&&dir.ready&&!choices.has(k)){choices.add(k);window.qaChoice({round:s.room.round,sim:s.latest.time,raw:raw.time,target:m.targetId,heading:dir.heading,shape:dir.shape,actors:raw.fighters.map(({id,x,y,vx,vy,rail,chargeAvailable,posture})=>({id,x,y,vx,vy,rail,chargeAvailable,posture})),photo:photo()});}
   const why=window.SPINBREAK_COMBAT_READABILITY.chargeDirection(m,raw);
   if(m.targetId&&!dir&&why&&!why.ready&&!holds.has(k)&&raw.time>.8){holds.add(k);window.qaHold({round:s.room.round,sim:s.latest.time,raw:raw.time,target:m.targetId,reason:why.reason,available:me.chargeAvailable,rail:me.rail,photo:photo()});}
   if(a&&a.drawn&&a.status!=='pending'){const key=s.room.round+':'+a.requestId+':'+a.status;if(!seen.has(key)){seen.add(key);window.qaReceipt({round:s.room.round,sim:s.latest.time,...a,photo:photo()});}}
  };
 });
 for(let n=0;n<2;n++){
  await p.selectOption('#launchRoute','side');await wait(({plan,host})=>{const m=window.SPINBREAK_3D_BRIDGE.getMeta(),l=m.room?.players.find(p=>p.id===host)?.launch;return m.room?.status==='lobby'&&m.room.bots===3&&Object.keys(plan).every(k=>l?.[k]===plan[k]);},{plan:plans.side,host});
  await tap('#btnStart');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().latest?.fighters?.length===4);
  const round=(await read()).room.round,deadline=Date.now()+100000;let pressed=null,tabAt=-1,earlyRejected=false;
  while(Date.now()<deadline&&!results.some(e=>e.round===round)){
   const v=await p.evaluate(()=>{const m=window.SPINBREAK_3D_BRIDGE.getMeta(),d=window.SPINBREAK_CUES.diagnostic();return {room:m.room,ownId:m.ownId,targetId:m.targetId,s:m.latest,dir:d?.chargeDirection};}),s=v.s,me=s?.fighters?.find(x=>x.id===host);
   if(v.room?.status==='playing'&&me?.alive&&!pressed){
    if(!v.targetId){await p.keyboard.press('Tab');tabAt=s.time;}
    else if(n===1&&!earlyRejected&&me.rail){await p.keyboard.press('Space');earlyRejected=true;}
    else if(v.dir?.ready&&v.dir.id===v.targetId&&me.chargeAvailable===true&&!me.rail&&!me.actionBlocked&&s.time>=.8&&events.some(e=>e.round===round&&e.kind==='rail_exit'&&e.id===host)){
     const before=await p.evaluate(()=>{const m=window.SPINBREAK_3D_BRIDGE.getMeta(),d=window.SPINBREAK_CUES.diagnostic(),dir=d?.chargeDirection;if(!dir?.ready||dir.id!==m.targetId||!m.latest.fighters.find(x=>x.id===m.ownId)?.chargeAvailable)return null;const stage=document.getElementById('stage'),o=document.getElementById('combatCues'),c=document.createElement('canvas');c.width=stage.width;c.height=stage.height;const g=c.getContext('2d');g.drawImage(stage,0,0);g.drawImage(o,0,0,c.width,c.height);return {at:m.latest.time,target:m.targetId,heading:dir.heading,shape:dir.shape,sampleTime:dir.sampleTime,photo:c.toDataURL('image/jpeg',.85)};});if(before){pressed=before;await p.keyboard.press('Space');}
    }else if(s.time-tabAt>.65&&!v.dir?.ready){await p.keyboard.press('Tab');tabAt=s.time;}
   }
   await sleep(38);
  }
  const result=results.find(e=>e.round===round);assert.equal(result?.results?.length,4);assert.equal(result.practice,null);
  const ev=events.filter(e=>e.round===round),row={round,pressed,earlyRejected,choices:samples.filter(x=>x.round===round),holds:held.filter(x=>x.round===round),receipts:receipts.filter(x=>x.round===round),acks:acks.filter(x=>x.round===round),charges:ev.filter(e=>e.kind==='charge'&&e.id===host),hits:ev.filter(e=>e.kind==='hit'&&(e.id===host||e.otherId===host)),exit:ev.find(e=>e.kind==='rail_exit'&&e.id===host)||null,results:result.results};
  for(const key of ['choices','holds','receipts'])for(const [i,v] of row[key].entries()){if(v.photo){await fs.writeFile(path.join(out,round+'-'+key+'-'+i+'.jpg'),Buffer.from(v.photo.split(',')[1],'base64'));delete v.photo;}}
  if(pressed?.photo){await fs.writeFile(path.join(out,round+'-before-press.jpg'),Buffer.from(pressed.photo.split(',')[1],'base64'));delete pressed.photo;}if(pressed){assert(row.acks.some(a=>a.accepted&&a.requested===pressed.target),'visible-choice input not accepted');assert(row.receipts.some(a=>a.status==='accepted'),'accepted input not visible');assert(row.charges.some(a=>a.targetId===pressed.target),'changed target');}
  console.log('RC139_CHOICE '+JSON.stringify(row));rounds.push(row);await fs.writeFile(path.join(out,'choice.json'),JSON.stringify(rounds,null,2));
  await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='results'&&!document.getElementById('btnAgain').disabled);await tap('#btnAgain');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='lobby'&&!document.getElementById('btnStart').disabled);
 }
 assert.equal(report.errors.length,0);assert(rounds.some(r=>r.pressed&&r.acks.some(a=>a.accepted)),'no actual post-return directional choice');assert(rounds.some(r=>r.holds.length),'no held contrast');console.log('RC139_PASS '+JSON.stringify({rounds:rounds.map(r=>({round:r.round,pressed:r.pressed,holds:r.holds.length,acks:r.acks,receipt:r.receipts.map(x=>x.status)}))}));
}finally{await ctx?.close();await browser?.close();server.kill();}
