/* Shared, presentation-only Colosseum combat cues. World coordinates are server
   snapshot units (40 per metre). No input, physics, collision or target mutation. */
(function(root,factory){'use strict';const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;if(root)root.SPINBREAK_COMBAT_READABILITY=api;})(typeof window==='undefined'?null:window,function(){
 'use strict';
 const ageSafe=n=>Math.max(0,Math.round(n));
 const finite=Number.isFinite,clamp=(n,a,b)=>Math.max(a,Math.min(b,n)),len=(x,y)=>Math.hypot(x,y);
 const point=p=>p&&finite(p.x)&&finite(p.y)?{x:p.x,y:p.y}:null;
 const norm=(x,y)=>{const n=len(x,y);return n>.01?{x:x/n,y:y/n}:null;};
 // Identical fixed, directed wind-up posture in both renderers.
 function windupPose(p,time){const w=p?.windup;if(!w||!finite(time)||time<w.start||time>=w.until)return null;const d=norm(w.dx,w.dz);if(!d)return null;const u=clamp((time-w.start)/.11,0,1),progress=u*u*(3-2*u),angle=.88*progress;return {start:w.start,until:w.until,progress,held:u>=1,dx:d.x,dz:d.y,angle,lower:.085*progress};}
 const fighter=(s,id)=>s?.fighters?.find(p=>p.id===id);
 const quadScope=r=>!!(r?.arena==='colosseum'&&!r.practice&&!r.shortMode&&r.chaos===false&&r.players?.length===1&&r.bots===3);
 const add=(p,d,n)=>({x:p.x+d.x*n,y:p.y+d.y*n});
 const labelName=p=>String(p?.name||'未知陀螺').slice(0,12);
 // Derive ejection directions from measured before/after velocities, not from
 // fighter IDs or a fabricated hit. Two-body contacts can move both fighters.
 function contactDirections(ev){
  const t=ev.contact||{},pairs=[[t.before,t.after,ev.id],[t.otherBefore,t.otherAfter,ev.otherId]];
  const out=[];for(const [before,after,id] of pairs){if(!Array.isArray(before)||!Array.isArray(after)||![...before,...after].every(finite))continue;const x=after[0]-before[0],y=after[1]-before[1],speed=len(x,y),d=norm(x,y);if(d&&speed>.1)out.push({d,speed,id});}
  out.sort((a,b)=>b.speed-a.speed);
  if(out.length)return out.slice(0,2);
  return [];
 }
 // Directional opportunity, not a simulated shot. The charge engine leads the
 // target by 0.12 s; use that same observation with current snapshot velocities.
 // Gateward acceleration is a measured collision outcome, not a forecast.
 // Require both the velocity change and the resulting travel direction to
 // point toward the same real mouth. No ordinary/contested/counter hit.
 function gateDrive(ev,owner,charge){
  if(ev.kind!=='hit'||!charge||!finite(charge.at)||!finite(ev.at)||ev.at<charge.at||ev.at-charge.at>.7501||ev.impactTier!=='heavy'||ev.counterBy||ev.chargedIds?.length!==1||ev.chargedIds[0]!==owner||!(ev.id===owner||ev.otherId===owner)||!point(ev))return null;
  const victim=ev.id===owner?ev.otherId:ev.id,t=ev.contact||{},before=ev.id===owner?t.otherBefore:t.before,after=ev.id===owner?t.otherAfter:t.after;
  if(!victim||!Array.isArray(before)||!Array.isArray(after)||before.length!==2||after.length!==2||![...before,...after].every(finite)||Math.abs(ev.y)<=55||Math.abs(ev.x)>=150)return null;
  const sign=Math.sign(ev.y),g=norm(-ev.x,sign*255-ev.y),delta={x:after[0]-before[0],y:after[1]-before[1]},d=norm(delta.x,delta.y),v=norm(after[0],after[1]);
  if(!g||!d||!v)return null;
  const change=delta.x*g.x+delta.y*g.y,speed=after[0]*g.x+after[1]*g.y,alignment=d.x*g.x+d.y*g.y,travelAlignment=v.x*g.x+v.y*g.y;
  return change>.8&&speed>.8&&alignment>.55&&travelAlignment>.55?{sign,victim,change,speed,alignment,travelAlignment,chargeSeq:charge.seq,hitSeq:ev.seq}:null;
 }
 function opportunity(s,ownId,targetId){
  const me=fighter(s,ownId);
  if(!me?.alive||me.actionBlocked||!point(me)||me.rail||me.spin<13||!finite(me.chargeCd))return null;
  let q=fighter(s,targetId);
  if(!q?.alive||q.id===me.id)q=(s.fighters||[]).filter(p=>p.alive&&p.id!==me.id&&point(p)).sort((a,b)=>len(a.x-me.x,a.y-me.y)-len(b.x-me.x,b.y-me.y))[0];
  if(!q||!point(q)||![q.vx,q.vy,me.vx,me.vy].every(finite))return null;
  const radius=finite(s.radius)?s.radius:230,gateY=radius+25,pillars=s.geometry?.pillars||[];
  const clear=(from,to)=>{const d=norm(to.x-from.x,to.y-from.y),distance=len(to.x-from.x,to.y-from.y);return !d||!pillars.some(p=>{const along=clamp((p.x-from.x)*d.x+(p.y-from.y)*d.y,0,distance);return len(p.x-from.x-d.x*along,p.y-from.y-d.y*along)<(p.r||0)+19;});};
  // The same 0.12 s lead used by the authoritative charge, at the current pose.
  // Early cue samples only a short linear trend, not a simulated future collision.
  function geometry(t){
   const from={x:me.x+me.vx*t,y:me.y+me.vy*t},lead={x:q.x+q.vx*(t+.12),y:q.y+q.vy*(t+.12)},d=norm(lead.x-from.x,lead.y-from.y);
   if(!d)return null;
   const dist=len(lead.x-from.x,lead.y-from.y),blocked=!clear(from,lead),sign=Math.sign(d.y),mouth={x:0,y:sign*gateY};
   const travel=Math.abs(d.y)>.08?(mouth.y-lead.y)/d.y:Infinity,miss=finite(travel)?Math.abs(lead.x+d.x*travel):Infinity;
   const crossing=finite(travel)?{x:lead.x+d.x*travel,y:mouth.y}:null;
   const toward=sign!==0&&Math.sign(lead.y)===sign&&travel>0&&Math.abs(lead.y)>=radius*.28&&Math.abs(lead.y)<gateY&&Math.abs(d.y)>=.30;
   const pathClear=!!crossing&&clear(lead,crossing);
   const aligned=toward&&!blocked&&pathClear&&!q.rail&&Math.abs(lead.y)>=radius*.42&&miss<=42&&dist<=155&&travel<=155;
   const near=toward&&!blocked&&pathClear&&!q.rail&&miss<=110&&dist<=225&&travel<=235;
   return {from,lead,d,dist,blocked,sign,mouth,travel,miss,aligned,near};
  }
  const g=geometry(0);if(!g)return null;
  const {lead,d,dist,blocked,aligned}=g,closing=(me.vx-q.vx)*d.x+(me.vy-q.vy)*d.y;
  const ready=me.chargeCd<=.08,approaching=closing>30&&dist<=145&&!blocked;
  // A cyan preparation mark can precede a gold window. No temporal latch:
  // each rendered snapshot re-evaluates direction, cooldown and obstacle.
  // A short future linear trend can only qualify PREP, never GOLD.
  const future=[.18,.36].map(geometry).filter(Boolean);
  const improving=future.some(f=>f.sign===g.sign&&f.near&&f.miss+10<g.miss);
  const upcoming=future.some(f=>f.sign===g.sign&&f.aligned);
  const preparing=!q.rail&&me.chargeCd<=1.0&&!blocked&&((g.near&&(improving||g.miss<=75||g.aligned))||(upcoming&&g.dist<=235&&Math.abs(lead.y)>=radius*.23));
  const gold=ready&&aligned,prep=!gold&&preparing;
  return {me:point(me),target:point(q),lead,d,dist,closing,targetId:q.id,ready,aligned,approaching,gate:gold?g.mouth:null,prepGate:prep?g.mouth:null,preparing:prep,blocked,kind:gold?'gate':prep?'prepare':!ready?'cooldown':approaching?'approach':blocked?'blocked':'neutral',cooldown:me.chargeCd};

 }
 // Side lesson only: use fresh authoritative snapshots for the cue so
 // interpolation delay cannot turn an already-closed angle into a gold signal.
 // A short constant-velocity trend is used ONLY for preparation, not contact
 // prediction, input assistance or a latched gold window.
 function tutorialCue(state,raw=state.latest){
  const room=state.room,p=raw?.practice?.progress;
  if(room?.arena!=='colosseum'||room.status!=='playing'||room.practice?.mode!=='side'||room.bots!==1||raw?.fighters?.length!==2||raw.round!==room.round||!p)return null;
  const me=fighter(raw,state.ownId),q=fighter(raw,p.goalTarget);
  if(!me?.alive||!q?.alive||!point(me)||!point(q)||state.targetId!==q.id)return null;
  const wait={phase:'wait',id:q.id};
  if(p.railExit==null||p.complete||p.selected?.id!==q.id||me.rail||me.charging||me.spin<13||me.chargeCd!==0||q.rail)return wait;
  const aligned=(s,a,b)=>{const cue=opportunity(s,a.id,b.id);return !!cue?.aligned&&cue.ready&&Math.abs(b.y)-Math.abs(a.y)>=20&&Math.abs(b.y)>=105&&Math.abs(b.x)<=80;};
  if(aligned(raw,me,q))return {phase:'strike',id:q.id};
  if(![me.vx,me.vy,q.vx,q.vy].every(finite)||Math.abs(q.y)<90||Math.abs(q.x)>120)return wait;
  // Distinct early cue only if measured motion approaches the same opening.
  // It disappears as soon as the trend ceases to qualify.
  for(const t of [.18,.36,.54,.72]){
   const a={...me,x:me.x+me.vx*t,y:me.y+me.vy*t},b={...q,x:q.x+q.vx*t,y:q.y+q.vy*t};
   if(Math.sign(b.y)===Math.sign(q.y)&&aligned({...raw,fighters:[a,b]},a,b))return {phase:'prepare',id:q.id};
  }
  return wait;
 }
 // Ordinary Colosseum only. Geometry is a tactical observation, not a
 // collision forecast. No input or simulation changes.
 function arenaAngle(state,raw=state.latest){
  const room=state.room;if(room?.arena!=='colosseum'||room.status!=='playing'||room.practice)return null;
  const me=fighter(raw,state.ownId),q=fighter(raw,state.targetId);
  if(!me?.alive||!q?.alive||!point(me)||!point(q)||me.rail||q.rail||me.charging||me.chargeCd>.08)return null;
  const hint=opportunity(raw,me.id,q.id);
  if(!hint?.ready||hint.targetId!==q.id||Math.abs(q.y)-Math.abs(me.y)<15||Math.sign(q.y)!==Math.sign(hint.d.y))return null;
  if(hint.aligned)return {id:q.id,sign:Math.sign(q.y),kind:'gate',mouth:hint.gate};
  return null;
 }
 // A broader, *current-position* route choice, independent of the strict
 // exit-alignment cue. This is not a flight prediction or an input command.
 // Local, deliberately short constant-velocity observation. No steering or input gate.
 // Same .12 s target lead and instantaneous velocity addition as the server.
 // A second .10 s observation tests whether the current opportunity is fragile
 // to normal input transit. It is not a physics simulation or a hit guarantee.
 function approachRoute(me,q,actors){
  const valid=p=>p&&[p.x,p.y,p.vx,p.vy,p.contactRadius].every(finite)&&p.contactRadius>0;
  if(!valid(me)||!valid(q)||!finite(me.chargeImpulse)||me.chargeImpulse<=0)return {clear:false,reason:'unknown'};
  const horizon=.30;
  function inspect(delay){
   const pos=p=>({x:p.x+p.vx*delay,y:p.y+p.vy*delay});
   const a=pos(me),b=pos(q),n=norm(b.x+q.vx*.12-a.x,b.y+q.vy*.12-a.y);
   if(!n)return {clear:false,reason:'unknown'};
   const velocity={x:me.vx+n.x*me.chargeImpulse,y:me.vy+n.y*me.chargeImpulse};
   function approach(p,margin){
    const b=pos(p),x=b.x-a.x,y=b.y-a.y,vx=p.vx-velocity.x,vy=p.vy-velocity.y;
    const radius=me.contactRadius+p.contactRadius+margin,A=vx*vx+vy*vy,B=x*vx+y*vy,C=x*x+y*y-radius*radius;
    const t=A>1e-6?clamp(-B/A,0,horizon):0,dist=len(x+vx*t,y+vy*t);
    const discriminant=B*B-A*C;
    let entry=null;if(C<=0)entry=0;else if(A>1e-6&&B<0&&discriminant>=0){const e=(-B-Math.sqrt(discriminant))/A;if(e>=0&&e<=horizon)entry=e;}
    return {id:p.id,t,dist,entry};
   }
   // Require meaningful convergence on the target; generous envelope for an
   // intervening rotor, smaller envelope for the intended target.
   const target=approach(q,-3);
   if(target.entry===null||target.t<=0&&target.entry!==0)return {clear:false,reason:'separating',target};
   const blocker=actors.filter(p=>p.alive&&p.id!==me.id&&p.id!==q.id&&!p.rail&&valid(p)).map(p=>approach(p,4)).filter(p=>p.entry!==null&&p.entry<=target.entry+.025).sort((a,b)=>a.entry-b.entry)[0];
   if(blocker)return {clear:false,reason:'crossing',target,blocker};
   return {clear:true,reason:'approach',target};
  }
  const now=inspect(0),later=inspect(.10);
  return {clear:now.clear&&later.clear,reason:!now.clear?now.reason:!later.clear?later.reason:'approach',now,later};
 }
 // Advisory only: exact server eligibility plus the existing short relative
 // motion check, for the explicit lock. Never changes the selected actor.
 const CHASE_DISTANCE=125,CHASE_DWELL=.16,CHASE_COS=Math.cos(28*Math.PI/180);
 function chargeDirection(state,raw=state.latest){
  if(state.room?.arena!=='colosseum'||state.room.status!=='playing'||state.room.practice)return null;
  const me=fighter(raw,state.ownId),q=fighter(raw,state.targetId);
  if(!me?.alive||!q?.alive||q.id===me.id||!point(me)||!point(q))return null;
  const eligible=me.chargeAvailable===true&&!me.rail&&!me.actionBlocked&&!me.charging&&me.posture!=='tumbling'&&me.posture!=='fallen'&&!q.rail;
  if(!eligible)return {id:q.id,ready:false,reason:'unavailable'};
  const distance=len(q.x-me.x,q.y-me.y);
  if(distance>CHASE_DISTANCE)return {id:q.id,ready:false,reason:'far',distance};
  const line=norm(q.x-me.x,q.y-me.y);
  if(!line||!finite(me.contactRadius)||!finite(q.contactRadius))return {id:q.id,ready:false,reason:'unknown',distance};
  // A presently occupied short corridor vetoes the cue even if the linear
  // velocity estimate says the intervening rotor will move out of the way.
  // Include guided rotors; this is advisory only, not a collision change.
  const blocker=(raw.fighters||[]).find(p=>p.alive&&p.id!==me.id&&p.id!==q.id&&point(p)&&finite(p.contactRadius)&&(()=>{
   const dx=p.x-me.x,dy=p.y-me.y,along=dx*line.x+dy*line.y;
   return along>=0&&along<distance&&Math.abs(dx*line.y-dy*line.x)<me.contactRadius+p.contactRadius+5;
  })());
  if(blocker)return {id:q.id,ready:false,reason:'occupied',distance,blocker:blocker.id};
  const motion=approachRoute(me,q,raw.fighters||[]);
  const d=norm(q.x+q.vx*.12-me.x,q.y+q.vy*.12-me.y);
  if(!d||!motion.clear)return {id:q.id,ready:false,reason:motion.reason,motion,distance};
  return {id:q.id,ready:true,reason:'approach',heading:d,motion,distance,sampleTime:raw.time};
 }
 function insideRoute(state,raw=state.latest){
  const room=state.room;if(room?.arena!=='colosseum'||room.status!=='playing'||room.practice)return null;
  const me=fighter(raw,state.ownId),q=fighter(raw,state.targetId);
  if(!me?.alive||!q?.alive||q.id===me.id||!point(me)||!point(q)||me.rail||q.rail)return null;
  const radius=raw.radius||230,sign=Math.sign(q.y),mouth={x:0,y:sign*(radius+25)},d=norm(q.x-me.x,q.y-me.y),out=norm(mouth.x-q.x,mouth.y-q.y);
  if(!sign||!d||!out||sign*q.y<radius*.24||Math.abs(q.x)>radius*.68)return null;
  const dist=len(q.x-me.x,q.y-me.y),inner=sign*(q.y-me.y),alignment=d.x*out.x+d.y*out.y;
  if(dist<30||dist>175||inner<19||alignment<.38||len(me.x,me.y)>radius*.89)return null;
  const blocked=(raw.geometry?.pillars||[]).some(p=>{const a=clamp((p.x-me.x)*d.x+(p.y-me.y)*d.y,0,dist);return len(p.x-me.x-d.x*a,p.y-me.y-d.y*a)<(p.r||0)+19;});
  if(blocked)return null;
  const motion=approachRoute(me,q,raw.fighters||[]),cooldownReady=(me.chargeAvailable===undefined||me.chargeAvailable===true)&&!me.actionBlocked&&me.spin>=13&&me.chargeCd<=.08&&!me.charging&&me.posture!=='tumbling';
  return {id:q.id,sign,mouth,kind:'inside',distance:dist,alignment,ready:cooldownReady&&motion.clear,cooldownReady,motion};
 }
 function create(){
  let roomKey=null,marks=[],seen=new Set(),last=null,activeWindow=null,windows=[],windowOverflow=0,lastSimTime=null,lastSimProgress=null,rebound=null,lessonPrepSince=null,lessonRawTime=null,lessonRawWall=null,lessonSawStrike=false,arenaRawTime=null,arenaRawWall=null,ownCharge=null,chargeWake=null,receipt=null,feedback=new Map(),attempt=null,chase=null,driveStamp=null,gateStamp=null,duelLastHit=new Map();
  let firstExchange=null;const smashRequests=new Map(),stanceRequests=new Map();let stanceMark=null,smashRecoil=null;
  const requestID=id=>typeof id==='string'&&id.length>0&&id.length<=64;
  function smashReceipt(ev,state){const s=ev.spinSmash,q=requestID(s?.requestId)&&smashRequests.get(s.requestId);return q?.accepted&&s.owner===state.ownId&&finite(s.chargeAt)&&Math.abs(s.chargeAt-q.at)<.0002&&ev.at>=q.at&&ev.at-q.at<=.7501?q:null;}
  const reset=()=>{firstExchange=null;roomKey=null;marks=[];seen.clear();last=null;activeWindow=null;windows=[];windowOverflow=0;lastSimTime=null;lastSimProgress=null;rebound=null;lessonPrepSince=null;lessonRawTime=null;lessonRawWall=null;lessonSawStrike=false;arenaRawTime=null;arenaRawWall=null;ownCharge=null;chargeWake=null;receipt=null;attempt=null;chase=null;driveStamp=null;gateStamp=null;duelLastHit.clear();feedback.clear();smashRequests.clear();stanceRequests.clear();stanceMark=null;smashRecoil=null;};
  function scope(room){const key=['colosseum','vortex'].includes(room?.arena)&&['playing','results'].includes(room.status)?room.code+':'+room.round:null;if(key!==roomKey){firstExchange=null;marks=[];seen.clear();last=null;activeWindow=null;windows=[];windowOverflow=0;lastSimTime=null;lastSimProgress=null;rebound=null;lessonPrepSince=null;lessonRawTime=null;lessonRawWall=null;lessonSawStrike=false;arenaRawTime=null;arenaRawWall=null;ownCharge=null;chargeWake=null;receipt=null;attempt=null;chase=null;driveStamp=null;gateStamp=null;duelLastHit.clear();feedback.clear();smashRequests.clear();stanceRequests.clear();stanceMark=null;smashRecoil=null;roomKey=key;}return key!==null;}
  function stableDirection(candidate,raw,now){
   if(!candidate?.ready||!finite(raw?.time)){chase=null;return null;}
   const t=raw.time,d=candidate.heading;
   if(!chase||chase.id!==candidate.id||t<chase.last||t-chase.last>.11||now-chase.wall>180||d.x*chase.heading.x+d.y*chase.heading.y<CHASE_COS){
    chase={id:candidate.id,heading:d,start:t,last:t,wall:now,samples:1};
   }else if(t>chase.last){chase.last=t;chase.samples++;chase.wall=now;}
   if(t-chase.start+1e-6<CHASE_DWELL||chase.samples<4)return null;
   return {...candidate,stableSeconds:t-chase.start,stableSamples:chase.samples};
  }
  function action(a,state,now){
   if(!scope(state?.room)||state.room.practice||a.code!==state.room.code||a.round!==state.room.round||state.room.status!=='playing')return;
   if(state.room.shortMode&&requestID(a.requestId)){if(a.status==='pending'){smashRequests.set(a.requestId,{accepted:false});if(smashRequests.size>64)smashRequests.delete(smashRequests.keys().next().value);}else if(a.status==='accepted'&&a.actor===state.ownId&&finite(a.at)&&smashRequests.has(a.requestId)){smashRequests.set(a.requestId,{accepted:true,at:a.at,chargeSeq:null,hitSeq:null});}else if(a.status==='rejected'||a.status==='cancelled')smashRequests.delete(a.requestId);}
   if(a.status==='pending'||a.status==='rejected'&&a.local===true){
    attempt={...a,wall:now};return;
   }
   if(attempt?.requestId===a.requestId){attempt={...attempt,...a,wall:now};}
  }
  function stanceAction(a,state,now){if(!scope(state?.room)||!state.room.shortMode||a.code!==state.room.code||a.round!==state.room.round||!requestID(a.requestId))return;if(a.status==='pending'){stanceRequests.set(a.requestId,{pending:true});if(stanceRequests.size>32)stanceRequests.delete(stanceRequests.keys().next().value);}else if(a.status==='accepted'&&a.actor===state.ownId&&finite(a.at)&&stanceRequests.has(a.requestId))stanceRequests.set(a.requestId,{at:a.at,accepted:true});else if(a.status==='rejected')stanceRequests.delete(a.requestId);}
  function event(ev,state,now){
   if(!scope(state?.room)||!ev||ev.round!==state.room.round)return;
   if(smashRecoil&&ev.seq!==smashRecoil.seq&&finite(ev.at)&&ev.at>=smashRecoil.simAt&&['hit','wall','rail','rail_exit','return','ko','charge'].includes(ev.kind)){for(const tr of smashRecoil.tracks)if(ev.id===tr.id||ev.kind==='hit'&&ev.otherId===tr.id)tr.stopAt=Math.min(tr.stopAt??Infinity,ev.at);}
   const st=state.room.shortMode&&ev.recoilStance,stq=st&&requestID(st.requestId)&&stanceRequests.get(st.requestId);const stValid=!!(stq?.accepted&&st.owner===state.ownId&&finite(ev.at));
   if(ev.kind==='counter_ready'&&state.room.shortMode){if(stValid&&ev.id===state.ownId&&Math.abs(st.at-stq.at)<.0002&&!stq.readySeq){stq.readySeq=ev.seq;stq.until=st.until;stanceMark={id:ev.id,seq:ev.seq,requestId:st.requestId,at:ev.at,until:st.until,wall:now};feedback.set(ev.seq,{stanceReady:true});}return;}
   const stanceHit=!!(stValid&&ev.kind==='hit'&&stq.readySeq&&!stq.hitSeq&&Math.abs(st.armedAt-stq.at)<.0002&&ev.at>=stq.at&&finite(stq.until)&&ev.at<=stq.until+.0001&&ev.counterBy===state.ownId&&[ev.id,ev.otherId].includes(state.ownId)&&st.attacker!==state.ownId&&st.trim>0&&ev.contact?.rebound>0);if(stanceHit){stq.hitSeq=ev.seq;if(stanceMark?.requestId===st.requestId)stanceMark.until=ev.at;}
   // Scope the new receipt to the one announced AI charge, not later combat.
   const exchangeMode=state.room.duelExchange===true&&!state.room.practice&&state.room.players?.length===1&&state.room.bots===1;
   if(exchangeMode&&ev.kind==='duel_windup'&&ev.targetId===state.ownId&&!firstExchange){firstExchange={attacker:ev.id,owner:ev.targetId,until:ev.until,release:null,closed:false};return;}
   if(firstExchange&&!firstExchange.closed&&ev.kind==='charge'&&ev.id===firstExchange.attacker&&ev.targetId===firstExchange.owner&&ev.at>=firstExchange.until-.04&&ev.at<=firstExchange.until+.10)firstExchange.release=ev.at;
   const inExchange=firstExchange&&!firstExchange.closed&&finite(firstExchange.release)&&finite(ev.at)&&ev.at>=firstExchange.release&&ev.at-firstExchange.release<=.7501;
   if(inExchange&&ev.kind==='counter_success'&&ev.id===firstExchange.owner){feedback.set(ev.seq,{deferCounterSound:true});return;}
   let exchangeCounter=false;
   if(inExchange&&ev.kind==='hit'&&[ev.id,ev.otherId].includes(firstExchange.owner)&&[ev.id,ev.otherId].includes(firstExchange.attacker)&&ev.chargedIds?.includes(firstExchange.attacker)){exchangeCounter=ev.counterBy===firstExchange.owner;firstExchange.closed=true;}
   if(!['charge','hit','ko','rail','return','wall','rail_exit'].includes(ev.kind)||!point(ev))return;
   if(['rail','return'].includes(ev.kind)&&(state.room.practice||ev.id!==state.ownId||Math.abs(ev.x)<180||Math.abs(ev.y)>85))return;
   if(ev.kind==='rail_exit'&&(state.room.practice||(ev.id!==state.ownId&&!(state.room.arena==='colosseum'&&state.room.players?.length===1&&state.room.bots===1))||ev.railExit!==true||!finite(ev.vx)||!finite(ev.vy)||!norm(ev.vx,ev.vy)))return;
   if(ev.kind==='wall'&&(state.room.practice||!finite(ev.contact?.tangent)||!finite(ev.dx)||!finite(ev.dz)||(state.room.arena!=='vortex'&&(ev.id!==state.ownId||ev.contact.tangent<1.15))))return;
   if(ev.kind==='charge'&&ev.id!==state.ownId)return;
   if(ev.kind==='hit'&&!ev.otherId)return;
   if(ev.kind==='ko'&&(receipt?.id===ev.id||ev.id===state.ownId))receipt=null;
   if(ev.kind==='ko'&&ev.reason!=='擊出場外'){if(ev.id===state.ownId)chargeWake=null;return;}
   const key=ev.seq||[ev.kind,ev.id,ev.otherId,ev.at].join(':');if(seen.has(key))return;seen.add(key);if(seen.size>512)seen.delete(seen.values().next().value);
   const duel=!state.room.practice&&state.room.arena==='colosseum'&&state.room.players?.length===1&&state.room.bots===1;
   const s=state.latest,who=fighter(s,ev.id),other=fighter(s,ev.otherId||ev.targetId||ev.lastContact?.otherId);
   const tier=ev.impactTier==='heavy'?'heavy':ev.impactTier==='medium'?'medium':'light';
   const reboundDirs=ev.kind==='hit'&&tier==='heavy'&&ev.contact?.rebound>0&&ev.contact?.approach>0?[[ev.id,ev.contact.before,ev.contact.after,-1],[ev.otherId,ev.contact.otherBefore,ev.contact.otherAfter,1]].flatMap(([id,b,a,sign])=>{if(!id||!Array.isArray(a)||!Array.isArray(b)||a.length!==2||b.length!==2||![...a,...b,ev.dx,ev.dz].every(finite))return [];const d=norm(a[0],a[1]),out=sign*(a[0]*ev.dx+a[1]*ev.dz),delta=sign*((a[0]-b[0])*ev.dx+(a[1]-b[1])*ev.dz);return d&&out>.25&&delta>.5?[{id,d,delta,out}]:[];}).sort((a,b)=>b.delta-a.delta):[];
   const contact=ev.lastContact,confirmed=ev.kind==='ko'&&ev.gateConfirmed===true&&contact&&finite(contact.age)&&contact.age>=0&&contact.age<=1.6&&contact.amount>=140&&contact.otherId!==ev.id&&point(contact);
   const d=finite(ev.dx)&&finite(ev.dz)?norm(ev.dx,ev.dz):null;
   const sr=state.room.shortMode?smashReceipt(ev,state):null;
   if(state.room.shortMode&&ev.kind==='charge'&&(!sr||sr.chargeSeq))return;
   if(sr&&ev.kind==='charge')sr.chargeSeq=key;
   const smashHit=!!(sr&&sr.chargeSeq&&!sr.hitSeq&&ev.kind==='hit'&&[ev.id,ev.otherId].includes(state.ownId)&&ev.impactTier==='heavy'&&ev.contact?.rebound>0&&ev.chargedIds?.length===1&&ev.chargedIds[0]===state.ownId&&!ev.counterBy);
   if(smashHit){sr.hitSeq=key;const t=ev.contact;smashRecoil={seq:key,requestId:ev.spinSmash.requestId,simAt:ev.at,wallAt:now,tracks:[[ev.id,t.after],[ev.otherId,t.otherAfter]].filter(([id,v])=>id&&Array.isArray(v)&&v.length===2&&v.every(finite)&&len(v[0],v[1])>.4).map(([id,v])=>({id,heading:norm(v[0],v[1]),points:[],lastTime:null,stopAt:null}))};}
   if(!state.room.practice&&ev.kind==='charge'&&ev.id===state.ownId){ownCharge={id:ev.targetId,requested:ev.routeObservation?ev.routeObservation.requested:ev.targetId,at:ev.at,seq:key};receipt=null;chargeWake={seq:key,id:ev.id,smash:!!sr,requestId:sr?ev.spinSmash.requestId:null,at:ev.at,wall:now,points:[{...point(ev),t:ev.at}],last:ev.at};if(d&&finite(ev.at)){const h=state.room.coarseCutTrial&&ev.routeObservation?.coarseCut?.actualHeading,actual=h&&finite(h.x)&&finite(h.z)?norm(h.x,h.z):null;driveStamp={seq:key,p:point(ev),heading:actual||d,at:ev.at,wall:now,mode:actual?'coarse-cut':ev.routeObservation?.mode||'direct'};}gateStamp=null;}
   const ownPair=ev.kind==='hit'&&(ev.id===state.ownId||ev.otherId===state.ownId),opponent=ev.id===state.ownId?ev.otherId:ev.id;
   const linked=!state.room.practice&&ownPair&&ownCharge?.id===opponent&&finite(ev.at)&&finite(ownCharge.at)&&ev.at>ownCharge.at&&ev.at-ownCharge.at<=.7501;
   // Exclusive, accepted own charge against its chosen target, with no counter. A paired collision alone is not proof of an attacking action.
   const ownStrike=linked&&Array.isArray(ev.chargedIds)&&ev.chargedIds.length===1&&ev.chargedIds[0]===state.ownId&&!ev.counterBy;
   const victimDelta=contactDirections(ev).find(x=>x.id===opponent&&x.speed>=.65),telemetry=ev.contact||{},after=ev.id===opponent?telemetry.after:telemetry.otherAfter;
   const heading=Array.isArray(after)&&after.length===2&&after.every(finite)?norm(after[0],after[1]):null;
   const ownHeavy=(!state.room.shortMode||smashHit)&&!state.room.practice&&tier==='heavy'&&ownPair&&ownCharge&&finite(ev.at)&&ev.at>=ownCharge.at&&ev.at-ownCharge.at<=.7501&&Array.isArray(ev.chargedIds)&&ev.chargedIds.length===1&&ev.chargedIds[0]===state.ownId&&!ev.counterBy&&!!victimDelta&&!!heading&&(!duel||ownCharge.id===opponent);
   // Freeze the actual lock at acceptance. A server fallback, later TAB,
   // or a collision with a third rotor must not acquire the success receipt.
   const acceptedOwnContact=!state.room.practice&&ownPair&&ownCharge&&finite(ev.at)&&ev.at>=ownCharge.at&&ev.at-ownCharge.at<=.7501&&Array.isArray(ev.chargedIds)&&ev.chargedIds.length===1&&ev.chargedIds[0]===state.ownId&&!ev.counterBy;
   // Four-way ordinary charge has no hit requestId. Require the existing private ack, exact same-tick own charge event and first actual paired contact. Never use a contested charge or infer success from proximity.
   let quadReceipt=null;
   if(quadScope(state.room)&&ownPair&&ownCharge&&finite(ev.at)&&ev.at>=ownCharge.at&&ev.at-ownCharge.at<=.7501&&!ownCharge.quadContact){
    ownCharge.quadContact=key;
    const a=attempt,t=ev.contact||{},sign=ev.id===state.ownId?1:-1,pre=ev.id===state.ownId?t.before:t.otherBefore,post=ev.id===state.ownId?t.otherAfter:t.after,prev=ev.id===state.ownId?t.otherBefore:t.before;
    const valid=[pre,post,prev].every(v=>Array.isArray(v)&&v.length===2&&v.every(finite))&&finite(ev.dx)&&finite(ev.dz),n=valid?norm(ev.dx*sign,ev.dz*sign):null;
    const forward=n?pre[0]*n.x+pre[1]*n.y:0,outward=n?post[0]*n.x+post[1]*n.y:0,change=n?(post[0]-prev[0])*n.x+(post[1]-prev[1])*n.y:0;
    if(a?.status==='accepted'&&requestID(a.requestId)&&a.code===state.room.code&&a.round===ev.round&&a.at===ownCharge.at&&linked&&ownHeavy&&ev.force>0&&t.approach>0&&t.rebound>0&&forward>.4&&outward>.4&&change>.65&&heading){quadReceipt={requestId:a.requestId,chargeSeq:ownCharge.seq,chargeAt:ownCharge.at,hitSeq:key,owner:state.ownId,victim:opponent,heading,forward,outward,change};}
   }
   const targetHit=!!(acceptedOwnContact&&ownCharge.id&&ownCharge.requested===ownCharge.id&&opponent===ownCharge.id&&(!state.room.coarseCutTrial||smashHit));
   if(attempt?.status==='accepted'&&ownPair&&ownCharge&&Math.abs(ownCharge.at-attempt.at)<.015&&ev.at>=ownCharge.at&&ev.at-ownCharge.at<=.7501&&ev.chargedIds?.includes(state.ownId)){
    // Preserve target contact even when it was contested and did not earn a
    // clean-hit receipt. Later incidental contacts cannot erase that fact.
    if(opponent===attempt.requested){attempt.targetContact=true;if(targetHit)attempt.contact='matched';else if(attempt.contact!=='matched')attempt.contact='target-contact';}
    else{attempt.offTargetContact=true;if(!attempt.targetContact&&attempt.contact!=='matched')attempt.contact='off-target';}
   }
   const drive=!state.room.practice&&gateDrive(ev,state.ownId,ownCharge);
   if(drive)gateStamp={...drive,at:ev.at,wall:now};
   if(targetHit&&!ownCharge.receipted){ownCharge.receipted=true;receipt={id:opponent,chargeSeq:ownCharge.seq,hitSeq:key,simAt:ev.at,wallAt:now};}
   // In the duel keep the *last actual paired collision*, not the last attractive
   // spark. A later light/contested/ordinary collision revokes gold attribution.
   if(duel&&ev.kind==='hit'){for(const id of [ev.id,ev.otherId])duelLastHit.delete(id);if(ownHeavy)duelLastHit.set(opponent,{seq:key,at:ev.at,point:point(ev),owner:state.ownId,chargeSeq:ownCharge.seq});}
   const prior=duel&&ev.kind==='ko'&&duelLastHit.get(ev.id);
   const attributedGate=!!(prior&&confirmed&&contact.otherId===prior.owner&&Math.abs(contact.at-prior.at)<.0002&&len(contact.x-prior.point.x,contact.y-prior.point.y)<.1);
   const outcome=ev.kind==='hit'?(ownHeavy?'own-heavy':ownPair?'own-contact':'other-contact'):ev.kind==='charge'?'own-charge':ev.kind==='ko'?(ev.gateConfirmed===true?'gate-exit':'other-exit'):ev.kind==='wall'?'wall-scrape':ev.kind==='rail_exit'?'rail-release':'lane-return';
   feedback.set(key,{outcome,stanceHit,smashAccepted:!!(sr&&ev.kind==='charge'),smashHit,requestId:sr?ev.spinSmash.requestId:null,exchangeCounter,ownHeavy:!!ownHeavy,heading:ownHeavy?heading:null,opponent:ownPair?opponent:null,chargeSeq:acceptedOwnContact?ownCharge.seq:null,targetHit,launchTarget:acceptedOwnContact?ownCharge.requested:null});if(feedback.size>512)feedback.delete(feedback.keys().next().value);
   if((ev.kind==='hit'&&ownPair||ev.kind==='ko'&&ev.id===state.ownId)&&chargeWake){if(chargeWake.smash)chargeWake.stopAt=ev.at;else chargeWake=null;}
   const duration=smashHit?300:stanceHit?320:exchangeCounter?245:duel&&ev.kind==='hit'?(tier==='heavy'?285:135):duel&&ev.kind==='rail_exit'?300:ev.kind==='rail_exit'?280:ev.kind==='wall'?320:ev.kind==='ko'?1250:ev.kind==='charge'?360:['rail','return'].includes(ev.kind)?420:tier==='heavy'?(ownHeavy||state.room.practice?520:160):tier==='medium'?(state.room.practice&&ownStrike?440:150):135;
   marks.push({kind:ev.kind,tier,reboundDirs,quadReceipt,stanceHit,stanceId:stanceHit?st.requestId:null,stanceHeading:stanceHit?heading:null,spinSmash:smashHit,requestId:smashHit?ev.spinSmash.requestId:null,smashHeading:smashHit?heading:null,exchangeCounter,p:point(ev),id:ev.id,otherId:ev.otherId||ev.targetId||contact?.otherId||null,who:labelName(who),other:labelName(other),d,dirs:ev.kind==='hit'?contactDirections(ev):[],ownPair,linked,ownStrike,ownHeavy:!!ownHeavy,ownCounter:ownPair&&ev.counterBy===state.ownId,counterHeading:ownPair&&ev.counterBy===state.ownId?heading:null,heading:ownHeavy?heading:null,chargeSeq:acceptedOwnContact?ownCharge.seq:null,targetHit,launchTarget:acceptedOwnContact?ownCharge.requested:null,outcome,at:now,duration,confirmed:!!confirmed,gate:ev.gateConfirmed===true,contact:confirmed?point(contact):null,seq:key,simAt:ev.at,surface:ev.surface||null,wallTangent:ev.kind==='wall'?ev.contact.tangent:null,wallBefore:ev.kind==='wall'?ev.contact.before:null,releaseDir:ev.kind==='rail_exit'?norm(ev.vx,ev.vy):null,releaseSide:ev.side,attributedGate,gateHitSeq:attributedGate?prior.seq:null,shortGate:state.room.shortMode&&ev.shortGate?.seq===key?ev.shortGate:null});
   if(marks.length>24)marks.splice(0,marks.length-24);
   // Only a real heavy contact involving the currently locked fighter earns
   // the longer, actor-attached recoil accent. A later contact invalidates
   // its old path; a new heavy contact may start a fresh one.
   if(ev.kind==='hit'&&rebound&&(ev.id===rebound.id||ev.otherId===rebound.id))rebound=null;
   const recoilId=state.room.practice?state.targetId:ownPair?opponent:null;
   if(ev.kind==='hit'&&recoilId&&(ev.id===recoilId||ev.otherId===recoilId)){
    rebound=null;
    const direction=contactDirections(ev).find(x=>x.id===recoilId&&x.speed>=.65);
    const telemetry=ev.contact||{},v=ev.id===recoilId?telemetry.after:telemetry.otherAfter;
    const heading=Array.isArray(v)&&v.length===2&&v.every(finite)?norm(v[0],v[1]):null;
    if(!smashHit&&(state.room.practice?(tier==='heavy'||tier==='medium'&&ownStrike):ownHeavy)&&direction&&heading&&finite(ev.at)){
     rebound={id:recoilId,ownPair,linked,ownStrike:ownStrike||ownHeavy,seq:key,simAt:ev.at,wallAt:now,heading,delta:direction.speed,points:[],lastTime:null,turned:false};
    }
   }
   if(ev.kind==='ko'&&rebound?.id===ev.id)rebound=null;
  }
  const visible=(state,now)=>{if(!scope(state?.room))return {hint:null,marks:[]};marks=marks.filter(m=>now-m.at<m.duration);return {hint:state.room.status==='playing'&&state.room.arena==='colosseum'?opportunity(state.latest,state.ownId,state.targetId):null,marks:marks.slice()};};
  // Count actually drawn, continuous screen-space episodes; never count polling samples as appearances.
  function recordWindow(kind,targetId,gate,now,simTime){
   const key=kind&&targetId&&gate?kind+':'+targetId+':'+Math.sign(gate.y):null;
   if(activeWindow&&(!key||activeWindow.key!==key||now-activeWindow.last>150)){if(windows.length>=512){windows.shift();windowOverflow++;}windows.push({...activeWindow});activeWindow=null;}
   if(key){if(!activeWindow)activeWindow={key,kind,targetId,gateSign:Math.sign(gate.y),start:now,last:now,simStart:simTime,simLast:simTime,frames:0};activeWindow.last=now;activeWindow.simLast=simTime;activeWindow.frames++;}
  }
  const windowReport=()=>({windows:[...windows,...(activeWindow?[activeWindow]:[])].map(w=>({...w,durationMs:Math.max(0,w.last-w.start),simDurationMs:Number.isFinite(w.simLast)&&Number.isFinite(w.simStart)?Math.max(0,(w.simLast-w.simStart)*1000):null})),overflow:windowOverflow});
  // One shared screen-space canvas. The two renderers provide only projection.
  function paint(ctx,w,h,project,state,now){
   const data=visible(state,now),s=state.latest,showText=state.combatText===true;
   if(s?.fighters?.some(p=>p.id===state.ownId&&p.launchPending)){last={renderedEvents:[],drawn:0,textEnabled:showText};return;}
   if(finite(s?.time)){if(s.time!==lastSimTime){lastSimTime=s.time;lastSimProgress=now;}if(now-lastSimProgress>250)data.hint=null;}
   last={lesson:null,arenaAngle:null,insideRoute:null,ownerMark:null,room:roomKey,hint:data.hint?.kind||null,targetId:data.hint?.targetId||null,marks:data.marks.map(m=>({kind:m.kind,tier:m.tier,id:m.id,otherId:m.otherId,confirmed:m.confirmed,seq:m.seq})),drawn:0,focusCue:null,renderedEvents:[],textEnabled:showText,targetMark:null,rebound:null,targetReceipt:null,chargeDirection:null,chargeAction:null,chargeWait:null,chargeAim:null,driveStamp:null,gateDrive:null,railPrep:null};
   const P=p=>{if(!p)return null;const v=project(p);return v&&finite(v.x)&&finite(v.y)?v:null;};
   const c={white:'#eaf2ed',muted:'#bdc8cd',cyan:'#92dce6',gold:'#ffdb86',orange:'#ff9f55',red:'#ff665d',dark:'#111923'};
   const line=(a,b,color,width=2,dash=[])=>{if(!a||!b)return;ctx.strokeStyle=color;ctx.lineWidth=width;ctx.setLineDash(dash);ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();ctx.setLineDash([]);};
   function arrow(a,b,color,width=2,dash=[]){if(!a||!b)return;const n=norm(b.x-a.x,b.y-a.y);if(!n)return;line(a,b,color,width,dash);line(b,{x:b.x-n.x*9-n.y*5,y:b.y-n.y*9+n.x*5},color,width);line(b,{x:b.x-n.x*9+n.y*5,y:b.y-n.y*9-n.x*5},color,width);}
   function ring(p,r,color,width=2){if(!p)return;ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();ctx.arc(p.x,p.y,r,0,Math.PI*2);ctx.stroke();}
   function tag(p,text,color,dy=0){if(!p)return;ctx.font='600 11px system-ui,sans-serif';const tw=ctx.measureText(text).width+12,x=clamp(p.x,tw/2+3,w-tw/2-3),y=clamp(p.y+dy,12,h-12);ctx.fillStyle='#111923e8';ctx.fillRect(x-tw/2,y-9,tw,18);ctx.fillStyle=color;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(text,x,y);}
   ctx.save();ctx.lineCap='round';ctx.lineJoin='round';
   const priorityMark=data.marks.filter(m=>m.kind==='ko'||m.kind==='hit'&&m.tier==='heavy').sort((a,b)=>Number(b.kind==='ko')-Number(a.kind==='ko')||b.at-a.at)[0];
   const hint=data.hint,inside=p=>!!p&&p.x>=12&&p.x<=w-12&&p.y>=12&&p.y<=h-12;
   let drawnKind=null,drawnGate=null;
   // A compact spray of irregular metal chips, from the true contact toward
   // the attacker's measured post-contact movement. No ring, arrow or trail.
   function counterChips(m){const elapsed=now-m.at,p=P(m.p);if(!m.exchangeCounter||!m.counterHeading||!inside(p)||elapsed<0||elapsed>=245)return false;
    const u=elapsed/245,fade=(1-u)**.75,angle=Math.atan2(m.counterHeading.y,m.counterHeading.x);let count=0;
    for(let j=0;j<7;j++){const spread=[-.44,-.30,-.14,0,.13,.28,.43][j],d={x:Math.cos(angle+spread),y:Math.sin(angle+spread)},distance=(9+u*(24+(j%3)*11))*(.76+.24*(j%2)),tip=P(add(m.p,d,distance+5+j%3)),rear=P(add(m.p,d,Math.max(0,distance-5))),t=tip&&rear&&norm(tip.x-rear.x,tip.y-rear.y);if(!t)continue;
     const side={x:-t.y,y:t.x},width=1.4+(j%3)*.65,mid=add(rear,t,3);ctx.globalAlpha=fade;ctx.fillStyle='#161d21';ctx.beginPath();ctx.moveTo(tip.x,tip.y);ctx.lineTo(mid.x+side.x*(width+1),mid.y+side.y*(width+1));ctx.lineTo(rear.x,rear.y);ctx.lineTo(mid.x-side.x*(width+1),mid.y-side.y*(width+1));ctx.closePath();ctx.fill();ctx.fillStyle=j%3===0?'#ffe1a1':'#e4f5f1';ctx.beginPath();ctx.moveTo(tip.x,tip.y);ctx.lineTo(mid.x+side.x*width,mid.y+side.y*width);ctx.lineTo(rear.x,rear.y);ctx.lineTo(mid.x-side.x*width,mid.y-side.y*width);ctx.closePath();ctx.fill();count++;}
    if(elapsed<65){ctx.globalAlpha=1-elapsed/65;line({x:p.x-3,y:p.y},{x:p.x+3,y:p.y},'#fff8df',3);}
    if(count){last.renderedEvents.push({seq:m.seq,kind:'hit',contact:p,sparks:count,outcome:'exchange-counter',heading:m.counterHeading,ownCounter:true});last.drawn++;}
    return count>0;
   }
   if(state.room?.readableTrial){
    // Only true paired contacts, no target prediction, charge arrows,
    // hypothetical gate effects, or redundant floating diagnostics.
    const own=fighter(s,state.ownId);if(own?.alive&&state.room.status==='playing'){for(const sign of [-1,1]){const a=P({x:own.x+sign*29,y:own.y-8}),b=P({x:own.x+sign*29,y:own.y+8});line(a,b,'#11191c',5);line(a,b,'#dedbd0',2.5);}last.ownerMark={id:own.id,shape:'paired-identity-seams'};}
    for(const m of data.marks.filter(m=>m.kind==='hit'&&m.ownPair).slice(-3)){
     const p=P(m.p),age=now-m.at,heavy=m.tier==='heavy'&&m.reboundDirs?.length>0,life=heavy?245:110;if(!inside(p)||age<0||age>=life)continue;
     const u=age/life;ctx.globalAlpha=(1-u)**.72;let sparks=0,dirs=[];
     if(heavy){const d=m.reboundDirs[0];dirs=m.reboundDirs[1]&&m.reboundDirs[1].delta>=d.delta*.8?m.reboundDirs.slice(0,2):[d];
      for(const v of dirs){const ang=Math.atan2(v.d.y,v.d.x);for(let i=0;i<(dirs.length===2?4:7);i++){const a=ang+(i%4-1.5)*.13,n={x:Math.cos(a),y:Math.sin(a)},travel=3+u*(21+i%3*6),from=P(add(m.p,n,travel)),to=P(add(m.p,n,travel+9+i%3*2));if(!from||!to)continue;line(from,to,'#202426',4.8);line(from,to,i%3===0?'#ffd594':'#f2eee0',2.5);sparks++;}}
     }else for(let i=0;i<2;i++){const a=i*Math.PI+.63,n={x:Math.cos(a),y:Math.sin(a)};line(P(add(m.p,n,1+u*3)),P(add(m.p,n,5+u*5)),'#b6c4c1',1.5);sparks++;}
     if(sparks){last.renderedEvents.push({seq:m.seq,kind:'hit',tier:m.tier,contact:p,sparks,shape:heavy?'readable-rebound-fan':'readable-contact-chips',directions:dirs,ownPair:true});last.drawn++;}
    }ctx.restore();return last;
   }
   if(state.room?.arena==='vortex'){
    // Quiet shared 2D/3D presentation. No predicted route, orbit/charge
    // glow or floating prompt. Only real contact witnesses.
    const me=fighter(s,state.ownId);
    if(me?.alive&&state.room.status==='playing')for(const sign of [-1,1]){const a=P({x:me.x+sign*29,y:me.y-7}),b=P({x:me.x+sign*29,y:me.y+7});if(inside(a)&&inside(b)){line(a,b,'#171c22',4);line(a,b,'#d3d5ce',2);}}
    const narrow=w<550;
    for(const m of data.marks.filter(m=>m.kind==='hit'||m.kind==='wall').slice(-4)){
     if(m.exchangeCounter){counterChips(m);continue;}
     const p=P(m.p),elapsed=now-m.at;if(!inside(p))continue;
     const wall=m.kind==='wall',heavy=m.tier==='heavy',life=wall?230:heavy?185:115;
     if(elapsed>=life)continue;const u=elapsed/life,fade=1-u;let count=0;
     if(wall&&m.d){
      const t={x:-m.d.y,y:m.d.x},dir=Array.isArray(m.wallBefore)?Math.sign(m.wallBefore[0]*t.x+m.wallBefore[1]*t.y)||1:1;
      const at=m.surface==='pillar'?m.p:add(m.p,m.d,-15),length=m.surface==='pillar'?clamp(m.wallTangent*2,4,9):clamp(m.wallTangent*3,5,17);
      const a=P(add(at,t,-dir*length)),b=P(at);if(inside(b)&&a){ctx.globalAlpha=fade*.95;line(a,b,'#11191d',narrow?3.4:4.2);line(a,b,'#e1ccb0',narrow?1.8:2.3);count++;}
      // On the bumper, keep the mark on its local face; no flying hit fan.
      if(m.surface!=='pillar')for(let j=0;j<3;j++){const d=norm(m.d.x*.55+t.x*dir*(.45+j*.35),m.d.y*.55+t.y*dir*(.45+j*.35));const a=P(add(at,d,2+u*6)),b=P(add(at,d,5+u*12));ctx.globalAlpha=fade*.8;line(a,b,'#dfc69e',1.4);count++;}
     }else if(!wall){
      const dirs=m.dirs||[],n=heavy?8:4,own=m.ownHeavy&&m.heading;for(let j=0;j<n;j++){const e=own?{d:m.heading}:dirs[j%Math.max(1,dirs.length)],angle=e?Math.atan2(e.d.y,e.d.x)+(j%4-1.5)*.24:j*2*Math.PI/n,d={x:Math.cos(angle),y:Math.sin(angle)};const a=P(add(m.p,d,1+u*8)),b=P(add(m.p,d,(heavy?17:9)+(j%4)*2+u*(heavy?14:7)));if(!a||!b)continue;ctx.globalAlpha=fade*.96;line(a,b,'#171c1d',heavy?(narrow?4:5.8):3);line(a,b,own?'#ffe0a8':heavy?'#e0e6e0':'#aab9b9',heavy?(narrow?2.4:3.3):1.6);count++;}
     }
     if(count)last.renderedEvents.push({seq:m.seq,kind:m.kind,surface:m.surface,contact:p,sparks:count,ownPair:m.ownPair,ownHeavy:m.ownHeavy,heading:m.heading,chargeSeq:m.chargeSeq,outcome:wall?(m.surface==='pillar'?'pillar-scrape':'wall-scrape'):m.outcome});
    }
    ctx.restore();return last;
   }
   // One target locator for the current explicit lock only. Readiness is
   // current observed state, not a hit prediction. Never illuminate a gate
   // for a hypothetical exit. Gate geometry remains useful without a hint.
   const locked=fighter(s,state.targetId),me=fighter(s,state.ownId),ordinary=!state.room?.practice&&state.room?.arena==='colosseum',duel=ordinary&&state.room?.players?.length===1&&state.room?.bots===1;
   // Owner: a solid downward pennant plus two cut-out shoulders. Target:
   // open square corners. Both work in monochrome and avoid the spinning rim.
   if(duel&&state.room?.status==='playing'&&me?.alive){const a=P(point(me));if(inside(a)){for(const sign of [-1,1]){const u=P({x:me.x+sign*29,y:me.y-8}),v=P({x:me.x+sign*29,y:me.y+8});line(u,v,'#101719',5);line(u,v,'#e0dfcf',2.5);}last.ownerMark={id:me.id,shape:'paired-identity-seams'};}}
   if(duel&&state.room?.shortMode&&state.room.status==='playing'&&me?.alive){
    // Reuse the short direction notch on the owner's rim. Only current
    // selected direction or the owner's actual motion, never rival lead.
    const own=fighter(state.authoritative||s,state.ownId),aim=state.chargeAim,manual=Number.isInteger(aim)&&aim>=0&&aim<8;
    if(own?.chargeAvailable===true&&!own.rail&&!own.actionBlocked&&!own.charging&&now-lastSimProgress<=250){
     const d=manual?{x:Math.cos(aim*Math.PI/4),y:Math.sin(aim*Math.PI/4)}:len(own.vx,own.vy)>=14?norm(own.vx,own.vy):null;
     if(d){const tip=P(add(me,d,33)),back=P(add(me,d,25));if(inside(tip)&&inside(back)){const n=norm(tip.x-back.x,tip.y-back.y);if(n){const side={x:-n.y,y:n.x};ctx.globalAlpha=.94;for(const sign of [-1,1]){const a=add(back,side,4*sign);line(a,tip,'#101518',5);line(a,tip,'#e9d6ac',2.6);}last.chargeAim={mode:manual?'cut':'momentum',aim:manual?aim:null,heading:d,target:null,sampleTime:(state.authoritative||s).time,shape:'short-direction-notch'};}}}
    }
   }
   if(ordinary&&!duel&&state.room?.status==='playing'&&me?.alive){
    const a=P(point(me)),e=P({x:me.x+23,y:me.y});
    if(inside(a)){
     const radius=clamp(e?len(e.x-a.x,e.y-a.y)+5:18,14,30),tip={x:a.x,y:a.y-radius-3},l={x:a.x-9,y:tip.y-12},r={x:a.x+9,y:tip.y-12};
     ctx.globalAlpha=1;ctx.fillStyle='#f2f1df';ctx.strokeStyle='#101518';ctx.lineWidth=3.5;ctx.beginPath();ctx.moveTo(l.x,l.y);ctx.lineTo(r.x,r.y);ctx.lineTo(tip.x,tip.y);ctx.closePath();ctx.stroke();ctx.fill();
     // Non-spinning paired floor inlays, projected in arena coordinates rather than around the tilted rotor.
     for(const sign of [-1,1]){const corners=[{x:me.x+sign*31,y:me.y-9},{x:me.x+sign*38,y:me.y-9},{x:me.x+sign*38,y:me.y+9},{x:me.x+sign*31,y:me.y+9}].map(P);if(corners.every(Boolean)){ctx.globalAlpha=.82;ctx.fillStyle='#111c20';ctx.beginPath();corners.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.closePath();ctx.fill();line(corners[0],corners[3],'#9caea9',2.4);}}
     // Acknowledgement on the existing floor inlays, never on a new ring.
     // Solid steel = accepted; diagonal cut = refused; split = accepted without
     // confirmed target contact. An unanswered request is neutral, not a miss.
     if(attempt){
      const elapsed=now-attempt.wall,simAge=finite(s?.time)&&finite(attempt.at)?s.time-attempt.at:0;
      let status=attempt.status;
      if(status==='pending'&&elapsed>900)status='unknown';
      if(status==='accepted'&&simAge>.75)status=attempt.contact||'miss';
      const life=attempt.status==='accepted'?1900:attempt.status==='prepared'?1500:850;
      if(elapsed<=life&&status!=='pending'&&status!=='unknown'&&status!=='prepared'){
       let drawn=0;for(const sign of [-1,1]){
        const a=P({x:me.x+sign*31,y:me.y-9}),b=P({x:me.x+sign*38,y:me.y+9}),m=P({x:me.x+sign*34.5,y:me.y});
        if(!a||!b||!m)continue;ctx.globalAlpha=.92;
        if(status==='rejected'||status==='cancelled'){line(a,b,'#172126',5);line(a,b,'#d69c82',2.4);}
        else if(status==='accepted'||status==='matched'){line(a,b,'#172126',6);line(a,b,'#c3e0d9',3);}
        else if(status==='target-contact'){
         // Two separate steel seams = target touched, but not a clean strike.
         // Keep the target locator open, including in a dual-charge collision.
         for(const y of [-4,4]){const u=P({x:me.x+sign*31,y:me.y+y}),v=P({x:me.x+sign*38,y:me.y+y});line(u,v,'#172126',5);line(u,v,'#b6c7c5',2.5);}
        }
        else{line(a,add(m,{x:(a.x-m.x)*.33,y:(a.y-m.y)*.33},1),'#d4aa83',2.6);line(b,add(m,{x:(b.x-m.x)*.33,y:(b.y-m.y)*.33},1),'#d4aa83',2.6);}drawn++;
       }
       last.chargeAction={requestId:attempt.requestId,requested:attempt.requested,status,accepted:attempt.status==='accepted',at:attempt.at,drawn,targetContact:!!attempt.targetContact,offTargetContact:!!attempt.offTargetContact};
      }else if(elapsed>life)attempt=null;
     }
     // The selected impulse vector, not a predicted trajectory or hit cue.
     const raw=state.authoritative||s,own=fighter(raw,state.ownId),q=fighter(raw,state.targetId),aim=state.chargeAim;
     const manual=Number.isInteger(aim)&&aim>=0&&aim<8;
     const target=q?.alive?q:!state.targetId&&own?raw?.fighters?.filter(f=>f.alive&&f.id!==state.ownId).sort((a,b)=>len(a.x-own.x,a.y-own.y)-len(b.x-own.x,b.y-own.y))[0]:null;
     if(own?.chargeAvailable===true&&!own.rail&&!own.actionBlocked&&now-lastSimProgress<=250&&(!state.targetId||target)&&attempt?.status!=='pending'){
      const d=manual?{x:Math.cos(aim*Math.PI/4),y:Math.sin(aim*Math.PI/4)}:target&&norm(target.x+target.vx*.12-own.x,target.y+target.vy*.12-own.y);
      if(d){const start=P(add(me,d,33)),end=P(add(me,d,51));if(start&&end){ctx.globalAlpha=manual?.96:.62;arrow(start,end,'#101518',5);arrow(start,end,manual?'#e2cfaa':'#aab9b8',2.4);last.chargeAim={mode:manual?'cut':'direct',aim:manual?aim:null,heading:d,target:target?.id||null,sampleTime:raw.time};}}
     }
     last.ownerMark={id:me.id,shape:'solid-pennant',ground:'paired-inlays'};
    }
   }
   // Use post-contact velocity only to check whether observed movement still
   // agrees with the initial recoil. Draw ONLY observed pose history. No path
   // is extended into the future, through a turn, or across a missing sample.
   if(rebound){
    const age=now-rebound.wallAt,t=s?.time,actor=ordinary?fighter(s,rebound.id):locked;
    if(!actor?.alive||actor.id!==rebound.id||!me?.alive||state.room?.status!=='playing'||!finite(t)||t<rebound.simAt-.005||t-rebound.simAt>.65||age>780||now-lastSimProgress>250)rebound=null;
    else if(rebound.lastTime!==t){
     const pos=point(actor),prev=rebound.points.at(-1);
     if(!pos)rebound=null;
     else if(prev){
      const dx=pos.x-prev.x,dy=pos.y-prev.y,distance=len(dx,dy),along=dx*rebound.heading.x+dy*rebound.heading.y;
      if(t-prev.t>.20||distance>100||along < -1.5)rebound=null;
      else if(distance>=.9){rebound.points.push({...pos,t});}
     }else rebound.points.push({...pos,t});
     if(rebound){rebound.lastTime=t;while(rebound.points.length>1&&(t-rebound.points[0].t>(duel?.20:.34)||rebound.points.length>12))rebound.points.shift();}
    }
   }
   if(rebound&&rebound.points.length>=2){
    const pts=rebound.points,head=pts.at(-1),projected=pts.map(P),base=P(head);
    if(inside(base)&&projected.every(Boolean)){
     const travelled=pts.slice(1).reduce((sum,p,i)=>sum+len(p.x-pts[i].x,p.y-pts[i].y),0);
     if(travelled>=4){
      const alpha=clamp(1-(now-rebound.wallAt)/780,.18,1);
      // A short metallic wake ending at the model, with its final tangent
      // marked outside the rotor. Two tones improve contrast on the floor.
      for(let i=1;i<projected.length;i++){const a=projected[i-1],b=projected[i],weight=i/(projected.length-1);ctx.globalAlpha=alpha*weight*(duel?.78:ordinary?.55:.85);line(a,b,'#26201a',ordinary?6:5);line(a,b,ordinary?'#f5e4bc':'#f3cc99',duel?2.5:ordinary?3.4:2.8);}
      const prev=projected.at(-2),n=norm(base.x-prev.x,base.y-prev.y);
      if(n&&!ordinary){const e=P({x:head.x+23,y:head.y}),r=clamp(e?len(e.x-base.x,e.y-base.y)+4:17,12,27),tip=add(base,n,r+11),tangent={x:-n.y,y:n.x},back=add(tip,n,-8);ctx.globalAlpha=alpha;line(add(back,tangent,5),tip,'#f6ddaf',2.5);line(add(back,tangent,-5),tip,'#f6ddaf',2.5);}
      last.rebound={seq:rebound.seq,id:rebound.id,ownPair:rebound.ownPair,linked:rebound.linked,ownStrike:rebound.ownStrike,simAt:rebound.simAt,heading:rebound.heading,delta:rebound.delta,points:pts.map(p=>({...p})),travelled,ageMs:ageSafe(now-rebound.wallAt)};
     }
    }
   }
   // Two short, subdued tracks of the *observed* outgoing rotor poses.
   // Only after the accepted smash contact; stop sampling on a later
   // collision, turn, rail, KO or stale snapshot. No projected trajectories.
   if(smashRecoil){
    const m=smashRecoil,t=s?.time,age=now-m.wallAt;
    if(!state.room?.shortMode||state.room.status!=='playing'||!finite(t)||age>360||now-lastSimProgress>250)smashRecoil=null;
    else if(t>=m.simAt&&t-m.simAt<=.24){
     for(const tr of m.tracks){const f=fighter(s,tr.id),p=point(f);if(tr.stopAt!=null&&t>=tr.stopAt||!f?.alive||f.rail||!p){if(tr.stopAt==null)tr.stopAt=t;continue;}if(tr.lastTime===t)continue;const prev=tr.points.at(-1);if(prev){const dx=p.x-prev.x,dy=p.y-prev.y,d=len(dx,dy),along=dx*tr.heading.x+dy*tr.heading.y;if(t-prev.t>.12||d>65||along<-.75){tr.stopAt=t;continue;}if(d>=1)tr.points.push({...p,t});}else tr.points.push({...p,t});tr.lastTime=t;}
    }
    if(smashRecoil&&t>=m.simAt&&age>=0){const paths=[];for(const tr of m.tracks){const pts=tr.points;if(pts.length<2)continue;const head=pts.at(-1),actor=fighter(s,tr.id),end=point(actor);if(!end||!actor.alive||actor.rail)continue;let distance=0;const tails=[];for(let i=pts.length-1;i>0;i--){const a=pts[i-1],b=pts[i],d=len(b.x-a.x,b.y-a.y);if(d<=.01)continue;const from=distance,to=distance+d;distance=to;const lo=Math.max(from,20),hi=Math.min(to,51);if(hi<=lo)continue;const interpolate=v=>({x:b.x+(a.x-b.x)*(v-from)/d,y:b.y+(a.y-b.y)*(v-from)/d});const A=interpolate(hi),B=interpolate(lo),pa=P(A),pb=P(B);if(!pa||!pb||len(B.x-end.x,B.y-end.y)<17)continue;ctx.globalAlpha=clamp(1-age/360,0,1)*.70;line(pa,pb,'#25282a',4.4);line(pa,pb,tr.id===state.ownId?'#a9c3c9':'#e6cda1',1.8);tails.push({a:A,b:B});if(distance>=51)break;}if(tails.length)paths.push({id:tr.id,heading:tr.heading,points:pts.map(p=>({...p})),segments:tails.length});}
     if(paths.length){last.renderedEvents.push({seq:m.seq,kind:'hit',requestId:m.requestId,shape:'spin-smash-recoil-tracks',outcome:'smash-recoil',paths});last.drawn++;}
    }
   }
   // A short confirmation is tied to the struck rotor's displayed pose.
   // It is not a new lock. If TAB has changed selection, keep the new lock
   // open and show the old target's existing bracket shape only as a receipt.
   if(receipt&&(!ordinary||state.room.status!=='playing'||!me?.alive||!fighter(s,receipt.id)?.alive||!finite(s?.time)||s.time-receipt.simAt>.55||now-receipt.wallAt>700||now-lastSimProgress>250))receipt=null;
   const receiptActor=receipt&&fighter(s,receipt.id);
   function paintReceipt(actor){const p=P(point(actor)),edge=P({x:actor.x+23,y:actor.y});if(!inside(p)||!edge)return false;
    const r=clamp(len(edge.x-p.x,edge.y-p.y)+5,11,28)+4,half=Math.max(10,Math.min(17,r*.63));
    const a={x:p.x-r,y:p.y-half},b={x:p.x+r,y:p.y-half},c={x:p.x+r,y:p.y+half},d={x:p.x-r,y:p.y+half};
    const alpha=clamp(1-(now-receipt.wallAt)/850,.55,1);ctx.globalAlpha=alpha;
    for(const [u,v] of [[a,b],[b,c],[c,d],[d,a]]){line(u,v,'#101518',6);line(u,v,'#fff0bc',3);}
    // Tiny square latch teeth on the original side shoulders, not a ring.
    for(const sign of [-1,1]){const x=p.x+sign*r;line({x:x-sign*4,y:p.y-3},{x:x+sign*3,y:p.y-3},'#fff0bc',2.5);line({x:x-sign*4,y:p.y+3},{x:x+sign*3,y:p.y+3},'#fff0bc',2.5);}
    last.targetReceipt={...receipt,shape:'closed-target',screen:p,radius:r,half,sim:s.time,currentLock:state.targetId};return true;
   }
   if(!duel&&state.room?.arena==='colosseum'&&state.room.status==='playing'&&locked?.alive&&me?.alive&&inside(P(point(locked)))){
    const target=P(point(locked)),edge=P({x:locked.x+23,y:locked.y}),rr=clamp(edge?len(edge.x-target.x,edge.y-target.y)+5:17,11,28);
    const lesson=tutorialCue(state,state.authoritative||s),fresh=!finite(s?.time)||now-lastSimProgress<=250;
    const raw=state.authoritative||s;
    if(raw?.time!==lessonRawTime){lessonRawTime=raw?.time;lessonRawWall=now;}
    const validLesson=lesson&&fresh&&!priorityMark&&(!finite(raw?.time)||now-lessonRawWall<=250);
    // Require uninterrupted observed preparation before displaying it. Gold
    // is never latched and does not depend on the preparation debounce.
    if(validLesson&&lesson.phase==='prepare'){lessonPrepSince??=raw.time;}else lessonPrepSince=null;
    const phase=lesson?(validLesson?(lesson.phase==='prepare'&&!(finite(lessonPrepSince)&&raw.time-lessonPrepSince>=.16)?'wait':lesson.phase):'wait'):null;
    if(raw?.time!==arenaRawTime){arenaRawTime=raw?.time;arenaRawWall=now;}
    const liveAngle=!lesson&&fresh&&(!finite(raw?.time)||now-arenaRawWall<=250);
    const candidate=ordinary&&liveAngle?chargeDirection(state,raw):null;
    if(candidate?.ready&&(attempt?.status==='pending'||attempt?.status==='accepted'&&raw.time<=attempt.at+.08||me.rail||me.actionBlocked||me.posture==='tumbling'||me.chargeAvailable===false||receiptActor?.id===locked.id)){candidate.ready=false;candidate.reason='unavailable';}
    const direction=stableDirection(candidate,raw,now);
    if(candidate&&!direction)last.chargeWait={id:candidate.id,reason:candidate.ready?'settling':candidate.reason,distance:candidate.distance,blocker:candidate.blocker,sampleTime:raw.time};
    const currentTelemetry=ordinary&&fighter(raw,state.ownId)?.chargeAvailable!==undefined;
    const route=liveAngle?insideRoute(state,raw):null,angle=route?.ready?arenaAngle(state,raw):null;
    if(route&&currentTelemetry&&(!direction?.ready||!me?.alive||me.rail||me.actionBlocked||me.posture==='tumbling'))route.ready=false;
    const available=lesson?phase==='strike':ordinary?(currentTelemetry?!!direction?.ready:!!route?.ready):!!hint?.ready&&hint.targetId===locked.id;
    const color=lesson?(phase==='strike'?'#ffde36':phase==='prepare'?'#43d9ed':'#a4afb3'):state.room?.practice?(available?c.gold:c.muted):c.muted;ctx.globalAlpha=lesson?.99:priorityMark?.57:.9;
    if(lesson){
     // Screen-space geometry between the *current displayed* centres and
     // physical gate. No predicted collision, extrapolation or gate lighting.
     // Leave an exclusion radius around each rotor and stop short of the lip.
     const self=P(point(me)),gate=P({x:0,y:Math.sign(locked.y||1)*((s.radius||230)+25)}),ownEdge=P({x:me.x+23,y:me.y});
     const radius=clamp(rr+8,22,38),ownRadius=clamp(ownEdge&&self?len(ownEdge.x-self.x,ownEdge.y-self.y)+9:24,20,38);
     const inward=self?norm(target.x-self.x,target.y-self.y):null,outer=gate?norm(gate.x-target.x,gate.y-target.y):null;
     const stroke=(a,b,ink,width)=>{line(a,b,'#0b1115',width+4);line(a,b,ink,width);};
     // Wide outer shoulders aligned perpendicular to the player's approach.
     const axis=inward||{x:0,y:-1},side={x:-axis.y,y:axis.x},arm=phase==='strike'?12:8,half=phase==='strike'?13:10;
     for(const sign of [-1,1]){
      const mid=add(target,side,sign*radius),lo=add(mid,axis,-half),hi=add(mid,axis,half);
      stroke(lo,hi,color,phase==='strike'?4.5:3);
      stroke(lo,add(lo,side,-sign*arm),color,phase==='strike'?4.5:3);
      stroke(hi,add(hi,side,-sign*arm),color,phase==='strike'?4.5:3);
     }
     if(phase!=='wait'&&self&&gate&&inward&&outer){
      const d=len(target.x-self.x,target.y-self.y),outD=len(gate.x-target.x,gate.y-target.y);
      // Short inner-side arrow terminates outside the target, showing
      // approach direction. Gate-side segment is neutral ivory, not a
      // projected trajectory; it always ends before the real gate.
      if(d>ownRadius+radius+8){
       const tip=add(target,inward,-radius),start=add(tip,inward,-Math.min(42,d-ownRadius-radius)),back=add(tip,inward,-9);
       stroke(start,tip,color,phase==='strike'?4.5:3);
       stroke(add(back,side,6),tip,color,phase==='strike'?4.5:3);stroke(add(back,side,-6),tip,color,phase==='strike'?4.5:3);
      }
      if(outD>radius+23){
       const start=add(target,outer,radius+3),end=add(start,outer,Math.min(34,outD-radius-20));
       stroke(start,end,'#b9b7a3',2.5);
      }
     }
    }else{
     if(!(ordinary&&receiptActor?.id===locked.id))for(const sign of [-1,1]){const x=target.x+sign*(rr+(ordinary?4:0)),y=target.y,half=ordinary?10:6,arm=ordinary?8:5;
      const lines=[[{x,y:y-half},{x,y:y+half}],[{x,y:y-half},{x:x-sign*arm,y:y-half}],[{x,y:y+half},{x:x-sign*arm,y:y+half}]];
      for(const [a,b] of lines){if(ordinary)line(a,b,'#101518',6);line(a,b,color,ordinary?2.8:1.8);}}
     // A split, muted notch is geometry only. Close its small central gap
     // in brass only when the current short relative-motion route is clear.
     if(!currentTelemetry&&route&&receiptActor?.id!==locked.id&&inside(P(route.mouth))){
      const mouth=P(route.mouth),n=norm(mouth.x-target.x,mouth.y-target.y);
      if(n){const t={x:-n.y,y:n.x},mid=add(target,n,rr+11);
       ctx.globalAlpha=.94;for(const sign of [-1,1]){
        const a=add(mid,t,sign*4),b=add(mid,t,sign*13),c=add(b,n,-5);
        line(a,b,'#101518',6);line(b,c,'#101518',6);
        const ink=route.ready?'#e9c27a':'#a4afb3';line(a,b,ink,2.5);line(b,c,ink,2.5);
       }
       if(route.ready){const a=add(mid,t,-4),b=add(mid,t,4);line(a,b,'#101518',6);line(a,b,'#f6d99d',2.8);}
       last.insideRoute={...route,shape:route.ready?'closed-brass':'split-neutral',sampleTime:raw.time};}
     }
     if(!currentTelemetry&&angle&&route?.ready&&receiptActor?.id!==locked.id&&inside(P(angle.mouth))){
      // An open notch on the gate-facing side of the existing locator.
      // The opposite (inner) side is left open for the incoming player.
      const mouth=P(angle.mouth),n=norm(mouth.x-target.x,mouth.y-target.y);
      if(n){const t={x:-n.y,y:n.x},mid=add(target,n,rr+6),a=add(mid,t,-9),b=add(mid,t,9);
       ctx.globalAlpha=.94;line(a,b,'#0b1115',6);line(a,b,'#e9c27a',3);
       for(const side of [-1,1]){const end=add(mid,t,9*side),corner=add(end,n,-5);line(end,corner,'#0b1115',6);line(end,corner,'#e9c27a',3);}
       drawnKind='gate';drawnGate=angle.mouth;last.arenaAngle={id:angle.id,sign:angle.sign,kind:'gate'};last.focusCue={kind:'gate',targetId:angle.id,gateSign:angle.sign};
      }
     }
    }
    if(ordinary&&direction?.ready&&me?.alive&&!me.rail&&!me.actionBlocked&&me.posture!=='tumbling'&&receiptActor?.id!==locked.id){
     const origin=P(point(locked)),ahead=P(add(locked,direction.heading,30)),n=ahead&&origin&&norm(ahead.x-origin.x,ahead.y-origin.y);
     if(n){const side={x:-n.y,y:n.x},tip=add(target,n,-rr-5),back=add(tip,n,-9);ctx.globalAlpha=.96;for(const sign of [-1,1]){const a=add(back,side,4*sign);line(a,tip,'#101518',5);line(a,tip,'#e9d6ac',2.6);}last.chargeDirection={...direction,screen:tip,shape:'short-direction-notch'};}
    }
    if(lesson){if(phase==='strike')lessonSawStrike=true;last.lesson={phase,id:locked.id,sawStrike:lessonSawStrike,wall:now,reason:!validLesson?'stale-or-impact':phase==='wait'&&lesson.phase==='prepare'?'preparation-debounce':phase};}
    last.targetMark={id:locked.id,ready:available,shape:ordinary?(receiptActor?.id===locked.id?'closed-target':'open-corners'):'brackets',screen:target,radius:rr+4,half:ordinary?10:6};last.drawn++;
    // Retain geometric state in the diagnostic hint only, not a visible gate opportunity.
    last.geometryHint=hint?.kind||null;
   }else chase=null;
   recordWindow(drawnKind,last.arenaAngle?.id,drawnGate,now,s?.time);
   if(receiptActor&&!duel)paintReceipt(receiptActor);

   // Event effects are anchored in world space. No contact-to-KO connector or
   // extrapolated victim trajectory: the ordinary model and measured pose trail
   // show displacement. A confirmed gate flash is local to the actual mouth.
   // Budget by real contact, with one strongest current impulse per rotor.
   // Distinguish actual paired velocity changes from cosmetic sparks.
   const hits=data.marks.filter(m=>m.kind==='hit').sort((a,b)=>({heavy:3,medium:2,light:1}[b.tier]-{heavy:3,medium:2,light:1}[a.tier])||b.at-a.at);
   if(ordinary)hits.sort((a,b)=>Number(b.ownHeavy)-Number(a.ownHeavy)||Number(b.ownPair)-Number(a.ownPair)||b.at-a.at);
   const currentHeavy=hits.filter(m=>m.tier==='heavy').slice(0,2);
   const selectedHits=new Set([...currentHeavy,...hits.filter(m=>m.tier!=='heavy').slice(0,currentHeavy.length?2:4),...hits.filter(m=>m.ownStrike).slice(0,1)]);
   const directionOwners=new Set();
   for(const mark of hits){
    const quad=state.room?.quadTrial===true&&quadScope(state.room),m=quad&&!mark.quadReceipt&&mark.ownHeavy?{...mark,ownHeavy:false,ownStrike:false,heading:null}:mark;
    if(!selectedHits.has(m))continue;
    if(m.exchangeCounter){counterChips(m);continue;}
    const p=P(m.p);if(!inside(p))continue;
    if(quad&&m.quadReceipt){
     const age=now-m.at,life=230,n=m.quadReceipt.heading,side={x:-n.y,y:n.x};
     if(age>=0&&age<life){const u=age/life,fade=(1-u)**.8;let sparks=0;ctx.globalAlpha=fade;
      // One jagged white-hot metal fracture from actual contact into victim travel.
      const points=[[0,0],[6,-2.5],[11,1.5],[17,-1],[24,0]].map(([x,y])=>P(add(add(m.p,n,x*(.8+u*.3)),side,y)));
      if(points.every(Boolean)){for(let i=1;i<points.length;i++){line(points[i-1],points[i],'#1e2225',6);line(points[i-1],points[i],'#e8c894',3.6);line(points[i-1],points[i],'#fffdf1',1.8);sparks++;}}
      for(let i=0;i<4;i++){const angle=Math.atan2(n.y,n.x)+[-.32,-.12,.14,.34][i],d={x:Math.cos(angle),y:Math.sin(angle)},travel=8+u*(16+i*3);line(P(add(m.p,d,travel)),P(add(m.p,d,travel+5)),'#f4eee0',1.8);sparks++;}
      if(sparks){last.renderedEvents.push({seq:m.seq,kind:'hit',tier:m.tier,contact:p,sparks,ownPair:true,ownHeavy:true,shape:'quad-confirmed-metal-fracture',quadReceipt:m.quadReceipt,heading:n});last.drawn++;}
     }continue;
    }
    if(duel){
     if(m.stanceHit&&m.stanceHeading){const age=now-m.at,u=age/320;if(u>=0&&u<1){const n=m.stanceHeading,side={x:-n.y,y:n.x},fade=(1-u)**.65;let strokes=0;for(let i=0;i<3;i++){const x=5+i*9+u*13,half=16-i*2;const a=P(add(add(m.p,n,x),side,-half)),b=P(add(add(m.p,n,x+5),side,0)),c=P(add(add(m.p,n,x),side,half));if(!a||!b||!c)continue;ctx.globalAlpha=fade;line(a,b,'#1a262c',9-i);line(b,c,'#1a262c',9-i);line(a,b,'#bfebef',6.5-i*.7);line(b,c,'#bfebef',6.5-i*.7);if(i===0){line(a,b,'#f4ffff',2);line(b,c,'#f4ffff',2);}strokes+=2;}if(strokes){last.renderedEvents.push({seq:m.seq,kind:'hit',outcome:'stance-impact',shape:'stance-metal-shock',requestId:m.stanceId,heading:n,contact:p,strokes});last.drawn++;}}continue;}
     const elapsed=now-m.at,smash=state.room.shortMode&&m.spinSmash,heavy=state.room.shortMode?smash:m.tier==='heavy',life=smash?280:heavy?285:135;if(elapsed<0||elapsed>=life)continue;
     if(smash&&m.smashHeading){
      // Contact glint is a single compact, diagonal metal strike. Separate
      // fragments move outward on the measured victim heading, never a beam.
      const n=m.smashHeading,side={x:-n.y,y:n.x},u=clamp(elapsed/280,0,1),angle=Math.atan2(n.y,n.x);let sparks=0,slash=0;
      if(elapsed<126){const q=norm(side.x*.92+n.x*.39,side.y*.92+n.y*.39),a=P(add(m.p,q,-19)),b=P(add(m.p,q,18));if(a&&b){const alpha=clamp(1-elapsed/126,0,1);ctx.globalAlpha=alpha;line(a,b,'#242329',7);line(a,b,'#e9c998',4.5);line(a,b,'#fff9e9',2.1);const h=P(add(m.p,n,5)),k=P(add(m.p,n,-5));if(h&&k){ctx.globalAlpha=alpha*.85;line(k,h,'#fffef4',3);}slash=1;}}
      const spread=[-.48,-.30,-.16,-.04,.12,.25,.42,.51];
      for(let j=0;j<8;j++){const a=angle+spread[j],d={x:Math.cos(a),y:Math.sin(a)},travel=5+u*(24+(j%4)*7),length=4+(j%3)*2,head=P(add(m.p,d,travel+length)),rear=P(add(m.p,d,travel)),mid=P(add(m.p,d,travel+length*.44));if(!head||!rear||!mid)continue;const axis=norm(head.x-rear.x,head.y-rear.y);if(!axis)continue;const s={x:-axis.y,y:axis.x},w=1.25+(j%3)*.45,alpha=(1-u)**.8;ctx.globalAlpha=alpha;ctx.fillStyle='#26282b';ctx.beginPath();ctx.moveTo(head.x,head.y);ctx.lineTo(mid.x+s.x*(w+.8),mid.y+s.y*(w+.8));ctx.lineTo(rear.x,rear.y);ctx.lineTo(mid.x-s.x*(w+.8),mid.y-s.y*(w+.8));ctx.closePath();ctx.fill();ctx.fillStyle=j%3===0?'#ffdfa1':'#e8f0ef';ctx.beginPath();ctx.moveTo(head.x,head.y);ctx.lineTo(mid.x+s.x*w,mid.y+s.y*w);ctx.lineTo(rear.x,rear.y);ctx.lineTo(mid.x-s.x*w,mid.y-s.y*w);ctx.closePath();ctx.fill();sparks++;}
      if(sparks||slash){last.renderedEvents.push({seq:m.seq,kind:'hit',requestId:m.requestId,contact:p,sparks,slash,ownHeavy:true,outcome:'own-heavy',shape:'spin-smash-metal-fan',style:'contact-slash-detached-chips',heading:n,life:280});last.drawn++;}continue;
     }
     const u=elapsed/life,fade=(1-u)**.7,dirs=heavy?m.dirs.filter(e=>e.speed>.1):[],n=dirs.length?(smash?12:9):3;let sparks=0;
     for(let j=0;j<n;j++){const entry=dirs[j%Math.max(1,dirs.length)],angle=entry?Math.atan2(entry.d.y,entry.d.x)+(j%5-2)*.14:j*Math.PI*2/n+.45,d={x:Math.cos(angle),y:Math.sin(angle)},travel=dirs.length?(6+u*((smash?31:25)+(j%4)*6)):(2+u*6),tip=P(add(m.p,d,travel+(dirs.length?8:3))),rear=P(add(m.p,d,Math.max(0,travel-3))),axis=tip&&rear&&norm(tip.x-rear.x,tip.y-rear.y);if(!axis)continue;
      const normal={x:-axis.y,y:axis.x},mid=add(rear,axis,len(tip.x-rear.x,tip.y-rear.y)*.55),width=dirs.length?(smash?1.8:1.3)+(j%3)*.45:.75;
      ctx.globalAlpha=fade;ctx.fillStyle='#192123';ctx.beginPath();ctx.moveTo(tip.x,tip.y);ctx.lineTo(mid.x+normal.x*(width+.6),mid.y+normal.y*(width+.6));ctx.lineTo(rear.x,rear.y);ctx.lineTo(mid.x-normal.x*(width+.6),mid.y-normal.y*(width+.6));ctx.closePath();ctx.fill();ctx.fillStyle=dirs.length?(j%3===0?'#ffe0a0':'#e5eae6'):'#bdc9c6';ctx.beginPath();ctx.moveTo(tip.x,tip.y);ctx.lineTo(mid.x+normal.x*width,mid.y+normal.y*width);ctx.lineTo(rear.x,rear.y);ctx.lineTo(mid.x-normal.x*width,mid.y-normal.y*width);ctx.closePath();ctx.fill();sparks++;
     }
     if(sparks)last.renderedEvents.push({seq:m.seq,kind:'hit',tier:m.tier,contact:p,sparks,ownPair:m.ownPair,ownHeavy:m.ownHeavy,ownCounter:!!m.ownCounter,outcome:m.outcome,shape:smash?'spin-smash-metal-chips':dirs.length?'heavy-directional-chips':'contact-short-chips',directions:dirs,spinSmash:!!smash});last.drawn++;continue;
    }
    const elapsed=now-m.at,heavy=duel?m.tier==='heavy':ordinary?m.ownHeavy:m.tier==='heavy',medium=m.tier==='medium',sparkLife=duel?(m.ownHeavy?230:heavy?145:medium?105:80):ordinary?(heavy?230:medium?115:90):heavy?165:medium?120:85;
    const playerHeavy=ordinary&&currentHeavy.some(x=>x.ownHeavy);
    const u=clamp(elapsed/sparkLife,0,1),fade=1-u,emphasis=playerHeavy&&!m.ownPair?.52:currentHeavy.length&&!heavy?.42:1;
    const dirs=duel?(m.ownHeavy?[{d:m.heading,id:m.id===state.ownId?m.otherId:m.id,speed:1}]:m.dirs):ordinary?(m.ownHeavy||m.ownCounter&&m.counterHeading?[{d:m.ownHeavy?m.heading:m.counterHeading,id:m.id===state.ownId?m.otherId:m.id,speed:1}]:[]):m.dirs;let sparks=0;
    if(elapsed<sparkLife){
     const count=duel?(heavy?m.ownHeavy?12:6:medium?4:2):ordinary?(heavy?10:m.ownPair?4:2):heavy?12:medium?5:3;
     for(let j=0;j<count;j++){
      // No direction inferred from identity. With missing telemetry use a
      // symmetrical tiny spark, not a made-up ejection arrow.
      const entry=dirs[j%Math.max(1,dirs.length)],angle=entry?Math.atan2(entry.d.y,entry.d.x)+((j*2.399963)%(ordinary&&heavy?.64:1.10)-(ordinary&&heavy?.32:.55)):j*Math.PI*2/count;
      const d={x:Math.cos(angle),y:Math.sin(angle)},reach=(ordinary?(heavy?(duel&&!m.ownHeavy?17:34):m.ownCounter?23:m.ownPair?10:6):heavy?34:medium?15:8)*(.65+(j%4)*.14),dist=reach*(.10+.9*u);
      const from=P(add(m.p,d,Math.max(0,dist-(heavy?11:4)))),to=P(add(m.p,d,dist+3));
      if(!from||!to)continue;
      ctx.globalAlpha=emphasis*fade*(ordinary?.78:1);if(ordinary&&heavy)line(from,to,'#241a13',4.7);line(from,to,heavy?(duel&&!m.ownHeavy?'#d0d9d8':'#ffe3a6'):m.ownCounter?'#c4e2df':ordinary&&!m.ownPair?'#8c999d':'#cfd5d2',heavy?ordinary?2.7:2.7:m.ownCounter?2.2:1.0);
      if(heavy&&j%3===0){ctx.globalAlpha=fade*.92;line(from,to,duel&&!m.ownHeavy?'#e3e8e6':'#fff0ce',.85);}sparks++;
     }
     // Bright contact core, no expanding disk.
     ctx.globalAlpha=emphasis*fade;line({x:p.x-2,y:p.y},{x:p.x+2,y:p.y},duel&&!m.ownHeavy?'#d7dddd':'#fff4da',heavy?3.1:1.0);
    }
    // Compact split brass impact stamp at the measured contact, facing the actual opponent impulse. No stamp on misses, dual charges or counters.
    let ownStamp=false;
    if(ordinary&&!duel&&m.ownHeavy&&elapsed<Math.min(m.duration,260)){
     const impulse=dirs.find(x=>x.id!==state.ownId&&x.speed>=.65),ahead=impulse&&P(add(m.p,impulse.d,30)),n=ahead&&norm(ahead.x-p.x,ahead.y-p.y);
     if(n){const t={x:-n.y,y:n.x},size=heavy?10:medium?7:4;ctx.globalAlpha=clamp(1-elapsed/360,.2,1);for(const side of [-1,1]){const tip=add(add(p,n,3),t,side*size),tail=add(add(p,n,-size),t,side*(size+4));line(tail,tip,'#171918',heavy?6:4);line(tail,tip,'#fff0bd',heavy?3.2:2);}ownStamp=true;}
    }
    const actors=[];
    if(!ordinary&&heavy&&elapsed<430){
     for(const entry of dirs){
      const actor=fighter(s,entry.id);if(!entry.id||entry.speed<.65||!actor?.alive||directionOwners.has(entry.id)||rebound?.id===entry.id&&last.rebound)continue;
      const base=P(point(actor)),ahead=P(add(actor,entry.d,40));if(!inside(base)||!ahead)continue;
      const n=norm(ahead.x-base.x,ahead.y-base.y);if(!n)continue;
      const edge=P({x:actor.x+23,y:actor.y}),r=clamp(edge?len(edge.x-base.x,edge.y-base.y)+5:18,12,27),tip=add(base,n,r+8);
      const t={x:-n.y,y:n.x},back=add(tip,n,-6);
      // A compact open chevron beyond this rotor, attached to its actual
      // current pose. It denotes velocity change, not a future flight path.
      ctx.globalAlpha=(1-elapsed/(ordinary?500:430))*.92*(playerHeavy&&!m.ownPair?.52:1);if(ordinary){line(add(back,t,5),tip,'#15191b',5);line(add(back,t,-5),tip,'#15191b',5);}line(add(back,t,4),tip,'#f4ce91',ordinary?3:2.1);line(add(back,t,-4),tip,'#f4ce91',ordinary?3:2.1);
      if(ordinary&&m.ownPair&&entry.id!==state.ownId){const rear=add(tip,n,-8),tail=add(rear,n,-6);line(add(tail,t,4),rear,'#15191b',5);line(add(tail,t,-4),rear,'#15191b',5);line(add(tail,t,4),rear,'#fff0cf',3);line(add(tail,t,-4),rear,'#fff0cf',3);}
      directionOwners.add(entry.id);actors.push({id:entry.id,delta:entry.speed,direction:entry.d,screen:base});
     }
    }
    if(showText&&heavy&&m===currentHeavy[0]&&!data.marks.some(x=>x.kind==='ko')){ctx.globalAlpha=Math.min(1,(1-elapsed/m.duration)*2);tag(p,m.who+' × '+m.other+' · 重擊',c.orange,-18);}
    if(sparks||actors.length||ownStamp)last.renderedEvents.push({seq:m.seq,kind:'hit',tier:m.tier,contact:p,sparks,actors,ownPair:m.ownPair,linked:m.linked,ownStrike:m.ownStrike,ownHeavy:m.ownHeavy,chargeSeq:m.chargeSeq,targetHit:m.targetHit,launchTarget:m.launchTarget,outcome:m.outcome,heading:m.heading,ownStamp,ownCounter:!!m.ownCounter,counterHeading:m.counterHeading,...(m.quadReceipt?{quadReceipt:m.quadReceipt}:{})});
    last.drawn++;
   }
   // Fixed world-space pressure print at the actual accepted impulse origin.
   // Short, tapered, recessed steel marks, not a predicted or extended path.
   if(ordinary&&!duel&&driveStamp){
    const m=driveStamp,age=now-m.wall,t=s?.time;
    if(age>820||!finite(t)||t-m.at>.82||now-lastSimProgress>250)driveStamp=null;
    else if(t+.01>=m.at){
     const n=m.heading,side={x:-n.y,y:n.x},fade=clamp((820-age)/260,0,1);let count=0;
     for(const k of [-1,1]){
      const a=P(add(add(m.p,n,-22),side,k*7)),b=P(add(add(m.p,n,17),side,k*4)),tip=P(add(add(m.p,n,22),side,k*2));
      if(a&&b&&tip){ctx.globalAlpha=fade*.92;line(a,b,'#10191d',6);line(a,b,'#a5b8b7',2.5);line(b,tip,'#d9d5bf',2);count++;}
     }
     if(count)last.driveStamp={seq:m.seq,origin:m.p,heading:n,mode:m.mode,age,strokes:count};
    }
   }
   // Light only the inner machined seams of the actual gateward impact.
   // The existing red hazard bar remains exclusive to real gate KO events.
   if(ordinary&&!duel&&gateStamp){
    const m=gateStamp,age=now-m.wall,t=s?.time;
    if(age>740||!finite(t)||t-m.at>.74||now-lastSimProgress>250)gateStamp=null;
    else if(t+.01>=m.at){
     const fade=clamp((740-age)/220,0,1),y=m.sign*196;let strokes=0;
     for(const k of [-1,1])for(let i=0;i<2;i++){
      const x=k*(13+i*13),a=P({x:x-k*6,y:y-m.sign*6}),b=P({x:x+k*5,y:y+m.sign*3});
      if(a&&b&&inside(b)){ctx.globalAlpha=fade*.96;line(a,b,'#171f21',7);line(a,b,'#f1d6a0',3.2);strokes++;}
     }
     if(strokes)last.gateDrive={...m,age,strokes};
    }
   }
   // Mechanical compression around the actual rotor, not a timing/aim marker.
   if(state.room?.shortMode&&stanceMark&&finite(s?.time)&&s.time>=stanceMark.at&&s.time<stanceMark.until&&now-lastSimProgress<=250){const actor=fighter(s,stanceMark.id);if(actor?.alive&&!actor.rail&&!actor.actionBlocked){const phase=clamp((s.time-stanceMark.at)/.13,0,1),rad=31-7*phase;let strokes=0;for(let j=0;j<4;j++){const angle=j*Math.PI/2;const p0=P(add(actor,{x:Math.cos(angle-.28),y:Math.sin(angle-.28)},rad)),p1=P(add(actor,{x:Math.cos(angle),y:Math.sin(angle)},rad-4)),p2=P(add(actor,{x:Math.cos(angle+.28),y:Math.sin(angle+.28)},rad));if(p0&&p1&&p2){ctx.globalAlpha=.95;line(p0,p1,'#18252b',7);line(p1,p2,'#18252b',7);line(p0,p1,'#a6d2d7',3.2);line(p1,p2,'#a6d2d7',3.2);strokes+=2;}}if(strokes)last.renderedEvents.push({seq:stanceMark.seq,kind:'counter_ready',outcome:'stance-lock',shape:'stance-mechanical-lock',requestId:stanceMark.requestId,strokes});}}
   if(state.room?.shortMode&&state.room.status==='playing'&&finite(s?.time)&&now-lastSimProgress<=250){for(const f of s.fighters||[]){const wind=f.windup,tell=wind?.kind==='short-cut'&&windupPose(f,s.time);if(!f.bot||!f.alive||f.rail||!tell)continue;const n={x:tell.dx,y:tell.dz},side={x:-n.y,y:n.x},u=tell.progress;let strokes=0;for(const sign of [-1,1]){const rear=P(add(add(f,n,-28-12*u),side,sign*13)),front=P(add(add(f,n,-9),side,sign*13));if(!rear||!front)continue;ctx.globalAlpha=.95;line(rear,front,'#212326',9);line(rear,front,'#d7ae74',5);line(rear,front,'#fff0c5',1.6);strokes++;}if(strokes){last.renderedEvents.push({seq:wind.id,kind:'short_cut_ready',outcome:'short-cut-windup',shape:'short-cut-ground-skid',strokes,heading:n,actor:f.id});last.drawn++;}}}
   // Neutral steel wake follows only observed owner poses; a real contact
   // immediately terminates it. No particles, impact or future trajectory.
   if(chargeWake&&ordinary){
    const t=s?.time,age=now-chargeWake.wall,owner=fighter(s,chargeWake.id);
    if(!owner||!finite(t)||t-chargeWake.at>(chargeWake.smash?.48:.38)||age>(chargeWake.smash?360:470)||now-lastSimProgress>250||!chargeWake.smash&&(!owner.alive||owner.actionBlocked))chargeWake=null;
    else if(t>=chargeWake.at&&t>chargeWake.last&&(!chargeWake.smash||chargeWake.stopAt===undefined||t<chargeWake.stopAt)){const pos=point(owner),prev=chargeWake.points.at(-1);if(pos&&!prev){chargeWake.points=[{...pos,t}];chargeWake.last=t;}else if(pos&&prev){const dist=len(pos.x-prev.x,pos.y-prev.y);if(dist>85||t-prev.t>.18)chargeWake=null;else if(dist>1){chargeWake.points.push({...pos,t});chargeWake.last=t;}}}
    if(chargeWake){let pts=chargeWake.points.filter(p=>(chargeWake.smash?(chargeWake.stopAt??t):t)-p.t<=.16);if(chargeWake.smash){let distance=0,cut=pts.length-1;while(cut>0){const d=len(pts[cut].x-pts[cut-1].x,pts[cut].y-pts[cut-1].y);if(distance+d>64)break;distance+=d;cut--;}pts=pts.slice(cut);}const screen=pts.map(P);
     if(screen.length>=2&&screen.every(Boolean)){ctx.globalAlpha=clamp(1-age/470,0,1)*.8;for(let i=1;i<screen.length;i++){ctx.globalAlpha=clamp(1-age/470,0,1)*i/screen.length;line(screen[i-1],screen[i],'#182127',chargeWake.smash?9:4);line(screen[i-1],screen[i],chargeWake.smash?'#e6d6b0':duel?'#99afae':'#b8c9c9',chargeWake.smash?5:1.8);if(chargeWake.smash)line(screen[i-1],screen[i],'#fff9e4',1.5);}
      last.renderedEvents.push({seq:chargeWake.seq,kind:'charge',outcome:chargeWake.smash?'spin-smash-trail':'own-charge',shape:chargeWake.smash?'spin-smash-metal-drag':null,requestId:chargeWake.requestId,sparks:0,points:pts.map(p=>({...p}))});
     }
    }
   }
   for(const m of data.marks.filter(m=>!duel&&['rail','return'].includes(m.kind))){const sign=Math.sign(m.p.x),age=now-m.at,alpha=clamp(1-age/420,0,1);if(!sign)continue;ctx.globalAlpha=alpha*.8;for(const x of [5.42,5.96,6.50]){const tip=P({x:sign*(x-.25)*40,y:0}),a=P({x:sign*(x+.13)*40,y:-19.6}),b=P({x:sign*(x+.13)*40,y:19.6});if(tip&&a&&b){line(a,tip,'#9bd6d4',2.5);line(b,tip,'#9bd6d4',2.5);}}last.renderedEvents.push({seq:m.seq,kind:m.kind,outcome:'lane-return',sign});}
   // A queued direction appears only in the actual return-mouth inlay.
   // It is a hollow steel chevron, not the accepted impulse pressure print.
   const prep=ordinary&&state.room.status==='playing'&&me?.alive&&!me.actionBlocked?fighter(state.authoritative||s,state.ownId)?.railPrep:null;
   if(prep&&me.rail&&finite(s?.time)&&now-lastSimProgress<=250&&Number.isInteger(prep.aim)&&prep.aim>=0&&prep.aim<8&&Math.abs(prep.side)===1&&s.time<=prep.expiresAt){const n={x:Math.cos(prep.aim*Math.PI/4),y:Math.sin(prep.aim*Math.PI/4)},side={x:-n.y,y:n.x},base={x:prep.side*174,y:0};let strokes=0;
    if(duel){
     // The inner metal bevel already occupies 4.86–5.27 m. The short
     // asymmetric scratch stays in that footprint; no arrow or future path.
     const lip={x:prep.side*202,y:0};
     for(const k of [-1,1]){const root=add(lip,side,k*2.1),a=P(add(root,n,-3)),b=P(add(root,n,5)),c=P(add(root,n,1));if(a&&b&&c&&inside(b)){ctx.globalAlpha=.97;line(a,b,'#1b2628',4.1);line(a,c,'#586a6b',1.65);line(c,b,'#c5d2c6',2.65);strokes++;}}
    }else for(const k of [-1,1]){const tip=P(add(base,n,10)),a=P(add(add(base,n,-10),side,k*10));if(a&&tip&&inside(tip)){ctx.globalAlpha=.96;line(a,tip,'#142227',6);line(a,tip,'#a8d6d3',3);strokes++;}}
    if(strokes)last.railPrep={...prep,heading:n,strokes,shape:duel?'queued-lip-etch':'queued-mouth-chevron'};}
   // At the existing inner return lip, reflect a real guided return. The fixed
   // short bevel is local architecture, not an extrapolated trajectory. The
   // following scrape samples the last observed positions during the rail exit.
   if(duel){for(const m of data.marks.filter(m=>m.kind==='rail_exit')){const n=m.releaseDir,sign=m.releaseSide;if(!n||Math.abs(sign)!==1)continue;const age=now-m.at,fade=clamp(1-age/280,0,1);if(!fade)continue;let strokes=0;
    // The short light travels along the actual fixed return bevel, outer to inner.
    // A release, never mere rail entry, owns this transient.
    const u=clamp(age/280,0,1);for(const k of [-1,1]){const x=sign*(211-17*u),y=k*(26-10*u),a=P({x:x+sign*6,y:y+k*3}),b=P({x:x-sign*6,y:y-k*3});if(a&&b){ctx.globalAlpha=fade*.95;line(a,b,'#253638',3.4);line(a,b,'#d3eeea',1.8);strokes++;}}
    // No actor-attached extra slide mark in the duel: the observed rotor motion remains the witness.
    if(strokes)last.renderedEvents.push({seq:m.seq,kind:'rail_exit',outcome:'rail-release',id:m.id,side:sign,heading:n,contact:P(m.p),sparks:0,strokes,shape:'return-bevel-glint'});
   }}
   // Release light is a tiny pair of parallel steel glints, not an arrow,
   // hit, predicted path or gate marker. It uses the actual exit velocity.
   for(const m of data.marks.filter(m=>!duel&&m.kind==='rail_exit')){const actor=fighter(s,m.id);if(!actor?.alive||actor.actionBlocked||actor.rail||!m.releaseDir||now-lastSimProgress>250)continue;
    const n=m.releaseDir,t={x:-n.y,y:n.x},age=now-m.at,fade=clamp(1-age/280,0,1),base=point(actor);if(!base)continue;
    // Stay close to the real release position; never extrapolate beyond it.
    const dx=base.x-m.p.x,dy=base.y-m.p.y;if(dx*n.x+dy*n.y< -4||Math.hypot(dx,dy)>65)continue;
    ctx.globalAlpha=fade*.65;const p=add(base,n,-21);let strokes=0;for(const sign of [-1,1]){const a=P(add(add(p,t,sign*5),n,-14)),b=P(add(p,t,sign*5));if(inside(b)&&a){line(a,b,'#172a30',4);line(a,b,'#d8eeea',2);strokes++;}}
    if(strokes)last.renderedEvents.push({seq:m.seq,kind:'rail_exit',outcome:'rail-release',id:m.id,side:m.releaseSide,heading:n,contact:P(m.p),sparks:0});
   }
   // Surface-local scrape on a real guard/lane-wall event only. Position is
   // derived from the reported rotor centre and inward contact normal.
   for(const m of data.marks.filter(m=>m.kind==='wall').slice(-2)){
    if(!m.d||!Array.isArray(m.wallBefore)||!m.wallBefore.every(finite))continue;
    const tangent={x:-m.d.y,y:m.d.x},dir=Math.sign(m.wallBefore[0]*tangent.x+m.wallBefore[1]*tangent.y)||1;
    const at=add(m.p,m.d,-15),length=clamp(m.wallTangent*3.1,8,23);
    const a=P(add(at,tangent,-dir*length)),b=P(at);if(!inside(b)||!a)continue;
    ctx.globalAlpha=clamp(1-(now-m.at)/320,0,1)*.9;line(a,b,'#263133',4);line(a,b,'#d2cbc1',2.2);
    const c=P(add(add(at,m.d,2),tangent,-dir*length*.65)),d=P(add(at,m.d,2));line(c,d,'#9aa3a1',1);
    last.renderedEvents.push({seq:m.seq,kind:'wall',outcome:'wall-scrape',id:m.id,contact:b,tangent:m.wallTangent,heading:{x:tangent.x*dir,y:tangent.y*dir},sparks:0});
   }
   const exits=data.marks.filter(m=>m.kind==='ko'),gates=[...new Map(exits.filter(m=>m.gate).map(m=>[Math.sign(m.p.y),m])).values()];
   for(const m of [...exits.filter(m=>!m.gate).slice(-1),...gates]){
    const elapsed=now-m.at,alpha=Math.max(0,1-elapsed/m.duration),p=P(m.p);
    if(m.gate){
     const sign=Math.sign(m.p.y),y=sign*212,mouth=P({x:0,y}),left=P({x:-39.6,y}),right=P({x:39.6,y}),outside=P({x:0,y:y+sign*28});
     if(!inside(mouth)||!left||!right||!outside)continue;
     const n=norm(outside.x-mouth.x,outside.y-mouth.y);if(!n)continue;
     // The confirmed short-score gate now lights its existing shoulders on the base canvas.
     if(state.room.shortMode)continue;
     // Gate only, and only the actual confirmed gate. Solid stop bar and
     // outward teeth distinguish this from metallic contact sparks.
     ctx.globalAlpha=clamp(1-elapsed/620,0,1);for(let i=0;i<6;i++){const x=(-.96+i*.32)*40,poly=[[x,sign*204.6],[x+6.4,sign*204.6],[x+12.8,sign*219.4],[x+6.4,sign*219.4]].map(([x,y])=>P({x,y}));if(poly.every(Boolean)){ctx.fillStyle=duel&&m.attributedGate?'#f4d49a':'#ff8057';ctx.beginPath();poly.forEach((q,j)=>j?ctx.lineTo(q.x,q.y):ctx.moveTo(q.x,q.y));ctx.closePath();ctx.fill();}}
     if(elapsed>=620&&!showText)continue;
     if(showText){ctx.globalAlpha=Math.min(1,alpha*2.7);tag(mouth,'門口出界 · '+m.who,c.red,mouth.y<h/2?-23:23);}
     last.renderedEvents.push({seq:m.seq,kind:'ko',gate:true,confirmed:m.confirmed,contact:mouth,outcome:'gate-exit',sign,attributedOwnHeavy:!!m.attributedGate,hitSeq:m.gateHitSeq});
    }else if(inside(p)){ctx.globalAlpha=alpha;line({x:p.x-5,y:p.y-5},{x:p.x+5,y:p.y+5},c.red,2);line({x:p.x+5,y:p.y-5},{x:p.x-5,y:p.y+5},c.red,2);if(showText)tag(p,m.who+' · 出界',c.red,-16);}
    last.drawn++;
   }
   ctx.restore();return last;
  }
  return {reset,event,action,stanceAction,visible,paint,diagnostic:()=>last,windowReport,feedback:seq=>feedback.get(seq)||null,takeStanceSound(seq,kind){const f=feedback.get(seq);if(!f||f.stanceSoundTaken||!(kind==='ready'?f.stanceReady:f.stanceHit))return false;f.stanceSoundTaken=true;return true;},takeSmashSound(seq,kind){const f=feedback.get(seq);if(!f||f.soundTaken||!(kind==='charge'?f.smashAccepted:f.smashHit))return false;f.soundTaken=true;return true;}};
 }
 // Fixed arena inscriptions, and a short true initial-heading plate in lobby.
 // No projected flight line, no prediction of hits or rail entry.
 function paintDuelPlate(ctx,state,project,w,h){
  const r=state.room;if(r?.readableTrial||r?.arena!=='colosseum'||r.practice||r.players?.length!==1||r.bots!==1)return;
  const P=(x,y)=>project({x:x*40,y:y*40});
  ctx.save();ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineJoin='round';
  for(const sign of [-1,1]){
   const open=r.forgeGateTrial===true&&state.latest?.round===r.round&&state.latest?.forgeGate?.phase==='open';
   for(const [x,y,label,color] of [open?[sign*6.13,0,'出界','#efbe7b']:[sign*6.31,-1.96,'回場','#a9bfbd'],[0,sign*6.13,'出界','#efbe7b']]){
    const p=P(x,y);if(!p||p.x<22||p.x>w-22||p.y<9||p.y>h-9)continue;
    ctx.font='700 '+(w<500?9:11)+'px system-ui,sans-serif';ctx.strokeStyle='#11191b';ctx.lineWidth=2;ctx.strokeText(label,p.x,p.y);ctx.fillStyle=color;ctx.fillText(label,p.x,p.y);
   }
  }
  if(r.status==='lobby'){
   const l=state.launch||r.players[0]?.launch,central=l?.power===100&&l.angle===35&&l.lane===0,side=l?.power===100&&l.angle===-30&&l.lane===1;
   if(central||side){
    const theta=-Math.PI/2+.48+(side?.22:0),x=central?-2.65:2.14*Math.cos(theta),y=central?-.78:2.14*Math.sin(theta),heading=central?.08:theta+Math.PI/2-Math.PI/6;
    const p=P(x,y),q=P(x+Math.cos(heading)*.55,y+Math.sin(heading)*.55);
    if(p&&q){ctx.strokeStyle='#161c1e';ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(q.x,q.y);ctx.stroke();ctx.strokeStyle='#e8cc91';ctx.lineWidth=2.5;ctx.stroke();ctx.fillStyle='#d6ad67';ctx.strokeStyle='#f3dec0';ctx.lineWidth=1.5;ctx.beginPath();ctx.arc(p.x,p.y,w<500?5:7,0,Math.PI*2);ctx.fill();ctx.stroke();
     ctx.font='700 '+(w<500?10:12)+'px system-ui,sans-serif';ctx.strokeStyle='#11191b';ctx.lineWidth=3;ctx.strokeText('發射位',p.x,p.y-13);ctx.fillStyle='#f0dfbd';ctx.fillText('發射位',p.x,p.y-13);}
    if(central){const b=P(2.65,.78);if(b){ctx.fillStyle='#7aa3a8';ctx.strokeStyle='#bfd9d9';ctx.lineWidth=1.5;ctx.beginPath();ctx.arc(b.x,b.y,w<500?5:7,0,Math.PI*2);ctx.fill();ctx.stroke();}}
   }
  }
  ctx.restore();
 }
 // RC1.79: fixed east-side inlay at the existing inner circle (64 snapshot
 // units). Only observed inward crossing while the player is awaiting launch
 // can light it, once per round. No prediction, input or server mutation.
 function createLaunchLandmark(){
  const radius=64,limit=Math.PI/3,life=280;
  let key=null,previous=null,crossing=null,receipt=null;
  function clear(){key=null;previous=null;crossing=null;receipt=null;}
  function paint(ctx,state,project,w,h,now){
   const r=state.room,s=state.latest,enabled=r?.arena==='colosseum'&&!r.practice&&r.players?.length===1&&r.bots===1&&r.launchObserve===true&&!r.duelExchange;
   const k=enabled?r.code+':'+r.round:null;if(k!==key){clear();key=k;}
   if(!enabled||!['lobby','playing'].includes(r.status))return;
   const me=fighter(s,state.ownId),bot=s?.fighters?.find(p=>p.bot&&p.alive),pending=r.status==='playing'&&me?.launchPending===true;
   if(pending&&bot&&point(bot)&&finite(s.time)){
    const sample={t:s.time,x:bot.x,y:bot.y,r:len(bot.x,bot.y),id:bot.id};
    if(!crossing&&previous&&previous.id===sample.id&&sample.t>previous.t&&sample.t-previous.t<=.20&&previous.r>radius&&sample.r<=radius){
     const u=clamp((previous.r-radius)/(previous.r-sample.r),0,1),x=previous.x+(sample.x-previous.x)*u,y=previous.y+(sample.y-previous.y)*u,angle=Math.atan2(y,x);
     if(Math.abs(angle)<=limit){crossing={at:previous.t+(sample.t-previous.t)*u,x,y,angle,id:sample.id,before:previous,after:sample,wall:now};}
    }
    if(!previous||sample.t>previous.t)previous=sample;
   }else previous=null;
   const flashing=!!crossing&&now-crossing.wall>=0&&now-crossing.wall<life;
   if(r.status!=='lobby'&&!pending&&!flashing)return;
   // Projection is shared with the existing 2D/3D arena labels. Omit any
   // segment under a rotor, so neither the fixed metal nor pulse obscures it.
   const P=(a,rad=radius)=>{const p=project({x:Math.cos(a)*rad,y:Math.sin(a)*rad});return p&&finite(p.x)&&finite(p.y)?p:null;};
   const masks=(s?.fighters||[]).filter(p=>!p.launchPending&&p.alive&&point(p)).map(p=>{const c=project(p),e=project({x:p.x+25,y:p.y});return c&&e?{x:c.x,y:c.y,r:Math.max(9,len(c.x-e.x,c.y-e.y)+2)}:null;}).filter(Boolean);
   const free=p=>p&&p.x>=2&&p.x<=w-2&&p.y>=2&&p.y<=h-2&&!masks.some(m=>len(p.x-m.x,p.y-m.y)<m.r);
   const stroke=(a,b,color,width)=>{if(!free(a)||!free(b)||!free({x:(a.x+b.x)/2,y:(a.y+b.y)/2}))return false;ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();return true;};
   ctx.save();ctx.lineCap='butt';ctx.lineJoin='round';const narrow=w<500;
   let fixed=0,lit=0;
   for(let i=0;i<24;i++){const a=-limit+2*limit*i/24,b=-limit+2*limit*(i+1)/24,p=P(a),q=P(b);
    stroke(p,q,'#111a1e',narrow?3.2:4.4);
    if(stroke(p,q,'#9ca9a5',narrow?1.6:2.4))fixed++;
   }
   for(const a of [-limit,-limit/2,0,limit/2,limit]){stroke(P(a,67),P(a,73),'#778c8c',narrow?1.5:2);}
   if(flashing){
    const fade=Math.max(0,1-(now-crossing.wall)/life);
    // Both flanks light, not the covered contact point, with no arrow or text.
    for(const sign of [-1,1])for(let i=0;i<9;i++){const a=clamp(crossing.angle+sign*(.18+i*.07),-limit,limit),b=clamp(crossing.angle+sign*(.18+(i+1)*.07),-limit,limit);if(Math.abs(a-b)<.001)continue;
     ctx.globalAlpha=.9*fade;if(stroke(P(a),P(b),'#f4d49a',narrow?2.4:3.6))lit++;
    }
    if(lit&&!receipt)receipt={...crossing,paintedAt:now,segments:lit,kind:'east-inner-crossing'};
   }
   ctx.restore();
   return {fixed,lit};
  }
  return {paint,clear,receipt:()=>receipt};
 }
 function attach(root){
  if(!root||!root.document)return null;
  const canvas=root.document.getElementById('combatCues');if(!canvas)return null;
  const ctx=canvas.getContext('2d');if(!ctx)return null;
  const layer=create(),landmark=createLaunchLandmark();let width=0,height=0,ratio=0;
  root.addEventListener('spinbreak-impact',e=>layer.event(e.detail,root.SPINBREAK_3D_BRIDGE?.getMeta?.(),performance.now()));
  return {draw(state,project,w,h){if(!(w>0&&h>0))return;const dpr=Math.min(root.devicePixelRatio||1,2);
    if(w!==width||h!==height||dpr!==ratio){width=w;height=h;ratio=dpr;canvas.width=Math.max(1,Math.round(w*dpr));canvas.height=Math.max(1,Math.round(h*dpr));}
    ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);const meta=root.SPINBREAK_3D_BRIDGE?.getMeta?.();paintDuelPlate(ctx,{...state,launch:meta?.launch},project,w,h);layer.paint(ctx,w,h,project,{...state,authoritative:meta?.latest,chargeAim:meta?.chargeAim},performance.now());landmark.paint(ctx,state,project,w,h,performance.now());},
    action(d){layer.action(d,root.SPINBREAK_3D_BRIDGE?.getMeta?.(),performance.now());},stanceAction(d){layer.stanceAction(d,root.SPINBREAK_3D_BRIDGE?.getMeta?.(),performance.now());},
    clear(){ctx.clearRect(0,0,width,height);layer.reset();landmark.clear();},diagnostic:()=>({...layer.diagnostic(),launchLandmark:landmark.receipt()}),windowReport:layer.windowReport,feedback:layer.feedback,takeSmashSound:layer.takeSmashSound,takeStanceSound:layer.takeStanceSound};
 }
 return {opportunity,tutorialCue,arenaAngle,insideRoute,approachRoute,chargeDirection,create,attach,contactDirections,windupPose};
});