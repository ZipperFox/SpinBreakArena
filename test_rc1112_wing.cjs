'use strict';
const assert=require('node:assert/strict'),{TOPS,PARTS}=require('./server'),{init,makeEngine}=require('./physics3d'),SHORT=require('./short-score.cjs'),A=require('./short-arcade-opening.cjs');
(async()=>{await init();const cases=[];
for(const mode of ['near','far','none','invalid','ordinary']){
 const events=[];let seq=0;
 const members=[{id:'P1',name:'P1',top:'phoenix',build:{ratchet:'wide7',bit:'taper',core:'alloy'},launch:{angle:-30,power:100,lane:1}},{id:'bot0',name:'bot0',top:'golem',build:{ratchet:'heavy5',bit:'rush'},launch:{angle:-16,power:78,lane:-1},bot:true}];
 const e=makeEngine(TOPS,PARTS,{event:(r,kind,msg,id,amount,extra={})=>{const ev={kind,id,amount,...extra,at:+r.age.toFixed(4),seq:String(++seq)};events.push(ev);SHORT.observe(r.shortScore,ev,r.shortInput);},ko:(r,p,why)=>{p.alive=false;p.body.setEnabled(false);},finish:r=>{r.status='results';}});
 const r={arena:'colosseum',status:'playing',age:0,shortMode:mode!=='ordinary',shortK:'wing',players:[members[0]],bots:1,chaos:false,round:1};r.fighters=e.create(r,members);if(r.shortMode)r.shortScore=SHORT.create(members.map(p=>p.id));const [p,b]=r.fighters;A.stop(r,b,'fixture-start');b.aiTimer=999;
 const f=e.snapshot(r).fighters,gap=(f[0].contactRadius+f[1].contactRadius)/40,half=mode==='far'?2:(gap+.18)/2,velocity=mode==='far'?0:.65;
 for(const [a,x,vx] of [[p,-half,velocity],[b,half,-velocity]]){a.body.setTranslation({x,y:a.body.translation().y,z:0},true);a.body.setLinvel({x:vx,y:0,z:0},true);}
 const mass=p.body.mass(),energy=p.spinEnergy,accepted=mode==='none'?false:e.counter(r,p,mode==='invalid'?null:'1:K1'),massAfter=p.body.mass(),cost=energy-p.spinEnergy,cd=p.counterCd;
 for(let i=0;i<(mode==='far'?43:9)&&r.status==='playing';i++){e.tick(r,1/30);if(mode!=='far'&&events.some(x=>x.kind==='wing_hit'||x.kind==='hit'))break;}
 const hit=events.find(x=>x.kind==='wing_hit'),bodyHit=events.find(x=>x.kind==='hit'),ready=events.find(x=>x.kind==='counter_ready'),after=e.snapshot(r).fighters[0],row={mode,accepted,mass,massAfter,cost,cd,hit,bodyHit,ready,active:!!after.wingSweep,points:r.shortScore?.points};cases.push(row);e.free(r);}
 const [n,f,z,i,o]=cases;
 const gate={near:!!(n.hit&&n.hit.wingSweep.gap>0&&n.hit.wingSweep.impulse>0&&!n.bodyHit&&!n.active&&n.points.P1===0&&n.points.bot0===0),mass:Math.abs(n.mass-n.massAfter)<1e-6,cost:n.accepted&&Math.abs(n.cost-2.1)<1e-6&&n.cd===6.8,far:f.accepted&&!f.hit&&!f.active,none:!z.hit&&!z.active,invalid:!i.accepted&&!i.hit&&i.cost===0&&i.cd===0,ordinary:o.accepted&&!o.ready?.wingSweep&&!o.hit};gate.pass=Object.values(gate).every(Boolean);console.log('RC1112_PHYSICAL '+JSON.stringify({gate,cases}));assert(gate.pass);
})().catch(e=>{console.error(e);process.exitCode=1;});