'use strict';
// Reproducible contact fixture, not a gameplay layout or timing search.
// Actual rigid bodies begin within the arena, facing one another. No synthetic hit,
// no state setters after setup, no changed force/collider/score rules.
const assert=require('node:assert/strict'),fs=require('node:fs'),{TOPS,PARTS}=require('./server'),{init,makeEngine}=require('./physics3d'),SHORT=require('./short-score.cjs'),A=require('./short-arcade-opening.cjs');
// Test-only module instance: execute the unmodified production input handler
// and its real WebSocket ACK encoder without exposing any debug endpoint.
const Module=require('node:module'),path=require('node:path'),vm=require('node:vm'),filename=require.resolve('./server');
const mod=new Module(filename,module);mod.filename=filename;mod.paths=module.paths;
mod._compile(fs.readFileSync(filename,'utf8')+'\nmodule.exports.fixture={handle,processSmashPrep,install(e){engine=e;}};',filename);
const handler=mod.exports.fixture,{create}=require('./public/combat-readability.js');
const source=fs.readFileSync(path.join(__dirname,'public/client.js'),'utf8'),a=source.indexOf('function playEffect(kind,detail)'),z=source.indexOf("els.btnSound.addEventListener",a);
assert(a>=0&&z>a);
(async()=>{await init();const events=[],frames=[],attempts=[],packets=[],sounds=[],painted=[];let seq=0;
const layer=create(),room={code:'ABCDE',round:1,status:'playing',arena:'colosseum',shortMode:true,players:[{}],bots:1};
const state={room,ownId:'P1',targetId:'bot0',combatText:false,latest:null};
const audioContext={room,ownId:'P1',audioOn:true,window:{SPINBREAK_CUES:layer},soundEngine:{play(kind,d){sounds.push({kind,d});return true;}}};
const play=vm.runInNewContext(source.slice(a,z)+'\nplayEffect',audioContext);
const canvas=new Proxy({measureText:t=>({width:String(t).length*7})},{get(t,k){return k in t?t[k]:()=>{};}});
const refresh=()=>{state.latest={...e.snapshot(r),time:r.age};};
const paint=()=>{refresh();layer.paint(canvas,1000,800,p=>({x:500+p.x,y:400+p.y}),state,r.age*1000);painted.push(...(layer.diagnostic()?.renderedEvents||[]).map(x=>({...x,at:r.age})));};

 const members=[{id:'P1',name:'P1',top:'phoenix',build:{ratchet:'wide7',bit:'taper',core:'alloy',paint:null},launch:{angle:-30,power:100,lane:1}},{id:'bot0',name:'bot0',top:'golem',build:{ratchet:'heavy5',bit:'rush'},launch:{angle:-16,power:78,lane:-1},bot:true}];
 const e=makeEngine(TOPS,PARTS,{event:(r,kind,msg,id,amount,extra={})=>{const ev={kind,id,amount,...extra,at:+r.age.toFixed(4),seq:String(++seq)};events.push(ev);SHORT.observe(r.shortScore,ev,r.shortInput);if(kind!=='charge'){refresh();layer.event({...ev,round:1},state,r.age*1000);if(['hit','wall'].includes(kind))play(kind,ev);}},ko:(r,p,why)=>{p.alive=false;p.koReason=why;p.body.setEnabled(false);},finish:r=>{r.status='results';}});
 const r={code:'ABCDE',arena:'colosseum',status:'playing',age:0,shortMode:true,players:[members[0]],bots:1,chaos:false,round:1,frameSeq:0};handler.install(e);
 r.fighters=e.create(r,members.map(p=>({...p,build:{...p.build},launch:{...p.launch}})));r.shortScore=SHORT.create(members.map(p=>p.id));
 const [p,b]=r.fighters;A.stop(r,b,'fixture-start');
 for(const [f,x,vx] of [[p,-.56,2.5],[b,.56,-2.5]]){const pos=f.body.translation();f.body.setTranslation({x,y:pos.y,z:0},true);f.body.setLinvel({x:vx,y:0,z:0},true);}
 b.aiTimer=999;
 const snap=()=>{const f=e.snapshot(r).fighters.find(f=>f.id===p.id);return {at:+r.age.toFixed(4),available:f.chargeAvailable,reason:f.chargeBlock,cd:p.chargeCd,energy:p.spinEnergy,chargeCount:p.chargeCount,lightReboundUntil:p.lightReboundUntil,lastHitAt:p.lastHitAt,lastHitSpeed:p.lastHitSpeed,position:[f.x,f.y],velocity:[f.vx,f.vy],alive:f.alive};};
 const initial=snap();refresh();
const ws={id:p.id,room:r,closed:false,sock:{writableLength:0,write(buf){const n=buf[1]&127,off=n<126?2:n===126?4:10;const m=JSON.parse(buf.subarray(off).toString());packets.push(m);if(m.t==='charge_ack')layer.action({...m,status:m.prepared?'prepared':m.cancelled?'cancelled':m.accepted?'accepted':'rejected'},state,r.age*1000);}}};
// Capture a real ready state, then release that exact pending request only
// after the known real collision, inside the same simulation step.
r.players[0].connected=true;r.players[0].ws=ws;
const input=(id,aim)=>{layer.action({code:r.code,round:r.round,requestId:id,status:'pending'},state,r.age*1000);handler.handle(ws,{t:'input',charge:true,requestId:id,targetId:null,chargeAim:aim,prepareRebound:true});return packets.find(m=>m.t==='charge_ack'&&m.requestId===id);};
let hit,early,prepared,duplicate,before,after,final,atRelease,quiet=true;
for(let i=0;i<125&&r.status==='playing';i++){
 e.tick(r,1/30);r.frameSeq++;refresh();hit??=events.find(x=>x.kind==='hit'&&[x.id,x.otherId].includes(p.id));
 if(hit&&!early&&e.smashBlock(r,p)==='rebound'){early=input('too-early',0);assert(!early.accepted&&!early.prepared);}
 if(!prepared&&e.smashPrepAvailable(r,p)){before=snap();prepared=input('buffered',0);assert(prepared.prepared&&!prepared.accepted);assert.equal(p.chargeCd,0);assert.equal(p.spinEnergy,before.energy);const q=p.smashPrep;duplicate=input('duplicate',4);assert(duplicate.cancelled&&!duplicate.accepted);assert.equal(p.smashPrep,q);assert.equal(q.aim,0);}
 if(prepared){const pre=snap();handler.processSmashPrep(r);final=packets.find(m=>m.requestId==='buffered'&&(m.accepted||m.cancelled));if(!final){assert.equal(p.chargeCd,0);assert.equal(p.spinEnergy,pre.energy);quiet&&=!events.some(e=>e.kind==='charge'&&e.spinSmash?.requestId==='buffered');}else{atRelease=pre;after=snap();refresh();for(const ev of events.filter(x=>x.kind==='charge'&&x.spinSmash?.requestId==='buffered')){layer.event({...ev,round:1},state,r.age*1000);play('charge',ev);}break;}}
 paint();
}
console.log('RC1118_NATURAL_FIXTURE '+JSON.stringify({hit,early,prepared,duplicate,before,atRelease,final,after,quiet}));
assert(hit&&early&&!early.accepted&&!early.prepared&&quiet,'original protection and no early charge');
// A natural high-energy rebound can encounter another barrier before its
// deadline. A cancellation must not spend the request. The fixed isolated
// positive case below uses the same real handler and original charge gate,
// with controlled fixture positions and protection time, not a game setup.
if(!final?.accepted){
 if(prepared)assert(final?.cancelled&&after.cd===0&&after.chargeCount===before.chargeCount,'natural cancellation');
 p.smashPrep=null;p.chargeCd=0;p.alive=true;p.fallen=false;p.posture='upright';p.spin=90;p.spinEnergy=90;p.railTimer=0;p.railPrep=null;p.stunUntil=0;p.lastHitAt=r.age-1.45;p.lastHitSpeed=8;p.lightReboundUntil=r.age+.1;
 p.body.setTranslation({x:0,y:.4,z:0},true);p.body.setLinvel({x:1,y:0,z:0},true);b.body.setTranslation({x:-2,y:.4,z:0},true);b.body.setLinvel({x:0,y:0,z:0},true);
 before=snap();prepared=input('fixed-release',0);assert(prepared?.prepared&&!prepared.accepted);const saved=p.smashPrep;
 duplicate=input('fixed-duplicate',4);assert(duplicate.cancelled&&!duplicate.accepted&&p.smashPrep===saved&&saved.aim===0);
 handler.processSmashPrep(r);assert(p.smashPrep===saved&&p.chargeCd===0&&p.spinEnergy===before.energy);
 // Advance the fixture clock past the real gate, while still inside 0.25 s.
 r.age+=.17;atRelease=snap();handler.processSmashPrep(r);final=packets.find(m=>m.requestId==='fixed-release'&&(m.accepted||m.cancelled));after=snap();
 refresh();for(const ev of events.filter(x=>x.kind==='charge'&&x.spinSmash?.requestId==='fixed-release')){layer.event({...ev,round:1},state,r.age*1000);play('charge',ev);}
}
const releaseID=final?.requestId;
console.log('RC1118_RELEASE_FIXTURE '+JSON.stringify({prepared,duplicate,before,atRelease,final,after,quiet}));
assert(prepared&&final?.accepted&&atRelease.available&&final.at-prepared.at<=.2501&&after.cd===4&&after.chargeCount===before.chargeCount+1&&quiet,'bounded recovery release');
assert.equal(events.filter(e=>e.kind==='charge'&&e.spinSmash?.requestId===releaseID).length,1);
assert(!events.some(e=>e.kind==='charge'&&['too-early','duplicate','fixed-duplicate'].includes(e.spinSmash?.requestId)));
for(let j=0;j<4;j++){e.tick(r,1/30);paint();}
const audible=sounds.some(s=>s.kind==='spin_smash_start'&&s.d.spinSmash?.requestId===releaseID),trail=painted.some(x=>x.shape==='spin-smash-metal-drag'&&x.requestId===releaseID);assert(audible&&trail);
 // Cancellation checks use controlled fixture state only, not game changes.
 // Each starts with the actual near-recovery predicate; invalidated before
 // processSmashPrep. No input or impulse permitted after cancellation.
const cancellations=[];
for(const mode of ['expired','fallen','outside','new-hit','disconnect']){
 p.chargeCd=0;p.alive=true;p.fallen=false;p.posture='upright';p.spin=90;p.spinEnergy=90;p.railTimer=0;p.railPrep=null;p.stunUntil=0;p.lastHitAt=r.age-1.45;p.lastHitSpeed=8;p.lightReboundUntil=r.age+.1;p.body.setTranslation({x:0,y:.4,z:0},true);r.players[0].connected=true;
 const id='cancel-'+mode,ack=input(id,null);assert(ack?.prepared,mode+' admission');const old=p.chargeCount;
 if(mode==='expired')r.age+=.26;else if(mode==='fallen')p.fallen=true;else if(mode==='outside')p.body.setTranslation({x:0,y:.4,z:6.5},true);else if(mode==='new-hit')p.lastHitAt=r.age;else r.players[0].connected=false;
 handler.processSmashPrep(r);assert(!p.smashPrep&&p.chargeCd===0&&p.chargeCount===old&&p.spinEnergy===90,mode+' cancelled without spending');cancellations.push({mode,ack,final:packets.find(m=>m.requestId===id&&m.cancelled)});
}
console.log('RC1118_FIXED '+JSON.stringify({hit,early,prepared,duplicate,before,atRelease,final,after,audible,trail,cancellations}));e.free(r);
})().catch(e=>{console.error(e);process.exitCode=1;});
