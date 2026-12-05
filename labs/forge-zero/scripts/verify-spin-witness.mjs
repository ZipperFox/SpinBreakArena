import {chromium} from 'playwright';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const url='http://127.0.0.1:31865',out='captures-nextgen/spin-witness',sleep=ms=>new Promise(r=>setTimeout(r,ms));await fs.mkdir(out,{recursive:true});
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31865',HOST:'127.0.0.1'},stdio:'inherit'});let browser,peer;
try{
 let healthy=false;for(let i=0;i<120;i++){try{if((await(await fetch(url+'/health')).json()).version==='11.0-rc1.37'){healthy=true;break;}}catch{}await sleep(150);}assert(healthy);
 browser=await chromium.launch({headless:true,args:['--disable-webgl']});const p=await browser.newPage({viewport:{width:1280,height:800},deviceScaleFactor:1});const ticks=[],events=[],results=[],errors=[],samples=[];
 p.on('pageerror',e=>{if(!/WebGL|Error creating WebGL context/i.test(e.message))errors.push(e.message);});p.on('websocket',ws=>ws.on('framereceived',f=>{try{const m=JSON.parse(String(f.payload));if(m.t==='tick')ticks.push(m);if(m.t==='event')events.push(m);if(m.t==='result')results.push(m);}catch{}}));
 await p.addInitScript(()=>localStorage.setItem('spinbreak-graphics-quality','low'));await p.goto(url);const wait=(f,a,t=35000)=>p.waitForFunction(f,a,{timeout:t,polling:50}),read=()=>p.evaluate(()=>window.SPINBREAK_3D_BRIDGE.getMeta());
 await wait(()=>window.SPINBREAK_BOOT?.state.catalog==='ready'&&!document.getElementById('btnCreate').disabled);assert((await p.locator('.version').innerText()).includes('RC1.37'));
 await p.locator('#btnCreate').click();await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.code);const initial=await read(),host=initial.ownId,code=initial.room.code;
 await p.selectOption('#botCount','2');await p.selectOption('#chaosSelect','off');await p.selectOption('#arenaSelect','colosseum');await p.locator('.settings-fold summary').click();await p.locator('#combatText').uncheck();await p.locator('.settings-fold summary').click();
 const solar=await new Promise((resolve,reject)=>{peer=new WebSocket(url.replace('http','ws')+'/ws');let timer=setTimeout(()=>reject(Error('peer timeout')),12000);peer.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.t==='hello')peer.send(JSON.stringify({t:'join',code,name:'Solar',top:'solar',build:{ratchet:'wide7',bit:'taper',core:'alloy'},launch:{power:85,angle:0,lane:0}}));if(m.t==='joined'){clearTimeout(timer);resolve(m.id);}if(m.t==='error'){clearTimeout(timer);reject(Error(m.msg));}});});
 await wait(()=>{const m=window.SPINBREAK_3D_BRIDGE.getMeta();return m.room?.players.length===2&&m.room.bots===2&&m.room.chaos===false;});
 // Observe the existing renderer before the start click. Keep every first-frame
 // diagnostic, and capture the actual stage at sparse timestamps without pausing.
 await p.evaluate(()=>{const layer=window.SPINBREAK_CUES,draw=layer.draw.bind(layer),times=[0,.08,.20,.40,.80,1.6,3.2,5.0],seen=new Set(),frames=[];window.qaOpening=frames;
  layer.draw=(state,...args)=>{draw(state,...args);const d=window.SPINBREAK_SPIN_DIAGNOSTICS,s=state.latest;if(state.room?.status!=='playing'||!d?.actors?.length||!s||s.time>5.3)return;
   const actors=d.actors.map(a=>{const b=s.fighters.find(x=>x.id===a.id);return {...a,source:{phase:b?.spinPhase,rpm:b?.rpm,axis:b?.axis,x:b?.x,y:b?.y}};});
   const row={time:d.time,actors,photo:null};
   for(const t of times){if(seen.has(t)||d.time<t)continue;seen.add(t);const stage=document.getElementById('stage'),overlay=document.getElementById('combatCues'),c=document.createElement('canvas');c.width=stage.width;c.height=stage.height;const g=c.getContext('2d');g.drawImage(stage,0,0);g.drawImage(overlay,0,0,c.width,c.height);row.photo=c.toDataURL('image/png');row.captureAt=t;break;}
   frames.push(row);
  };
 });
 await p.locator('#btnStart').click();await wait(()=>window.qaOpening?.some(f=>f.time>=5.0),null,25000);
 const frames=await p.evaluate(()=>window.qaOpening);assert.equal(errors.length,0,errors.join('\n'));assert(frames.length>10);assert(frames[0].time<.12,'first render missed');
 for(const [i,f] of frames.entries()){if(f.photo)await fs.writeFile(out+'/frame-'+i+'-'+f.time.toFixed(3)+'.png',Buffer.from(f.photo.split(',')[1],'base64'));delete f.photo;}
 const rows=[host,solar].map(id=>{const server=ticks.flatMap(t=>t.fighters.filter(a=>a.id===id).map(a=>({time:t.time,rpm:a.rpm,phase:a.spinPhase}))),drawn=frames.flatMap(f=>f.actors.filter(a=>a.id===id));const fast=drawn.filter(a=>a.alive&&a.rpm>1500&&a.axis[1]>.75&&a.exposure>.5);const peak=server.reduce((a,b)=>a.rpm>b.rpm?a:b);return {id,top:drawn[0]?.top,firstServer:server[0],peak,firstDrawn:drawn[0],maxDrawnRPM:Math.max(...drawn.map(a=>a.rpm)),originalFastCount:fast.length,nonzeroExposure:drawn.filter(a=>a.exposure>.5).length,matchedPhase:drawn.every(a=>Math.abs(a.phase-a.source.phase)<.0001),frames:drawn.length};});
 const report={renderer:'Canvas2D',firstFrame:frames[0].time,originalGate:rows.every(a=>a.originalFastCount>0),rows,frames:frames.length,photos:frames.filter(f=>f.captureAt!==undefined).map(f=>({at:f.captureAt,time:f.time,actors:f.actors.filter(a=>[host,solar].includes(a.id))}))};
 await fs.writeFile(out+'/result.json',JSON.stringify({report,frames,ticks},null,2));console.log('RC137_OPENING '+JSON.stringify(report));
 // Preserve the original gate result explicitly, even though the short audit
 // is intended to diagnose why it fails rather than force a pass.
 assert(report.originalGate,'both representative rotors need actual fast samples');

}finally{peer?.close();await browser?.close();server.kill();}
