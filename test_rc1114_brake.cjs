'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),{TOPS,PARTS}=require('./server'),{init,makeEngine}=require('./physics3d'),SHORT=require('./short-score.cjs'),A=require('./short-arcade-opening.cjs');
(async()=>{await init();const cases=[];
for(const mode of ['none','brake','outside','slow','invalid','ordinary']){
 const events=[];let seq=0;
 const members=[{id:'P1',name:'P1',top:'phoenix',build:{ratchet:'wide7',bit:'taper',core:'alloy'},launch:{angle:-30,power:100,lane:1}},{id:'bot0',name:'bot0',top:'golem',build:{ratchet:'heavy5',bit:'rush'},launch:{angle:-16,power:78,lane:-1},bot:true}];
 const e=makeEngine(TOPS,PARTS,{event:(r,kind,msg,id,amount,extra={})=>{const ev={kind,id,amount,...extra,at:+r.age.toFixed(4),seq:String(++seq)};events.push(ev);SHORT.observe(r.shortScore,ev,r.shortInput);},ko:(r,p,why,extra)=>{p.alive=false;p.koReason=why;events.push({kind:'ko',id:p.id,why,at:r.age,...extra});p.body.setEnabled(false);},finish:r=>{r.status='results';}});
 const r={arena:'colosseum',status:'playing',age:1,shortMode:mode!=='ordinary',shortK:'brake',players:[members[0]],bots:1,chaos:false,round:1};r.fighters=e.create(r,members);if(r.shortMode)r.shortScore=SHORT.create(members.map(p=>p.id));const [p,b]=r.fighters;A.stop(r,b,'fixture-start');b.aiTimer=999;
 // Fixed outward-velocity fixture: same physical start, with synthetic
 // recent impact eligibility solely to exercise the original gate rule.
 const start=mode==='outside'?6.39:4.6,speed=mode==='slow'?.2:8;
 p.body.setTranslation({x:0,y:p.body.translation().y,z:start},true);p.body.setLinvel({x:0,y:0,z:speed},true);b.body.setTranslation({x:-2,y:b.body.translation().y,z:-2},true);b.body.setLinvel({x:0,y:0,z:0},true);
 p.lastHitAt=.96;p.lastHitSpeed=8;p.lightReboundUntil=1.8;
 const energy=p.spinEnergy,reason=e.stanceBlock(r,p),accepted=mode==='none'?false:e.counter(r,p,mode==='invalid'?null:'1:K1'),cost=energy-p.spinEnergy,cd=p.counterCd,after=p.body.linvel(),spin=p.body.angvel(),hitAt=p.lastHitAt,frames=[];
 const repeat=mode==='brake'?e.counter(r,p,'1:K2'):false;
 if(['brake','none'].includes(mode)){for(let i=0;i<9&&p.alive&&r.status==='playing';i++){e.tick(r,1/30);const q=p.body.translation(),v=p.body.linvel();frames.push({time:r.age,x:q.x,z:q.z,v:[v.x,v.z],alive:p.alive});}}
 const event=events.find(x=>x.kind==='brake');cases.push({mode,reason,accepted,cost,cd,after,spin,hitAt,repeat,event,frames,alive:p.alive,events});e.free(r);}
 const [n,b,o,s,i,g]=cases,delta=b.event?.brake,advance=x=>x.frames.at(-1)?.z-4.6,gate={immediate:!!(b.accepted&&Math.abs(b.after.z-2.4)<1e-5&&delta&&delta.angularBefore.every((x,i)=>x===delta.angularAfter[i])&&delta.vertical[0]===delta.vertical[1]&&b.hitAt===.96),cost:Math.abs(b.cost-2.1)<1e-6&&b.cd===6.8&&!b.repeat,travel:advance(b)>0&&advance(b)<advance(n)*.7,originalGate:!n.alive&&b.alive,outside:!o.accepted&&o.reason==='outside'&&!o.event&&o.cost===0&&o.cd===0,slow:!s.accepted&&s.reason==='low-speed'&&!s.event&&s.cost===0,invalid:!i.accepted&&!i.event&&i.cost===0,ordinary:g.accepted&&!g.event&&g.after.z===8};gate.pass=Object.values(gate).every(Boolean);fs.mkdirSync('captures-nextgen/rc1114-brake',{recursive:true});fs.writeFileSync('captures-nextgen/rc1114-brake/physical-ab.json',JSON.stringify({gate,cases},null,2));console.log('RC1114_PHYSICAL '+JSON.stringify({gate,cases:cases.map(c=>({mode:c.mode,reason:c.reason,accepted:c.accepted,cd:c.cd,after:c.after,alive:c.alive,event:c.event,travel:advance(c),events:c.events.filter(e=>e.kind==='ko')}))}));assert(gate.pass);
})().catch(e=>{console.error(e);process.exitCode=1;});