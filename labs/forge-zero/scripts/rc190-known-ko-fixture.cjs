'use strict';
// Exactly the archived RC1.82 direct-KO fixture. One real server round.
// No edits after initialization; genuine server event/KO/finish callbacks.
const fs=require('node:fs'),path=require('node:path'),p=require('../../../physics3d.js'),make=p.makeEngine;
const file=path.join(process.env.RC190_KO_OUT,'physics.json'),vec=(x,y,z)=>({x,y,z}),arr=v=>[v.x,v.y,v.z];
const fixture=[{pos:[0,.39,4.25],vel:[0,0,10],omega:[0,92.57,0]},{pos:[0,.39,5.45],vel:[0,0,0],omega:[0,90.58,0]}];
p.makeEngine=(tops,parts,callbacks)=>{let used=false,report={initial:[],contacts:[],ko:[]};
 const save=()=>fs.writeFileSync(file,JSON.stringify(report,null,2));
 const sample=p=>({id:p.id,position:arr(p.body.translation()),velocity:arr(p.body.linvel()),angular:arr(p.body.angvel()),lastHitAt:p.lastHitAt,lastHitSpeed:p.lastHitSpeed});
 const e=make(tops,parts,{...callbacks,ko:(r,p,reason,obs)=>{report.ko.push({age:r.age,reason,obs,state:sample(p)});save();return callbacks.ko(r,p,reason,obs);}}),create=e.create;
 e.create=(r,m)=>{if(used)throw Error('one fixture only');used=true;if(r.arena!=='colosseum'||r.practice||r.chaos||r.duelExchange||r.launchObserve||m.length!==2||m[0].id!=='P1'||m[0].top!=='phoenix'||m[0].build.ratchet!=='wide7'||m[0].build.bit!=='taper'||m[0].build.core!=='alloy'||m[0].launch.angle!==35||m[0].launch.power!==100||m[0].launch.lane!==0)throw Error('fixture mismatch');
 const f=create(r,m.map(x=>x.bot?{...x,top:'leviathan',name:'Leviathan',build:{ratchet:'heavy5',bit:'rush'},launch:{angle:-16,power:78,lane:-1}}:x));
 for(let i=0;i<f.length;i++){const b=f[i].body,v=fixture[i];b.setTranslation(vec(...v.pos),true);b.setRotation({x:0,y:0,z:0,w:1},true);b.setLinvel(vec(...v.vel),true);b.setAngvel(vec(...v.omega),true);}
 report.initial=f.map(sample);if(report.initial.some(x=>x.lastHitAt>=0||x.lastHitSpeed!==0))throw Error('nonempty hit state');
 const world=r.physics.world,own=[],opp=[],pillars=[];world.forEachCollider(c=>{const id=r.physics.byCollider.get(c.handle),v=c.translation();if(id==='P1')own.push(c);else if(id==='bot0')opp.push(c);else if(Math.abs(v.x)<.001&&Math.abs(Math.abs(v.z)-3.2)<.001&&Math.abs(v.y-.38)<.001)pillars.push(c);});
 if(pillars.length!==2||own.length<9||opp.length<9)throw Error('fixture collider mismatch');
 const step=world.step.bind(world);let n=0;
 function pairs(A,B,kind){for(const a of A)for(const b of B)world.contactPair(a,b,m=>{const points=[];for(let j=0;j<m.numContacts();j++)points.push({distance:m.contactDist(j),impulse:m.contactImpulse(j)});if(points.some(x=>x.distance<=0||x.impulse>0))report.contacts.push({kind,step:n,age:r.age,points});});}
 world.step=(...args)=>{const ret=step(...args);n++;pairs(own,opp,'rival');pairs(own,pillars,'pillar');pairs(opp,pillars,'pillar');return ret;};save();return f;};return e;
};
