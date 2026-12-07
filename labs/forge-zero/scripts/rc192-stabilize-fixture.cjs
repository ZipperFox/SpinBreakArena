'use strict';
// Test only: two controlled rounds, identical initial poses/loadouts.
// Arm K through the real engine counter entry at first physics tick in
// round 2, before contact. No injected hit, KO, force, score or AI decision.
const fs=require('node:fs'),path=require('node:path'),P=require('../../../physics3d.js'),make=P.makeEngine;
const file=path.join(process.env.RC192_OUT,'controlled-physics.json'),vec=(x,y,z)=>({x,y,z}),arr=v=>[v.x,v.y,v.z];
const initial=[{pos:[-.4,.39,4.4],vel:[0,0,0],omega:[0,92.57,0]},{pos:[-1.8,.39,4.4],vel:[8,0,0],omega:[0,90.58,0]}];
P.makeEngine=(tops,parts,callbacks)=>{
 const report=[],save=()=>fs.writeFileSync(file,JSON.stringify(report,null,2)),sample=p=>({id:p.id,position:arr(p.body.translation()),velocity:arr(p.body.linvel()),angular:arr(p.body.angvel()),spin:p.spinEnergy,chargeCd:p.chargeCd,counterCd:p.counterCd});
 const e=make(tops,parts,callbacks),create=e.create,tick=e.tick;let count=0,record=null;
 e.create=(r,m)=>{if(count>=2)throw Error('exactly two controlled rounds');if(r.arena!=='colosseum'||!r.shortMode||r.practice||r.chaos||r.duelExchange||r.launchObserve||m.length!==2||m[0].top!=='phoenix'||m[0].build.ratchet!=='wide7'||m[0].build.bit!=='taper'||m[0].build.core!=='alloy')throw Error('unexpected fixture');
 const f=create(r,m.map(x=>x.bot?{...x,top:'leviathan',name:'Leviathan',build:{ratchet:'heavy5',bit:'rush'},launch:{angle:-16,power:78,lane:-1}}:x));count++;
 for(let i=0;i<f.length;i++){const b=f[i].body,v=initial[i];b.setTranslation(vec(...v.pos),true);b.setRotation({x:0,y:0,z:0,w:1},true);b.setLinvel(vec(...v.vel),true);b.setAngvel(vec(...v.omega),true);}
 record={round:r.round,mode:count===1?'control':'stabilize',initial:f.map(sample),contacts:[],armed:null};report.push(record);
 const world=r.physics.world,own=[],opp=[],pillars=[];world.forEachCollider(c=>{const id=r.physics.byCollider.get(c.handle),v=c.translation();if(id===f[0].id)own.push(c);else if(id===f[1].id)opp.push(c);else if(Math.abs(v.x)<.001&&Math.abs(Math.abs(v.z)-3.2)<.001&&Math.abs(v.y-.38)<.001)pillars.push(c);});
 const step=world.step.bind(world);let n=0;function pairs(A,B,kind){for(const a of A)for(const b of B)world.contactPair(a,b,m=>{const points=[];for(let j=0;j<m.numContacts();j++)points.push({distance:m.contactDist(j),impulse:m.contactImpulse(j)});if(points.some(x=>x.distance<=0||x.impulse>0))record.contacts.push({kind,step:n,age:r.age,points});});}
 world.step=(...args)=>{const ret=step(...args);n++;if(r.age<.7){pairs(own,opp,'rival');pairs(own,pillars,'pillar');pairs(opp,pillars,'pillar');save();}return ret;};save();return f;};
 e.tick=(r,dt)=>{if(r.age===0&&record?.mode==='stabilize'&&record.armed===null){const human=r.fighters.find(x=>!x.bot);record.armed=e.counter(r,human);record.afterArm=sample(human);save();if(!record.armed)throw Error('real counter activation rejected');}return tick(r,dt);};return e;
};
