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
 await p.exposeFunction('qaSpin',d=>samples.push(d));await p.evaluate(()=>{let last=-1;const layer=window.SPINBREAK_CUES,draw=layer.draw.bind(layer);layer.draw=(state,...args)=>{draw(state,...args);const d=window.SPINBREAK_SPIN_DIAGNOSTICS;if(state.room?.status!=='playing'&&state.room?.status!=='results'||!d||d.time===last||!d.actors?.length)return;last=d.time;window.qaSpin({...d,actors:d.actors.map(a=>({...a,screenAxis:a.axis[1]})),text:state.combatText});};});
 await p.locator('#btnStart').click();await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().latest?.fighters?.length===4);
 const deadline=Date.now()+110000;let attempt=null,lastPress=-Infinity;
 while(Date.now()<deadline&&!results.length){const m=await read(),s=m.latest,me=s?.fighters?.find(a=>a.id===host);if(me?.alive&&!me.rail&&!me.actionBlocked&&me.chargeCd<=.08&&me.spin>=13&&Date.now()-lastPress>800){
   // An ordinary key press, only after the currently displayed rival has visibly leaned.
   const d=await p.evaluate(()=>window.SPINBREAK_SPIN_DIAGNOSTICS),q=d?.actors?.find(a=>a.alive&&a.id!==m.ownId&&a.axis[1]<.65&&a.axis[1]>.12&&a.rpm<1300&&!['fallen','stopped'].includes(a.posture));
   if(q&&!attempt){if(m.targetId!==q.id){await p.keyboard.press('Tab');}else{attempt={target:q.id,at:s.time,seen:d.time,rpm:q.rpm,axis:q.axis[1],posture:q.posture};await p.keyboard.press('Space');lastPress=Date.now();}}
 }await sleep(95);}
 assert(results.length,'normal room did not finish');await sleep(450);assert.equal(errors.length,0,errors.join('\n'));assert.equal(results[0].results.length,4);assert.equal(results[0].practice,null);assert(samples.length>30);
 const brief=a=>({id:a.id,top:a.top,phase:a.phase,rpm:a.rpm,axis:a.axis[1],exposure:a.exposure,contrast:a.contrast,stopped:a.stopped,posture:a.posture,time:a.time});
 const actors=[host,solar].map(id=>{const seq=samples.flatMap(s=>s.actors.filter(a=>a.id===id));return {id,top:seq[0]?.top,fast:seq.find(a=>a.alive&&a.rpm>1500&&a.axis[1]>.75&&a.exposure>.5),leaning:seq.find(a=>a.alive&&a.axis[1]<.65&&a.rpm<1300),last:seq.at(-1)};});
 const stops=events.filter(e=>e.kind==='ko'&&['倒地停轉','停止轉動'].includes(e.reason)).map(e=>{const seq=samples.flatMap(s=>s.actors.filter(a=>a.id===e.id&&a.stopped));return {id:e.id,reason:e.reason,at:e.at,frames:seq.length,phaseFrozen:seq.length>1&&seq.every(a=>a.phase===seq[0].phase&&a.exposure===0),sample:seq[0]};});
 assert(actors.every(a=>a.fast),'both representative rotors need actual fast samples');assert(events.some(e=>e.kind==='ko'),'no real elimination');
 for(const st of stops.filter(x=>x.frames>1))assert(st.phaseFrozen,'stopped rotor phase drift');
 const report={renderer:'Canvas2D',actors:actors.map(a=>({id:a.id,top:a.top,fast:brief(a.fast),leaning:a.leaning?brief(a.leaning):null,last:brief(a.last)})),stops,ko:events.filter(e=>e.kind==='ko').map(({id,reason,at})=>({id,reason,at})),attempt,accepted:attempt?events.find(e=>e.kind==='charge'&&e.id===host&&e.targetId===attempt.target&&e.at>=attempt.at-.03&&e.at-attempt.at<.5)||null:null,results:results[0].results,frames:samples.length};
 await fs.writeFile(out+'/result.json',JSON.stringify(report,null,2));console.log('RC137_SPIN '+JSON.stringify(report));
}finally{peer?.close();await browser?.close();server.kill();}
