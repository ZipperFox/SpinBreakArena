'use strict';
// Test-process only, never loaded by the deployed server. Select the already
// recorded R5B9P rival instead of the normal random lobby pick. Do not change
// random AI decisions, solver behavior, launch or any live room handler.
const fs=require('node:fs'),path=require('node:path');
const PHYSICS=require('../../../physics3d.js'),make=PHYSICS.makeEngine;
const dir=process.env.RC182_OUT;
if(!dir)throw Error('missing test output directory');
fs.mkdirSync(dir,{recursive:true});
const append=x=>fs.appendFileSync(path.join(dir,'trace.ndjson'),JSON.stringify(x)+'\n');
PHYSICS.makeEngine=(tops,parts,callbacks)=>{
 const eng=make(tops,parts,{...callbacks,diagnostic:append});
 const create=eng.create;let used=false;
 eng.create=(r,members)=>{
  if(used)throw Error('single replay only');
  const human=members.find(p=>!p.bot),bot=members.find(p=>p.bot);
  if(r.arena!=='colosseum'||r.practice||r.chaos||r.launchObserve||r.duelExchange||members.length!==2||!human||!bot||human.top!=='phoenix'||human.launch?.angle!==35||human.launch?.power!==100||human.launch?.lane!==0||human.build?.ratchet!=='wide7'||human.build?.bit!=='taper'||human.build?.core!=='alloy')throw Error('R5B9P setup mismatch');
  used=true;
  const fixed={...bot,top:'leviathan',name:'烈焰機神',build:{ratchet:'heavy5',bit:'rush'},launch:{angle:-16,power:78,lane:-1}};
  const actual=members.map(p=>p.bot?fixed:p);
  append({kind:'setup',code:r.code,host:human.id,members:actual.map(({id,top,build,launch,bot})=>({id,top,build,launch,bot}))});
  return create(r,actual);
 };
 return eng;
};
