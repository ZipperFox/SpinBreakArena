'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),{TOPS,PARTS}=require('./server'),{init,makeEngine}=require('./physics3d'),SHORT=require('./short-score.cjs'),A=require('./short-arcade-opening.cjs');
(async()=>{await init();const cases=[];
 for(const mode of ['none','stance','expire','invalid','ordinary']){
  const events=[];let seq=0;
  const members=[{id:'P1',name:'P1',top:'phoenix',build:{ratchet:'wide7',bit:'taper',core:'alloy',paint:null},launch:{angle:-30,power:100,lane:1}},{id:'bot0',name:'bot0',top:'golem',build:{ratchet:'heavy5',bit:'rush'},launch:{angle:-16,power:78,lane:-1},bot:true}];
  const e=makeEngine(TOPS,PARTS,{event:(r,kind,msg,id,amount,extra={})=>{const ev={kind,id,amount,...extra,at:+r.age.toFixed(4),seq:String(++seq)};events.push(ev);SHORT.observe(r.shortScore,ev,r.shortInput);},ko:(r,p,why)=>{p.alive=false;p.koReason=why;p.body.setEnabled(false);},finish:r=>{r.status='results';}});
  const r={arena:'colosseum',status:'playing',age:0,shortMode:mode!=='ordinary',players:[members[0]],bots:1,chaos:false,round:1};
  r.fighters=e.create(r,members.map(p=>({...p,build:{...p.build},launch:{...p.launch}})));if(r.shortMode)r.shortScore=SHORT.create(members.map(p=>p.id));
  const [p,b]=r.fighters;A.stop(r,b,'fixture-start');b.aiTimer=999;
  for(const [f,x,vx] of mode==='expire'?[[p,-2,0],[b,2,0]]:[[p,-.56,2.5],[b,.56,-2.5]]){const pos=f.body.translation();f.body.setTranslation({x,y:pos.y,z:0},true);f.body.setLinvel({x:vx,y:0,z:0},true);}
  const energy=p.spinEnergy,accepted=mode==='none'?false:e.counter(r,p,mode==='invalid'?null:'1:K1'),cost=energy-p.spinEnergy,cd=p.counterCd,until=p.counterUntil;
  for(let i=0;i<(mode==='expire'?51:8)&&r.status==='playing';i++){e.tick(r,1/30);if(mode!=='expire'&&events.some(x=>x.kind==='hit'))break;}
  const hit=events.find(x=>x.kind==='hit'),ready=events.find(x=>x.kind==='counter_ready'),after=e.snapshot(r).fighters.find(f=>f.id===p.id),row={mode,accepted,cost,cd,until,hit,ready,after,events};cases.push(row);e.free(r);
 }
 const [n,s,x,i,o]=cases,vel=(r,id)=>r.hit.id===id?r.hit.contact.after:r.hit.contact.otherAfter,axis=s.hit?.recoilStance?.normal,project=(v,d)=>v[0]*d[0]+v[1]*d[1],retreat=axis&&[project(vel(n,'P1'),axis),project(vel(s,'P1'),axis)],opponent=axis&&[project(vel(n,'bot0'),axis.map(x=>-x)),project(vel(s,'bot0'),axis.map(x=>-x))];
 const gate={actualContact:!!(n.hit&&s.hit&&s.hit.recoilStance&&s.hit.force>0&&s.hit.contact.rebound>0),reducedRetreat:!!(retreat&&retreat[1]<retreat[0]*.8),increasedOpponent:!!(opponent&&opponent[1]>opponent[0]+.5),cost:s.accepted&&Math.abs(s.cost-2.1)<1e-6&&s.cd===6.8&&s.until===1.4,expire:x.accepted&&!x.events.some(e=>e.recoilStance&&e.kind==='hit')&&!x.after.stance&&x.after.counterCd>0,invalid:!i.accepted&&i.cost===0&&i.cd===0&&!i.ready&&!i.hit?.recoilStance,ordinary:o.accepted&&o.until===.55&&!o.ready?.recoilStance&&!o.hit?.recoilStance};gate.pass=Object.values(gate).every(Boolean);
 fs.mkdirSync('captures-nextgen/rc1108-stance',{recursive:true});fs.writeFileSync('captures-nextgen/rc1108-stance/physical-ab.json',JSON.stringify({cases,retreat,opponent,gate},null,2));console.log('RC1108_PHYSICAL '+JSON.stringify({retreat,opponent,gate,cases:cases.map(c=>({mode:c.mode,at:c.hit?.at,ready:c.ready,hit:c.hit,cd:c.cd}))}));assert(gate.pass);
})().catch(e=>{console.error(e);process.exitCode=1;});