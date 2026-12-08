'use strict';
// Reproducible contact fixture, not a gameplay layout or timing search.
// Actual rigid bodies begin within the arena, facing one another. No synthetic hit,
// no state setters after setup, no changed force/collider/score rules.
const assert=require('node:assert/strict'),fs=require('node:fs'),{TOPS,PARTS}=require('./server'),{init,makeEngine}=require('./physics3d'),SHORT=require('./short-score.cjs'),A=require('./short-arcade-opening.cjs');
(async()=>{await init();const events=[],frames=[],attempts=[];let seq=0;
 const members=[{id:'P1',name:'P1',top:'phoenix',build:{ratchet:'wide7',bit:'taper',core:'alloy',paint:null},launch:{angle:-30,power:100,lane:1}},{id:'bot0',name:'bot0',top:'golem',build:{ratchet:'heavy5',bit:'rush'},launch:{angle:-16,power:78,lane:-1},bot:true}];
 const e=makeEngine(TOPS,PARTS,{event:(r,kind,msg,id,amount,extra={})=>{const ev={kind,id,amount,...extra,at:+r.age.toFixed(4),seq:String(++seq)};events.push(ev);SHORT.observe(r.shortScore,ev,r.shortInput);},ko:(r,p,why)=>{p.alive=false;p.koReason=why;p.body.setEnabled(false);},finish:r=>{r.status='results';}});
 const r={arena:'colosseum',status:'playing',age:0,shortMode:true,players:[members[0]],bots:1,chaos:false,round:1};
 r.fighters=e.create(r,members.map(p=>({...p,build:{...p.build},launch:{...p.launch}})));r.shortScore=SHORT.create(members.map(p=>p.id));
 const [p,b]=r.fighters;A.stop(r,b,'fixture-start');
 for(const [f,x,vx] of [[p,-.72,1.15],[b,.72,-1.15]]){const pos=f.body.translation();f.body.setTranslation({x,y:pos.y,z:1.4},true);f.body.setLinvel({x:vx,y:0,z:0},true);}
 b.aiTimer=999;
 const snap=()=>{const f=e.snapshot(r).fighters.find(f=>f.id===p.id);return {at:+r.age.toFixed(4),available:f.chargeAvailable,reason:f.chargeBlock,cd:p.chargeCd,energy:p.spinEnergy,chargeCount:p.chargeCount,lightReboundUntil:p.lightReboundUntil,lastHitAt:p.lastHitAt,lastHitSpeed:p.lastHitSpeed,position:[f.x,f.y],velocity:[f.vx,f.vy],alive:f.alive};};
 const initial=snap();
 const attempt=id=>{const before=snap(),reason=e.smashBlock(r,p);r.shortInput={actor:p.id,requestId:id};const accepted=e.charge(r,p,b.id,0);r.shortInput=null;const after=snap();const row={id,before,reason,accepted,after};attempts.push(row);return row;};
 let hit,blocked,recovered;
 for(let i=0;i<180&&r.status==='playing';i++){e.tick(r,1/60);const f=snap();frames.push(f);hit??=events.find(x=>x.kind==='hit'&&[x.id,x.otherId].includes(p.id));if(hit&&!blocked&&f.reason==='rebound'){blocked=attempt('blocked');}if(blocked&&!recovered&&f.available&&f.alive){recovered=attempt('recovered');break;}}
 const pass=!!(initial.available&&hit&&blocked&&!blocked.before.available&&blocked.reason==='rebound'&&!blocked.accepted&&blocked.after.cd===0&&blocked.after.energy===blocked.before.energy&&blocked.after.chargeCount===blocked.before.chargeCount&&!events.some(x=>x.kind==='charge'&&x.spinSmash?.requestId==='blocked')&&recovered?.before.available&&recovered.accepted&&recovered.after.cd===4&&recovered.after.available===false&&events.some(x=>x.kind==='charge'&&x.spinSmash?.requestId==='recovered'));
 const result={pass,initial,hit,blocked,recovered,events,frames};fs.mkdirSync('captures-nextgen/rc1106-smash',{recursive:true});fs.writeFileSync('captures-nextgen/rc1106-smash/rebound-fixture.json',JSON.stringify(result,null,2));console.log('RC1106_REBOUND '+JSON.stringify({pass,initial,hit,blocked,recovered}));e.free(r);assert(pass,'real contact readiness/rejection/recovery fixture');
})().catch(e=>{console.error(e);process.exitCode=1;});
