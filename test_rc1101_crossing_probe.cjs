'use strict';
// Diagnostics only: actual Rapier engine, unchanged RC1.100 first. No
// teleport/velocity setter, no contact fixture and no synthetic hit.
const {TOPS,PARTS}=require('./server'),{init,makeEngine}=require('./physics3d');
const A=require('./short-arcade-opening.cjs'),SHORT=require('./short-score.cjs'),LINE=require('./short-line-control.cjs');
const fs=require('node:fs');
const original={spawn:A.spawn,step:A.step};
const Module=require('node:module');
const TEMPLATE="'use strict';\n// Product route template. Fixed initial conditions and forward thrust only.\n// No target, steering to player, snapping, lateral correction or speed increase.\nconst SPEED=2.6,ACCEL=5,END=2.65;\nconst ROUTE=__ROUTE__;\nconst H={x:Math.cos(ROUTE.angle*Math.PI/180),z:Math.sin(ROUTE.angle*Math.PI/180)};\nfunction eligible(r,m){return !!(r.shortMode&&!r.practice&&r.arena==='colosseum'&&!r.duelExchange&&!r.launchObserve&&m.length===2&&m.filter(p=>p.bot).length===1);}\nfunction spawn(bot){return bot?{x:ROUTE.x,z:ROUTE.z,vx:SPEED*H.x,vz:SPEED*H.z}:{x:ROUTE.hx,z:ROUTE.hz,vx:.3,vz:-.12};}\nfunction stop(r,p,reason){if(p?.arcadeOpening&&!p.arcadeOpening.ended){p.arcadeOpening.ended=true;p.arcadeOpening.reason=reason;p.arcadeOpening.endedAt=r.age;}}\nfunction active(r,p){if(!r.shortScore||!p.bot||!p.arcadeOpening||p.arcadeOpening.ended)return false;if(r.age>=END||!p.alive||p.fallen||p.railTimer>0||p.stunUntil>r.age||p.spinEnergy<=10){stop(r,p,'completed-or-interrupted');return false;}return true;}\nfunction step(r,p,dt){if(!active(r,p))return;const b=p.body,v=b.linvel();const d=Math.min(ACCEL*dt,Math.max(0,SPEED-v.x*H.x-v.z*H.z));if(d>0){const m=b.mass();b.applyImpulse({x:d*H.x*m,y:0,z:d*H.z*m},true);p.arcadeOpening.steps++;}}\nmodule.exports={eligible,spawn,stop,active,step,SPEED,ACCEL,END,ROUTE,H};\n";
function routeModule(route){const m=new Module('rc1101-route',module);m.filename=__filename;m.paths=module.paths;m._compile(TEMPLATE.replace('__ROUTE__',JSON.stringify(route)),__filename);return m.exports;}
function useRoute(route){const m=routeModule(route);A.spawn=m.spawn;A.step=m.step;}
const members=[{id:'P1',name:'P1',top:'phoenix',build:{ratchet:'wide7',bit:'taper',core:'alloy',paint:null},launch:{angle:-30,power:100,lane:1}},{id:'bot0',name:'bot0',top:'lynx',build:{ratchet:'heavy5',bit:'rush'},launch:{angle:-16,power:78,lane:-1},bot:true}];
const times=[1.0,1.25,1.50,1.75,2.00,2.25],aims=[0,7];
function sample(layout,aim,time){
 useRoute(layout);
 const events=[];let n=0;
 const e=makeEngine(TOPS,PARTS,{event:(r,kind,msg,id,amount,extra={})=>{const ev={kind,id,amount,...extra,at:+r.age.toFixed(4),seq:String(++n)};events.push(ev);SHORT.observe(r.shortScore,ev,r.shortInput);},ko:(r,p,why)=>{p.alive=false;p.koReason=why;p.body.setEnabled(false);},finish:r=>{r.status='results';}});
 const r={arena:'colosseum',status:'playing',age:0,shortMode:true,players:[members[0]],bots:1,chaos:false,round:1};
 r.fighters=e.create(r,members.map(p=>({...p,build:{...p.build},launch:{...p.launch}})));r.shortScore=SHORT.create(members.map(p=>p.id));
 const p=r.fighters[0],b=r.fighters[1];let accepted=false,charged=false,min=Infinity,pre=null,after=null,observations=[];
 const snap=()=>{const s=e.snapshot(r);return s.fighters.map(f=>({x:f.x,y:f.y,vx:f.vx,vy:f.vy,rpm:f.rpm,rail:f.rail,alive:f.alive}));};
 for(let i=0;i<110&&r.status==='playing';i++){
  if(aim!==null&&!charged&&r.age>=time-.25-1e-6){p.input.lightAim=aim;p.input.lightLease=r.age+LINE.LEASE;}
  if(aim!==null&&!charged&&r.age>=time-1e-6){pre=snap();r.shortInput={actor:p.id,requestId:'probe'};accepted=e.charge(r,p,b.id,aim);r.shortInput=null;after=snap();charged=true;p.input.lightAim=null;}
  e.tick(r,1/30);
  if(i%6===0)observations.push({t:+r.age.toFixed(3),actors:snap()});
  if((charged||aim===null)&&r.age<=time+.79){const a=p.body.translation(),q=b.body.translation();min=Math.min(min,Math.hypot(a.x-q.x,a.z-q.z)*40);}
  if(r.age>=time+.80)break;
 }
 const charge=events.find(x=>x.kind==='charge'&&x.id==='P1'),award=r.shortScore.awards.find(x=>x.id==='P1'),hit=award&&events.find(x=>x.seq===award.hitSeq);
 const proof=!!(accepted&&charge&&hit&&hit.impactTier==='heavy'&&hit.contact.rebound>0&&hit.chargedIds?.length===1&&award.requestId==='probe'&&hit.at-charge.at<=.7501);
 const row={aim,time,accepted,proof,anyContact:events.some(e=>e.kind==='hit'&&((e.id==='P1'&&e.otherId==='bot0')||(e.id==='bot0'&&e.otherId==='P1'))),preContact:events.some(e=>e.kind==='hit'&&e.at<time),earlyRail:events.some(e=>e.kind==='rail'&&e.at<=time+.75),min:Number.isFinite(min)?+min.toFixed(2):null,pre,after,hit:hit&&{at:hit.at,rebound:hit.contact.rebound,amount:hit.amount,chargedIds:hit.chargedIds},observations};
 e.free(r);Object.assign(A,original);return row;
}

// Test cross-approach, not a new batch of player-only stations. All routes
// begin in the right/front quadrant and point leftward with a diagonal z component.
function assess(layout){
 const idle=sample(layout,null,2.0);
 if(idle.anyContact||idle.earlyRail||idle.min<45)return {layout,idle,rows:[],windows:[]};
 const rows=aims.flatMap(aim=>times.map(t=>sample(layout,aim,t)));
 const windows=aims.flatMap(aim=>{const a=rows.filter(x=>x.aim===aim);return a.slice(0,-2).flatMap((x,i)=>a.slice(i,i+3).every(y=>y.proof&&!y.preContact&&!y.earlyRail)?[{aim,from:x.time,to:a[i+2].time}]:[]);});
 return {layout,idle,rows,windows};
}
(async()=>{await init();const candidates=[];
 // Three launch-line families: left/up, left/down shallow, left/down steep.
 // Player stations are fixed per family, no input-dependent spawn or steering.
 for(const angle of [145,155,165,195,205,215])for(const x of [3.0,3.8])for(const z of [-1.7,-.7,.3])for(const [hx,hz] of [[-1.0,1.8],[.4,1.6]]){
  const v=assess({x,z,angle,hx,hz});candidates.push(v);
 }
 const ranked=candidates.filter(v=>v.windows.length).sort((a,b)=>b.windows.length-a.windows.length||b.rows.filter(x=>x.proof).length-a.rows.filter(x=>x.proof).length);
 const compact=v=>({layout:v.layout,idle:{min:v.idle.min,anyContact:v.idle.anyContact,earlyRail:v.idle.earlyRail},windows:v.windows,successes:v.rows.filter(x=>x.proof).map(x=>({aim:x.aim,time:x.time,hit:x.hit,min:x.min}))});
 console.log('RC1101_CROSS_RANK '+JSON.stringify((ranked.length?ranked:candidates.sort((a,b)=>b.rows.filter(x=>x.proof).length-a.rows.filter(x=>x.proof).length)).slice(0,12).map(compact)));
 let selected=null;
 for(const v of ranked){for(const w of v.windows){
  // Intermediate eighth-second probes: 5 independent timings over .5 s.
  const dense=Array.from({length:5},(_,i)=>sample(v.layout,w.aim,w.from+i*.125));
  const wrong=[w.from,(w.from+w.to)/2,w.to].map(t=>sample(v.layout,(w.aim+4)%8,t));
  if(dense.every(x=>x.proof&&!x.preContact&&!x.earlyRail)&&wrong.every(x=>x.accepted&&!x.anyContact&&!x.earlyRail)){
   selected={layout:v.layout,window:w,dense,wrong,idle:v.idle};break;
  }
 }if(selected)break;}
 fs.mkdirSync('captures-nextgen/rc1101-cross',{recursive:true});
 fs.writeFileSync('captures-nextgen/rc1101-cross/physics.json',JSON.stringify({candidates,selected},null,2));
 if(!selected){console.log('RC1101_CROSS_GATE '+JSON.stringify({pass:false,count:candidates.length,windows:ranked.length}));return;}
 console.log('RC1101_CROSS_SELECTED '+JSON.stringify(selected));
 fs.writeFileSync('captures-nextgen/rc1101-cross/selected-opening.cjs',TEMPLATE.replace('__ROUTE__',JSON.stringify(selected.layout)));
 fs.writeFileSync('captures-nextgen/rc1101-cross/selected.json',JSON.stringify({layout:selected.layout,window:selected.window},null,2));
 console.log('RC1101_CROSS_GATE '+JSON.stringify({pass:true,layout:selected.layout,window:selected.window}));
})().catch(e=>{console.error(e);process.exitCode=1;});
