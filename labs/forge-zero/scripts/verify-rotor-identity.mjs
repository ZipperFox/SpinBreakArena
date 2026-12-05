import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';
import {spawn,execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
const mode=process.env.QA_MODE||'desktop2d',webgl=mode==='desktop3d',out=path.resolve('captures-nextgen/rotor-identity',mode),url='http://127.0.0.1:31865',base='16d2b58d063f9a2b65defa2400327f295465ed59';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));await fs.mkdir(out,{recursive:true});
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31865',HOST:'127.0.0.1'},stdio:'inherit'});let browser;
const report={mode,comparisons:[],errors:[]};
const oldPaths={'/':'public/index.html','/index.html':'public/index.html','/client.js':'public/client.js','/combat-readability.js':'public/combat-readability.js','/arena3d.js':'public/arena3d.js','/mechanical-top.mjs':'public/mechanical-top.mjs','/forge/art.mjs':'labs/forge-zero/src/art.mjs'};
const old=new Map(Object.entries(oldPaths).map(([k,v])=>[k,execFileSync('git',['show',base+':'+v],{encoding:'utf8',maxBuffer:2*1024*1024})]));
function peer(code,name,top,paint){return new Promise((resolve,reject)=>{const w=new WebSocket(url.replace('http','ws')+'/ws');let timer=setTimeout(()=>{w.close();reject(Error('peer timeout '+name));},12000);w.addEventListener('error',()=>{clearTimeout(timer);reject(Error('peer connection '+name));});w.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.t==='hello')w.send(JSON.stringify({t:'join',code,name,top,build:{ratchet:'wide7',bit:'taper',core:'alloy',paint},launch:{power:85,angle:0,lane:0}}));if(m.t==='joined'){clearTimeout(timer);resolve(w);}if(m.t==='error'){clearTimeout(timer);reject(Error(m.msg));}});});}
async function trial(version,duplicate=false){
 const ctx=await browser.newContext({viewport:{width:1280,height:800},deviceScaleFactor:1});let peers=[];
 try{
  await ctx.addInitScript(()=>{localStorage.setItem('spinbreak-graphics-quality','low');});
  if(version==='old')await ctx.route('**/*',async route=>{const k=new URL(route.request().url()).pathname;if(old.has(k)){await route.fulfill({status:200,contentType:k==='/'||k.endsWith('.html')?'text/html; charset=utf-8':'text/javascript; charset=utf-8',body:old.get(k)});}else await route.continue();});
  const p=await ctx.newPage(),frames=[],errors=[];
  p.on('pageerror',e=>{if(webgl||!/WebGL|Error creating WebGL context/i.test(e.message))errors.push(e.message);});
  const wait=(fn,arg,t=35000)=>p.waitForFunction(fn,arg,{timeout:t,polling:50}),meta=()=>p.evaluate(()=>window.SPINBREAK_3D_BRIDGE.getMeta());
  await p.goto(url);await wait(()=>window.SPINBREAK_BOOT?.state.catalog==='ready'&&['ready','failed'].includes(window.SPINBREAK_BOOT.state.renderer)&&!document.getElementById('btnCreate').disabled);
  assert.equal(await p.evaluate(()=>!!window.SPIN3D_READY),webgl,'actual renderer mismatch');
  await p.locator('#btnCreate').click();await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.code);
  const code=(await meta()).room.code;
  await p.selectOption('#botCount','0');await p.selectOption('#chaosSelect','off');await p.selectOption('#arenaSelect','colosseum');
  const rivals=[duplicate?'phoenix':'solar','glacier','leviathan'];for(let i=0;i<3;i++)peers.push(await peer(code,'Rival '+(i+1),rivals[i],null));
  await wait(()=>{const m=window.SPINBREAK_3D_BRIDGE.getMeta();return m.room?.players.length===4&&m.room.bots===0&&m.room.chaos===false;});
  await p.locator('.settings-fold summary').click();await p.locator('#combatText').uncheck();await p.locator('#effectsVolume').fill('0');await p.locator('#musicVolume').fill('0');await p.locator('.settings-fold summary').click();await p.selectOption('#cameraMode','arena');
  // Sample actual drawn browser canvases at equivalent simulation times.
  // No synthetic poses, replacement renderer or mock game state.
  const targets=[.25,1.25,3.25,5.25];
  await p.exposeFunction('qaFrame',d=>frames.push(d));
  await p.evaluate(({targets,webgl})=>{const layer=window.SPINBREAK_CUES,draw=layer.draw.bind(layer),done=new Set();layer.draw=(state,...args)=>{draw(state,...args);const s=state.latest;if(state.room?.status!=='playing'||s?.fighters?.length!==4)return;
   for(const t of targets){if(done.has(t)||s.time<t)continue;done.add(t);const d=layer.diagnostic(),stage=document.getElementById('stage'),overlay=document.getElementById('combatCues');let png=null;
    if(!webgl){const c=document.createElement('canvas');c.width=stage.width;c.height=stage.height;const x=c.getContext('2d');x.drawImage(stage,0,0);x.drawImage(overlay,0,0,c.width,c.height);png=c.toDataURL('image/png');}
    window.qaFrame({target:t,time:s.time,png,owner:d.ownerMark,locked:d.targetMark,stage:[stage.clientWidth,stage.clientHeight],fighters:s.fighters.map(f=>({id:f.id,top:f.top,paint:f.build?.paint,x:f.x,y:f.y,q:f.q,spinPhase:f.spinPhase,alive:f.alive})),ownId:state.ownId,text:state.combatText});}
   };},{targets,webgl});
  await p.locator('#btnStart').click();await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='playing');
  if(webgl){for(const t of [.25,1.25,3.25]){await wait(t=>window.SPINBREAK_3D_BRIDGE.getMeta().latest?.time>=t,t);await p.locator('#stageFrame').screenshot({path:path.join(out,version+(duplicate?'-duplicate':'')+'-'+t+'-webgl.png'),timeout:10000});}}
  const end=Date.now()+25000;while(frames.length<targets.length&&Date.now()<end)await sleep(100);
  assert(frames.length>=2,'insufficient actual rendered frames');assert.equal(errors.length,0,errors.join('\n'));assert(frames.every(f=>!f.text&&f.fighters.length===4));
  const prefix=version+(duplicate?'-duplicate':'');for(const f of frames){if(f.png)await fs.writeFile(path.join(out,prefix+'-'+f.target+'.png'),Buffer.from(f.png.split(',')[1],'base64'));delete f.png;}
  const last=frames.find(f=>f.target===3.25)||frames.at(-1);if(!webgl)await p.locator('#stageFrame').screenshot({path:path.join(out,prefix+'-actual-browser.png'),timeout:10000});
  assert(frames.some(f=>f.owner?.id===f.ownId));if(version==='new')assert(frames.some(f=>f.owner?.ground==='paired-inlays'));
  assert(frames.every(f=>f.fighters.map(x=>x.top).join(',')===['phoenix',...rivals].join(',')));
  const value={version,duplicate,renderer:webgl?'SwiftShader WebGL':'Canvas2D',badge:await p.locator('.version').innerText(),camera:await p.locator('#cameraMode').inputValue(),frames};report.comparisons.push(value);console.log('RC136_FRAME_SET '+JSON.stringify(value));return value;
 }finally{for(const w of peers)w.close();await ctx.close();}
}
try{
 let healthy=false;for(let i=0;i<100;i++){try{if((await(await fetch(url+'/health')).json()).version==='11.0-rc1.36'){healthy=true;break;}}catch{}await sleep(150);}assert(healthy);
 browser=await chromium.launch({headless:true,args:webgl?['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']:['--disable-webgl']});
 const before=await trial('old'),after=await trial('new');assert.equal(before.camera,after.camera);assert.deepEqual(before.frames[0].stage,after.frames[0].stage);
 if(!webgl){await trial('old',true);await trial('new',true);}
 console.log('RC136_CAPTURE_PASS '+JSON.stringify({mode,groups:report.comparisons.map(v=>({version:v.version,duplicate:v.duplicate,frames:v.frames.length,stage:v.frames[0].stage,badge:v.badge,camera:v.camera})),actualRenderer:true}));
}finally{await fs.writeFile(path.join(out,'results.json'),JSON.stringify(report,null,2));await browser?.close();server.kill();}
