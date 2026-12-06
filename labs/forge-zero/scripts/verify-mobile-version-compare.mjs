import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';
import {spawn,execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
const variant=process.env.QA_VARIANT||'candidate',root=process.cwd(),out=path.resolve('captures-nextgen/rematch-ui',variant),url='http://127.0.0.1:31863',dir=path.resolve('../rc162-'+variant);
const refs={rc158:'d15cfb2830094945479c8b25360b44b7fb2ddf3c',rc161:'a1eb6ac8c0adb7609656c7dff659d3d13f8cf931',candidate:'HEAD'};
await fs.mkdir(out,{recursive:true});
execFileSync('git',['worktree','add','--detach',dir,refs[variant]],{stdio:'inherit'});
await fs.symlink(path.join(root,'node_modules'),path.join(dir,'node_modules'),'dir');
execFileSync(process.execPath,['scripts/copy-three.js'],{cwd:dir,stdio:'inherit'});
// Test-only equal rival selection, no change to physics, AI, or rematch cache.
const file=path.join(dir,'server.js');let code=await fs.readFile(file,'utf8');const anchor=" if(rivalDuel(r)){if(r.duelRival)";
assert.equal(code.split(anchor).length,2);
code=code.replace(anchor," if(rivalDuel(r)&&!r.duelRival)members[1].top='unicorn';\n"+anchor);
await fs.writeFile(file,code);
const server=spawn(process.execPath,['server.js'],{cwd:dir,env:{...process.env,PORT:'31863',HOST:'127.0.0.1'},stdio:'inherit'});
const report={variant,ref:refs[variant],rivalSelection:'QA only unicorn; original bot build, launch and AI',rounds:[],errors:[]},sleep=ms=>new Promise(r=>setTimeout(r,ms));let browser,ctx;
try{
 let health=null;for(let i=0;i<100;i++){try{const r=await fetch(url+'/health');if(r.ok){health=await r.json();break;}}catch{}await sleep(150);}assert(health?.ok);report.version=health.version;
 browser=await chromium.launch({headless:true,args:['--disable-webgl']});
 ctx=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true});
 await ctx.addInitScript(()=>localStorage.setItem('spinbreak-graphics-quality','low'));
 const p=await ctx.newPage(),events=[],results=[],ticks=[],sent=[],acks=[],draws=[];
 p.on('pageerror',e=>{if(!/WebGL|Error creating WebGL context/i.test(e.message))report.errors.push(e.stack||e.message)});
 p.on('websocket',ws=>{ws.on('framesent',f=>{try{sent.push(JSON.parse(String(f.payload)))}catch{}});ws.on('framereceived',f=>{try{const m=JSON.parse(String(f.payload));if(m.t==='event')events.push(m);if(m.t==='result')results.push(m);if(m.t==='tick')ticks.push(m);if(m.t==='charge_ack')acks.push(m)}catch{}})});
 const wait=(f,a,t=25000)=>p.waitForFunction(f,a,{timeout:t,polling:50}),read=()=>p.evaluate(()=>window.SPINBREAK_3D_BRIDGE.getMeta()),tap=id=>p.locator(id).tap({timeout:10000});
 await p.goto(url,{waitUntil:'domcontentloaded'});await wait(()=>window.SPINBREAK_BOOT?.state.catalog==='ready'&&['ready','failed'].includes(window.SPINBREAK_BOOT?.state.renderer));assert.equal(await p.evaluate(()=>!!window.SPIN3D_READY),false);
 await p.exposeFunction('qaContact',d=>draws.push(d));
 await p.evaluate(()=>{const layer=window.SPINBREAK_CUES,orig=layer.draw.bind(layer),seen=new Set();layer.draw=(state,...args)=>{orig(state,...args);for(const e of layer.diagnostic()?.renderedEvents||[]){const k=state.room?.round+':'+e.seq;if(!seen.has(k)){seen.add(k);window.qaContact({round:state.room?.round,time:state.latest?.time,event:e});}}}});
 await tap('#btnCreate');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.code);
 await p.selectOption('#botCount','1');await p.selectOption('#chaosSelect','off');await p.selectOption('#arenaSelect','vortex');await p.selectOption('#cameraMode','arena');
 await p.locator('.settings-fold summary').tap();await p.locator('#combatText').uncheck();await p.locator('.settings-fold summary').tap();
 await p.locator('.workshop-fold summary').tap();await p.selectOption('#bladeSelect','phoenix');await p.selectOption('#ratchetSelect','wide7');await p.selectOption('#bitSelect','taper');await p.selectOption('#coreSelect','alloy');await p.locator('.workshop-fold summary').tap();
 await tap('#duelOpeningChoices button[data-route="bank"]');await wait(()=>{const m=window.SPINBREAK_3D_BRIDGE.getMeta(),l=m.room?.players[0]?.launch;return m.room?.bots===1&&m.room.chaos===false&&l?.power===100&&l.angle===-35&&l.lane===0});
 const lobby=await read(),host=lobby.ownId,room=lobby.room.code;let rival=null;
 for(let i=0;i<2;i++){
  if(i===0)await tap('#btnStart');
  await wait(n=>{const m=window.SPINBREAK_3D_BRIDGE.getMeta();return m.room?.status==='playing'&&m.room.round===n&&m.latest?.fighters?.length===2},i+1,35000);
  if(await p.locator('#continuePortrait').isVisible())await tap('#continuePortrait');
  const start=await read(),round=start.room.round,player=start.latest.fighters.find(f=>f.id===host),q=start.latest.fighters.find(f=>f.id==='bot0'),r={top:q.top,build:q.build,launch:q.launch};
  if(rival)assert.deepEqual(r,rival);else rival=r;assert.equal(q.top,'unicorn');assert.equal(start.room.code,room);assert.equal(start.combatText,false);assert.deepEqual(player.launch,{power:100,angle:i===0?-35:0,lane:0});
  const row={round,room,launch:player.launch,build:player.build,rival:r,input:null};report.rounds.push(row);
  // One ordinary touch at the same predetermined time in each route;
  // no best-frame search and no retry when the button is unavailable.
  await wait(({n,t})=>{const m=window.SPINBREAK_3D_BRIDGE.getMeta();return m.room?.round===n&&(m.room.status==='results'||m.latest?.time>=t)}, {n:round,t:i===0?1.2:2.5},35000);
  const before=await read(),n=sent.length,guard=await p.evaluate(()=>{const el=document.getElementById('touchGuard'),r=el.getBoundingClientRect(),s=getComputedStyle(el),stage=document.getElementById('stageFrame').getBoundingClientRect(),ctrl=document.getElementById('touchController').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2,w:r.width,h:r.height,visible:s.visibility!=='hidden'&&s.display!=='none'&&r.width>0&&r.height>0&&!!el.getClientRects().length,disabled:el.disabled,hit:el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),stage:{w:stage.width,h:stage.height},overlap:Math.max(0,Math.min(stage.bottom,ctrl.bottom)-Math.max(stage.top,ctrl.top))*Math.max(0,Math.min(stage.right,ctrl.right)-Math.max(stage.left,ctrl.left))}});
  row.input={at:before.latest?.time,status:before.room?.status,guard,available:before.latest?.fighters?.find(f=>f.id===host)?.chargeAvailable};
  if(before.room?.status==='playing'&&guard.visible&&!guard.disabled&&guard.hit){await p.touchscreen.tap(guard.x,guard.y);row.input.tapped=true;}else row.input.tapped=false;
  await sleep(250);row.input.sent=sent.slice(n).filter(m=>m.t==='input');
  const deadline=Date.now()+105000;while(!results.some(e=>e.round===round)&&Date.now()<deadline)await sleep(150);
  const result=results.find(e=>e.round===round);assert.equal(result?.results?.length,2);assert.equal(result.practice,null);
  await wait(()=>{const m=window.SPINBREAK_3D_BRIDGE.getMeta();return m.room?.status==='results'&&!document.getElementById('centerOverlay').classList.contains('hidden')&&document.getElementById('centerOverlay').classList.contains('match-results')});
  const ev=events.filter(e=>e.round===round),frames=ticks.filter(t=>t.round===round),own=frames.map(t=>({t:t.time,...t.fighters.find(f=>f.id===host)})),bank=ev.find(e=>e.surface==='pillar'&&e.id===host),firstHit=ev.find(e=>e.kind==='hit'&&[e.id,e.otherId].includes(host)),charge=ev.find(e=>e.kind==='charge'&&e.id===host),witness=e=>e?draws.find(d=>d.round===round&&d.event.seq===e.seq)||null:null;
  row.input.charge=charge||null;row.input.acks=acks.filter(e=>e.round===round);row.firstBank=bank||null;row.bankDraw=witness(bank);row.firstHit=firstHit||null;row.hitDraw=witness(firstHit);row.firstWall=ev.find(e=>e.kind==='wall'&&e.surface!=='pillar'&&e.id===host)||null;row.opening=own.filter(t=>t.t<=Math.min(3,charge?.at??3)).filter((_,j)=>j%5===0).map(({t,x,y,vx,vy})=>({t,x,y,vx,vy}));row.resultCount=result.results.length;row.contacts=ev.filter(e=>e.kind==='hit'||e.surface==='pillar').map(e=>({seq:e.seq,kind:e.kind,surface:e.surface,at:e.at,chargedIds:e.chargedIds,draw:witness(e)}));
  if(i===0){const n=sent.length;await tap('#duelAlternate');await wait(()=>{const m=window.SPINBREAK_3D_BRIDGE.getMeta();return m.room?.status==='playing'&&m.room.round===2&&m.latest?.fighters?.length===2},undefined,35000);row.rematch=sent.slice(n).filter(x=>x.t==='again'||['leave','create','start','set'].includes(x.t));assert.equal(row.rematch.length,1);assert.equal(row.rematch[0].route,'gap');assert.equal(row.rematch[0].immediate,true);assert.equal((await read()).room.code,room);}
  console.log('RC162_MOBILE '+JSON.stringify({...row,contacts:row.contacts.slice(0,12)}));await fs.writeFile(path.join(out,'results.json'),JSON.stringify(report,null,2));
 }
 assert.equal(report.errors.length,0);assert(report.rounds.every(r=>r.input.guard.overlap===0&&r.input.tapped&&r.input.charge&&r.input.sent.some(e=>e.charge===true||e.charge)));
}catch(e){report.errors.push(String(e.stack||e));}
finally{await fs.writeFile(path.join(out,'results.json'),JSON.stringify(report,null,2));await ctx?.close();await browser?.close();server.kill();}
if(report.errors.length){console.error('RC162_ERRORS',JSON.stringify(report.errors));process.exitCode=1;}
