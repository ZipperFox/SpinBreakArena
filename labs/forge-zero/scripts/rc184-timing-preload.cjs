'use strict';
// Test only. Reuse exactly the recorded 9UMJH mantis loadout; no seed selection,
// starting-position edits, collision changes or action injection.
const fs=require('node:fs'),path=require('node:path'),PHYSICS=require('../../../physics3d.js'),make=PHYSICS.makeEngine;
const out=process.env.RC184_OUT;
if(!out)throw Error('missing RC184_OUT');fs.mkdirSync(out,{recursive:true});const file=path.join(out,'surface-contacts.ndjson');fs.writeFileSync(file,'');
const append=x=>fs.appendFileSync(file,JSON.stringify(x)+'\n');
PHYSICS.makeEngine=(tops,parts,callbacks)=>{
 const eng=make(tops,parts,callbacks),create=eng.create;
 eng.create=(r,members)=>{
  if(r.arena!=='colosseum'||r.practice||r.chaos||r.duelExchange||r.launchObserve||members.length!==2||members.filter(x=>x.bot).length!==1)throw Error('unexpected test room');
  const fixed=members.map(p=>p.bot?{...p,top:'mantis',build:{ratchet:'heavy5',bit:'rush'},launch:{angle:-16,power:78,lane:-1}}:p);
  const fighters=create(r,fixed),phy=r.physics,world=phy.world,own=[],surfaces=[];
  const host=fixed.find(p=>!p.bot).id;
  world.forEachCollider(c=>{const id=phy.byCollider.get(c.handle);if(id===host)own.push(c);else if(!id){const p=c.translation();if(Math.abs(p.x)<.001&&Math.abs(Math.abs(p.z)-3.2)<.001&&Math.abs(p.y-.38)<.001)surfaces.push({c,kind:'pillar',side:p.z<0?'north':'south'});}});
  if(surfaces.length!==2)throw Error('pillar diagnostic mismatch');
  const step=world.step.bind(world);let n=0;
  world.step=(...args)=>{const result=step(...args);n++;for(const a of own)for(const b of surfaces)world.contactPair(a,b.c,m=>{let impulse=0,min=Infinity;for(let j=0;j<m.numContacts();j++){impulse+=Math.max(0,m.contactImpulse(j));min=Math.min(min,m.contactDist(j));}if(impulse>0||min<=0)append({round:r.round,age:r.age,step:n,kind:b.kind,side:b.side,impulse,min,actor:host});});return result;};
  return fighters;
 };return eng;
};
