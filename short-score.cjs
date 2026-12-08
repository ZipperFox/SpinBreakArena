'use strict';
// Score rules consume real engine events only. No solver/AI changes.
const SECONDS=20,GOAL=2;
const eligible=r=>!r.practice&&r.arena==='colosseum'&&r.players.length===1&&r.bots===1&&!r.duelExchange&&!r.launchObserve;
function create(ids){return {points:Object.fromEntries(ids.map(id=>[id,0])),charges:new Map(),awards:[],gateWinner:null,outcome:null};}
function publicState(s){return s?{seconds:SECONDS,goal:GOAL,points:{...s.points},awards:s.awards.slice(),outcome:s.outcome}:null;}
function observe(s,e,input){
 if(!s||s.outcome)return;
 const has=id=>Object.hasOwn(s.points,id);
 if(e.kind==='ignite'&&has(e.id)&&e.spinSmash?.mode==='ignite'&&e.spinSmash.owner===e.id&&input?.actor===e.id&&input.requestId===e.spinSmash.requestId){s.charges.set(e.id,{id:e.seq,at:e.at,requestId:input.requestId,mode:'ignite',used:false});return;}
 if(e.kind==='charge'&&has(e.id)){s.charges.set(e.id,{id:e.seq,at:e.at,dx:e.dx,dz:e.dz,requestId:input?.actor===e.id?input.requestId:null,used:false});return;}
 if(e.kind==='ko'&&e.gateConfirmed===true&&has(e.id)&&has(e.lastContact?.otherId)&&e.lastContact.otherId!==e.id){s.gateWinner=e.lastContact.otherId;return;}
 if(e.kind!=='hit'||e.counterBy||e.chargedIds?.length!==1||!has(e.id)||!has(e.otherId)||e.id===e.otherId||s.gateWinner||Object.values(s.points).some(n=>n>=GOAL))return;
 const id=e.chargedIds[0],other=id===e.id?e.otherId:id===e.otherId?e.id:null,q=s.charges.get(id);
 if(!other||!q||q.used||e.at<q.at||e.at-q.at>(q.mode==='ignite'?1.0001:.7501)||e.force<=0||!(e.contact?.approach>0))return;
 const sign=id===e.id?1:-1,nx=sign*e.dx,ny=sign*e.dz,vel=id===e.id?e.contact.before:e.contact.otherBefore;
 if(q.mode==='ignite'){const m=e.spinSmash;if(m?.mode!=='ignite'||m.owner!==id||m.requestId!==q.requestId||Math.abs(m.chargeAt-q.at)>.0001||e.impactTier!=='heavy'||!(e.contact.rebound>0))return;}
 else if(![nx,ny,q.dx,q.dz,...(vel||[])].every(Number.isFinite)||!Array.isArray(vel)||vel.length!==2||q.dx*nx+q.dz*ny<=0||vel[0]*nx+vel[1]*ny<=0)return;
 q.used=true;s.points[id]++;
 const award={id,otherId:other,hitSeq:e.seq,chargeSeq:q.id,requestId:q.requestId,at:e.at,chargeAt:q.at,points:s.points[id],directionDot:q.mode==='ignite'?null:q.dx*nx+q.dz*ny,approach:e.contact.approach};
 s.awards.push(award);return award;
}
function finish(s,reason){if(s.outcome)return s.outcome;const entries=Object.entries(s.points).sort((a,b)=>b[1]-a[1]);const winnerId=s.gateWinner||(entries[0][1]>entries[1][1]?entries[0][0]:null);return s.outcome={winnerId,draw:!winnerId,reason:s.gateWinner?'gate':entries[0][1]>=GOAL?'goal':reason};}
module.exports={SECONDS,GOAL,eligible,create,publicState,observe,finish};
