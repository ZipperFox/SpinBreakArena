'use strict';
const assert=require('node:assert/strict'),{TOPS,PARTS}=require('./server'),{init,makeEngine}=require('./physics3d'),SHORT=require('./short-score.cjs'),A=require('./short-arcade-opening.cjs');
(async()=>{await init();const result=[];
for(const mode of ['hit','expiry','ordinary','direct','rebound']){
 const events=[];let seq=0;
 const members=[{id:'P1',name:'P1',top:'phoenix',build:{ratchet:'wide7',bit:'taper',core:'alloy'},launch:{angle:-30,power:100,lane:1}},{id:'bot0',name:'bot0',top:'golem',build:{ratchet:'heavy5',bit:'rush'},launch:{angle:-16,power:78,lane:-1},bot:true}];
 const e=makeEngine(TOPS,PARTS,{event:(r,kind,msg,id,amount,extra={})=>{const ev={kind,id,amount,...extra,at:+r.age.toFixed(4),seq:String(++seq)};events.push(ev);SHORT.observe(r.shortScore,ev,r.shortInput);},ko:(r,p,why)=>{p.alive=false;p.body.setEnabled(false);},finish:r=>{r.status='results';}});
 const r={code:'ABCDE',arena:'colosseum',status:'playing',age:0,shortMode:true,players:[members[0]],bots:1,chaos:false,round:1};r.fighters=e.create(r,members);r.shortScore=SHORT.create(members.map(p=>p.id));const [p,b]=r.fighters;A.stop(r,b,'fixture-start');b.aiTimer=999;
 const half=mode==='expiry'?2:.56,vel=mode==='expiry'?0:2.5;
 for(const [f,x,vx] of [[p,-half,vel],[b,half,-vel]]){const pos=f.body.translation();f.body.setTranslation({x,y:pos.y,z:0},true);f.body.setLinvel({x:vx,y:0,z:0},true);}
 if(mode==='rebound')p.lightReboundUntil=1;
 const before=p.body.linvel(),angular=p.body.angvel(),energy=p.spinEnergy;r.shortInput={actor:p.id,requestId:mode};
 const accepted=mode==='ordinary'?false:mode==='direct'?e.charge(r,p,null,0):e.ignite(r,p,mode);
 r.shortInput=null;const after=p.body.linvel(),angAfter=p.body.angvel(),cost=energy-p.spinEnergy,cd=p.chargeCd,chargeUntil=p.chargeUntil,repeat=mode==='hit'?e.ignite(r,p,'duplicate'):false;
 for(let i=0;i<(mode==='expiry'?36:8)&&r.status==='playing';i++)e.tick(r,1/30);
 const hits=events.filter(e=>e.kind==='hit'&&e.spinSmash?.mode==='ignite'),normal=events.filter(e=>e.kind==='hit'),active=!!e.snapshot(r).fighters[0].ignition;
 const row={mode,accepted,before,after,angular,angAfter,cost,cd,chargeUntil,repeat,hits,normal,active,points:r.shortScore.points,events};result.push(row);e.free(r);
}
const [h,x,n,d,b]=result,gate={ignition:h.accepted&&JSON.stringify(h.before)===JSON.stringify(h.after)&&JSON.stringify(h.angular)===JSON.stringify(h.angAfter)&&h.chargeUntil===0&&Math.abs(h.cost-3.8)<1e-6&&h.cd===4&&!h.repeat,hit:h.hits.length===1&&h.hits[0].force>=38&&h.hits[0].contact.rebound>0&&h.points.P1===1&&!h.active,expiry:x.accepted&&x.hits.length===0&&!x.active&&x.cd===4&&x.points.P1===0,ordinary:n.normal.length>0&&n.hits.length===0&&n.points.P1===0,direct:d.accepted&&d.events.some(e=>e.kind==='charge'&&e.spinSmash?.mode!=='ignite')&&d.hits.length===0,rebound:!b.accepted&&b.cost===0&&b.cd===0};gate.pass=Object.values(gate).every(Boolean);console.log('RC1119_FIXED '+JSON.stringify({gate,result:result.map(({events,normal,...r})=>({...r,normalCount:normal.length}))}));assert(gate.pass);
})().catch(e=>{console.error(e);process.exitCode=1;});