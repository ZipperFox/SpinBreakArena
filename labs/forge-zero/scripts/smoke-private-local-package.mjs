import {chromium} from 'playwright';
import fs from 'node:fs/promises';import path from 'node:path';import assert from 'node:assert/strict';import {spawn,execFileSync} from 'node:child_process';
const root=path.resolve(process.argv[2]),out=path.resolve(process.argv[3]),url='http://127.0.0.1:31887',sleep=ms=>new Promise(r=>setTimeout(r,ms));
await fs.mkdir(out,{recursive:true});
const report={source:'2eac32503c8bd671342671c61b65639c1a822989',scope:'startup and normal UI smoke only; no input-timing or fun claim',errors:[],pass:false};
let browser,ctx;const log=[];const server=spawn('bash',['./start-local.sh'],{cwd:root,env:{...process.env,HOST:'0.0.0.0'},stdio:['ignore','pipe','pipe']});
for(const stream of [server.stdout,server.stderr])stream.on('data',d=>log.push(String(d)));
try{
 for(let i=0;i<150;i++){try{const r=await fetch(url+'/health');report.health=await r.json();if(report.health.ok)break;}catch{}await sleep(150);}
 assert.equal(report.health?.version,'11.0-rc1.87');
 const listening=execFileSync('ss',['-ltn'],{encoding:'utf8'}).split('\n').filter(l=>/[:.]31887\s/.test(l));
 report.listening=listening;assert(listening.length===1&&listening[0].includes('127.0.0.1:31887')&&!listening[0].includes('0.0.0.0:31887'));
 for(const file of ['/','/vendor/three.module.js','/vendor/three.core.js','/forge/mechanical-top.mjs']){const r=await fetch(url+file);assert(r.ok,file);assert((await r.arrayBuffer()).byteLength>0,file);}
 browser=await chromium.launch({headless:true,args:['--disable-webgl']});ctx=await browser.newContext({viewport:{width:1280,height:800}});
 await ctx.addInitScript(()=>{localStorage.setItem('spinbreak-graphics-quality','low');localStorage.setItem('spinbreak-portrait-hint-v2','1');});
 const p=await ctx.newPage(),wire=[],external=new Set();p.on('pageerror',e=>{if(!/WebGL|Error creating WebGL context/i.test(e.message))report.errors.push(String(e));});
 p.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(url+'/'))external.add(r.url());});
 p.on('websocket',ws=>ws.on('framereceived',f=>{try{wire.push(JSON.parse(String(f.payload)));}catch{}}));
 const wait=(fn,a,t=30000)=>p.waitForFunction(fn,a,{timeout:t,polling:50}),tap=id=>p.locator(id).click({timeout:10000}),read=()=>p.evaluate(()=>window.SPINBREAK_3D_BRIDGE.getMeta());
 await p.goto(url);await wait(()=>window.SPINBREAK_BOOT?.state.catalog==='ready'&&!document.getElementById('btnCreate').disabled);
 await tap('#overlayPlay');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.code);
 await p.selectOption('#botCount','1');await p.selectOption('#arenaSelect','colosseum');await p.selectOption('#chaosSelect','off');await p.selectOption('#cameraMode','arena');
 await p.locator('.settings-fold summary').click();await p.locator('#combatText').uncheck();await p.locator('.settings-fold summary').click();
 await p.locator('#duelExchange').setChecked(false);await p.locator('#launchObserve').setChecked(false);await tap('#duelRouteDock button[data-route="central"]');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.players[0]?.launch?.angle===35);
 const lobby=await read();report.defaultOff=!lobby.room.shortMode&&!(await p.locator('#shortScoreMode').isChecked())&&await p.locator('#shortScoreBoard').isHidden();assert(report.defaultOff);
 await p.locator('#shortScoreMode').check();await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.shortMode===true);
 report.enabled=true;await tap('#dynamicOverlayBtn');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='playing'&&window.SPINBREAK_3D_BRIDGE.getMeta().latest?.fighters?.length===2);
 report.started=true;await p.screenshot({path:path.join(out,'playing.png')});
 await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='results',undefined,35000);
 await wait(()=>document.getElementById('centerOverlay')?.classList.contains('match-results')&&!document.getElementById('centerOverlay').classList.contains('hidden'));
 const m=await read(),r=wire.find(x=>x.t==='result'&&x.round===m.room.round),ticks=wire.filter(x=>x.t==='tick'&&x.round===m.room.round);
 report.room=m.room.code;report.finishTime=ticks.at(-1)?.time;report.result=r?.shortScore;report.overlay=await p.locator('#centerOverlay').innerText();report.externalRequests=[...external];
 await p.screenshot({path:path.join(out,'results.png')});
 assert(r?.shortScore?.outcome&&report.finishTime<=20.0001);assert(report.overlay.includes('搶分短局'));assert.equal(report.externalRequests.length,0);assert.equal(report.errors.length,0);report.pass=true;
 console.log('RC187_PRIVATE_SMOKE '+JSON.stringify(report));
}finally{await fs.writeFile(path.join(out,'smoke.json'),JSON.stringify(report,null,2));await fs.writeFile(path.join(out,'server.log'),log.join(''));await ctx?.close();await browser?.close();server.kill();}
