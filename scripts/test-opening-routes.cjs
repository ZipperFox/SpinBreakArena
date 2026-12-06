'use strict';
const {TOPS,PARTS}=require('../server'),{init,makeEngine}=require('../physics3d'),P=require('../practice-launch.cjs');
const assert=require('node:assert/strict');
const plans={central:{power:100,angle:35,lane:0},side:{power:100,angle:-30,lane:1}};
function trial(mode,opponents){
 const r={arena:'colosseum',status:'playing',chaos:false,age:0},events=[],trace=[];
 const engine=makeEngine(TOPS,PARTS,{event:(r,kind,msg,id,amount,extra)=>events.push({kind,id,amount,at:+r.age.toFixed(4),...extra}),ko:(r,p,reason)=>{p.alive=false;p.koReason=reason;p.body.setEnabled(false);},finish:r=>{r.status='results';}});
 const members=[{id:'you',name:'Phoenix',top:'phoenix',build:{...P.BUILD},launch:plans[mode],bot:false},...opponents.map(o=>({...o,build:{...P.BUILD},bot:false}))];
 try{
  r.fighters=engine.create(r,members);const initial=engine.snapshot(r).fighters;let entered=null,returned=null,lastRail=false,firstCentral=null;
  for(let i=0;i<240&&r.status==='playing'&&r.fighters[0].alive;i++){
   engine.tick(r,1/30);const s=engine.snapshot(r),p=s.fighters[0],radius=Math.hypot(p.x,p.y)/40;
   if(p.rail&&!lastRail&&!entered)entered={t:s.time,x:p.x,y:p.y};if(lastRail&&!p.rail&&entered&&!returned)returned={t:s.time,x:p.x,y:p.y};lastRail=p.rail;
   if(radius<1.5&&!firstCentral)firstCentral=s.time;
   trace.push({t:s.time,x:p.x,y:p.y,r:+radius.toFixed(3),rail:p.rail,alive:p.alive});
  }
  return {mode,launch:plans[mode],initial,firstContact:events.find(e=>e.kind==='hit'&&(e.id==='you'||e.otherId==='you'))||null,firstWall:events.find(e=>e.kind==='wall'&&e.id==='you')||null,entered,returned,firstCentral,trace};
 }finally{engine.free(r);}
}
(async()=>{await init();const results=[];
 for(const [label,roster] of [['fixed',P.RIVALS],['alternate-fixed',P.SIDE_RIVALS]]){for(let repeat=1;repeat<=2;repeat++){const a=trial('central',roster),b=trial('side',roster);assert.deepEqual(a.initial.slice(1),b.initial.slice(1));results.push({label,repeat,central:a,side:b});}}
 for(const {label,repeat,central,side} of results){const brief=({initial,trace,...x})=>({...x,initial:initial.map(p=>({id:p.id,top:p.top,x:p.x,y:p.y,vx:p.vx,vy:p.vy,launch:p.launch})),trace:trace.filter((_,i)=>i%10===0)});console.log('RC134_FIXED '+JSON.stringify({label,repeat,central:brief(central),side:brief(side)}));}
 const fs=require('node:fs');fs.mkdirSync('captures-nextgen/opening-routes',{recursive:true});fs.writeFileSync('captures-nextgen/opening-routes/fixed.json',JSON.stringify(results,null,2));
})().catch(e=>{console.error(e);process.exitCode=1;});
