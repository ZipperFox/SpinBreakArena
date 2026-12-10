import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import vm from 'node:vm';
const require=createRequire(import.meta.url),GATE=require('../../../short-forge-gate.cjs'),PHYSICS=require('../../../physics3d.js'),SHORT=require('../../../short-score.cjs'),{TOPS,PARTS,validBuild,validLaunch,ko,finish,publicRoom}=require('../../../server.js');
const out='captures-nextgen/rc1172',url='http://127.0.0.1:31996',sleep=ms=>new Promise(r=>setTimeout(r,ms));
await fs.mkdir(out,{recursive:true});
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31996',HOST:'127.0.0.1'},stdio:'inherit'});
let browser,ctx;const report={rule:'One ordinary four-way 2D fallback round, one normal Space, first strictly linked hit only, same-event adjacent-frame original/new.',rounds:[]};
try{
 let healthy=false;for(let i=0;i<120;i++){try{healthy=(await(await fetch(url+'/health')).json()).version==='11.0-rc1.138';if(healthy)break;}catch{}await sleep(100);}assert(healthy);
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--disable-webgl']});
 ctx=await browser.newContext({viewport:{width:1348,height:936},recordVideo:{dir:out,size:{width:1348,height:936}}});
 const p=await ctx.newPage(),wire=[],sent=[],errors=[];p.on('pageerror',e=>errors.push(e.message));
 p.on('websocket',ws=>{ws.on('framereceived',f=>{try{wire.push(JSON.parse(String(f.payload)));}catch{}});ws.on('framesent',f=>{try{sent.push(JSON.parse(String(f.payload)));}catch{}});});
 const wait=(f,a,t=30000)=>p.waitForFunction(f,a,{timeout:t,polling:50}),tap=id=>p.locator(id).click({timeout:20000}),read=()=>p.evaluate(()=>window.SPINBREAK_3D_BRIDGE.getMeta());
 await p.goto(url);await wait(()=>window.SPINBREAK_BOOT?.state.catalog==='ready'&&!document.getElementById('btnCreate').disabled);
 await wait(()=>!window.SPIN3D_READY&&window.SPINBREAK_BOOT?.state.renderer==='failed',null,90000);
 await tap('#overlayPlay');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.code);
 await p.selectOption('#botCount','3');await p.selectOption('#chaosSelect','off');await p.selectOption('#arenaSelect','colosseum');
 await p.locator('.settings-fold summary').click();await p.locator('#graphicsQuality').selectOption({label:'流暢'});await p.locator('#combatText').uncheck();await p.locator('.settings-fold summary').click();
 await p.locator('.workshop-fold summary').click();await p.selectOption('#bladeSelect','phoenix');await p.selectOption('#ratchetSelect','wide7');await p.selectOption('#bitSelect','taper');await p.selectOption('#coreSelect','alloy');await p.locator('.workshop-fold summary').click();
 const initial=await read(),code=initial.room.code,own=initial.ownId;
 assert.equal(initial.room.bots,3);assert(!initial.room.shortMode);assert.equal(initial.room.chaos,false);assert(!await p.locator('#quadTrial').isChecked());
 // Capture the exact existing contact on consecutive ordinary render frames.
 // No replay injection, time freeze, or manufactured hit.
 await p.evaluate(()=>{const check=document.getElementById('quadTrial'),out=window.__quadAB={pair:null,seen:[]};function sample(){const d=window.SPINBREAK_SPIN_DIAGNOSTICS,q=window.SPINBREAK_CUES?.diagnostic?.();if(d?.renderer==='2d'&&q?.renderedEvents?.length){const e=q.renderedEvents.find(e=>e.quadReceipt);if(e){const kind=d.quadTrial?'new':'original';out.seen.push({round:d.round,time:d.time,kind,mark:e});if(!out.pair)out.pair={seq:e.seq};if(out.pair.seq===e.seq&&!out.pair[kind]){const a=document.getElementById('stage'),b=document.getElementById('combatCues'),c=document.createElement('canvas');c.width=a.width;c.height=a.height;const g=c.getContext('2d');g.drawImage(a,0,0);g.drawImage(b,0,0,c.width,c.height);out.pair[kind]={round:d.round,time:d.time,wall:performance.now(),mark:e,image:c.toDataURL('image/png')};if(kind==='original'){check.checked=true;check.dispatchEvent(new Event('change'));}}}}requestAnimationFrame(sample);}requestAnimationFrame(sample);});
 await tap('#dynamicOverlayBtn');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='playing');const round=(await read()).room.round;
 await wait(r=>{const d=window.SPINBREAK_SPIN_DIAGNOSTICS;return d?.renderer==='2d'&&d.round===r&&d.actors?.length===4&&d.time>=.3;},round);
 await p.screenshot({path:out+'/opening.png'});
 let press=null;
 // Single ordinary Space at the first naturally available mid-distance
 // approach, no direction override, no target selection and no retry.
 for(let i=0;i<160;i++){const m=await read(),a=m.latest?.fighters?.find(f=>f.id===own),qs=m.latest?.fighters?.filter(f=>f.id!==own&&f.alive)||[];if(m.room.status!=='playing'||!a?.alive)break;const dist=Math.min(...qs.map(b=>Math.hypot(b.x-a.x,b.y-a.y)/40));if(m.latest.time>=.8&&dist>=1.4&&dist<=3.6&&a.chargeAvailable===true&&!a.rail&&!a.actionBlocked){press={time:m.latest.time,dist,targetId:m.targetId};await p.keyboard.press('Space');break;}await sleep(85);}
 await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='results',null,110000);
 await wait(()=>!document.getElementById('centerOverlay').classList.contains('hidden'),null,15000);
 const end=await read(),ev=wire.filter(e=>e.t==='event'&&e.round===round),frames=wire.filter(e=>e.t==='tick'&&e.round===round),requests=sent.filter(e=>e.t==='input'&&e.charge===true),acks=wire.filter(e=>e.t==='charge_ack'&&e.round===round),charges=ev.filter(e=>e.kind==='charge'&&e.id===own),hits=ev.filter(e=>e.kind==='hit'),ownHits=hits.filter(e=>[e.id,e.otherId].includes(own)),ack=acks.find(a=>a.accepted===true&&requests.some(q=>q.requestId===a.requestId)),matching=ack?charges.filter(c=>c.at===ack.at):[],c=matching.length===1?matching[0]:null,firstContact=c?ownHits.find(h=>h.at>=c.at&&h.at-c.at<=.7501):null;
 const link=firstContact&&firstContact.impactTier==='heavy'&&firstContact.chargedIds?.length===1&&firstContact.chargedIds[0]===own&&!firstContact.counterBy&&[firstContact.id,firstContact.otherId].includes(c.targetId)&&firstContact.contact?.approach>0&&firstContact.contact?.rebound>0?{requestId:ack.requestId,chargeSeq:c.seq,hitSeq:firstContact.seq}:null;
 const cap=await p.evaluate(()=>window.__quadAB),pair=cap.pair?{seq:cap.pair.seq}:null;
 if(pair)for(const mode of ['original','new'])if(cap.pair[mode]){const {image,...rest}=cap.pair[mode];pair[mode]=rest;await fs.writeFile(out+'/hit-'+mode+'.png',Buffer.from(image.split(',')[1],'base64'));}
 if(pair?.original&&pair?.new){pair.deltaMs=Math.abs(pair.original.time-pair.new.time)*1000;assert(link&&pair.seq===link.hitSeq&&pair.new.mark.quadReceipt.requestId===link.requestId&&pair.new.mark.shape==='quad-confirmed-metal-fracture');}
 const result={code,round,press,requests,acks,charges,firstContact,link,pair,ownHits:ownHits.map(h=>({seq:h.seq,at:h.at,tier:h.impactTier,chargedIds:h.chargedIds,otherId:h.otherId,id:h.id})),otherHits:hits.filter(h=>![h.id,h.otherId].includes(own)).length,reason:!ack?'no accepted Space':!c?'no unique same-time own charge':!firstContact?'accepted but no physical contact in charge window':!link?'actual contact but no strict heavy link':!pair?.original||!pair?.new?'linked event, missing matched paint or stricter directional receipt':'same-event original/new captured',results:end.room.results};
 report.rounds.push({...result,events:ev,frames,paint:cap.seen});report.errors=errors;console.log('RC1172_RESULT '+JSON.stringify(result));await p.screenshot({path:out+'/result.png'});assert.deepEqual(errors.filter(e=>!/WebGL|Error creating WebGL context/i.test(e)),[]);console.log(pair?.original&&pair?.new?'RC1172_CAPTURE same actual heavy event; human readability unverified':'RC1172_STOP no verified own-heavy A/B; no second round or synthetic contact');
}finally{await fs.writeFile(out+'/results.json',JSON.stringify(report,null,2));await ctx?.close();await browser?.close();server.kill();}
