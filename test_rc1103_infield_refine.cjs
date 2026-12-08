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
function sample(layout,aim,time,top='lynx'){
 members[1].top=top;
 A.spawn=bot=>{const q=original.spawn(bot);return {...q,x:q.x+layout.dx,z:q.z+layout.dz};};
 const events=[];let n=0;
 const e=makeEngine(TOPS,PARTS,{event:(r,kind,msg,id,amount,extra={})=>{const ev={kind,id,amount,...extra,at:+r.age.toFixed(4),seq:String(++n),state:r.fighters.map(f=>{const q=f.body.translation(),v=f.body.linvel();return {id:f.id,x:q.x*40,y:q.z*40,vx:v.x*40,vy:v.z*40,rail:f.railTimer,side:f.railExitObservation?.side};})};events.push(ev);SHORT.observe(r.shortScore,ev,r.shortInput);},ko:(r,p,why)=>{p.alive=false;p.koReason=why;p.body.setEnabled(false);},finish:r=>{r.status='results';}});
 const r={arena:'colosseum',status:'playing',age:0,shortMode:true,players:[members[0]],bots:1,chaos:false,round:1};
 r.fighters=e.create(r,members.map(p=>({...p,build:{...p.build},launch:{...p.launch}})));r.shortScore=SHORT.create(members.map(p=>p.id));
 const p=r.fighters[0],b=r.fighters[1];let accepted=false,charged=false,min=Infinity,pre=null,after=null,observations=[];
 const snap=()=>{const s=e.snapshot(r);return s.fighters.map(f=>({x:f.x,y:f.y,vx:f.vx,vy:f.vy,rpm:f.rpm,rail:f.rail,alive:f.alive}));};
 for(let i=0;i<110&&r.status==='playing';i++){
  if(aim!==null&&!charged&&r.age>=time-.25-1e-6){p.input.lightAim=aim;p.input.lightLease=r.age+LINE.LEASE;}
  if(aim!==null&&!charged&&r.age>=time-1e-6){pre=snap();r.shortInput={actor:p.id,requestId:'probe'};accepted=e.charge(r,p,b.id,aim);r.shortInput=null;after=snap();charged=true;p.input.lightAim=null;}
  e.tick(r,1/30);
  observations.push({t:+r.age.toFixed(3),actors:snap()});
  if((charged||aim===null)&&r.age<=time+.79){const a=p.body.translation(),q=b.body.translation();min=Math.min(min,Math.hypot(a.x-q.x,a.z-q.z)*40);}
  if(r.age>=Math.max(2.65,time+.80))break;
 }
 const charge=events.find(x=>x.kind==='charge'&&x.id==='P1'),award=r.shortScore.awards.find(x=>x.id==='P1'),hit=award&&events.find(x=>x.seq===award.hitSeq);
 const proof=!!(accepted&&charge&&hit&&hit.impactTier==='heavy'&&hit.contact.rebound>0&&hit.chargedIds?.length===1&&award.requestId==='probe'&&hit.at-charge.at<=.7501);
 const row={top,aim,time,accepted,proof,events,chargeAt:charge?.at,railEvents:events.filter(x=>x.kind==='rail'),wall:events.filter(e=>e.kind==='wall'&&e.id==='P1'&&e.at>=time&&e.at<=time+.7501),anyContact:events.some(e=>e.kind==='hit'&&((e.id==='P1'&&e.otherId==='bot0')||(e.id==='bot0'&&e.otherId==='P1'))),preContact:events.some(e=>e.kind==='hit'&&e.at<time),earlyRail:events.some(e=>e.kind==='rail'&&e.at<=2.65),min:Number.isFinite(min)?+min.toFixed(2):null,pre,after,hit:hit&&{at:hit.at,rebound:hit.contact.rebound,amount:hit.amount,chargedIds:hit.chargedIds},observations};
 e.free(r);Object.assign(A,original);return row;
}




const offsets=[-.15,0,.15].flatMap(dx=>[-1.25,-1.10,-.90,-.75].map(dz=>({dx,dz})));
const grid=[1.25,1.375,1.5,1.625,1.75,1.875];
const good=r=>r.proof&&!r.earlyRail&&!r.preContact&&!r.wall.length;
const miss=r=>r.accepted&&!r.anyContact&&!r.earlyRail&&!r.wall.length;
const summary=r=>({top:r.top,aim:r.aim,time:r.time,chargeAt:r.chargeAt,proof:r.proof,earlyRail:r.earlyRail,preContact:r.preContact,anyContact:r.anyContact,min:r.min,hit:r.hit,railEvents:r.railEvents,wall:r.wall});
(async()=>{await init();const baseline=[]; // baseline already captured in previous diagnostic; no repeat.
console.log('RC1103_BASELINE '+JSON.stringify(baseline.map(summary)));
const candidates=[];
for(const offset of offsets){
 const idle=sample(offset,null,2,'glacier');
 if(idle.anyContact||idle.earlyRail||idle.min<45){candidates.push({offset,idle:summary(idle),windows:[]});continue;}
 const rows=grid.map(t=>sample(offset,0,t,'glacier'));
 const windows=[];
 for(let i=0;i+4<rows.length;i++){
  const block=rows.slice(i,i+5);if(!block.every(good))continue;
  const wrong=block.map(r=>sample(offset,7,r.time,'glacier'));if(!wrong.every(miss))continue;
  windows.push({from:block[0].time,to:block.at(-1).time,rows:block,wrong});
 }
 candidates.push({offset,idle,rows,windows});
}
const ranked=candidates.filter(c=>c.windows.length).sort((a,b)=>b.windows.length-a.windows.length||Math.hypot(a.offset.dx,a.offset.dz)-Math.hypot(b.offset.dx,b.offset.dz));
console.log('RC1103_RANK '+JSON.stringify((ranked.length?ranked:candidates).map(c=>({offset:c.offset,good:c.rows?.filter(good).map(r=>r.time)||[],windows:c.windows.map(w=>({from:w.from,to:w.to})),idleMin:c.idle.min}))));
let best=null;
for(const c of ranked){for(const w of c.windows){
 const idleOther=['lynx','fox'].map(top=>sample(c.offset,null,2,top));
 const other=['lynx','fox'].flatMap(top=>w.rows.map(r=>sample(c.offset,0,r.time,top)));
 const wrongOther=['lynx','fox'].flatMap(top=>w.rows.map(r=>sample(c.offset,7,r.time,top)));
 if(idleOther.every(r=>!r.anyContact&&!r.earlyRail&&r.min>=45)&&other.every(good)&&wrongOther.every(miss)){best={offset:c.offset,window:{from:w.from,to:w.to},idle:c.idle,idleOther,rows:w.rows,wrong:w.wrong,other,wrongOther};break;}
}if(best)break;}
fs.mkdirSync('captures-nextgen/rc1103-space-refined',{recursive:true});fs.writeFileSync('captures-nextgen/rc1103-space-refined/diagnostic.json',JSON.stringify({baseline,candidates,best},null,2));
if(best){
 // The two cues precede the tested charge interval by the measured display-to-server
 // delay; choose actual ground samples rather than ideal direction × time.
 const times=[best.window.from-.50,best.window.from-.20];
 const marks=times.map(t=>{const o=best.idle.observations.reduce((a,b)=>Math.abs(b.t-t)<Math.abs(a.t-t)?b:a);return {t:o.t,x:o.actors[1].x,y:o.actors[1].y};});
 console.log('RC1103_SELECTED '+JSON.stringify({offset:best.offset,window:best.window,marks,rows:best.rows.map(summary),wrong:best.wrong.map(summary),other:best.other.map(summary),wrongOther:best.wrongOther.map(summary)}));
}
console.log('RC1103_SPACE_GATE '+JSON.stringify({pass:!!best,count:candidates.length,glacierWindows:ranked.length}));
})().catch(e=>{console.error(e);process.exitCode=1;});
