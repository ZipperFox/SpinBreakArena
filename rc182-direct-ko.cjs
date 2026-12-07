'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const {TOPS,PARTS,validBuild}=require('./server.js');
const vec=(x,y,z)=>({x,y,z}), arr=v=>[v.x,v.y,v.z];
const fixture={attacker:{pos:[0,.39,4.25],vel:[0,0,10],omega:[0,92.57,0]},victim:{pos:[0,.39,5.45],vel:[0,0,0],omega:[0,90.58,0]},rotation:{x:0,y:0,z:0,w:1}};
const members=[{id:'P1',name:'Phoenix',top:'phoenix',build:validBuild({ratchet:'wide7',bit:'taper',core:'alloy'}),launch:{angle:35,power:100,lane:0},bot:false},{id:'bot0',name:'Leviathan',top:'leviathan',build:{ratchet:'heavy5',bit:'rush'},launch:{angle:-16,power:78,lane:-1},bot:true}];
const run=async(label,mod)=>{
 await mod.init();const events=[],contacts=[],steps=[],r={code:'DIRECT-KO',arena:'colosseum',status:'playing',chaos:false,age:0,players:[members[0]],bots:1,duelExchange:false,launchObserve:false};
 const sample=p=>({id:p.id,position:arr(p.body.translation()),velocity:arr(p.body.linvel()),angular:arr(p.body.angvel()),rotation:p.body.rotation(),lastHitAt:p.lastHitAt,lastHitSpeed:p.lastHitSpeed,alive:p.alive});
 const engine=mod.makeEngine(TOPS,PARTS,{event:(r,kind,msg,id,amount,extra)=>events.push({kind,id,at:r.age,amount,...extra}),ko:(r,p,reason,obs)=>{events.push({kind:'ko',id:p.id,at:r.age,reason,...obs,state:sample(p),step:steps.length});p.alive=false;p.koReason=reason;p.body.setEnabled(false);if(r.fighters.filter(p=>p.alive).length<=1)r.status='results';},finish:r=>r.status='results'});
 try{
 r.fighters=engine.create(r,members);const [a,b]=r.fighters;
 for(const [p,f] of [[a,fixture.attacker],[b,fixture.victim]]){p.body.setTranslation(vec(...f.pos),true);p.body.setRotation(fixture.rotation,true);p.body.setLinvel(vec(...f.vel),true);p.body.setAngvel(vec(...f.omega),true);}
 const initial=r.fighters.map(sample);
 assert(initial.every(p=>p.lastHitAt<0&&p.lastHitSpeed===0),'initial hit state must be empty');
 const phy=r.physics,world=phy.world;
 const own=[],opp=[],pillars=[];
 world.forEachCollider(c=>{const id=phy.byCollider.get(c.handle);if(id==='P1')own.push(c);else if(id==='bot0')opp.push(c);else{const p=c.translation();if(Math.abs(p.x)<.001&&Math.abs(Math.abs(p.z)-3.2)<.001&&Math.abs(p.y-.38)<.001)pillars.push(c);}});
 assert.equal(pillars.length,2);assert(own.length>8&&opp.length>8);
 const pairs=(A,B,kind,step)=>{for(const x of A)for(const y of B)world.contactPair(x,y,(m,flipped)=>{const points=[];for(let j=0;j<m.numContacts();j++)points.push({distance:m.contactDist(j),impulse:m.contactImpulse(j)});const solver=[];for(let j=0;j<m.numSolverContacts();j++)solver.push(m.solverContactDist(j));if(points.length||solver.length)contacts.push({step,age:r.age,kind,a:x.handle,b:y.handle,points,solver,normal:arr(m.normal()),flipped});});};
 const realStep=world.step.bind(world);
 world.step=(...args)=>{const step=steps.length+1,before=r.fighters.map(sample);const ret=realStep(...args);const after=r.fighters.map(sample);steps.push({step,age:r.age,before,after});pairs(own,opp,'rival',step);pairs(own,pillars,'attacker-pillar',step);pairs(opp,pillars,'victim-pillar',step);return ret;};
 // Only one run; no subsequent input or alterations to initial state.
 for(let i=0;i<45&&r.status==='playing';i++)engine.tick(r,1/30);
 const hit=events.find(e=>e.kind==='hit'&&[e.id,e.otherId].includes('P1')&&[e.id,e.otherId].includes('bot0'));
 const ko=events.find(e=>e.kind==='ko'&&e.id==='bot0');
 const actual=contacts.filter(c=>c.kind==='rival'&&c.points.some(p=>p.impulse>0));
 const bumps=contacts.filter(c=>c.kind.endsWith('-pillar')&&(c.points.some(p=>p.impulse>0||p.distance<=0)||c.solver.some(d=>d<=0)));
 const pass=!!hit&&actual.length>0&&!!ko&&ko.reason==='擊出場外'&&ko.gateConfirmed===true&&ko.exitY>6.38*40&&Math.abs(ko.exitX)<1.25*40&&ko.state.velocity[2]>3.1&&Math.abs(ko.state.lastHitAt-hit.at)<1e-7&&ko.state.lastHitSpeed>=3.5&&bumps.length===0;
 return {label,fixture,initial,hit,ko,actual,bumps,events,steps,contacts,final:r.fighters.map(sample),pass};
 }finally{engine.free(r);}
};
(async()=>{
 const a=await run('RC1.79',require('./.rc182-baseline.cjs'));
 const b=await run('RC1.82',require('./physics3d.js'));
 fs.mkdirSync('captures-nextgen/direct-ko',{recursive:true});
 fs.writeFileSync('captures-nextgen/direct-ko/results.json',JSON.stringify({a,b},null,2));
 for(const v of [a,b])console.log('RC182_DIRECT '+JSON.stringify({label:v.label,initial:v.initial,hit:v.hit,ko:v.ko,actual:v.actual,bumps:v.bumps,steps:v.steps.length,pass:v.pass,events:v.events}));
 const same=JSON.stringify(a.initial)===JSON.stringify(b.initial),sameHit=JSON.stringify(a.hit)===JSON.stringify(b.hit),sameKo=JSON.stringify(a.ko)===JSON.stringify(b.ko);
 console.log('RC182_DIRECT_GATE '+JSON.stringify({pass:a.pass&&b.pass&&same&&sameHit&&sameKo,same,sameHit,sameKo,baseline:a.pass,candidate:b.pass}));
 assert(a.pass&&b.pass&&same&&sameHit&&sameKo,'Direct KO regression did not pass; do not deploy');
})().catch(e=>{console.error(e);process.exitCode=1;});
