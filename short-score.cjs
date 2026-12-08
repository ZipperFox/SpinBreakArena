'use strict';
// Score rules consume real engine events only. No solver/AI changes.
const SECONDS=20,GOAL=2,CENTER_RADIUS=64,CENTER_SECONDS=1;
const eligible=r=>!r.practice&&r.arena==='colosseum'&&r.players.length===1&&r.bots===1&&!r.duelExchange&&!r.launchObserve;
function create(ids){return {points:Object.fromEntries(ids.map(id=>[id,0])),charges:new Map(),awards:[],gateWinner:null,outcome:null,center:{radius:CENTER_RADIUS,seconds:CENTER_SECONDS,owner:null,since:null,progress:0,contested:false,claimedBy:null}};}
function publicState(s){return s?{seconds:SECONDS,goal:GOAL,points:{...s.points},awards:s.awards.slice(),outcome:s.outcome,center:{...s.center}}:null;}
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
// Center uses the same position rule for either actor. No AI or collision
// changes. The first qualifying sample starts the timer (no retroactive credit).
function centerStep(s,actors,at){
 if(!s||s.outcome||s.gateWinner||s.center.claimedBy||Object.values(s.points).some(n=>n>=GOAL))return null;
 const c=s.center,inside=actors.filter(p=>p.alive&&Object.hasOwn(s.points,p.id)&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&Math.hypot(p.x,p.y)<=CENTER_RADIUS);
 const sole=inside.length===1?inside[0]:null,owner=sole&&!sole.blocked?sole.id:null,contested=inside.length>1;
 const previous=c.owner,wasContested=c.contested;
 c.contested=contested;
 if(owner!==c.owner){c.owner=owner;c.since=owner?at:null;c.progress=0;}
 else if(owner){c.progress=Math.min(1,Math.max(0,at-c.since)/CENTER_SECONDS);}
 else{c.since=null;c.progress=0;}
 if(owner&&c.progress>=1-1e-8){
   c.progress=1;c.claimedBy=owner;s.points[owner]++;
   const award={kind:'center',id:owner,at,points:s.points[owner],since:c.since};s.awards.push(award);
   return {kind:'center_score',id:owner,award};
 }
 if(previous!==owner||wasContested!==contested)return {kind:'center_change',id:owner||previous||null,owner,previous,contested,at};
 return null;
}
function finish(s,reason){if(s.outcome)return s.outcome;const entries=Object.entries(s.points).sort((a,b)=>b[1]-a[1]);const winnerId=s.gateWinner||(entries[0][1]>entries[1][1]?entries[0][0]:null);return s.outcome={winnerId,draw:!winnerId,reason:s.gateWinner?'gate':entries[0][1]>=GOAL?'goal':reason};}
module.exports={SECONDS,GOAL,CENTER_RADIUS,CENTER_SECONDS,eligible,create,publicState,observe,centerStep,finish};
