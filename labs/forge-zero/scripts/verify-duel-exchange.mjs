import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
const out=path.resolve('captures-nextgen/duel-exchange'),url='http://127.0.0.1:31870',sleep=ms=>new Promise(r=>setTimeout(r,ms));await fs.mkdir(out,{recursive:true});
const source=await fs.readFile('server.js','utf8'),anchor=' if(rivalDuel(r)){if(r.duelRival)';assert.equal(source.split(anchor).length,2);const qaServer='.rc170-qa-server.cjs';await fs.writeFile(qaServer,source.replace(anchor," if(rivalDuel(r)&&!r.duelRival)members[1].top='unicorn';\n"+anchor));
const server=spawn(process.execPath,[qaServer],{env:{...process.env,PORT:'31870',HOST:'127.0.0.1'},stdio:'inherit'});let browser,ctx;const report={rounds:[],errors:[]};
try{
 let healthy=false;for(let i=0;i<150;i++){try{if((await(await fetch(url+'/health')).json()).version==='11.0-rc1.72'){healthy=true;break;}}catch{}await sleep(150);}assert(healthy);
 browser=await chromium.launch({headless:true,args:['--disable-webgl']});ctx=await browser.newContext({viewport:{width:1280,height:800},recordVideo:{dir:out,size:{width:1280,height:800}}});
 await ctx.addInitScript(()=>{localStorage.setItem('spinbreak-graphics-quality','low');window.__exchangePaint=[];window.__exchangeAudio=[];const attach=()=>{const audio=window.SPINBREAK_FORGE_AUDIO;if(audio&&!audio.__qa){const play=audio.play.bind(audio);audio.play=(kind,d)=>{const ok=play(kind,d);window.__exchangeAudio.push({kind,seq:d?.seq,round:d?.round,ok});return ok;};audio.__qa=true;}const d=window.SPINBREAK_CUES?.diagnostic?.(),round=window.SPINBREAK_3D_BRIDGE?.getMeta()?.room?.round;for(const e of d?.renderedEvents||[]){if(!window.__exchangePaint.some(x=>x.round===round&&x.seq===e.seq&&x.outcome===e.outcome))window.__exchangePaint.push({round,...e});}requestAnimationFrame(attach);};requestAnimationFrame(attach);});
 const p=await ctx.newPage(),events=[],results=[],sent=[],ticks=[];
 p.on('pageerror',e=>{if(!/WebGL|Error creating WebGL context/i.test(e.message))report.errors.push(String(e));});
 p.on('websocket',ws=>{ws.on('framesent',f=>{try{sent.push(JSON.parse(String(f.payload)));}catch{}});ws.on('framereceived',f=>{try{const m=JSON.parse(String(f.payload));if(m.t==='event')events.push(m);if(m.t==='result')results.push(m);if(m.t==='tick')ticks.push(m);}catch{}});});
 const read=()=>p.evaluate(()=>window.SPINBREAK_3D_BRIDGE.getMeta()),wait=(f,a,t=35000)=>p.waitForFunction(f,a,{timeout:t,polling:25}),tap=id=>p.locator(id).click({timeout:10000});
 await p.goto(url);await wait(()=>window.SPINBREAK_BOOT?.state.catalog==='ready'&&!document.getElementById('btnCreate').disabled);
 await tap('#btnCreate');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.code);
 await p.selectOption('#botCount','1');await p.selectOption('#chaosSelect','off');await p.selectOption('#arenaSelect','colosseum');await p.selectOption('#cameraMode','arena');
 await p.locator('.settings-fold summary').click();await p.locator('#combatText').uncheck();await p.locator('.settings-fold summary').click();
 await p.locator('.workshop-fold summary').click();await p.selectOption('#bladeSelect','phoenix');await p.selectOption('#ratchetSelect','wide7');await p.selectOption('#bitSelect','taper');await p.selectOption('#coreSelect','alloy');await p.locator('.workshop-fold summary').click();
 await p.locator('#duelExchange').setChecked(true);await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.duelExchange===true);
 await tap('#duelOpeningChoices button[data-route="central"]');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.players[0]?.launch?.angle===35);
 const first=await read(),code=first.room.code,host=first.ownId,build=first.build;let rival=null;
 for(const mode of ['hold','counter','early']){
  const defend=mode==='counter',offset=sent.length;
  await tap('#btnStart');await wait(()=>{const s=window.SPINBREAK_3D_BRIDGE.getMeta();return s.room?.status==='playing'&&s.latest?.fighters?.length===2;});
  const s=await read(),round=s.room.round,q=s.latest.fighters.find(f=>f.id==='bot0'),load={top:q.top,build:q.build,launch:q.launch};assert.equal(s.room.code,code);assert.equal(s.ownId,host);assert.deepEqual(s.build,build);assert.equal(s.combatText,false);assert.equal(s.room.duelExchange,true);assert.equal(await p.locator('#duelExchangePanel').isVisible(),false);if(rival)assert.deepEqual(load,rival);else rival=load;
  if(mode==='early')await p.keyboard.press('k');
  // Trigger only from the rendered body pose, not an internal position or a
  // precomputed contact time. Record the ordinary viewport without speed changes.
  await wait(()=>window.SPINBREAK_SPIN_DIAGNOSTICS?.actors?.some(f=>f.id==='bot0'&&f.windupVisible?.progress>.25),undefined,18000);
  const seen=await p.evaluate(()=>{const d=window.SPINBREAK_SPIN_DIAGNOSTICS;return {time:d.time,actor:d.actors.find(f=>f.id==='bot0').windupVisible};});
  const wind=events.find(e=>e.round===round&&e.kind==='duel_windup');assert(wind);assert.equal(wind.targetId,host);
  await p.screenshot({path:path.join(out,mode+'-windup.png')});
  if(defend){await wait(()=>{const d=window.SPINBREAK_SPIN_DIAGNOSTICS,f=d?.actors?.find(f=>f.id==='bot0');return !!f?.windupVisible&&d.time-f.windupVisible.start>=.56;},undefined,3000);await p.keyboard.press('k');}
  // Screenshot the contact while its actual shared cue is drawn, not a
  // delayed state after the short effect expires. Video runs continuously.
  await wait(r=>window.__exchangePaint.some(e=>e.round===r&&e.kind==='hit'),round,6000);
  await p.screenshot({path:path.join(out,mode+'-contact.png')});
  await wait(until=>window.SPINBREAK_3D_BRIDGE.getMeta().latest?.time>=until,seen.actor.until+1.0,6000);
  const charge=events.find(e=>e.round===round&&e.kind==='charge'&&e.id==='bot0'&&e.at>=wind.at);
  const accepted=events.find(e=>e.round===round&&e.kind==='counter_ready'&&e.id===host),success=events.find(e=>e.round===round&&e.kind==='counter_success'&&e.id===host);
  const contact=charge&&events.find(e=>e.round===round&&e.kind==='hit'&&[e.id,e.otherId].includes(host)&&e.at>=charge.at&&e.at-charge.at<=.7501&&e.chargedIds?.includes('bot0'));
  const receipts=await p.evaluate(r=>({paint:window.__exchangePaint.filter(e=>e.round===r),audio:window.__exchangeAudio.filter(e=>e.round===r)}),round);
  const row={mode,round,code,host,rival,seen,wind,charge:charge||null,accepted:accepted||null,success:success||null,contact:contact||null,receipts,inputs:sent.slice(offset).filter(e=>e.t==='input')};report.rounds.push(row);console.log('RC171_EXCHANGE '+JSON.stringify(row));
  await p.screenshot({path:path.join(out,mode+'-after.png')});
  for(let i=0;i<1100&&!results.some(e=>e.round===round);i++)await sleep(100);
  const result=results.find(e=>e.round===round);assert.equal(result?.results?.length,2);row.result=result.results;
  await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='results'&&!document.getElementById('btnAgain').disabled);
  await p.screenshot({path:path.join(out,mode+'-result.png')});
  await tap('#btnAgain');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='lobby'&&!document.getElementById('btnStart').disabled);assert.equal((await read()).room.code,code);
 }
 assert.equal(report.errors.length,0);assert.equal(report.rounds.length,3);assert.equal(report.rounds[1].round,report.rounds[0].round+1);assert.equal(report.rounds[2].round,report.rounds[1].round+1);assert.equal(sent.filter(e=>e.t==='create').length,1);
 const [hold,guard,early]=report.rounds;for(const row of report.rounds){assert(row.charge,'no intentional AI charge');assert.equal(row.charge.targetId,host);assert(row.contact,'AI charge missed player: no readable exchange');assert.equal(row.contact.chargedIds.length,1);}
 assert(!hold.accepted&&!hold.success&&!hold.contact.counterBy);assert(early.accepted&&!early.success&&!early.contact.counterBy,'early press must expire without true counter');assert(early.contact.at-early.accepted.at>.55);
 for(const row of report.rounds){const chip=row.receipts.paint.filter(e=>e.outcome==='exchange-counter'),sound=row.receipts.audio.filter(e=>e.kind==='counter_rebound');if(row.mode==='counter'){assert(chip.some(e=>e.seq===row.contact.seq&&e.sparks>0),'no contact chip draw receipt');assert.equal(sound.filter(e=>e.seq===row.contact.seq&&e.ok===true).length,1,'no exclusive rebound sound receipt');}else{assert.equal(chip.length,0,'false counter chips');assert.equal(sound.length,0,'false counter sound');}}
assert(guard.accepted&&guard.success,'accepted K is not enough: no real counter');assert.equal(guard.contact.counterBy,host);assert(guard.contact.contact.rebound>0,'no physical separation');
 const outward=row=>{const hit=row.contact,c=hit.contact,sign=hit.id===host?-1:1,h=hit.id===host?c.after:c.otherAfter,b=hit.id===host?c.otherAfter:c.after;return {human:sign*(h[0]*hit.dx+h[1]*hit.dz),bot:-sign*(b[0]*hit.dx+b[1]*hit.dz)};};
 const H=outward(hold),G=outward(guard);console.log('RC171_REBOUND '+JSON.stringify({hold:H,counter:G}));assert(G.human<H.human||G.bot>H.bot,'counter did not protect position or repel attacker');
 console.log('RC171_DONE '+JSON.stringify({code,rounds:report.rounds.map(r=>({mode:r.mode,round:r.round,windupAt:r.wind.at,visibleAt:r.seen.time,chargeAt:r.charge.at,contactAt:r.contact.at,counterReady:r.accepted?.at,counterSuccess:r.success?.at,results:r.result.length})),sameRival:true}));
}finally{await fs.writeFile(path.join(out,'results.json'),JSON.stringify(report,null,2));await ctx?.close();await browser?.close();server.kill();await fs.unlink(qaServer).catch(()=>{});}
