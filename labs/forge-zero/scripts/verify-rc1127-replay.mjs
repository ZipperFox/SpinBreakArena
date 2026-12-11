import {chromium} from 'playwright';
import fs from 'node:fs/promises';import {spawn} from 'node:child_process';import assert from 'node:assert/strict';
const out='captures-nextgen/rc1127/replay',url='http://127.0.0.1:31997',sleep=ms=>new Promise(r=>setTimeout(r,ms));await fs.mkdir(out,{recursive:true});
const old=JSON.parse(await fs.readFile('rc1127-source/results.json','utf8')),source=await fs.readFile('public/client.js','utf8');
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31997',HOST:'127.0.0.1'},stdio:'inherit'});
const report=[];let browser,context;
async function replay(row,enabled){
 const label=row.kind+(enabled?'-on':'-off');
 context=await browser.newContext({viewport:{width:1280,height:800},deviceScaleFactor:1,recordVideo:{dir:out,size:{width:1280,height:800}}});
 await context.addInitScript(()=>{localStorage.setItem('spinbreak-graphics-quality','low');localStorage.setItem('spinbreak-portrait-hint-v2','1');localStorage.setItem('spinbreak-combat-text','0');});
 const p=await context.newPage(),errors=[];p.on('pageerror',e=>{if(!/WebGL|Error creating WebGL context/i.test(e.message))errors.push(e.message);});
 let patch=source.replace('const blastTraceEnabled=true','const blastTraceEnabled='+enabled).replace('sock.onmessage=e=>{if(ws!==sock)return;','sock.onmessage=e=>{if(ws!==sock||window.__rc1127ReplayActive)return;');
 assert(patch.includes('__rc1127ReplayActive')&&patch.trimEnd().endsWith('})();'));
 const hook=[
 'window.__rc1127Replay={start(row){window.__rc1127ReplayActive=true;ownId=row.own;onMessage({t:"room",room:{...room,code:row.code,host:row.own,round:row.round,status:"playing",shortMode:true,chaos:false,players:[{...room.players[0],...row.load[0],id:row.own,connected:true}],bots:1,shortScore:row.ticks[0].shortScore,shortGate:null,results:null}});timeline.reset();},feed(m){onMessage(m);}};'
 ].join('\n');
 patch=patch.replace(/\}\)\(\);\s*$/,hook+'\n})();');
 await p.route('**/client.js?*',route=>route.fulfill({status:200,contentType:'application/javascript',body:patch}));
 const wait=f=>p.waitForFunction(f,null,{timeout:20000,polling:40}),tap=id=>p.locator(id).click({timeout:15000});
 await p.goto(url);await wait(()=>window.SPINBREAK_BOOT?.state.catalog==='ready'&&!document.getElementById('btnCreate').disabled);await tap('#overlayPlay');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.code);
 await p.selectOption('#botCount','1');await p.selectOption('#chaosSelect','off');await p.selectOption('#arenaSelect','colosseum');await p.selectOption('#cameraMode','arena');
 await p.locator('#duelExchange').setChecked(false);await p.locator('#launchObserve').setChecked(false);await p.locator('#shortScoreMode').check();await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.shortMode);
 // No overlays or time scaling. Feed original authoritative events and ticks.
 await p.evaluate(()=>{const c=window.SPINBREAK_CUES,draw=c.draw.bind(c);window.__qa={frames:[],start:null,shots:[]};
 c.draw=(s,project,w,h)=>{const ret=draw(s,project,w,h),d=window.SPINBREAK_SPIN_DIAGNOSTICS,qa=window.__qa;
 if(!s.latest||s.room?.status!=='playing'||d?.renderer!=='2d')return ret;
 const a={time:s.latest.time,wall:performance.now()-qa.start,heat:d.blastHeat||null,trace:d.blastTrace||[],j:document.getElementById('burstKeyText')?.textContent,actors:d.actors.map(x=>({id:x.id,alive:x.alive})),text:s.combatText,positions:s.latest.fighters.map(f=>({id:f.id,...project(f)}))};qa.frames.push(a);
 if(a.trace.length&&qa.shots.length===0){const cv=document.getElementById('stage');qa.shots.push(cv.toDataURL('image/png'));}
 return ret;};});
 const end=Math.min(row.skill.at+1.05,row.ticks.at(-1).time);
 const feed=row.ticks.filter(t=>t.time<=end+.001).map(t=>({at:t.time,o:2,m:t})).concat(row.events.filter(e=>e.at<=end).map(e=>({at:e.at,o:1,m:e}))).sort((a,b)=>a.at-b.at||a.o-b.o);
 await p.evaluate(({row,feed,end})=>new Promise(resolve=>{
 const api=window.__rc1127Replay,qa=window.__qa;api.start(row);qa.frames.length=0;const wall=Date.now(),start=performance.now();qa.start=start;let i=0;
 function update(){const elapsed=(performance.now()-start)/1000;while(i<feed.length&&feed[i].at<=elapsed+.001){const x=feed[i++],m={...x.m};if(m.t==='tick')m.serverNow=wall+m.time*1000;api.feed(m);}if(elapsed<end+.4)requestAnimationFrame(update);else resolve();}requestAnimationFrame(update);
 }),{row:{code:row.code,round:row.round,own:row.own,load:row.load,ticks:[row.ticks[0]]},feed,end});
 const data=await p.evaluate(()=>window.__qa),frames=data.frames,active=frames.filter(f=>f.trace.length),heat=frames.filter(f=>f.heat),push=row.skill.blastHeat.pushed;
 const valid=active.every(f=>f.trace.every(t=>{const q=push.find(x=>x.id===t.id),n=q&&Math.hypot(q.dv[0],q.dv[2]);return q&&n>0&&t.seq===row.skill.seq&&(t.heading[0]*q.dv[0]+t.heading[1]*q.dv[2])/n>.999&&t.start>=28&&t.age<.32&&f.actors.filter(a=>a.alive).length===2;}));
 const summary={label,skillAt:row.skill.at,activeFrames:active.length,heatFrames:heat.length,cooldownFrames:frames.filter(f=>/必殺 · [0-9]/.test(f.j||'')).length,valid,errors,textOff:frames.every(f=>!f.text),first:active[0]||null,last:active.at(-1)||null,frameCount:frames.length};
 await fs.writeFile(out+'/'+label+'.json',JSON.stringify({summary,frames},null,2));if(data.shots[0])await fs.writeFile(out+'/'+label+'.png',Buffer.from(data.shots[0].split(',')[1],'base64'));
 const video=p.video();await context.close();context=null;if(video)await video.saveAs(out+'/'+label+'.webm');
 report.push(summary);console.log('RC1127_REPLAY '+JSON.stringify(summary));
 assert(!errors.length&&summary.textOff&&heat.length>2&&valid&&(enabled?summary.cooldownFrames>0:summary.cooldownFrames===0));
 assert(enabled&&push.length?active.length>5:active.length===0);
}
try{
 let ok=false;for(let i=0;i<100;i++){try{ok=(await(await fetch(url+'/health')).json()).version==='11.0-rc1.127';if(ok)break;}catch{}await sleep(100);}assert(ok);
 browser=await chromium.launch({headless:true,args:['--disable-webgl']});
 for(const kind of ['near','far']){const r=old.rounds.find(r=>r.kind===kind);assert(r.skill?.blastHeat&&r.skill.blastHeat.pushed.length===(kind==='near'?1:0));await replay(r,false);await replay(r,true);}
 console.log('RC1127_REPLAY_PASS');
}finally{await fs.writeFile(out+'/report.json',JSON.stringify(report,null,2));await context?.close();await browser?.close();server.kill();}
