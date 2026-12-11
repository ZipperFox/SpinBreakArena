'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {TOPS,PARTS}=require('./server'),{init,makeEngine}=require('./physics3d'),B=require('./ring-break.cjs');
const members=['phoenix','raptor'].map((top,i)=>({id:i?'bot0':'P1',top,name:top,bot:!!i,build:{ratchet:'wide7',bit:'taper',core:'alloy'},launch:{power:85,angle:0,lane:0}}));
const scope={code:'FIXED',round:1,host:'P1',arena:'colosseum',status:'playing',age:3,chaos:false,players:[members[0]],bots:1,ringBreakTrial:true};
function fixture(on,kind,reverse=false){
 let r;const events=[],kos=[],contacts=[];
 const e=makeEngine(TOPS,PARTS,{event:(r,kind,msg,id,amount,extra)=>events.push({kind,id,amount,at:r.age,...extra}),ko:(r,p,reason)=>{p.alive=false;p.koReason=reason;p.body.setEnabled(false);kos.push({id:p.id,reason});if(r.fighters.filter(f=>f.alive).length<=1)r.status='results';},finish:r=>{r.status='results';}});
 r={...scope,ringBreakTrial:on};r.fighters=e.create(r,members);
 try{
  const attacker=r.fighters[reverse?1:0],victim=r.fighters[reverse?0:1];
  const place=()=>{for(const [i,p] of [attacker,victim].entries()){const pos=kind==='wall'?(i?[0,-3]:[3.45,3.45]):kind==='empty'?(i?[0,-3]:[0,3]):(i?[.85,0]:[-.85,0]);p.body.setTranslation({x:pos[0],y:.39,z:pos[1]},true);p.body.setLinvel({x:kind==='hit'?(i?-3:2):0,y:0,z:0},true);p.body.setRotation({x:0,y:0,z:0,w:1},true);p.body.setAngvel({x:0,y:p.initialSpin,z:0},true);p.aiTimer=999;p.chargeCd=0;p.chargeUntil=0;p.stunUntil=0;p.fallen=false;p.railTimer=0;p.spinEnergy=100;p.spin=100;}e.snapshot(r);};
  place();const phy=r.physics,drain=phy.queue.drainContactForceEvents.bind(phy.queue);phy.queue.drainContactForceEvents=fn=>drain(c=>{const a=c.collider1(),b=c.collider2(),id=phy.byCollider.get(a)||phy.byCollider.get(b);if(id===attacker.id&&(phy.guardColliders.has(a)||phy.guardColliders.has(b)||phy.railColliders.has(a)||phy.railColliders.has(b))&&c.maxForceMagnitude()>=38)contacts.push(c.maxForceMagnitude());fn(c);});
  const cast=()=>assert(e.charge(r,attacker,victim.id,kind==='wall'?1:kind==='empty'?0:null,undefined,null,kind==='skill'?'skill':'charge'));
  const run=()=>{for(let i=0;i<18&&r.status==='playing';i++){e.tick(r,1/30);if(kind==='hit'&&events.some(x=>x.kind==='hit'&&x.at>=r.age-.0001))break;}};
  if(kind!=='passive')cast();run();
  const first=events.find(x=>x.ringBreak),snapshot=e.snapshot(r),hit=events.find(x=>x.kind==='hit');
  if(kind==='hit'&&on){assert(first&&first.ringBreak.count===1);assert(victim.alive&&r.status==='playing');assert.equal(snapshot.fighters.find(x=>x.id===victim.id).ringBreak.count,1);assert(!kos.length);
   // A second *distinct accepted charge* on the same fixture. Not a natural match.
   r.age+=4.1;place();cast();run();assert.equal(events.filter(x=>x.ringBreak).length,2);assert.equal(victim.ringBreak.count,2);assert.equal(kos[0]?.reason,'外環爆裂');assert.equal(kos[0]?.id,victim.id);assert.equal(r.status,'results');assert.equal(e.snapshot(r).fighters.find(x=>x.id===victim.id).ringBreak.count,2);
   r.round++;r.status='playing';r.fighters=e.create(r,members);assert(r.fighters.every(x=>!x.ringBreak&&!x.ringStrike));
  }else{assert(!first&&!snapshot.fighters.some(x=>x.ringBreak));if(kind==='wall')assert(contacts.length,'actual guard contact');if(kind==='hit')assert(hit&&hit.impactTier==='heavy');}
  return {kind,on,reverse,hit:hit&&{amount:hit.amount,contact:hit.contact},first:first?.ringBreak||null,kos,guard:contacts[0]||null,receipts:events.filter(x=>x.ringBreak).map(x=>x.ringBreak)};
 }finally{e.free(r);}
}
(async()=>{await init();const off=fixture(false,'hit'),on=fixture(true,'hit'),ai=fixture(true,'hit',true),empty=fixture(true,'empty'),wall=fixture(true,'wall');
 assert.deepEqual(off.hit,on.hit,'same original response');
 // Pure negative receipt cases cover J provenance, passive and contested hits;
 // exercise exactly the same reducer with no manufactured qualifying threshold.
 const a={id:'a',alive:true,body:{translation:()=>({x:0,z:0})}},b={id:'b',alive:true,body:{translation:()=>({x:1,z:0})}},r={...scope};
 const h={impactTier:'heavy',force:100,chargedIds:['a'],contact:{before:[2,0],after:[-2,0],otherBefore:[-2,0],otherAfter:[4,0]},amount:160},pt={x:20,y:0};
 assert(!B.contact(r,a,b,h,pt));B.arm(r,a,b,'skill');assert(!B.contact(r,a,b,h,pt));B.arm(r,a,b,'charge');for(const ev of [{...h,impactTier:'medium'},{...h,counterBy:'b'},{...h,chargedIds:['a','b']},{...h,chargedIds:[]}])assert(!B.contact(r,a,b,ev,pt));
 assert(B.contact(r,a,b,h,pt));assert(!B.contact(r,a,b,h,pt),'same charge cannot count twice');assert.equal(b.ringBreak.count,1);
 assert(!B.active({...scope,bots:3}));assert(!B.active({...scope,shortMode:true}));assert(!B.active({...scope,chaos:true}));assert(!B.active({...scope,ringBreakTrial:false}));
 const code=fs.readFileSync('public/client.js','utf8'),start=code.indexOf('function drawBreakableBody('),end=code.indexOf('function drawTop(',start),calls=[];
 const ctx=new Proxy({}, {get:(o,k)=>k in o?o[k]:(...a)=>calls.push([k,...a])}),sb={room:{ringBreakTrial:true},ctx,CX:500,CY:310,TAU:Math.PI*2,drawTopBody:()=>calls.push(['rotor'])};vm.createContext(sb);vm.runInContext(code.slice(start,end)+'\nthis.body=drawBreakableBody;this.pieces=drawRingPieces;',sb);
 const p={id:'b',ringBreak:on.first};sb.body(p,on.first.at+.1,0,0,22,'#aaa','#bbb',0,{},'phoenix',null,false);assert(calls.some(x=>x[0]==='clip'&&x[1]==='evenodd'));assert(calls.some(x=>x[0]==='rotor'));calls.length=0;assert.equal(sb.pieces({time:on.first.at+.1,fighters:[p]}).length,1);assert.equal(sb.pieces({time:on.first.at+.61,fighters:[p]}).length,0);
 sb.room.ringBreakTrial=false;calls.length=0;sb.body(p,99,0,0,22,'#aaa','#bbb',0,{},'phoenix',null,false);assert.deepEqual(calls,[['rotor']]);
 console.log('RC1184_FIXED '+JSON.stringify({off,on,ai,empty,wall,negativeReceipts:true,visual:true,reset:true}));console.log('RC1184_PASS');
})().catch(e=>{console.error(e);process.exitCode=1;});
