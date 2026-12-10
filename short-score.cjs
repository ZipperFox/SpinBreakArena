'use strict';
// Score rules consume real engine events only. No solver/AI changes.
const SECONDS=20,GOAL=2;
const eligible=r=>!r.practice&&r.arena==='colosseum'&&r.players.length===1&&(r.bots===1||(r.bots===2&&r.shortOpponent==='dual'&&r.chaos===false))&&!r.duelExchange&&!r.launchObserve;
// Only confirmed engine KO reasons, never RPM, wobble or a transient lean.
const survivalEligible=r=>!!(r.shortMode===true&&eligible(r)&&r.chaos===false&&r.bots===1&&r.shortOpponent!=='dual'&&!r.forgeGateTrial);
const survivalActive=r=>survivalEligible(r)&&r.survivalTrial===true;
const stopped=p=>p?.alive===false&&['倒地停轉','停止轉動'].includes(p.koReason);
const deferStop=(r,p)=>survivalActive(r)&&stopped(p);
function create(ids){return {points:Object.fromEntries(ids.map(id=>[id,0])),charges:new Map(),awards:[],gateWinner:null,outcome:null};}
function publicState(s){return s?{seconds:SECONDS,goal:GOAL,points:{...s.points},awards:s.awards.slice(),outcome:s.outcome}:null;}
function observe(s,e,input){
 if(!s||s.outcome)return;
 const has=id=>Object.hasOwn(s.points,id);
 if(e.kind==='charge'&&has(e.id)){s.charges.set(e.id,{id:e.seq,at:e.at,dx:e.dx,dz:e.dz,requestId:input?.actor===e.id?input.requestId:null,used:false});return;}
 if(e.kind==='ko'&&e.gateConfirmed===true&&has(e.id)&&has(e.lastContact?.otherId)&&e.lastContact.otherId!==e.id){s.gateWinner=e.lastContact.otherId;return;}
 if(e.kind!=='hit'||e.counterBy||e.chargedIds?.length!==1||!has(e.id)||!has(e.otherId)||e.id===e.otherId||s.gateWinner||Object.values(s.points).some(n=>n>=GOAL))return;
 const id=e.chargedIds[0],other=id===e.id?e.otherId:id===e.otherId?e.id:null,q=s.charges.get(id);
 if(!other||!q||q.used||e.at<q.at||e.at-q.at>.7501||e.force<=0||!(e.contact?.approach>0))return;
 const sign=id===e.id?1:-1,nx=sign*e.dx,ny=sign*e.dz,vel=id===e.id?e.contact.before:e.contact.otherBefore;
 if(![nx,ny,q.dx,q.dz,...(vel||[])].every(Number.isFinite)||!Array.isArray(vel)||vel.length!==2||q.dx*nx+q.dz*ny<=0||vel[0]*nx+vel[1]*ny<=0)return;
 q.used=true;s.points[id]++;
 const award={id,otherId:other,hitSeq:e.seq,chargeSeq:q.id,requestId:q.requestId,at:e.at,chargeAt:q.at,points:s.points[id],directionDot:q.dx*nx+q.dz*ny,approach:e.contact.approach};
 s.awards.push(award);return award;
}
function finish(s,reason,fighters=null){
 if(s.outcome)return s.outcome;
 const entries=Object.entries(s.points).sort((a,b)=>b[1]-a[1]);
 // Preserve gate and score-goal precedence. Only the new private trial
 // supplies the complete same-substep authoritative fighter roster.
 if(!s.gateWinner&&entries[0][1]<GOAL&&Array.isArray(fighters)&&fighters.length===2&&entries.length===2&&new Set(fighters.map(p=>p.id)).size===2&&fighters.every(p=>Object.hasOwn(s.points,p.id))){
  const stoppedActors=fighters.filter(stopped),alive=fighters.filter(p=>p.alive===true);
  if(stoppedActors.length===2)return s.outcome={winnerId:null,draw:true,reason:'double-stop'};
  if(stoppedActors.length===1&&alive.length===1)return s.outcome={winnerId:alive[0].id,draw:false,reason:'survival'};
 }
 const winnerId=s.gateWinner||(entries[0][1]>entries[1][1]?entries[0][0]:null);
 return s.outcome={winnerId,draw:!winnerId,reason:s.gateWinner?'gate':entries[0][1]>=GOAL?'goal':reason};
}
module.exports={SECONDS,GOAL,eligible,survivalEligible,survivalActive,deferStop,create,publicState,observe,finish};
