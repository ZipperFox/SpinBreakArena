'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {TOPS,PARTS}=require('./server'),{init,makeEngine}=require('./physics3d');
const members=['fox','raptor','golem','behemoth'].map((top,i)=>({id:i?'bot'+(i-1):'P1',top,name:top,bot:!!i,build:{ratchet:'wide7',bit:'taper',core:'alloy'},launch:{power:85,angle:0,lane:0}}));
const close=(a,b,t=1e-5)=>assert(Math.abs(a-b)<t,a+' != '+b);
function fixture(kind,on,aim=null,override={},blocked=false){
 let r;const events=[],contacts=[];
 const e=makeEngine(TOPS,PARTS,{event:(room,kind,msg,id,amount,extra)=>events.push({kind,id,amount,...extra,at:room.age,round:room.round}),ko:(r,p)=>{p.alive=false;p.body.setEnabled(false);},finish:r=>{r.status='results';}});
 r={code:'FIXED',round:1,host:'P1',arena:'colosseum',status:'playing',age:3,chaos:false,players:[members[0]],bots:3,...override};r.fighters=e.create(r,members);
 try{
  if(kind!=='opening'){
   const pos=kind==='wall'?[[3.45,3.45,0,0],[0,-3,0,0],[0,3,0,0],[-3,0,0,0]]:kind==='contact'?[[2,0,0,0],[.8,0,6,0],[0,3.8,0,0],[0,-3.8,0,0]]:[[2,0,0,1.2],[2,1.7,0,0],[-3,2,0,0],[-3,-2,0,0]];
   r.fighters.forEach((p,i)=>{const [x,z,vx,vz]=pos[i];p.body.setTranslation({x,y:.39,z},true);p.body.setLinvel({x:vx,y:0,z:vz},true);p.body.setRotation({x:0,y:0,z:0,w:1},true);p.body.setAngvel({x:0,y:p.initialSpin,z:0},true);});
  }
  for(const p of r.fighters)p.aiTimer=999;
  const p=r.fighters[0];p.chargeCd=2.7;p.input.targetId='bot2';if(blocked)p.railTimer=1;
  const read=p=>{const v=p.body.linvel(),a=p.body.translation();return {id:p.id,v:[v.x,v.y,v.z],pos:[a.x,a.z],energy:p.spinEnergy,chargeCd:p.chargeCd,cool:p.cool};};
  const pre=r.fighters.map(read);e.snapshot(r);
  const accepted=e.skill(r,p,false,false,on?{aim}:null),post=r.fighters.map(read),receipt=events.find(x=>x.foxCut)?.foxCut??null;
  if(blocked){assert(!accepted&&!receipt);assert.deepEqual(pre,post);return {blocked:true};}
  assert(accepted);assert.equal(p.chargeCd,2.7);assert.equal(p.cool,11);close(pre[0].energy-p.spinEnergy,2.8);assert.deepEqual(pre.slice(1),post.slice(1));
  const phy=r.physics,drain=phy.queue.drainContactForceEvents.bind(phy.queue);phy.queue.drainContactForceEvents=fn=>drain(c=>{const a=c.collider1(),b=c.collider2(),aid=phy.byCollider.get(a),bid=phy.byCollider.get(b),barrier=phy.guardColliders.has(a)||phy.guardColliders.has(b)||phy.railColliders.has(a)||phy.railColliders.has(b);if((aid==='P1'||bid==='P1')&&aid!==bid&&(aid&&bid||barrier)&&c.maxForceMagnitude()>=38)contacts.push({at:r.age,force:c.maxForceMagnitude(),kind:barrier?'guard':'rival',other:aid==='P1'?bid:aid});fn(c);});
  let end=null;const samples=[];
  for(let i=0;i<12;i++){e.tick(r,1/30);const s=e.snapshot(r).fighters[0];samples.push({time:r.age,x:s.x,y:s.y,foxCut:!!s.foxCut,alive:s.alive});if(contacts.length&&!end)end={sample:s,contacts:[...contacts]};}
  const last=r.fighters.map(read),travel=Math.hypot(last[0].pos[0]-pre[0].pos[0],last[0].pos[1]-pre[0].pos[1]);
  return {kind,on,aim,pre,post,receipt,travel,samples,contacts,end,events:events.filter(x=>['hit','wall','skill'].includes(x.kind))};
 }finally{e.free(r);}
}
(async()=>{
 await init();const openOff=fixture('opening',false),openOn=fixture('opening',true),off=fixture('near',false),on=fixture('near',true),dir=fixture('near',true,6),wall=fixture('wall',true,1),hit=fixture('contact',true,4),blocked=fixture('near',true,null,{},true),wrong=fixture('near',true,null,{chaos:true});
 for(const [a,b] of [[openOff,openOn],[off,on]]){assert.deepEqual(a.pre,b.pre);assert(!a.receipt&&b.receipt);assert.deepEqual(a.pre[0].v,a.post[0].v);assert(Math.hypot(...b.receipt.delta)>2);assert(Math.hypot(b.post[0].v[0]-a.post[0].v[0],b.post[0].v[2]-a.post[0].v[2])>2);}
 assert(on.receipt.nx<-.8&&Math.abs(on.receipt.nz)>.3);close(dir.receipt.nx,0);close(dir.receipt.nz,-1);assert(dir.post[0].v[2]<-7);
 assert(on.samples.some(s=>Math.hypot(s.x-on.receipt.x,s.y-on.receipt.y)>=40),'at least one metre of actual movement');assert(blocked.blocked&&!wrong.receipt);
 assert(wall.contacts.some(c=>c.kind==='guard')&&wall.end&&!wall.end.sample.foxCut,'guard cancels trace not collision');
 assert(hit.contacts.some(c=>c.kind==='rival')&&hit.end&&!hit.end.sample.foxCut,'real rival contact cancels trace');
 assert(hit.events.some(c=>c.kind==='hit'&&[c.id,c.otherId].includes('P1')),'normal hit remains');
 const code=fs.readFileSync('public/client.js','utf8'),start=code.indexOf('function drawFoxCut('),end=code.indexOf('\nfunction drawTop(',start),calls=[];
 const ctx=new Proxy({}, {get:(o,k)=>k in o?o[k]:(...a)=>calls.push([k,...a])}),sandbox={foxCutTrial:()=>true,room:{status:'playing'},ownId:'P1',ctx,CX:500,CY:310,W:1000,H:620};
 vm.createContext(sandbox);vm.runInContext(code.slice(start,end)+'\nthis.draw=drawFoxCut;',sandbox);
 const actor={id:'P1',top:'fox',alive:true,x:on.receipt.x+on.receipt.nx*25,y:on.receipt.y+on.receipt.nz*25,foxCut:on.receipt};
 assert(sandbox.draw({time:on.receipt.at+.1,fighters:[actor]}));assert(calls.some(c=>c[0]==='stroke'));calls.length=0;
 for(const p of [{...actor,foxCut:null},{...actor,actionBlocked:true},{...actor,id:'bot0'}])assert.equal(sandbox.draw({time:on.receipt.at+.1,fighters:[p]}),null);
 assert.equal(sandbox.draw({time:on.receipt.until+.01,fighters:[actor]}),null);assert.equal(calls.length,0);
 console.log('RC1183_FIXED '+JSON.stringify({opening:{off:openOff.post[0],on:openOn.post[0],receipt:openOn.receipt},near:{off:off.travel,on:on.travel,receipt:on.receipt,samples:on.samples},direction:dir.receipt,wall:{contacts:wall.contacts,cleared:!wall.end.sample.foxCut},hit:{contacts:hit.contacts,cleared:!hit.end.sample.foxCut},blocked,scope:true,spaceCd:2.7}));console.log('RC1183_PASS');
})().catch(e=>{console.error(e);process.exitCode=1;});
