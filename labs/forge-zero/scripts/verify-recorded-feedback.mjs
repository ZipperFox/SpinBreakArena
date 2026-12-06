import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';
import {spawn,execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
const fixture=JSON.parse(await fs.readFile('labs/forge-zero/fixtures/rc161-recorded.json','utf8'));
const mode=process.env.QA_MODE||'desktop2d',mobile=mode==='phone2d',out=path.resolve('captures-nextgen/rematch-ui',mode),url='http://127.0.0.1:31863';
await fs.mkdir(out,{recursive:true});
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31863',HOST:'127.0.0.1'},stdio:'inherit'});
const baseline=execFileSync('git',['show','ba1e322d5bde22f96e5b3473c85f2c0f6cb04595:public/combat-readability.js'],{encoding:'utf8'});
const client=await fs.readFile('public/client.js','utf8');
// QA-only injection into the production 2D renderer. Reconstructed spin phase
// (not archived), exact recorded positions and contact sequence; no new match.
const injection=`
window.__rc161Replay=(sample)=>{
 room={...room,code:sample.code,round:1,status:'playing',arena:'vortex',chaos:false,practice:null,bots:1};
 ownId='P1';targetId=null;combatText=false;trails={};vis={};particles=[];shockwaves=[];shake=0;flash=0;
 const cue=window.SPINBREAK_CUES,events=[],recoils=[],seen=new Set(),origDraw=cue.draw.bind(cue);
 cue.clear();cue.draw=(state,...args)=>{origDraw(state,...args);const d=cue.diagnostic();for(const e of d?.renderedEvents||[]){if(!seen.has(e.seq)){seen.add(e.seq);events.push({time:state.latest.time,...e});}}if(d?.rebound&&!recoils.some(x=>x.seq===d.rebound.seq))recoils.push(d.rebound);};
 const geometry={pillars:[{x:-112,y:-94,r:16.8},{x:112,y:94,r:16.8},{x:-112,y:94,r:15.2},{x:112,y:-94,r:15.2}],lanes:true,exitAngles:[Math.PI/2,-Math.PI/2]};
 const builds=[{ratchet:'wide7',bit:'taper',core:'alloy',paint:null},{ratchet:'heavy5',bit:'rush'}],poses=sample.poses,phases=[0,0];let previous=0,i=0,j=0,start=null,done=false;
 function apply(t){while(i+1<poses.length-1&&poses[i+1][0]<t)i++;const a=poses[i],b=poses[Math.min(i+1,poses.length-1)],u=Math.max(0,Math.min(1,(t-a[0])/Math.max(.00001,b[0]-a[0]))),lerp=n=>a[n]+(b[n]-a[n])*u;
  const fighters=[0,1].map(k=>{const o=1+k*3,rpm=lerp(o+2);phases[k]+=rpm/60*Math.PI*2*(t-previous);return {id:k?'bot0':'P1',name:k?'烈焰機神':'挑戰者',top:k?sample.rival:'phoenix',build:builds[k],x:lerp(o),y:lerp(o+1),rpm,spinPhase:phases[k],q:[0,0,0,1],posture:'upright',alive:true,rail:false,contactRadius:k?sample.radius:23.6,spin:100,wobble:0,chargeCd:0,counterCd:0,cool:0,chargeAvailable:true};});
  previous=t;latest={time:t,radius:230,geometry,arena:'vortex',chaos:false,hazards:[],fighters};
 }
 apply(0);presentationState=()=>latest;showSyncedEvents=()=>{};renderLobby();hideOverlay();els.stageFrame.scrollIntoView({block:'center'});
 const oldFrame=frame;window.__rc161Done=null;
 frame=(now)=>{if(start===null)start=now;const t=Math.min(2.2,Math.max(0,(now-start-250)/1000));if(!done){apply(t);while(j<sample.events.length&&sample.events[j].at<=t){window.dispatchEvent(new CustomEvent('spinbreak-impact',{detail:{...sample.events[j++],round:1}}));}}oldFrame(now);
  if(t>=2.2&&!done){done=true;window.__rc161Done={events,recoils,source:sample.code,stage:{w:els.stage.clientWidth,h:els.stage.clientHeight},camera:document.getElementById('cameraMode').value,elapsed:now-start-250};}
 };
};
`;
const patched=client.replace(/\}\)\(\);\s*$/,injection+'\n})();');assert.notEqual(patched,client);
let browser;const report={mode,source:fixture.source,runs:[],errors:[]};
try{
 for(let i=0;i<100;i++){try{if((await fetch(url+'/health')).ok)break;}catch{}await new Promise(r=>setTimeout(r,150));}
 browser=await chromium.launch({headless:true,args:['--disable-webgl']});
 for(const variant of ['A','B'])for(const sample of fixture.cases){
  const ctx=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1280,height:800},deviceScaleFactor:1,isMobile:mobile,hasTouch:mobile,recordVideo:{dir:out}});
  await ctx.addInitScript(()=>localStorage.setItem('spinbreak-graphics-quality','low'));
  const page=await ctx.newPage();page.on('pageerror',e=>{if(!/WebGL|Error creating WebGL context/i.test(e.message))report.errors.push(String(e.stack||e));});
  await page.route('**/client.js?*',r=>r.fulfill({contentType:'application/javascript',body:patched}));
  if(variant==='A')await page.route('**/combat-readability.js?*',r=>r.fulfill({contentType:'application/javascript',body:baseline}));
  await page.goto(url,{waitUntil:'domcontentloaded'});await page.waitForFunction(()=>window.SPINBREAK_BOOT?.state.catalog==='ready'&&['ready','failed'].includes(window.SPINBREAK_BOOT?.state.renderer));
  assert.equal(await page.evaluate(()=>!!window.SPIN3D_READY),false);
  await page.locator('#btnCreate').click();await page.waitForFunction(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.code);
  await page.selectOption('#arenaSelect','vortex');await page.waitForFunction(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.arena==='vortex');
  await page.selectOption('#cameraMode','arena');
  await page.evaluate(d=>window.__rc161Replay(d),sample);await page.waitForFunction(()=>!!window.__rc161Done,undefined,{timeout:15000});
  const data=await page.evaluate(()=>window.__rc161Done);
  await page.screenshot({path:path.join(out,variant+'-'+sample.name+'-end.png')});
  const video=page.video();await ctx.close();await video.saveAs(path.join(out,variant+'-'+sample.name+'.webm'));await video.delete();
  report.runs.push({variant,case:sample.name,artifact:sample.artifact,...data});console.log('RC161_REPLAY '+JSON.stringify({variant,case:sample.name,...data}));
  assert.equal(data.camera,'arena');assert(data.events.some(e=>e.outcome==='pillar-scrape'));
  if(sample.name==='miss'){assert(data.events.some(e=>e.seq==='844cf5'&&e.outcome==='own-motion'&&e.sparks===0));assert(!data.events.some(e=>e.kind==='hit'));}
  else {assert(data.events.some(e=>e.seq==='dab310'&&e.ownHeavy&&e.chargeSeq==='cc3bca'));assert(data.recoils.some(e=>e.seq==='dab310'&&e.id==='bot0'&&e.ownStrike));}
 }
 assert.equal(report.errors.length,0);
}catch(e){report.errors.push(String(e.stack||e));}
finally{await browser?.close();server.kill();await fs.writeFile(path.join(out,'replay-results.json'),JSON.stringify(report,null,2));}
if(report.errors.length){console.error('RC161_ERRORS',JSON.stringify(report.errors));process.exitCode=1;}
