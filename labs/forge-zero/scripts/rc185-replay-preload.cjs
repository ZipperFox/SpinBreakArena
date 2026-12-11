'use strict';
// QA only: replay the previously recorded RC1.84 opponent loadout without
// changing launch, AI, physical world, inputs, or searching seeds.
const p=require('../../../physics3d.js'),make=p.makeEngine;
p.makeEngine=(tops,parts,callbacks)=>{const e=make(tops,parts,callbacks),create=e.create;e.create=(r,m)=>{if(r.arena!=='colosseum'||r.practice||r.chaos||r.duelExchange||r.launchObserve||m.length!==2||m.filter(x=>x.bot).length!==1)throw Error('unexpected room');return create(r,m.map(x=>x.bot?{...x,top:'mantis',build:{ratchet:'heavy5',bit:'rush'},launch:{angle:-16,power:78,lane:-1}}:x));};return e;};
