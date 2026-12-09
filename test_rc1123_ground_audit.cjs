'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),{spawn}=require('node:child_process');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const out='captures-nextgen/rc1123',path='physics3d.js',original=fs.readFileSync(path,'utf8');
fs.mkdirSync(out,{recursive:true});
let source=original;
function replace(a,b){assert.equal(source.split(a).length,2);source=source.replace(a,b);}
// Diagnostic-only local checkout: no force, control or collision changes.
replace('supportColliders:contacts.slice(0,-1),','auditTip:tip,supportColliders:contacts.slice(0,-1),');
replace('spinStop(r,p);if(smashScope(r,p))RECOVERY.observe(r,p);',[
 'spinStop(r,p);',
 'if(r.shortScore&&!p.bot){',
 ' const contacts=c=>{const ds=[];r.physics.world.contactPair(c,r.physics.floor,m=>{for(let i=0;i<m.numSolverContacts();i++)ds.push(m.solverContactDist(i));});return ds;};',
 ' const tip=contacts(p.auditTip),side=p.supportColliders.flatMap((c,i)=>contacts(c).map(d=>({i,d})));',
 ' const a=RECOVERY.pose(p),q=p.body.translation(),v=p.body.linvel();',
 ' const t={age:r.age,step:(p.auditStep=(p.auditStep||0)+1),pos:q,vel:v,axis:a.n,rate:a.rate,spin:a.spin,posture:p.posture,fallen:p.fallen,alive:p.alive,tip,side,block:smashBlock(r,p),stance:stanceBlock(r,p),lastHitAt:p.lastHitAt,reboundUntil:p.lightReboundUntil??null,hitSpeed:p.lastHitSpeed};',
 ' console.log("RC1123_STEP "+JSON.stringify(t));',
 '}',
 'if(smashScope(r,p))RECOVERY.observe(r,p);'
].join('\n'));
fs.writeFileSync(path,source);
fs.writeFileSync('rc1123-seed.cjs',"let n=122;Math.random=()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296);");
const port=31993,url='http://127.0.0.1:'+port,server=spawn(process.execPath,['--require','./rc1123-seed.cjs','server.js'],{env:{...process.env,PORT:String(port),HOST:'127.0.0.1'},stdio:['ignore','pipe','inherit']});
let raw='',ws;server.stdout.on('data',d=>raw+=d);
const wire=[],sent=[];
const tipContact=t=>t.tip.some(d=>d<=.012),sideContact=t=>t.side.some(c=>c.d<=.012);
const tilt=t=>Math.acos(Math.max(-1,Math.min(1,t.axis.y)))*180/Math.PI;
const dt=1/90,at=t=>+(t.step*dt).toFixed(4);
function runs(rows,predicate){const a=[];let group=null;for(const t of rows){if(predicate(t)){if(!group)group={from:at(t),to:at(t),count:0,minTilt:180,maxTilt:0,first:t,last:t};group.to=at(t);group.count++;group.minTilt=Math.min(group.minTilt,tilt(t));group.maxTilt=Math.max(group.maxTilt,tilt(t));group.last=t;}else if(group){a.push({...group,duration:+(group.count*dt).toFixed(4)});group=null;}}if(group)a.push({...group,duration:+(group.count*dt).toFixed(4)});return a;}
function compact(t){return t?{t:at(t),age:t.age,h:+(t.pos.y*40).toFixed(2),tilt:+tilt(t).toFixed(2),rate:+t.rate.toFixed(2),posture:t.posture,tip:tipContact(t),side:sideContact(t),block:t.block,stance:t.stance,lastHitAt:t.lastHitAt}:null;}
(async()=>{try{
 let ok=false;for(let i=0;i<100;i++){try{ok=(await(await fetch(url+'/health')).json()).version==='11.0-rc1.122';if(ok)break;}catch{}await sleep(100);}assert(ok);
 ws=new WebSocket(url.replace('http','ws')+'/ws');ws.addEventListener('message',e=>wire.push(JSON.parse(e.data)));
 async function wait(f,ms=30000){for(let i=0;i<ms/15;i++){const x=f();if(x)return x;await sleep(15);}throw Error('protocol timeout');}
 const send=m=>{sent.push(m);ws.send(JSON.stringify(m));},room=()=>wire.filter(m=>m.room).at(-1)?.room;
 await wait(()=>wire.find(m=>m.t==='hello'));
 send({t:'create',name:'EntryAudit',top:'phoenix',build:{ratchet:'wide7',bit:'taper',core:'alloy',paint:null},launch:{power:85,angle:0,lane:0}});await wait(()=>room()?.status==='lobby');
 send({t:'bots',count:1});send({t:'chaos',enabled:false});send({t:'arena',id:'colosseum'});send({t:'duel_exchange',enabled:false});send({t:'launch_observe',enabled:false});send({t:'short_score',enabled:true});await wait(()=>room()?.shortMode&&room()?.chaos===false);
 send({t:'start'});await wait(()=>room()?.status==='playing');
 const initial=await wait(()=>wire.find(m=>m.t==='tick'&&m.round===1));
 await wait(()=>wire.find(m=>m.t==='result')||wire.find(m=>m.t==='tick'&&m.time>=19.99));await sleep(100);
 const rows=raw.split('\n').filter(l=>l.startsWith('RC1123_STEP ')).map(l=>JSON.parse(l.slice(12))),hit=wire.find(e=>e.kind==='hit'&&e.t==='event'&&(e.id==='P1'||e.otherId==='P1'));
 assert(hit&&rows.length>0);const post=rows.filter(t=>t.age>=hit.at-.0001),air=post.find(t=>!tipContact(t)&&!sideContact(t)),afterAir=post.filter(t=>!air||t.step>air.step);
 const eligible=t=>t.alive&&t.stance===null&&tipContact(t)&&!sideContact(t);
 const stable=t=>t.alive&&tipContact(t)&&!sideContact(t)&&t.axis.y>=Math.cos(12*Math.PI/180)&&t.rate<=7&&t.block===null;
 const intervals=runs(afterAir,eligible),ground=runs(afterAir,t=>tipContact(t)&&!sideContact(t)),stables=runs(afterAir,stable);
 const nextHit=wire.filter(e=>e.kind==='hit'&&e.t==='event'&&(e.id==='P1'||e.otherId==='P1')).find(e=>e.at>hit.at);
 const firstExchange=afterAir.filter(t=>!nextHit||t.age<nextHit.at-.0001);
 const firstWindows=runs(firstExchange,eligible);
 const landmarks={air:compact(air),firstTip:compact(afterAir.find(t=>tipContact(t))),firstSide:compact(afterAir.find(t=>sideContact(t))),firstTumbling:compact(afterAir.find(t=>t.posture==='tumbling')),firstLeaning:compact(afterAir.find(t=>t.posture==='leaning')),firstSupportedLeaning:compact(afterAir.find(t=>t.posture==='leaning'&&tipContact(t)&&!sideContact(t))),firstNaturalStable:compact(afterAir.find(stable))};
 const intervalBrief=x=>({from:x.from,to:x.to,duration:x.duration,minTilt:+x.minTilt.toFixed(2),maxTilt:+x.maxTilt.toFixed(2),start:compact(x.first),end:compact(x.last)});
 const summary={initial:initial.fighters.map(f=>({id:f.id,top:f.top,build:f.build,launch:f.launch,x:f.x,y:f.y,vx:f.vx,vy:f.vy})),hit:{at:hit.at,force:hit.force,id:hit.id,otherId:hit.otherId},nextHit:nextHit?.at??null,matchedPriorHit:Math.abs(hit.at-3.8667)<.001,landmarks,firstWindows:firstWindows.map(intervalBrief),allWindows:intervals.map(intervalBrief),firstGround:ground.slice(0,4).map(intervalBrief),firstStable:stables.slice(0,3).map(intervalBrief),maxFirstWindow:Math.max(0,...firstWindows.map(x=>x.duration)),maxAllWindow:Math.max(0,...intervals.map(x=>x.duration)),inputCount:sent.filter(m=>m.t==='input'||m.t==='light_control').length,ko:wire.filter(e=>e.kind==='ko').map(e=>({at:e.at,id:e.id,reason:e.reason,gateConfirmed:e.gateConfirmed}))};
 fs.writeFileSync(out+'/audit.json',JSON.stringify({summary,sent,wire,rows},null,2));console.log('RC1123_AUDIT '+JSON.stringify(summary));
 assert(summary.matchedPriorHit,'must match original normal room impact before drawing conclusions');assert.equal(summary.inputCount,0);console.log('RC1123_AUDIT_DONE');
 }finally{ws?.close();server.kill();fs.writeFileSync(path,original);fs.unlinkSync('rc1123-seed.cjs');}})().catch(e=>{console.error(e);process.exitCode=1;});
