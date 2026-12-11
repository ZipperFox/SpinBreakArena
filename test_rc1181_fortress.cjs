'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {TOPS,PARTS}=require('./server'),{init,makeEngine}=require('./physics3d');
const members=['behemoth','raptor','golem','behemoth'].map((top,i)=>({id:i?'bot'+(i-1):'P1',top,name:top,bot:!!i,build:{ratchet:'wide7',bit:'taper',core:'alloy'},launch:{power:85,angle:0,lane:0}}));
const close=(a,b,tol=1e-5)=>assert(Math.abs(a-b)<tol,a+' != '+b);
const scope={code:'FIXED',round:1,host:'P1',arena:'colosseum',status:'playing',age:3,chaos:false,players:[members[0]],bots:3};
function fixture(kind,on){
 const events=[];let r;
 const read=p=>{const v=p.body.linvel(),w=p.body.angvel();return {id:p.id,v:[v.x,v.y,v.z],w:[w.x,w.y,w.z],energy:p.spinEnergy,armed:p.fortressArmed,used:p.fortressUsed};};
 const e=makeEngine(TOPS,PARTS,{event:(room,kind,msg,id,amount,extra)=>events.push({kind,id,amount,...extra,round:room.round,at:room.age,seq:'e'+events.length,actors:room.fighters.map(read)}),ko:(r,p)=>{p.alive=false;p.body.setEnabled(false);},finish:r=>{r.status='results';}});
 r={...scope};r.fighters=e.create(r,members);
 try{
  const positions=kind==='wall'?[[3.45,0,3.45,4.3,4.3],[0,0,-3,0,0],[0,0,3,0,0],[-3,0,0,0,0]]:kind==='ai'?[[0,0,3,0,0],[-.8,0,0,5,0],[.8,0,0,-5,0],[-3,0,-3,0,0]]:[[-.8,0,0,3,0],[.8,0,0,-6,0],[0,0,3.8,0,0],[0,0,-3.8,0,0]];
  r.fighters.forEach((p,i)=>{const [x,_,z,vx,vz]=positions[i];p.body.setTranslation({x,y:.39,z},true);p.body.setLinvel({x:vx,y:0,z:vz},true);p.body.setRotation({x:0,y:0,z:0,w:1},true);p.body.setAngvel({x:0,y:p.initialSpin,z:0},true);p.aiTimer=999;});
  e.snapshot(r);const p=r.fighters[0],initial=r.fighters.map(read);
  assert(e.skill(r,p,false,on));assert.equal(p.fortressArmed,on);assert.equal(p.fortressUsed,on);assert.equal(p.cool,10);close(initial[0].energy-p.spinEnergy,2.8);
  const armed=e.snapshot(r).fighters[0];
  if(kind==='k'){assert(e.counter(r,p));r.fighters[1].chargeUntil=r.age+1;}
  const castState=r.fighters.map(read);let hit=null,guardWitness=null;
  if(kind==='wall'){const phy=r.physics,drain=phy.queue.drainContactForceEvents.bind(phy.queue);phy.queue.drainContactForceEvents=fn=>drain(c=>{const a=c.collider1(),b=c.collider2(),owner=phy.byCollider.get(a)||phy.byCollider.get(b);if(owner==='P1'&&(phy.guardColliders.has(a)||phy.guardColliders.has(b))&&(c.maxForceMagnitude?.()||0)>=38&&!guardWitness)guardWitness={kind:'guard-force',id:'P1',at:r.age,round:r.round,force:c.maxForceMagnitude(),handles:[a,b]};fn(c);});}
  for(let i=0;i<20;i++){
   e.tick(r,1/30);
   hit=events.find(x=>kind==='wall'?x.kind==='wall'&&x.id==='P1':kind==='ai'?x.kind==='hit'&&[x.id,x.otherId].includes('bot0')&&[x.id,x.otherId].includes('bot1'):x.kind==='hit'&&[x.id,x.otherId].includes('P1')&&[x.id,x.otherId].includes('bot0'));
   if(kind==='wall'&&guardWitness){hit=hit||guardWitness;break;}
   if(kind!=='wall'&&hit)break;
  }
  if(kind==='wall'){console.log('RC1181_WALL_WITNESS '+JSON.stringify({guardWitness,events:events.map(({actors,...x})=>x),final:r.fighters.map(p=>({id:p.id,pos:p.body.translation(),v:p.body.linvel()}))}));assert(guardWitness,'real guard force required');}
  assert(hit,kind+' physical contact missing');const receipts=events.filter(x=>x.fortressHit);
  const after=e.snapshot(r).fighters[0],remain=p.fortressArmed;
  if(on){p.cool=0;assert.equal(e.skill(r,p,false,true),false,'once per round');assert.equal(e.skill(r,p,false,false),false,'cannot bypass once per round by omitting flag');}
  const old=r.fighters;r.round++;r.fighters=e.create(r,members);assert(r.fighters.every(f=>!f.fortressArmed&&!f.fortressUsed&&!f.fortressQuad));assert(old!==r.fighters);
  return {kind,on,initial,castState,armed,hit,receipts,remain,after,guardWitness};
 }finally{e.free(r);}
}
function visualTests(on,off,wall,ai,k){
 const code=fs.readFileSync('public/client.js','utf8'),start=code.indexOf('let fortressMark=null;'),end=code.indexOf('\nfunction ',code.indexOf('ctx.restore();return {seq:h.seq,owner:h.owner',start));
 assert(start>=0&&end>start);const calls=[],ctx=new Proxy({}, {get:(o,k)=>k in o?o[k]:(...a)=>calls.push([k,...a])});
 let enabled=true;const sandbox={room:{...scope},ownId:'P1',fortressQuadTrial:()=>enabled,productDuel:()=>false,ctx,CX:500,CY:310,W:1000,H:620};
 vm.createContext(sandbox);vm.runInContext(code.slice(start,end)+'\nthis.accept=acceptFortressHit;this.draw=drawFortressHit;this.clear=()=>{fortressMark=null;};this.state=fortressLatchState;this.sync=syncFortressMark;',sandbox);
 for(const rec of [off,wall,ai,k]){sandbox.clear();sandbox.accept(rec.hit);assert.equal(sandbox.draw({time:rec.hit.at+.1}),null);assert.equal(calls.length,0);}
 sandbox.accept(on.hit);const mark=sandbox.draw({time:on.hit.at+.1});assert(mark&&mark.owner==='P1');assert(calls.some(c=>c[0]==='stroke'));assert(calls.some(c=>c[0]==='clip'&&c[1]==='evenodd'));calls.length=0;enabled=false;assert.equal(sandbox.draw({time:on.hit.at+.1}),null);enabled=true;sandbox.room.round=2;assert.equal(sandbox.draw({time:on.hit.at+.1}),null);sandbox.room.round=1;assert.equal(sandbox.draw({time:on.hit.at+.37}),null);assert.equal(calls.length,0);
 assert(code.includes("p.fortressQuad!==true")&&code.includes("me.fortressUsed"));assert(/<input id="fortressQuadTrial" type="checkbox">/.test(fs.readFileSync('public/index.html','utf8')));
 return mark;
}

// Fixed receipt-only persistent presentation. Reuse the same genuine Rapier
// receipt from the OFF/ON fixture; never reroll the natural-match sample.
function closureTests(on,off,wall,ai,k){
 const code=fs.readFileSync('public/client.js','utf8'),start=code.indexOf('let fortressMark=null;'),end=code.indexOf('\nfunction ',code.indexOf('ctx.restore();return {seq:h.seq,owner:h.owner',start));
 const latchStart=code.indexOf('function drawFortressLatch('),latchEnd=code.indexOf('\nfunction ',latchStart+1);
 assert(start>=0&&end>start&&latchStart>=0&&latchEnd>latchStart);
 let enabled=true;const calls=[],ctx=new Proxy({}, {get:(o,k)=>k in o?o[k]:(...a)=>calls.push([k,...a])});
 const sandbox={room:{...scope},ownId:'P1',fortressQuadTrial:()=>enabled,productDuel:()=>false,ctx,CX:500,CY:310,W:1000,H:620,TAU:Math.PI*2};
 vm.createContext(sandbox);vm.runInContext(code.slice(start,end)+'\n'+code.slice(latchStart,latchEnd)+'\nthis.accept=acceptFortressHit;this.draw=drawFortressHit;this.state=fortressLatchState;this.sync=syncFortressMark;this.latch=drawFortressLatch;this.clear=()=>{fortressMark=null;};',sandbox);
 const armed={...on.armed,alive:true,actionBlocked:false},used={...on.after,alive:true,actionBlocked:false},at=on.hit.at;
 assert.equal(sandbox.state({...armed,fortressQuad:false,fortressArmed:false,fortressUsed:false},at),null);
 assert.equal(sandbox.state(armed,at),'armed');assert.equal(sandbox.state(used,at),null,'used flag is not a receipt');
 assert.equal(sandbox.state({...armed,actionBlocked:true,fortressArmed:false},at),null,'down is not a block');
 for(const rec of [off,wall,ai,k]){sandbox.clear();sandbox.accept(rec.hit);assert.equal(sandbox.state(used,at+.1),null);assert.equal(sandbox.draw({time:at+.1}),null);}
 sandbox.accept({...on.hit,counterBy:'P1'});assert.equal(sandbox.state(used,at+.1),null);
 sandbox.accept({...on.hit,round:2});assert.equal(sandbox.state(used,at+.1),null);
 sandbox.accept({...on.hit,fortressHit:{...on.hit.fortressHit,owner:'bot0',attacker:'P1'}});assert.equal(sandbox.state(used,at+.1),null);
 enabled=false;sandbox.accept(on.hit);enabled=true;assert.equal(sandbox.state(used,at+.1),null);
 sandbox.accept(on.hit);assert.equal(sandbox.state(armed,at-.02),'armed');assert.equal(sandbox.state(armed,at+.01),'closed');assert(sandbox.draw({time:at+.1}));
 assert.equal(sandbox.draw({time:at+.37}),null,'old .36 s steel spark unchanged');
 assert.equal(sandbox.state(used,at+60),'closed');assert.equal(sandbox.state({...used,alive:false,actionBlocked:true},at+60),'closed','previous genuine block survives visible stopped rotor');
 sandbox.room.status='results';sandbox.sync();assert.equal(sandbox.state(used,at+60),'closed');assert.equal(sandbox.draw({time:at+.1}),null);
 enabled=false;assert.equal(sandbox.state(used,at+60),null);enabled=true;
 sandbox.room.round=2;sandbox.sync();assert.equal(sandbox.state(used,at+60),null);
 sandbox.room={...scope,status:'results'};sandbox.accept(on.hit);assert.equal(sandbox.state(used,at+.1),'closed','late same-round synchronized receipt at results');
 sandbox.room.status='lobby';sandbox.sync();sandbox.room.status='playing';assert.equal(sandbox.state(used,at+60),null);
 sandbox.latch(22,'armed');const raised=calls.splice(0);sandbox.latch(22,'closed');const closed=calls.splice(0);
 assert.notDeepEqual(raised,closed);assert(raised.some(c=>c[0]==='lineTo'&&c[1]===27));assert(closed.some(c=>c[0]==='lineTo'&&c[1]===22));assert(!closed.some(c=>['moveTo','lineTo'].includes(c[0])&&c[1]>22));
 assert(code.includes("if(spent)drawFortressLatch(22,'closed')"));assert(code.includes("if(latch||quadLatch==='closed')drawFortressLatch(r,quadLatch||'armed')"));
 console.log('RC1182_PASS '+JSON.stringify({receipt:on.hit.seq,preContact:'armed',onContact:'closed',after60s:'closed',results:'closed',lateResultReceipt:true,noReceipt:false,off:false,wall:false,ai:false,k:false,downWithoutReceipt:false,nextRound:false,raisedAndClosedDistinct:true,sparkDuration:.36}));
}

(async()=>{
 await init();const off=fixture('hit',false),on=fixture('hit',true),wall=fixture('wall',true),ai=fixture('ai',true),k=fixture('k',true);
 assert.deepEqual(off.initial,on.initial);assert.deepEqual(off.castState.map(({armed,used,...x})=>x),on.castState.map(({armed,used,...x})=>x));
 assert(!off.receipts.length);assert.equal(on.receipts.length,1);const h=on.hit.fortressHit;assert(h?.quad&&h.owner==='P1'&&h.attacker==='bot0'&&h.trim>.05&&!on.remain);
 const dot=v=>v[0]*h.normal[0]+v[2]*h.normal[1],get=(rec,id)=>rec.hit.actors.find(x=>x.id===id);
 close(dot(get(off,'P1').v),h.rawRetreat);close(dot(get(on,'P1').v),h.retreat);close(h.rawRetreat-h.trim,h.retreat);close(h.trim,.5*Math.min(Math.max(0,h.rawRetreat),Math.max(0,h.rawRetreat-h.priorRetreat)));
 assert.deepEqual(get(off,'bot0'),get(on,'bot0'),'opponent reaction and energy unchanged at contact');close(get(off,'P1').energy,get(on,'P1').energy);assert.equal(off.hit.amount,on.hit.amount);
 assert(wall.remain&&!wall.receipts.length);assert(ai.remain&&!ai.receipts.length);assert(k.remain&&!k.receipts.length&&k.hit.counterBy==='P1');
 const paint=visualTests(on,off,wall,ai,k);closureTests(on,off,wall,ai,k);
 console.log('RC1181_FIXED '+JSON.stringify({off:{retreat:dot(get(off,'P1').v),hit:off.hit},on:{receipt:h,hit:on.hit},wall:{remain:wall.remain,kind:wall.hit.kind,guardWitness:wall.guardWitness},ai:{remain:ai.remain,pair:[ai.hit.id,ai.hit.otherId]},k:{remain:k.remain,counterBy:k.hit.counterBy},paint,crossRound:true,once:true}));console.log('RC1181_PASS');
})().catch(e=>{console.error(e);process.exitCode=1;});
