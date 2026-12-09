'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),{TOPS,PARTS}=require('./server'),{init,makeEngine}=require('./physics3d'),SHORT=require('./short-score.cjs'),REC=require('./short-recovery.cjs');
const round=x=>Math.round(x*10000)/10000,v3=v=>[v.x,v.y,v.z];
function run(mode,press){
 let n=122;const rand=Math.random;Math.random=()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296);
 const members=[{id:'P1',name:'P1',top:'phoenix',build:{ratchet:'wide7',bit:'taper',core:'alloy'},launch:{angle:35,power:100,lane:0}},{id:'bot0',name:'bot0',top:'golem',build:{ratchet:'heavy5',bit:'rush'},launch:{angle:-16,power:78,lane:-1},bot:true}];
 const r={arena:'colosseum',status:'playing',age:1,shortMode:true,players:[members[0]],bots:1,chaos:false,round:1},events=[],frames=[];let seq=0;
 const e=makeEngine(TOPS,PARTS,{event:(r,kind,msg,id,amount,extra={})=>{const ev={kind,id,amount,at:r.age,seq:String(++seq),...extra};events.push(ev);SHORT.observe(r.shortScore,ev,r.shortInput);},ko:(r,p,reason,observation={})=>{p.alive=false;p.koReason=reason;p.body.setEnabled(false);events.push({kind:'ko',id:p.id,reason,at:r.age,...observation});},finish:r=>{r.status='results';}});
 try{
 r.fighters=e.create(r,members);r.shortScore=SHORT.create(members.map(x=>x.id));const [p,b]=r.fighters;
 // Paired initial conditions, no enemy alterations during the trial.
 const angle=mode==='steady'?0:mode==='stopped'?Math.PI/2:.68,axis={x:0,y:Math.cos(angle),z:Math.sin(angle)};
 if(mode==='impact'){for(const [f,x,vx] of [[p,-.56,2.5],[b,.56,-2.5]]){f.body.setTranslation({x,y:.39,z:0},true);f.body.setLinvel({x:vx,y:0,z:0},true);}}
 else {
 p.body.setTranslation({x:0,y:mode==='stopped'?.24:.58,z:mode==='gate'?5.08:0},true);p.body.setRotation({x:Math.sin(angle/2),y:0,z:0,w:Math.cos(angle/2)},true);p.body.setAngvel({x:0,y:axis.y*(mode==='stopped'?0:p.initialSpin),z:axis.z*(mode==='stopped'?0:p.initialSpin)},true);p.body.setLinvel({x:mode==='gate'?0:2,y:0,z:mode==='gate'?13:0},true);
 b.body.setTranslation({x:-3,y:.39,z:-2},true);b.body.setLinvel({x:0,y:0,z:0},true);
 if(mode==='tilt'||mode==='gate'){p.lastHitAt=r.age-.01;p.lastHitSpeed=13;p.lightReboundUntil=r.age+.4;}
 if(mode==='stopped'){p.fallen=true;p.groundedFall=.6;p.spinEnergy=0;}
 }
 const snap=()=>{const f=e.snapshot(r).fighters[0],a=REC.pose(p);return {at:round(r.age),axisY:round(a.n.y),tilt:round(Math.acos(Math.max(-1,Math.min(1,a.n.y)))*180/Math.PI),axial:round(a.spin),rate:round(a.rate),q:f.q,pos:v3(p.body.translation()),vel:v3(p.body.linvel()),energy:p.spinEnergy,cd:p.chargeCd,block:f.chargeBlock,available:f.chargeAvailable,used:f.recovery?.state||null,alive:f.alive,hitAt:p.lastHitAt,hitSpeed:p.lastHitSpeed,score:JSON.stringify(r.shortScore.points)};};
 const initial=snap();let action=null,ready=null,firstAvailable=null,firstUpright=null,hit=null,repeat=null,chargeProof=null;
 const attempt=()=>{const before=snap(),accepted=e.counter(r,p,'1:K1'),after=snap();assert.deepEqual(after.pos,before.pos);assert.deepEqual(after.vel,before.vel);assert.equal(after.energy,before.energy);assert.equal(after.axial,before.axial);assert.equal(after.hitAt,before.hitAt);assert.equal(after.hitSpeed,before.hitSpeed);assert.equal(after.score,before.score);action={before,accepted,after};if(accepted)repeat=e.counter(r,p,'1:K2');};
 if(press&&mode!=='impact')attempt();
 for(let i=0;i<90&&r.status==='playing'&&p.alive;i++){e.tick(r,1/30);const f=snap();frames.push(f);hit??=events.find(x=>x.kind==='hit'&&[x.id,x.otherId].includes(p.id));if(press&&mode==='impact'&&hit&&!action&&!e.stanceBlock(r,p))attempt();if((mode!=='impact'||hit)&&!firstAvailable&&f.available)firstAvailable=f;if((mode!=='impact'||hit)&&!firstUpright&&f.axisY>=REC.READY_Y&&f.rate<=7)firstUpright=f;if(!ready&&f.available&&f.axisY>=REC.READY_Y&&(mode!=='impact'||hit))ready=f;if(mode==='impact'&&press&&ready&&f.at>=ready.at+.099&&f.available){r.shortInput={actor:p.id,requestId:'1:SPACE'};const accepted=e.charge(r,p,null,null);r.shortInput=null;chargeProof={at:f.at,accepted,before:f,after:snap()};break;}}
 return {mode,press,initial,action,repeat,ready,firstAvailable,firstUpright,chargeProof,hit,frames,events,final:snap()};
 }finally{e.free(r);Math.random=rand;}
}
(async()=>{await init();const cases=[run('tilt',false),run('tilt',true),run('steady',true),run('gate',true),run('stopped',true),run('impact',false),run('impact',true),run('gate',false)];
 const [n,y,s,g,k,i,j,g0]=cases;const brief=x=>({mode:x.mode,press:x.press,action:x.action&&{at:x.action.before.at,tilt:x.action.before.tilt,accepted:x.action.accepted},repeat:x.repeat,ready:x.ready,firstAvailable:x.firstAvailable?.at??null,firstUpright:x.firstUpright?.at??null,chargeProof:x.chargeProof,hit:x.hit&&{at:x.hit.at,force:x.hit.force},frames:x.frames.filter((_,i)=>i%3===0).map(f=>[f.at,f.tilt,f.rate,f.block,f.used,f.alive]),final:x.final,events:x.events.filter(e=>['ko','recovery_start'].includes(e.kind))});
 fs.mkdirSync('captures-nextgen/rc1122',{recursive:true});fs.writeFileSync('captures-nextgen/rc1122/physical.json',JSON.stringify(cases,null,2));console.log('RC1122_PHYSICS '+JSON.stringify(cases.map(brief)));
 assert(y.action?.accepted&&!y.repeat);assert(!s.action.accepted&&!s.final.used);assert(!k.action.accepted&&k.final.alive===false);assert(g.action.accepted&&!g.final.alive&&g.events.some(e=>e.kind==='ko'&&e.gateConfirmed===true));assert(!g0.final.alive&&g0.events.some(e=>e.kind==='ko'&&e.gateConfirmed===true));
 assert(y.ready&&y.ready.used==='recovered'&&n.firstAvailable&&y.ready.at<n.firstAvailable.at-.15&&n.firstUpright&&y.ready.at<n.firstUpright.at-.15,'visible upright and usable earlier than no press');
 assert(y.frames.some(f=>f.used==='active'&&f.tilt>12));assert(y.frames.some(f=>f.used==='recovered'&&f.tilt<=12.1&&f.available));
 assert(j.hit&&i.hit&&j.hit.at===i.hit.at&&j.hit.force===i.hit.force,'same actual contact before input');assert(j.action?.accepted&&j.ready&&j.ready.used==='recovered'&&(!i.firstAvailable||j.ready.at<i.firstAvailable.at),'actual contact recovery earlier');assert(j.chargeProof?.accepted&&j.chargeProof.after.cd===4,'real Space accepted after visible recovery');
 console.log('RC1122_PHYSICAL_PASS');
})().catch(e=>{console.error(e);process.exitCode=1;});
