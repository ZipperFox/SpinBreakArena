import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import vm from 'node:vm';
const require=createRequire(import.meta.url),GATE=require('../../../short-forge-gate.cjs'),PHYSICS=require('../../../physics3d.js'),SHORT=require('../../../short-score.cjs'),{TOPS,PARTS,validBuild,validLaunch,ko,finish,publicRoom}=require('../../../server.js');
const out='captures-nextgen/rc1167',url='http://127.0.0.1:31996',sleep=ms=>new Promise(r=>setTimeout(r,ms));
await fs.mkdir(out,{recursive:true});
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31996',HOST:'127.0.0.1'},stdio:'inherit'});
let browser,ctx;const report={rule:'One normal round, same live event adjacent-frame original/new captures; no reroll or fabricated event.',rounds:[]};
try{
 let healthy=false;for(let i=0;i<120;i++){try{healthy=(await(await fetch(url+'/health')).json()).version==='11.0-rc1.138';if(healthy)break;}catch{}await sleep(100);}assert(healthy);
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 ctx=await browser.newContext({viewport:{width:1348,height:936},recordVideo:{dir:out,size:{width:1348,height:936}}});
 const p=await ctx.newPage(),wire=[],errors=[];p.on('pageerror',e=>errors.push(e.message));
 p.on('websocket',ws=>ws.on('framereceived',f=>{try{wire.push(JSON.parse(String(f.payload)));}catch{}}));
 const wait=(f,a,t=30000)=>p.waitForFunction(f,a,{timeout:t,polling:50}),tap=id=>p.locator(id).click({timeout:20000}),read=()=>p.evaluate(()=>window.SPINBREAK_3D_BRIDGE.getMeta());
 await p.goto(url);await wait(()=>window.SPINBREAK_BOOT?.state.catalog==='ready'&&!document.getElementById('btnCreate').disabled);
 await wait(()=>window.SPIN3D_READY===true&&window.SPINBREAK_CADENCE_CONTROL?.config?.quality!==undefined,null,90000);
 await tap('#overlayPlay');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.code);
 await p.selectOption('#botCount','1');await p.selectOption('#chaosSelect','off');await p.selectOption('#arenaSelect','colosseum');await p.selectOption('#cameraMode','arena');
 await p.locator('.settings-fold summary').click();await p.locator('#graphicsQuality').selectOption({label:'流暢'});await p.locator('#combatText').uncheck();await p.locator('.settings-fold summary').click();
 await p.locator('.workshop-fold summary').click();await p.selectOption('#bladeSelect','phoenix');await p.selectOption('#ratchetSelect','wide7');await p.selectOption('#bitSelect','taper');await p.selectOption('#coreSelect','alloy');await p.locator('.workshop-fold summary').click();
 await p.locator('#duelExchange').setChecked(false);await p.locator('#launchObserve').setChecked(false);await p.locator('#shortScoreMode').check();await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.shortMode);
 assert.equal(await p.locator('#shortOpponent').inputValue(),'pursuit');assert(!await p.locator('#centerTrial').isVisible());
 assert(!await p.locator('#forgeGateTrial').isChecked());
 assert(!await p.locator('#readableTrial').isChecked());assert(!await p.locator('#survivalTrial').isChecked());
 const initial=await read(),code=initial.room.code,own=initial.ownId;
 // Capture the actual stage and existing cue canvas in adjacent rendered
 // frames, selected by the first natural event of each kind. No event injection.
 await p.evaluate(()=>{const check=document.getElementById('readableTrial'),out=window.__readAB={pairs:{},perf:{original:[],new:[]},frames:0};
  const mode=b=>{if(check.checked!==b){check.checked=b;check.dispatchEvent(new Event('change'));}};
  const image=()=>{const a=document.getElementById('stage'),b=document.getElementById('combatCues'),c=document.createElement('canvas');c.width=a.width;c.height=a.height;const g=c.getContext('2d');g.drawImage(a,0,0);g.drawImage(b,0,0,c.width,c.height);return c.toDataURL('image/png');};
  let last=null,hold=null,baseline=0;
  function sample(now){const d=window.SPINBREAK_SPIN_DIAGNOSTICS,m=window.SPINBREAK_3D_BRIDGE.getMeta(),q=window.SPINBREAK_CUES?.diagnostic?.(),active=m.room?.status==='playing',kind=d?.readableTrial?'new':'original';
   if(active&&last&&last.kind===kind&&now-last.wall<250)out.perf[kind].push(now-last.wall);
   last={kind,wall:now};
   if(d?.renderer==='2d'&&m.room?.round===d.round&&d.time!=null&&(active||m.room.status==='results')){
    const capture=(key,seq)=>{const z=out.pairs[key]??={seq};if(z.seq!==seq||z[kind])return false;z[kind]={time:d.time,wall:now,mode:kind,marks:q?.renderedEvents||[],gate:d.gateScore||null,actors:d.actors,image:image()};return true;};
    if(hold){const z=out.pairs[hold.key];if((hold.key==='arena'||hold.key==='gate'&&d.gateScore?.seq===hold.seq||q?.renderedEvents?.some(e=>e.seq===hold.seq))&&capture(hold.key,hold.seq)){hold=null;mode(true);}else if(now-hold.wall>220){hold=null;mode(true);}}
    else if(active&&d.time>=.3&&!out.pairs.arena){capture('arena','arena');hold={key:'arena',seq:'arena',wall:now};mode(!d.readableTrial);}
    else if(!hold){const mark=q?.renderedEvents?.find(e=>e.kind==='hit'&&!out.pairs[e.tier==='heavy'||e.ownHeavy?'heavy':'light']);const gate=d.gateScore&&!out.pairs.gate;
     if(gate){capture('gate',d.gateScore.seq);hold={key:'gate',seq:d.gateScore.seq,wall:now};mode(!d.readableTrial);}
     else if(mark){const key=mark.tier==='heavy'||mark.ownHeavy?'heavy':'light';capture(key,mark.seq);hold={key,seq:mark.seq,wall:now};mode(!d.readableTrial);}
     else if(active&&d.time<1.9)mode(false);else mode(true);
    }out.frames++;
   }requestAnimationFrame(sample);
  }requestAnimationFrame(sample);
 });
 await tap('#dynamicOverlayBtn');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='playing');const round=(await read()).room.round;
 await wait(r=>window.SPINBREAK_3D_BRIDGE.getMeta().latest?.round===r,round);
 // Ordinary coarse control once; do not seek a specific collision or reroll.
 await p.keyboard.down('ArrowRight');await sleep(550);await p.keyboard.up('ArrowRight');
 await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='results',null,30000);await wait(()=>!document.getElementById('centerOverlay').classList.contains('hidden')&&document.getElementById('centerOverlay').classList.contains('short-rematch'),null,12000);
 const end=await read(),ev=wire.filter(e=>e.t==='event'&&e.round===round),frames=wire.filter(e=>e.t==='tick'&&e.round===round),cap=await p.evaluate(()=>window.__readAB);
 const pairs={};for(const [key,pair] of Object.entries(cap.pairs)){pairs[key]={seq:pair.seq};for(const mode of ['original','new'])if(pair[mode]){const {image,...rest}=pair[mode];await fs.writeFile(out+'/'+key+'-'+mode+'.png',Buffer.from(image.split(',')[1],'base64'));pairs[key][mode]=rest;}if(pair.original&&pair.new)pairs[key].deltaMs=Math.abs(pair.original.time-pair.new.time)*1000;}
 const perf=Object.fromEntries(Object.entries(cap.perf).map(([key,x])=>{const a=x.slice().sort((a,b)=>a-b),pct=p=>a[Math.min(a.length-1,Math.floor(a.length*p))]??null;return [key,{frames:a.length,medianMs:pct(.5),p95Ms:pct(.95)}];}));
 await p.evaluate(()=>{const e=document.getElementById('readableTrial');e.checked=true;e.dispatchEvent(new Event('change'));});await sleep(100);
 const view=await p.evaluate(()=>{const a=document.getElementById('dynamicOverlayBtn'),b=document.getElementById('shortSwapBtn'),r=a.getBoundingClientRect();return {primary:a.textContent,visible:!!r.width&&!!r.height&&!a.disabled,swapVisible:!!b?.getBoundingClientRect().height,rect:{top:r.top,bottom:r.bottom,left:r.left,right:r.right},viewport:[innerWidth,innerHeight]};});assert(view.visible);
 await p.screenshot({path:out+'/result-new.png'});await p.evaluate(()=>{const e=document.getElementById('readableTrial');e.checked=false;e.dispatchEvent(new Event('change'));});await sleep(100);await p.screenshot({path:out+'/result-original.png'});
 const heavy=ev.filter(e=>e.kind==='hit'&&e.impactTier==='heavy'),gate=ev.filter(e=>e.kind==='ko'&&e.gateConfirmed===true),summary={code,round,roster:frames[0]?.fighters.map(f=>({id:f.id,top:f.top,build:f.build})),outcome:end.room.shortScore.outcome,points:end.room.shortScore.points,hits:ev.filter(e=>e.kind==='hit').map(e=>({seq:e.seq,at:e.at,tier:e.impactTier,id:e.id,otherId:e.otherId,contact:e.contact})),heavy:heavy.map(e=>e.seq),gate:gate.map(e=>({seq:e.seq,id:e.id,at:e.at,x:e.x,y:e.y})),pairs,perf,view};
 report.rounds.push({...summary,events:ev,frames});report.errors=errors;console.log('RC1167_RESULT '+JSON.stringify(summary));assert.deepEqual(errors.filter(e=>!/WebGL|Error creating WebGL context/i.test(e)),[]);console.log('RC1167_CAPTURE only observed event pairs; unobserved heavy/gate are not passes');
}finally{await fs.writeFile(out+'/results.json',JSON.stringify(report,null,2));await ctx?.close();await browser?.close();server.kill();}
