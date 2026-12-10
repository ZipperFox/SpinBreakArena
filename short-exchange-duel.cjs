'use strict';
const WINDOW=.95;
const eligible=r=>!!(r.shortMode===true&&!r.practice&&r.arena==='colosseum'&&r.chaos===false&&r.players?.length===1&&r.players[0].top==='phoenix'&&r.bots===1&&r.shortOpponent==='pursuit'&&!r.duelExchange&&!r.launchObserve&&!r.forgeGateTrial);
const active=r=>eligible(r)&&r.exchangeTrial===true;
const scope=(r,p)=>active(r)&&!p.bot&&p.top==='phoenix'&&r.players[0].id===p.id;
const norm=(x,z)=>{const d=Math.hypot(x,z);return d>1e-6?[x/d,z/d]:[0,0];};
const ready=(r,p)=>p.alive&&!p.fallen&&!p.launchPending&&p.railTimer<=0&&p.stunUntil<=r.age&&p.spin>=13;
function ringState(r,p){return !scope(r,p)||!p.alive||r.status!=='playing'?null:p.exchangeRing?(p.exchangeRing.used||r.age>p.exchangeRing.until?'spent':'armed'):'ready';}
function block(r,p){return r.status!=='playing'?'not-playing':!p.alive?'not-alive':p.exchangeRing?'cooldown':!ready(r,p)?'blocked':null;}
function arm(r,p,event){if(!scope(r,p)||block(r,p))return false;p.exchangeRing={at:r.age,until:r.age+WINDOW,used:false,requestId:r.shortInput?.requestId??null};const pos=p.body.translation();event(r,'exchange_ring','',p.id,0,{x:pos.x*40,y:pos.z*40,ring:{...p.exchangeRing}});return true;}
// One bounded impulse per commitment. No position setter or pursuit force.
function impulse(p,n,speed,budget){const v=p.body.linvel(),dx=n[0]*speed-v.x,dz=n[1]*speed-v.z,scale=Math.min(1,budget/Math.max(.00001,Math.hypot(dx,dz))),m=p.body.mass();p.body.applyImpulse({x:dx*scale*m,y:0,z:dz*scale*m},true);return {before:[v.x,v.z],delta:[dx*scale,dz*scale],heading:n};}
function ai(r,p,q,event){
 if(!active(r)||!p.bot)return false;
 if(p.arcadeOpening)p.arcadeOpening.ended=true;
 if(!q?.alive)return true;
 const a=p.body.translation(),b=q.body.translation(),v=p.body.linvel(),dist=Math.hypot(b.x-a.x,b.z-a.z),toward=norm(b.x-a.x,b.z-a.z),can=ready(r,p);
 const plan=p.exchangePlan??={phase:'wait',number:0,since:r.age,contactAt:null,minDistance:Infinity};
 const emit=(kind,extra={})=>event(r,kind,'',p.id,0,{x:a.x*40,y:a.z*40,exchange:{number:plan.number,phase:plan.phase,distance:dist,...extra}});
 const phase=name=>{plan.phase=name;plan.since=r.age;};
 if(plan.phase==='wait'){
  if(can&&dist>=1.6&&dist<=7.5){plan.number++;plan.heading=toward;plan.contactAt=null;plan.minDistance=dist;phase('windup');p.windup={kind:'exchange',start:r.age,until:r.age+.55,dx:toward[0],dz:toward[1],targetId:q.id};emit('exchange_windup',{heading:toward});}
 }else if(plan.phase==='windup'){
  if(!can){p.windup=null;phase('wait');emit('exchange_cancel');}
  else if(r.age-plan.since>=.55){p.windup=null;const result=impulse(p,plan.heading,5.0,4.8);phase('attack');plan.releaseAt=r.age;emit('exchange_attack',result);}
 }else if(plan.phase==='attack'){
  plan.minDistance=Math.min(plan.minDistance,dist);
  if(p.lastContact?.otherId===q.id&&p.lastContact.at>=plan.releaseAt)plan.contactAt=p.lastContact.at;
  if(plan.contactAt!==null||plan.minDistance<2.3&&dist>plan.minDistance+.55||r.age-plan.since>=1.35){phase('recover');emit('exchange_pass',{contactAt:plan.contactAt,minDistance:plan.minDistance});}
 }else if(plan.phase==='recover'){
  if(r.age-plan.since>=.25&&can){const radial=v.x*toward[0]+v.z*toward[1];let result=null;
   if(dist<2.7||radial>-.65)result=impulse(p,[-toward[0],-toward[1]],3.2,3.0);
   phase('retreat');emit('exchange_retreat',{impulse:result,contactAt:plan.contactAt,minDistance:plan.minDistance});
  }
 }else if(plan.phase==='retreat'&&r.age-plan.since>=.65&&dist>=2.45&&can){phase('wait');emit('exchange_separated');}
 return true;
}
function contact(r,a,b,n,t,force,parrier){
 if(!active(r)||parrier||force<38||!a.alive||!b.alive||t.approach<1.5||t.alignment<.5||t.rebound<=0)return null;
 const owner=[a,b].find(p=>ringState(r,p)==='armed'),other=owner===a?b:a;
 if(!owner||!other.bot||owner.fallen||owner.railTimer>0||other.railTimer>0)return null;
 const sign=owner===a?1:-1,normal=[n[0]*sign,n[1]*sign],incoming=owner===a?t.otherBefore:t.before;
 if(!incoming?.every(Number.isFinite)||-(incoming[0]*normal[0]+incoming[1]*normal[1])<1.2)return null;
 const ma=owner.body.mass(),mb=other.body.mass(),j=6/(1/ma+1/mb),vel=p=>{const v=p.body.linvel();return [v.x,v.z];},beforeOwner=vel(owner),beforeOther=vel(other);
 owner.exchangeRing.used=true;owner.body.applyImpulse({x:-normal[0]*j,y:0,z:-normal[1]*j},true);other.body.applyImpulse({x:normal[0]*j,y:0,z:normal[1]*j},true);
 return {owner:owner.id,other:other.id,requestId:owner.exchangeRing.requestId,armedAt:owner.exchangeRing.at,number:other.exchangePlan?.number??null,normal,impulse:j,masses:[ma,mb],beforeOwner,beforeOther,afterOwner:vel(owner),afterOther:vel(other)};
}
function snapshot(r,p){if(!active(r))return {};if(p.bot){const q=p.exchangePlan;return {exchangePlan:q?{phase:q.phase,number:q.number,since:q.since,heading:q.heading||null}:null};}return {exchangeRing:ringState(r,p)};}
module.exports={eligible,active,scope,block,arm,contact,ai,snapshot,WINDOW};
