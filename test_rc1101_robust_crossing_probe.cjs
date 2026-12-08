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
 const row={top,aim,time,accepted,proof,anyContact:events.some(e=>e.kind==='hit'&&((e.id==='P1'&&e.otherId==='bot0')||(e.id==='bot0'&&e.otherId==='P1'))),preContact:events.some(e=>e.kind==='hit'&&e.at<time),earlyRail:events.some(e=>e.kind==='rail'&&e.at<=time+.75),min:Number.isFinite(min)?+min.toFixed(2):null,pre,after,hit:hit&&{at:hit.at,rebound:hit.contact.rebound,amount:hit.amount,chargedIds:hit.chargedIds},observations};
 e.free(r);Object.assign(A,original);return row;
}


// Cross-check both actual opponents from the prior runs, including the
// Fox wrong-angle ricochet at 1.6s. No changes to contact or thrust.
const TOPS_TEST=['lynx','fox'];
const candidates=[];
function seam(idle){
 const o=idle.observations;for(let i=1;i<o.length;i++){const a=o[i-1],b=o[i],r1=Math.hypot(a.actors[1].x,a.actors[1].y),r2=Math.hypot(b.actors[1].x,b.actors[1].y);if(r1>64&&r2<=64)return a.t+(b.t-a.t)*(r1-64)/(r1-r2);}return null;
}
function tryRoute(layout){
 const idle=TOPS_TEST.map(top=>sample(layout,null,2,top));
 const seams=idle.map(seam);
 if(idle.some(x=>x.anyContact||x.earlyRail||x.min<45)||seams.some(x=>x===null||x<.60||x>1.50))return {layout,idle,seams,windows:[]};
 // Account for screen cadence and input overhead; compare both cuts at
 // wall-clock-reachable seam-relative times, not a single best frame.
 const common=Math.max(...seams),start=Math.ceil((common+.35)*8)/8;
 const windows=[];
 for(const aim of [7,0]){
  const coarse=[start,start+.25,start+.50,start+.75].map(t=>({t,rows:TOPS_TEST.map(top=>sample(layout,aim,t,top))}));
  for(let i=0;i<2;i++){
   const chunk=coarse.slice(i,i+3);if(!chunk.every(x=>x.rows.every(r=>r.proof&&!r.preContact&&!r.earlyRail)))continue;
   const from=chunk[0].t,to=chunk[2].t;
   const dense=Array.from({length:5},(_,i)=>from+i*.125).flatMap(t=>TOPS_TEST.map(top=>sample(layout,aim,t,top)));
   if(!dense.every(r=>r.proof&&!r.preContact&&!r.earlyRail))continue;
   const wrong=Array.from({length:5},(_,i)=>from+i*.125).flatMap(t=>TOPS_TEST.map(top=>sample(layout,(aim+4)%8,t,top)));
   if(!wrong.every(r=>r.accepted&&!r.anyContact&&!r.earlyRail))continue;
   windows.push({aim,from,to,dense,wrong});
  }
 }
 return {layout,idle,seams,windows};
}
(async()=>{await init();
 // Reuse actual fixed slanted line families; increase space behind the player
 // to avoid the immediate wrong-angle wall ricochet. Nothing reads player input.
 for(const angle of [145,155,165])for(const x of [3,3.8])for(const z of [-1.7,-.7,.3])for(const hx of [.4,.9,1.4])for(const hz of [1.35,1.8]){
  const v=tryRoute({x,z,angle,hx,hz});candidates.push(v);
 }
 const good=candidates.filter(v=>v.windows.length).sort((a,b)=>b.windows.length-a.windows.length||Math.min(...b.idle.map(x=>x.min))-Math.min(...a.idle.map(x=>x.min)));
 const best=good[0],win=best?.windows[0];
 const compact=v=>({layout:v.layout,seams:v.seams,idle:v.idle.map(x=>({top:x.top,min:x.min,anyContact:x.anyContact,earlyRail:x.earlyRail})),windows:v.windows.map(x=>({aim:x.aim,from:x.from,to:x.to}))});
 console.log('RC1101_ROBUST_RANK '+JSON.stringify(good.slice(0,12).map(compact)));
 fs.mkdirSync('captures-nextgen/rc1101-robust',{recursive:true});
 fs.writeFileSync('captures-nextgen/rc1101-robust/results.json',JSON.stringify({count:candidates.length,good:good.map(compact),best},null,2));
 if(!best){console.log('RC1101_ROBUST_GATE '+JSON.stringify({pass:false,count:candidates.length}));return;}
 const selected={layout:best.layout,window:{aim:win.aim,from:win.from,to:win.to},seams:best.seams,idle:best.idle.map(x=>({top:x.top,min:x.min,anyContact:x.anyContact})),dense:win.dense.map(({observations,...r})=>r),wrong:win.wrong.map(({observations,...r})=>r)};
 console.log('RC1101_ROBUST_SELECTED '+JSON.stringify(selected));
 fs.writeFileSync('captures-nextgen/rc1101-robust/selected-opening.cjs',TEMPLATE.replace('__ROUTE__',JSON.stringify(best.layout)));
 fs.writeFileSync('captures-nextgen/rc1101-robust/selected.json',JSON.stringify(selected,null,2));
 console.log('RC1101_ROBUST_GATE '+JSON.stringify({pass:true,count:candidates.length,layout:best.layout,window:selected.window}));
})().catch(e=>{console.error(e);process.exitCode=1;});
