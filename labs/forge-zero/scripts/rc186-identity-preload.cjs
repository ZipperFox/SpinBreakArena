'use strict';
// QA only. Two normal launches, fixed rival loadouts; no changed pose,
// initial speed, AI, collision, damage or room rule.
const p=require('../../../physics3d.js'),make=p.makeEngine;
p.makeEngine=(tops,parts,callbacks)=>{const e=make(tops,parts,callbacks),create=e.create;let count=0;
 e.create=(r,m)=>{if(count>=2)throw Error('two test rooms only');const human=m.find(x=>!x.bot);
  if(r.arena!=='colosseum'||r.practice||r.chaos||r.duelExchange||r.launchObserve||m.length!==2||human?.top!=='phoenix'||human?.build?.paint!=='#a98b48'||human?.launch?.angle!==35||human?.launch?.power!==100||human?.launch?.lane!==0)throw Error('unexpected identity fixture');
  const same=count++===0;return create(r,m.map(x=>x.bot?{...x,top:same?'phoenix':'leviathan',build:{ratchet:'heavy5',bit:'rush',...(same?{paint:'#a98b48'}:{})},launch:{angle:-16,power:78,lane:-1}}:x));
 };return e;};
