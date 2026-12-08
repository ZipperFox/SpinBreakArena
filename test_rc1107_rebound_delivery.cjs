'use strict';
// Reproducible contact fixture, not a gameplay layout or timing search.
// Actual rigid bodies begin within the arena, facing one another. No synthetic hit,
// no state setters after setup, no changed force/collider/score rules.
const assert=require('node:assert/strict'),fs=require('node:fs'),{TOPS,PARTS}=require('./server'),{init,makeEngine}=require('./physics3d'),SHORT=require('./short-score.cjs'),A=require('./short-arcade-opening.cjs');
// Test-only module instance: execute the unmodified production input handler
// and its real WebSocket ACK encoder without exposing any debug endpoint.
const Module=require('node:module'),path=require('node:path'),vm=require('node:vm'),filename=require.resolve('./server');
const mod=new Module(filename,module);mod.filename=filename;mod.paths=module.paths;
mod._compile(fs.readFileSync(filename,'utf8')+'\nmodule.exports.fixture={handle,install(e){engine=e;}};',filename);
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
const ws={id:p.id,room:r,closed:false,sock:{writableLength:0,write(buf){const n=buf[1]&127,off=n<126?2:n===126?4:10;const m=JSON.parse(buf.subarray(off).toString());packets.push(m);if(m.t==='charge_ack')layer.action({...m,status:m.accepted?'accepted':'rejected'},state,r.age*1000);}}};
// Capture a real ready state, then release that exact pending request only
// after the known real collision, inside the same simulation step.
const pending=id=>layer.action({code:r.code,round:r.round,requestId:id,status:'pending'},state,r.age*1000);
pending('blocked');
const attempt=id=>{const before=snap(),reason=e.smashBlock(r,p);if(id!=='blocked')pending(id);handler.handle(ws,{t:'input',charge:true,requestId:id,targetId:b.id,chargeAim:0,prepareRail:false});const ack=packets.find(x=>x.t==='charge_ack'&&x.requestId===id);assert(ack,'actual handler ACK missing');const after=snap();refresh();for(const ev of events.filter(x=>x.kind==='charge'&&x.spinSmash?.requestId===id)){layer.event({...ev,round:1},state,r.age*1000);play('charge',ev);}const row={id,before,reason,accepted:ack.accepted,ack,after};attempts.push(row);return row;};
 let hit,blocked,recovered;
 for(let i=0;i<120&&r.status==='playing';i++){e.tick(r,1/30);r.frameSeq++;paint();const f=snap();frames.push(f);hit??=events.find(x=>x.kind==='hit'&&[x.id,x.otherId].includes(p.id));if(hit&&!blocked&&f.reason==='rebound'){blocked=attempt('blocked');}if(blocked&&!recovered&&f.available&&f.alive){assert.equal(p.chargeCount,0);assert.equal(p.chargeCd,0);assert(!p.railPrep);recovered=attempt('recovered');break;}}
 const pass=!!(initial.available&&hit&&blocked&&!blocked.before.available&&blocked.reason==='rebound'&&!blocked.accepted&&blocked.after.cd===0&&blocked.after.energy===blocked.before.energy&&blocked.after.chargeCount===blocked.before.chargeCount&&!events.some(x=>x.kind==='charge'&&x.spinSmash?.requestId==='blocked')&&recovered?.before.available&&recovered.accepted&&recovered.after.cd===4&&recovered.after.available===false&&events.some(x=>x.kind==='charge'&&x.spinSmash?.requestId==='recovered'));
 for(let j=0;j<4&&r.status==='playing';j++){e.tick(r,1/30);r.frameSeq++;paint();}
 const rejectSounds=sounds.filter(x=>x.d.spinSmash?.requestId==='blocked'||x.d.requestId==='blocked'),rejectPaint=painted.filter(x=>x.requestId==='blocked'),beforeRecovery=events.filter(x=>x.kind==='charge'&&x.at<recovered?.before.at),positiveSound=sounds.some(x=>x.kind==='spin_smash_start'&&x.d.spinSmash?.requestId==='recovered'),positiveTrail=painted.some(x=>x.shape==='spin-smash-metal-drag'&&x.requestId==='recovered');
 const gate={physical:pass,actualAck:blocked?.ack.reason==='rebound'&&blocked.ack.actor===p.id&&blocked.ack.requestId==='blocked'&&blocked.ack.accepted===false,insideWindow:blocked?.before.at<hit?.at+.4&&blocked?.before.at>=hit?.at,quiet:rejectSounds.length===0&&rejectPaint.length===0,notQueued:beforeRecovery.length===0&&events.filter(x=>x.kind==='charge'&&x.spinSmash?.requestId==='blocked').length===0,positiveSound,positiveTrail};
 gate.pass=Object.values(gate).every(Boolean);
 const result={gate,initial,hit,blocked,recovered,events,frames,packets,sounds,painted,rejectSounds,rejectPaint};fs.mkdirSync('captures-nextgen/rc1107-rebound',{recursive:true});fs.writeFileSync('captures-nextgen/rc1107-rebound/fixture.json',JSON.stringify(result,null,2));console.log('RC1107_FIXED_REBOUND '+JSON.stringify({gate,initial,hit,blocked,recovered}));e.free(r);assert(gate.pass,'actual input handler and presentation rejection/recovery fixture');
})().catch(e=>{console.error(e);process.exitCode=1;});
