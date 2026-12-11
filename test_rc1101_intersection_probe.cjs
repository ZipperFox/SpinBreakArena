'use strict';
// Diagnostics only: actual Rapier engine, unchanged RC1.100 first. No
// teleport/velocity setter, no contact fixture and no synthetic hit.
const {TOPS,PARTS}=require('./server'),{init,makeEngine}=require('./physics3d');
const A=require('./short-arcade-opening.cjs'),SHORT=require('./short-score.cjs'),LINE=require('./short-line-control.cjs');
const fs=require('node:fs');
const original=A.spawn;
const members=[{id:'P1',name:'P1',top:'phoenix',build:{ratchet:'wide7',bit:'taper',core:'alloy',paint:null},launch:{angle:-30,power:100,lane:1}},{id:'bot0',name:'bot0',top:'lynx',build:{ratchet:'heavy5',bit:'rush'},launch:{angle:-16,power:78,lane:-1},bot:true}];
const times=[1.25,1.50,1.75,2.00,2.25],aims=[0,7];
function sample(layout,aim,time){
 A.spawn=bot=>({...original(bot),...(bot?layout.bot:layout.human)});
 const events=[];let n=0;
 const e=makeEngine(TOPS,PARTS,{event:(r,kind,msg,id,amount,extra={})=>{const ev={kind,id,amount,...extra,at:+r.age.toFixed(4),seq:String(++n)};events.push(ev);SHORT.observe(r.shortScore,ev,r.shortInput);},ko:(r,p,why)=>{p.alive=false;p.koReason=why;p.body.setEnabled(false);},finish:r=>{r.status='results';}});
 const r={arena:'colosseum',status:'playing',age:0,shortMode:true,players:[members[0]],bots:1,chaos:false,round:1};
 r.fighters=e.create(r,members.map(p=>({...p,build:{...p.build},launch:{...p.launch}})));r.shortScore=SHORT.create(members.map(p=>p.id));
 const p=r.fighters[0],b=r.fighters[1];let accepted=false,charged=false,min=Infinity,pre=null,after=null,observations=[];
 const snap=()=>{const s=e.snapshot(r);return s.fighters.map(f=>({x:f.x,y:f.y,vx:f.vx,vy:f.vy,rpm:f.rpm,rail:f.rail,alive:f.alive}));};
 for(let i=0;i<110&&r.status==='playing';i++){
  if(!charged&&r.age>=time-.25-1e-6){p.input.lightAim=aim;p.input.lightLease=r.age+LINE.LEASE;}
  if(!charged&&r.age>=time-1e-6){pre=snap();r.shortInput={actor:p.id,requestId:'probe'};accepted=e.charge(r,p,b.id,aim);r.shortInput=null;after=snap();charged=true;p.input.lightAim=null;}
  e.tick(r,1/30);
  if(i%6===0)observations.push({t:+r.age.toFixed(3),actors:snap()});
  if(charged&&r.age<=time+.79){const a=p.body.translation(),q=b.body.translation();min=Math.min(min,Math.hypot(a.x-q.x,a.z-q.z)*40);}
  if(r.age>=time+.80)break;
 }
 const charge=events.find(x=>x.kind==='charge'&&x.id==='P1'),award=r.shortScore.awards.find(x=>x.id==='P1'),hit=award&&events.find(x=>x.seq===award.hitSeq);
 const proof=!!(accepted&&charge&&hit&&hit.impactTier==='heavy'&&hit.contact.rebound>0&&hit.chargedIds?.length===1&&award.requestId==='probe'&&hit.at-charge.at<=.7501);
 const row={aim,time,accepted,proof,min:Number.isFinite(min)?+min.toFixed(2):null,pre,after,hit:hit&&{at:hit.at,rebound:hit.contact.rebound,amount:hit.amount,chargedIds:hit.chargedIds},observations};
 e.free(r);A.spawn=original;return row;
}
function assess(layout){const rows=aims.flatMap(aim=>times.map(t=>sample(layout,aim,t)));const windows=aims.flatMap(aim=>{const a=rows.filter(x=>x.aim===aim);return a.slice(0,-2).flatMap((x,i)=>a.slice(i,i+3).every(y=>y.proof)?[{aim,from:x.time,to:a[i+2].time}]:[]);});return {layout,rows,windows};}
(async()=>{await init();const baseline=assess({id:'RC1.100',human:{},bot:{}});const summary=x=>({layout:x.layout,windows:x.windows,rows:x.rows.map(({observations,...r})=>r)});console.log('RC1101_BASE '+JSON.stringify(summary(baseline)));
 const candidates=[];if(!baseline.windows.length){
 // Trial spawn positions only, retaining the same AI speed, heading, thrust,
 // collision engine and score. This is never called by the game.
 for(const x of [0.4,1.0,1.6,2.2,2.8])for(const z of [.8,1.25,1.7,2.15,2.6]){
  const v=assess({id:'station-'+x+'-'+z,human:{x,z},bot:{}});candidates.push(v);
 }
 }
 const ranked=candidates.map(v=>({layout:v.layout,windows:v.windows,successes:v.rows.filter(x=>x.proof).map(x=>({aim:x.aim,time:x.time,hit:x.hit,min:x.min})),misses:v.rows.filter(x=>!x.proof).map(x=>({aim:x.aim,time:x.time,min:x.min}))})).sort((a,b)=>b.windows.length-a.windows.length||b.successes.length-a.successes.length);
 console.log('RC1101_RANK '+JSON.stringify(ranked.slice(0,8)));
 const best=ranked[0];if(best?.windows.length){const v=candidates.find(x=>x.layout.id===best.layout.id);const wrong=v.windows.flatMap(w=>[w.from,(w.from+w.to)/2,w.to].map(t=>sample(v.layout,(w.aim+4)%8,t)));console.log('RC1101_BEST '+JSON.stringify({layout:v.layout,windows:v.windows,rows:v.rows,wrong}));}
 fs.mkdirSync('captures-nextgen/rc1101-physics',{recursive:true});fs.writeFileSync('captures-nextgen/rc1101-physics/results.json',JSON.stringify({baseline,candidates},null,2));
})().catch(e=>{console.error(e);process.exitCode=1;});
