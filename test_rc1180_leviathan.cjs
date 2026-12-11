'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const {TOPS,PARTS}=require('./server'),{init,makeEngine}=require('./physics3d'),fx=require('./public/leviathan-pull.js');
const close=(a,b)=>assert(Math.abs(a-b)<1e-5,a+' != '+b);
const members=['leviathan','phoenix','golem','raptor'].map((top,i)=>({id:i?'bot'+(i-1):'P1',top,name:top,bot:!!i,build:{ratchet:'wide7',bit:'taper',core:'alloy'},launch:{power:85,angle:0,lane:0}}));
function run(kind,on,override={}){
 const events=[],engine=makeEngine(TOPS,PARTS,{event:(r,kind,msg,id,amount,extra)=>events.push({kind,msg,id,amount,...extra,round:r.round,at:r.age,seq:'fixed'+events.length}),ko:()=>{},finish:()=>{}});
 const room={code:'FIXED',round:1,host:'P1',arena:'colosseum',status:'playing',age:3,chaos:false,players:[members[0]],bots:3,...override};
 room.fighters=engine.create(room,members);
 try{
  const pos=kind==='near'?[[0,0],[2.5,0],[0,-3.8],[-4.5,0]]:[[0,0],[4.4,0],[0,-4.5],[-4.6,0]];
  room.fighters.forEach((p,i)=>{p.body.setTranslation({x:pos[i][0],y:.39,z:pos[i][1]},true);p.body.setLinvel({x:.1*i,y:0,z:-.1*i},true);p.body.setRotation({x:0,y:0,z:0,w:1},true);});
  engine.snapshot(room);
  const read=()=>room.fighters.map(p=>{const v=p.body.linvel();return {id:p.id,v:[v.x,v.y,v.z],cool:p.cool,spinEnergy:p.spinEnergy,skillCount:p.skillCount,chargeCd:p.chargeCd};});
  const before=read();assert(engine.skill(room,room.fighters[0],on));const after=read(),visual=engine.snapshot(room);
  assert.equal(engine.skill(room,room.fighters[0],on),false,'no duplicate skill while cooling');
  assert.equal(events.length,1);assert.equal(events[0].kind,'skill');assert.equal(after[0].cool,11);close(after[0].spinEnergy,before[0].spinEnergy-2.8);assert.equal(after[0].chargeCd,before[0].chargeCd);
  const delta=after.map((p,i)=>p.v.map((v,j)=>v-before[i].v[j]));assert.deepEqual(delta[0],[0,0,0]);
  return {before,after,delta,event:events[0],visual,room:{...room,physics:undefined,fighters:undefined}};
 }finally{engine.free(room);}
}
function paint(rec,enabled=true,at=rec.event.at+.1,room=rec.room){
 const calls=[],ctx=new Proxy({}, {get:(o,k)=>k in o?o[k]:(...a)=>calls.push([k,...a])});
 const mark=fx.accept(rec.event,rec.room,'P1',true);
 const diag=fx.draw(ctx,500,310,{...rec.visual,time:at},room,'P1',enabled,mark);
 return {diag,calls};
}
(async()=>{
 await init();const nearOn=run('near',true),nearOff=run('near',false),farOn=run('far',true),farOff=run('far',false);
 for(const [a,b] of [[nearOn,nearOff],[farOn,farOff]]){assert.deepEqual(a.after,b.after,'exact ON/OFF body velocities, cooldown, energy and skill count');assert.deepEqual(a.before,b.before);assert(!b.event.leviathanPull);assert(a.event.leviathanPull);}
 const pulled=nearOn.event.leviathanPull.pulled;assert.deepEqual(pulled.map(p=>p.id),['bot0','bot1']);
 close(nearOn.delta[1][0],-2);close(nearOn.delta[1][2],0);close(nearOn.delta[2][0],0);close(nearOn.delta[2][2],2);assert.deepEqual(nearOn.delta[3],[0,0,0]);
 for(const p of pulled){const i=members.findIndex(m=>m.id===p.id);close(p.dx,nearOn.delta[i][0]);close(p.dz,nearOn.delta[i][2]);}
 assert.equal(farOn.event.leviathanPull.pulled.length,0);assert(farOn.delta.every(v=>v.every(x=>x===0)));
 const n=paint(nearOn),f=paint(farOn);assert.deepEqual(n.diag.marks.map(p=>p.id),['bot0','bot1']);assert(n.diag.marks.every(p=>p.type==='pull'));assert.deepEqual(f.diag.marks.map(p=>[p.id,p.type]),[['P1','empty']]);assert.equal(n.calls.filter(c=>c[0]==='stroke').length,8);assert.equal(f.calls.filter(c=>c[0]==='stroke').length,2);
 assert.deepEqual(paint(nearOn,false).calls,[]);assert.deepEqual(paint(nearOn,true,3.33).calls,[]);assert.deepEqual(paint(nearOn,true,3.1,{...nearOn.room,round:2}).calls,[]);
 assert.equal(fx.accept(nearOn.event,nearOn.room,'P1',false),null);assert.equal(fx.accept({...nearOn.event,id:'bot0'},nearOn.room,'P1',true),null);assert.equal(fx.accept({...nearOn.event,leviathanPull:undefined},nearOn.room,'P1',true),null);
 assert(!run('near',true,{chaos:true}).event.leviathanPull);assert(!run('near',true,{bots:2}).event.leviathanPull);
 assert.equal(fx.keyText({cool:11}),'冷卻 11.0s');assert.equal(fx.keyText({cool:0}),'必殺技');
 const html=fs.readFileSync('public/index.html','utf8'),client=fs.readFileSync('public/client.js','utf8'),server=fs.readFileSync('server.js','utf8');assert(/<input id="leviathanPullTrial" type="checkbox">/.test(html));assert(client.includes("type==='burst'&&pullTrial()?{leviathanPull:true}"));assert(server.includes("if(msg.burst)skill(r,p,msg.leviathanPull===true)"));
 const result={near:{delta:nearOn.delta,receipt:pulled,paint:n.diag},empty:{delta:farOn.delta,receipt:farOn.event.leviathanPull.pulled,paint:f.diag},cooldown:nearOn.after[0].cool,energyCost:2.8,exactOnOff:true,offDraw:false,scopeAndExpiry:true,defaultOff:true};
 console.log('RC1180_FIXED '+JSON.stringify(result));console.log('RC1180_PASS');
})().catch(e=>{console.error(e);process.exitCode=1;});
