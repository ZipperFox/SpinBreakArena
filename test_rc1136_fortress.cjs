'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),{TOPS,PARTS,validBuild,validLaunch}=require('./server'),old=require('./physics3d.rc1135-test.js'),current=require('./physics3d'),SHORT=require('./short-score.cjs');
const out='captures-nextgen/rc1136';fs.mkdirSync(out,{recursive:true});
function run(mod,{top='behemoth',press=true,normal=false,expire=false,wall=false,miss=false,repeat=false,trial=false}={}){
 let n=133;const rand=Math.random;Math.random=()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296);
 const members=[{id:'P1',name:'Player',top,build:validBuild({ratchet:'wide7',bit:'taper',core:'alloy'}),launch:validLaunch({power:85,angle:0,lane:0}),bot:false},{id:'bot0',name:'Rival',top:'raptor',build:validBuild({ratchet:'heavy5',bit:'rush'}),launch:validLaunch({power:78,angle:-16,lane:-1}),bot:true}];
 const r={arena:'colosseum',status:'playing',age:1,round:1,chaos:false,shortMode:!normal,fortressReturnTrial:trial,players:[members[0]],bots:1};
 const events=[],frames=[],contacts=[];let seq=0;
 const e=mod.makeEngine(TOPS,PARTS,{event:(r,kind,msg,id,amount,extra={})=>{const ev={kind,id,amount,at:r.age,seq:String(++seq),...extra};events.push(ev);SHORT.observe(r.shortScore,ev);if(kind==='hit')contacts.push({ev,actors:r.fighters.map(snap),score:SHORT.publicState(r.shortScore)});},ko:(r,p,reason,obs={})=>{p.alive=false;p.koReason=reason;p.body.setEnabled(false);events.push({kind:'ko',id:p.id,at:r.age,reason,...obs});},finish:r=>{r.status='results';}});
 function snap(p){return {pos:p.body.translation(),v:p.body.linvel(),w:p.body.angvel(),energy:p.spinEnergy,cool:p.cool,hitAt:p.lastHitAt,hitSpeed:p.lastHitSpeed,contact:p.lastContact,alive:p.alive};}
 try{r.fighters=e.create(r,members);r.shortScore=normal?null:SHORT.create(members.map(x=>x.id));const [a,b]=r.fighters;
 const place=()=>{a.body.setTranslation({x:wall?3.3:0,y:.39,z:wall?3.3:0},true);a.body.setRotation({x:0,y:0,z:0,w:1},true);a.body.setLinvel({x:wall?6:0,y:0,z:wall?6:0},true);
 b.body.setTranslation({x:wall?-3:miss?4:1.9,y:.39,z:wall?-2:0},true);b.body.setRotation({x:0,y:0,z:0,w:1},true);b.body.setLinvel({x:wall||miss?0:-8,y:0,z:0},true);
 // Disable autonomous opening thrust in this fixed physical fixture, not in normal rooms.
 if(b.arcadeOpening)b.arcadeOpening.ended=true;e.snapshot(r);};
 place();const before=r.fighters.map(snap),accepted=press?e.skill(r,a):null,after=r.fighters.map(snap);const guard=()=>{const f=e.snapshot(r).fighters[0];return f.fortressArmed??f.shield;};const shieldAtCast=guard();
 if(expire){r.age+=2.1;place();}const shieldBeforeHit=guard();
 // Run actual collision solver; stop immediately after first qualifying hit
 // for paired comparison. For expiry/miss/wall preserve the relevant window.
 const max=miss?65:wall?30:35;
 for(let i=0;i<max&&r.status==='playing';i++){e.tick(r,1/30);const st=e.snapshot(r);frames.push({at:r.age,actors:r.fighters.map(snap),shield:st.fighters[0].fortressArmed??st.fighters[0].shield});if(contacts.length&&!wall&&!miss)break;}
 const first=contacts[0]||null,afterShield=guard();
 let second=null,rearm=null,rearmUnchanged=null,restart=null,finishShield=null,koShield=null;
 if(repeat){
  assert(first?.ev.fortressHit);r.age+=.3;place();const count=contacts.length;
  for(let i=0;i<35&&contacts.length===count;i++)e.tick(r,1/30);
  second=contacts[count]||null;
  // Even after the original cooldown has elapsed, another J may not rearm.
  r.age+=11;a.cool=0;a.spinEnergy=80;a.spin=80;a.fallen=false;const pre=snap(a);rearm=e.skill(r,a);rearmUnchanged=JSON.stringify(pre)===JSON.stringify(snap(a));
  r.round++;r.fighters=e.create(r,members);r.shortScore=SHORT.create(members.map(x=>x.id));const f=r.fighters[0];restart={before:guard(),used:f.fortressUsed,accepted:e.skill(r,f),after:guard()};
  r.status='results';finishShield=guard();r.status='playing';f.alive=false;koShield=guard();
 }
 return {top,press,normal,expire,wall,miss,before,after,accepted,shieldAtCast,shieldBeforeHit,afterShield,events,contacts,frames,first,second,rearm,rearmUnchanged,restart,finishShield,koShield,firstArenaContact:r.physics.firstArenaContact};
 }finally{e.free(r);Math.random=rand;}
}
(async()=>{await old.init();await current.init();
 const a=run(old),b=run(current),expired=run(current,{expire:true}),noCast=run(current,{press:false}),wall=run(current,{wall:true}),miss=run(current,{miss:true}),phoenixA=run(old,{top:'phoenix'}),phoenixB=run(current,{top:'phoenix'}),normalA=run(old,{normal:true}),normalB=run(current,{normal:true});
 const repeated=run(current,{repeat:true});
 const returned=run(current,{trial:true,repeat:true}),lateReturn=run(current,{trial:true,expire:true}),noJReturn=run(current,{trial:true,press:false}),wallReturn=run(current,{trial:true,wall:true}),missReturn=run(current,{trial:true,miss:true}),phoenixReturn=run(current,{trial:true,top:'phoenix'}),normalReturn=run(current,{trial:true,normal:true});
 const cases={a,b,expired,noCast,wall,miss,phoenixA,phoenixB,normalA,normalB,repeated,returned,lateReturn,noJReturn,wallReturn,missReturn,phoenixReturn,normalReturn};
 fs.writeFileSync(out+'/fixed.json',JSON.stringify(cases,null,2));
 console.log('RC1136_FIXED '+JSON.stringify(Object.fromEntries(Object.entries(cases).map(([k,x])=>[k,{accepted:x.accepted,shieldAtCast:x.shieldAtCast,shieldBeforeHit:x.shieldBeforeHit,afterShield:x.afterShield,first:x.first,second:x.second,rearm:x.rearm,rearmUnchanged:x.rearmUnchanged,restart:x.restart,finishShield:x.finishShield,koShield:x.koShield,events:x.events.map(e=>({kind:e.kind,id:e.id,at:e.at,fortressHit:e.fortressHit})),arena:x.firstArenaContact,last:x.frames.at(-1)?.at}]))));
 assert(a.first&&b.first&&b.first.ev.fortressHit,'real physical contact required');
 const h=b.first.ev.fortressHit;assert(h.owner==='P1'&&h.trim>.05&&h.retreat>0&&h.retreat<h.rawRetreat&&h.trim<=h.rawRetreat*.50001);
 assert.deepEqual(a.before,b.before);assert.deepEqual(a.after,b.after,'original cast unchanged');
 assert.deepEqual(a.first.actors[1],b.first.actors[1],'other body unchanged at contact');
 const aa=a.first.actors[0],bb=b.first.actors[0];assert.deepEqual(aa.pos,bb.pos);assert.deepEqual(aa.w,bb.w);assert.equal(aa.v.y,bb.v.y);assert.equal(aa.energy,bb.energy);assert.equal(aa.hitSpeed,bb.hitSpeed);assert.deepEqual(aa.contact,bb.contact);assert.deepEqual(a.first.score,b.first.score);assert.deepEqual(a.first.ev.chargedIds,b.first.ev.chargedIds);assert.equal(a.first.ev.force,b.first.ev.force);
 assert(b.shieldAtCast&&!b.afterShield&&b.events.filter(e=>e.fortressHit).length===1);
 assert(expired.shieldBeforeHit&&expired.first?.ev.fortressHit&&expired.first.ev.at>3&&!expired.afterShield);
 assert(repeated.second&&!repeated.second.ev.fortressHit&&repeated.rearm===false&&repeated.rearmUnchanged);
 assert.deepEqual(repeated.restart,{before:false,used:false,accepted:true,after:true});assert(repeated.finishShield===false&&repeated.koShield===false);
 assert(noCast.first&&!noCast.first.ev.fortressHit);
 assert(wall.firstArenaContact?.kind==='arena'&&wall.frames.some(f=>f.actors[0].v.x<-3&&f.actors[0].v.z<-3)&&!wall.events.some(e=>e.fortressHit)&&wall.afterShield);
 assert(!miss.events.some(e=>e.fortressHit)&&miss.afterShield&&miss.frames.at(-1).at>3);
 assert.deepEqual(phoenixA,phoenixB);assert.deepEqual(normalA,normalB);
 assert.deepEqual(a,b,'A exact baseline including physics and receipts');
 const g=returned.first.ev.fortressHit,rp=g.returnPush;assert(rp&&rp.target==='bot0'&&rp.outward>0&&rp.outward<=2.601&&rp.impulse<=rp.absorbed*.350001&&Math.abs(rp.dv[1])<.0001);
 assert.deepEqual(a.before,returned.before);assert.deepEqual(a.after,returned.after);assert.deepEqual(a.first.actors[0],returned.first.actors[0],'self rebound unchanged');
 const foeA=a.first.actors[1],foeB=returned.first.actors[1];assert.deepEqual({...foeA,v:null},{...foeB,v:null});assert(Math.abs((foeB.v.x-foeA.v.x)-rp.dv[0])<.0001&&Math.abs((foeB.v.z-foeA.v.z)-rp.dv[2])<.0001);assert.deepEqual(a.first.score,returned.first.score);assert.equal(a.first.ev.force,returned.first.ev.force);assert.deepEqual(a.first.ev.chargedIds,returned.first.ev.chargedIds);
 assert(returned.second&&!returned.second.ev.fortressHit&&returned.rearm===false&&returned.rearmUnchanged);
 assert(lateReturn.first.ev.fortressHit.returnPush);
 for(const [x,y] of [[noCast,noJReturn],[wall,wallReturn],[miss,missReturn],[phoenixB,phoenixReturn],[normalB,normalReturn]])assert.deepEqual(x,y);
 console.log('RC1136_PAIR '+JSON.stringify({a:a.first,b:returned.first,second:returned.second.ev,late:lateReturn.first.ev.fortressHit.returnPush}));
 console.log('RC1136_FIXED_PASS');
})().catch(e=>{console.error(e);process.exitCode=1;});
