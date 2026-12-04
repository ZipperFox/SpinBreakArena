/* Shared, presentation-only Colosseum combat cues. World coordinates are server
   snapshot units (40 per metre). No input, physics, collision or target mutation. */
(function(root,factory){'use strict';const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;if(root)root.SPINBREAK_COMBAT_READABILITY=api;})(typeof window==='undefined'?null:window,function(){
 'use strict';
 const finite=Number.isFinite,clamp=(n,a,b)=>Math.max(a,Math.min(b,n)),len=(x,y)=>Math.hypot(x,y);
 const point=p=>p&&finite(p.x)&&finite(p.y)?{x:p.x,y:p.y}:null;
 const norm=(x,y)=>{const n=len(x,y);return n>.01?{x:x/n,y:y/n}:null;};
 const fighter=(s,id)=>s?.fighters?.find(p=>p.id===id);
 const add=(p,d,n)=>({x:p.x+d.x*n,y:p.y+d.y*n});
 const labelName=p=>String(p?.name||'未知陀螺').slice(0,12);
 // Derive ejection directions from measured before/after velocities, not from
 // fighter IDs or a fabricated hit. Two-body contacts can move both fighters.
 function contactDirections(ev){
  const t=ev.contact||{},pairs=[[t.before,t.after],[t.otherBefore,t.otherAfter]];
  const out=[];for(const [before,after] of pairs){if(!Array.isArray(before)||!Array.isArray(after)||![...before,...after].every(finite))continue;const x=after[0]-before[0],y=after[1]-before[1],speed=len(x,y),d=norm(x,y);if(d&&speed>.1)out.push({d,speed});}
  out.sort((a,b)=>b.speed-a.speed);
  if(out.length)return out.slice(0,2);
  const d=finite(ev.dx)&&finite(ev.dz)?norm(ev.dx,ev.dz):null;return d?[{d,speed:0}]:[];
 }
 // Directional opportunity, not a simulated shot. The charge engine leads the
 // target by 0.12 s; use that same observation with current snapshot velocities.
 function opportunity(s,ownId,targetId){
  const me=fighter(s,ownId);
  if(!me?.alive||!point(me)||me.rail||me.spin<13||!finite(me.chargeCd))return null;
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
 function create(){
  let roomKey=null,marks=[],seen=new Set(),last=null,activeWindow=null,windows=[],windowOverflow=0,lastSimTime=null,lastSimProgress=null;
  const reset=()=>{roomKey=null;marks=[];seen.clear();last=null;activeWindow=null;windows=[];windowOverflow=0;lastSimTime=null;lastSimProgress=null;};
  function scope(room){const key=room?.arena==='colosseum'&&['playing','results'].includes(room.status)?room.code+':'+room.round:null;if(key!==roomKey){marks=[];seen.clear();last=null;activeWindow=null;windows=[];windowOverflow=0;lastSimTime=null;lastSimProgress=null;roomKey=key;}return key!==null;}
  function event(ev,state,now){
   if(!scope(state?.room)||!ev||ev.round!==state.room.round)return;
   if(!['charge','hit','ko'].includes(ev.kind)||!point(ev))return;
   if(ev.kind==='charge'&&ev.id!==state.ownId)return;
   if(ev.kind==='hit'&&!ev.otherId)return;
   if(ev.kind==='ko'&&ev.reason!=='擊出場外')return;
   const key=ev.seq||[ev.kind,ev.id,ev.otherId,ev.at].join(':');if(seen.has(key))return;seen.add(key);if(seen.size>512)seen.delete(seen.values().next().value);
   const s=state.latest,who=fighter(s,ev.id),other=fighter(s,ev.otherId||ev.targetId||ev.lastContact?.otherId);
   const tier=ev.impactTier==='heavy'?'heavy':ev.impactTier==='medium'?'medium':'light';
   const contact=ev.lastContact,confirmed=ev.kind==='ko'&&ev.gateConfirmed===true&&contact&&finite(contact.age)&&contact.age>=0&&contact.age<=1.6&&contact.amount>=140&&contact.otherId!==ev.id&&point(contact);
   const d=finite(ev.dx)&&finite(ev.dz)?norm(ev.dx,ev.dz):null;
   const duration=ev.kind==='ko'?1700:ev.kind==='charge'?480:tier==='heavy'?720:tier==='medium'?330:220;
   marks.push({kind:ev.kind,tier,p:point(ev),id:ev.id,otherId:ev.otherId||ev.targetId||contact?.otherId||null,who:labelName(who),other:labelName(other),d,dirs:ev.kind==='hit'?contactDirections(ev):[],at:now,duration,confirmed:!!confirmed,gate:ev.gateConfirmed===true,contact:confirmed?point(contact):null,seq:key});
   if(marks.length>24)marks.splice(0,marks.length-24);
  }
  const visible=(state,now)=>{if(!scope(state?.room))return {hint:null,marks:[]};marks=marks.filter(m=>now-m.at<m.duration);return {hint:state.room.status==='playing'?opportunity(state.latest,state.ownId,state.targetId):null,marks:marks.slice()};};
  // Count actually drawn, continuous screen-space episodes; never count polling samples as appearances.
  function recordWindow(kind,targetId,gate,now,simTime){
   const key=kind&&targetId&&gate?kind+':'+targetId+':'+Math.sign(gate.y):null;
   if(activeWindow&&(!key||activeWindow.key!==key||now-activeWindow.last>150)){if(windows.length>=512){windows.shift();windowOverflow++;}windows.push({...activeWindow});activeWindow=null;}
   if(key){if(!activeWindow)activeWindow={key,kind,targetId,gateSign:Math.sign(gate.y),start:now,last:now,simStart:simTime,simLast:simTime,frames:0};activeWindow.last=now;activeWindow.simLast=simTime;activeWindow.frames++;}
  }
  const windowReport=()=>({windows:[...windows,...(activeWindow?[activeWindow]:[])].map(w=>({...w,durationMs:Math.max(0,w.last-w.start),simDurationMs:Number.isFinite(w.simLast)&&Number.isFinite(w.simStart)?Math.max(0,(w.simLast-w.simStart)*1000):null})),overflow:windowOverflow});
  // One shared screen-space canvas. The two renderers provide only projection.
  function paint(ctx,w,h,project,state,now){
   const data=visible(state,now),s=state.latest;
   if(finite(s?.time)){if(s.time!==lastSimTime){lastSimTime=s.time;lastSimProgress=now;}if(now-lastSimProgress>250)data.hint=null;}
   last={room:roomKey,hint:data.hint?.kind||null,targetId:data.hint?.targetId||null,marks:data.marks.map(m=>({kind:m.kind,tier:m.tier,id:m.id,otherId:m.otherId,confirmed:m.confirmed,seq:m.seq})),drawn:0,focusCue:null,renderedEvents:[]};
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
   // A separated target bracket and mouth bracket establish the opportunity
   // even while the player is waiting for the angle or cooldown.
   if(hint&&(hint.ready||hint.preparing)){
    const a=P(hint.me),b=P(hint.lead),target=P(hint.target),gate=P(hint.gate||hint.prepGate);
    const focus=hint.kind==='gate'||hint.kind==='prepare',color=hint.kind==='gate'?c.gold:hint.preparing||hint.approaching?c.cyan:c.muted;
    if(a&&b){const d=norm(b.x-a.x,b.y-a.y),l=len(b.x-a.x,b.y-a.y);if(d&&l>35){ctx.globalAlpha=priorityMark?.27:hint.kind==='gate'?.93:.68;arrow(add(a,d,20),add(b,d,-18),color,1.7,[4,5]);}}
    if(focus&&inside(target)&&inside(gate)){
     ctx.globalAlpha=priorityMark?.33:hint.kind==='gate'?.98:.78;
     // Segmented brackets avoid covering the existing target ring/model.
     const rr=23;ctx.strokeStyle=color;ctx.lineWidth=hint.kind==='gate'?2.5:1.8;
     for(const angle of [0,Math.PI/2,Math.PI,3*Math.PI/2]){ctx.beginPath();ctx.arc(target.x,target.y,rr,angle-.34,angle+.34);ctx.stroke();}
     const inward=P({x:0,y:(hint.gate||hint.prepGate).y-Math.sign((hint.gate||hint.prepGate).y)*25});
     const n=inward?norm(inward.x-gate.x,inward.y-gate.y):null;
     if(n){const t={x:-n.y,y:n.x},left=add(gate,t,14),right=add(gate,t,-14);line(left,right,color,2.5);line(left,add(left,n,8),color,2);line(right,add(right,n,8),color,2);}
     else ring(gate,11,color,2);
     if(hint.kind==='gate')arrow(b,gate,color,2,[6,5]);
     if(!priorityMark&&hint.kind==='gate')tag(gate,'出口對齊',color,gate.y<h/2?-20:20);
     drawnKind=hint.kind;drawnGate=hint.gate||hint.prepGate;last.focusCue={kind:drawnKind,targetId:hint.targetId,gateSign:Math.sign(drawnGate.y)};
    }
    // Neutral approach and cooldown are shown by the controls, not floating labels.
    if(a)last.drawn++;
   }
   recordWindow(drawnKind,hint?.targetId,drawnGate,now,s?.time);

   // Event effects are anchored in world space. No contact-to-KO connector or
   // extrapolated victim trajectory: the ordinary model and measured pose trail
   // show displacement. A confirmed gate flash is local to the actual mouth.
   const priority=m=>m.kind==='ko'?3:m.kind==='hit'&&m.tier==='heavy'?2:m.kind==='charge'?1:0;
   const ordered=data.marks.slice().sort((a,b)=>priority(a)-priority(b)||a.at-b.at);
   for(const m of ordered){
    const age=clamp((now-m.at)/m.duration,0,1),p=P(m.p);if(!p)continue;
    const subordinate=priorityMark&&m!==priorityMark;
    const emphasis=subordinate?.34:1;ctx.globalAlpha=Math.min(1,(1-age)*2.8)*emphasis;
    if(m.kind==='charge'){
     const a=P(point(fighter(s,m.id)))||p,b=m.d?P(add(m.p,m.d,65)):P(point(fighter(s,m.otherId)));
     ring(a,12+age*7,c.cyan,1.6);arrow(p,b,c.cyan,2);
     if(!subordinate)tag(a,'衝鋒發動',c.cyan,-30);
    }else if(m.kind==='hit'){
     const heavy=m.tier==='heavy',medium=m.tier==='medium',color=heavy?c.orange:medium?c.gold:c.white,elapsed=now-m.at;
     const sparkLife=heavy?255:medium?155:100,u=clamp(elapsed/sparkLife,0,1);
     if(elapsed<sparkLife){
      if(inside(p))last.renderedEvents.push({seq:m.seq,kind:'hit',tier:m.tier,contact:p});
      const dirs=m.dirs.length?m.dirs:[{d:{x:1,y:0},speed:0}];
      const count=heavy?13:medium?5:3;
      // A short fan following recorded velocity change; spark travel is visual
      // only, and never used as the rotor's measured trajectory.
      for(let j=0;j<count;j++){
       const entry=dirs[j%dirs.length],ang=Math.atan2(entry.d.y,entry.d.x)+((j*2.399963)%1.18-.59);
       const d={x:Math.cos(ang),y:Math.sin(ang)},distance=(heavy?43:medium?20:12)*(.55+(j%4)*.18)*u;
       const from=P(add(m.p,d,Math.max(0,distance-(heavy?13:6)))),to=P(add(m.p,d,distance+3));
       ctx.globalAlpha=emphasis*(1-u)*(.95-(j%3)*.13);
       line(from,to,heavy?'#ffab55':'#e8ddd0',heavy?2.5:1.4);
       if(heavy&&j%3===0)line(from,to,'#fff0c4',1);
      }
      ctx.globalAlpha=emphasis*(1-u)*.85;if(heavy)ring(p,9+u*12,c.gold,1.4);
     }
     if(heavy&&!subordinate){ctx.globalAlpha=emphasis*Math.min(1,(1-age)*2.6);tag(p,m.who+' × '+m.other+' · 重擊',color,-19);}
    }else{
     const color=c.red;
     if(m.gate){
      const mouthWorld={x:0,y:Math.sign(m.p.y)*((s?.radius||230)+25)},mouth=P(mouthWorld);
      if(mouth){
       if(inside(mouth))last.renderedEvents.push({seq:m.seq,kind:'ko',gate:true,confirmed:m.confirmed,contact:mouth});
       const left=P({x:-42,y:mouthWorld.y}),right=P({x:42,y:mouthWorld.y}),outside=P({x:0,y:mouthWorld.y+Math.sign(mouthWorld.y)*28}),n=outside?norm(outside.x-mouth.x,outside.y-mouth.y):null;
       const pulse=Math.max(0,1-(now-m.at)/420);ctx.globalAlpha=emphasis*Math.min(1,(1-age)*3);
       line(left,right,color,3.2);if(n&&left&&right){line(left,add(left,n,9),color,2.5);line(right,add(right,n,9),color,2.5);if(pulse>0){ctx.globalAlpha=pulse;for(let j=-2;j<=2;j++){const start=add(mouth,{x:-n.y,y:n.x},j*6);arrow(start,add(start,n,9+15*(1-pulse)),j%2?'#ffd29a':color,2);}}}
       ctx.globalAlpha=emphasis*Math.min(1,(1-age)*3);ring(mouth,12+age*5,color,2.6);tag(mouth,'門口出界 · '+m.who,color,mouth.y<h/2?-24:24);
       // A static contact witness dot, no line or invented path. The event
       // carries the last confirmed strong contact pair.
       if(m.confirmed){const origin=P(m.contact);if(origin&&inside(origin)){ctx.globalAlpha=emphasis*.62;ring(origin,6,c.orange,1.8);if(!subordinate)tag(origin,'接觸 · '+m.other+' × '+m.who,c.orange,-18);}}
      }
     }else if(inside(p)){ring(p,12+age*6,color,2);line({x:p.x-7,y:p.y-7},{x:p.x+7,y:p.y+7},color,2.5);line({x:p.x+7,y:p.y-7},{x:p.x-7,y:p.y+7},color,2.5);if(!subordinate)tag(p,m.who+' · 出界',color,-19);}
    }
    last.drawn++;
   }
   ctx.restore();return last;
  }
  return {reset,event,visible,paint,diagnostic:()=>last,windowReport};
 }
 function attach(root){
  if(!root||!root.document)return null;
  const canvas=root.document.getElementById('combatCues');if(!canvas)return null;
  const ctx=canvas.getContext('2d');if(!ctx)return null;
  const layer=create();let width=0,height=0,ratio=0;
  root.addEventListener('spinbreak-impact',e=>layer.event(e.detail,root.SPINBREAK_3D_BRIDGE?.getMeta?.(),performance.now()));
  return {draw(state,project,w,h){if(!(w>0&&h>0))return;const dpr=Math.min(root.devicePixelRatio||1,2);
    if(w!==width||h!==height||dpr!==ratio){width=w;height=h;ratio=dpr;canvas.width=Math.max(1,Math.round(w*dpr));canvas.height=Math.max(1,Math.round(h*dpr));}
    ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);layer.paint(ctx,w,h,project,state,performance.now());},
    clear(){ctx.clearRect(0,0,width,height);layer.reset();},diagnostic:layer.diagnostic,windowReport:layer.windowReport};
 }
 return {opportunity,create,attach,contactDirections};
});