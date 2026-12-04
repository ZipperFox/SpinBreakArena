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
   const duration=ev.kind==='ko'?2700:ev.kind==='charge'?630:tier==='heavy'?950:tier==='medium'?650:400;
   marks.push({kind:ev.kind,tier,p:point(ev),id:ev.id,otherId:ev.otherId||ev.targetId||contact?.otherId||null,who:labelName(who),other:labelName(other),d,at:now,duration,confirmed:!!confirmed,gate:ev.gateConfirmed===true,contact:confirmed?point(contact):null,seq:key});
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
   last={room:roomKey,hint:data.hint?.kind||null,targetId:data.hint?.targetId||null,marks:data.marks.map(m=>({kind:m.kind,tier:m.tier,id:m.id,otherId:m.otherId,confirmed:m.confirmed,seq:m.seq})),drawn:0,focusCue:null};
   const P=p=>{if(!p)return null;const v=project(p);return v&&finite(v.x)&&finite(v.y)?v:null;};
   const c={white:'#eaf2ed',muted:'#bdc8cd',cyan:'#92dce6',gold:'#ffdb86',orange:'#ff9f55',red:'#ff665d',dark:'#111923'};
   const line=(a,b,color,width=2,dash=[])=>{if(!a||!b)return;ctx.strokeStyle=color;ctx.lineWidth=width;ctx.setLineDash(dash);ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();ctx.setLineDash([]);};
   function arrow(a,b,color,width=2,dash=[]){if(!a||!b)return;const n=norm(b.x-a.x,b.y-a.y);if(!n)return;line(a,b,color,width,dash);line(b,{x:b.x-n.x*9-n.y*5,y:b.y-n.y*9+n.x*5},color,width);line(b,{x:b.x-n.x*9+n.y*5,y:b.y-n.y*9-n.x*5},color,width);}
   function ring(p,r,color,width=2){if(!p)return;ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();ctx.arc(p.x,p.y,r,0,Math.PI*2);ctx.stroke();}
   function tag(p,text,color,dy=0){if(!p)return;ctx.font='600 11px system-ui,sans-serif';const tw=ctx.measureText(text).width+12,x=clamp(p.x,tw/2+3,w-tw/2-3),y=clamp(p.y+dy,12,h-12);ctx.fillStyle='#111923e8';ctx.fillRect(x-tw/2,y-9,tw,18);ctx.fillStyle=color;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(text,x,y);}
   ctx.save();ctx.lineCap='round';ctx.lineJoin='round';
   const hint=data.hint,inside=p=>!!p&&p.x>=12&&p.x<=w-12&&p.y>=12&&p.y<=h-12;
   let drawnKind=null,drawnGate=null;
   // A separated target bracket and mouth bracket establish the opportunity
   // even while the player is waiting for the angle or cooldown.
   if(hint&&(hint.ready||hint.preparing)){
    const a=P(hint.me),b=P(hint.lead),target=P(hint.target),gate=P(hint.gate||hint.prepGate);
    const focus=hint.kind==='gate'||hint.kind==='prepare',color=hint.kind==='gate'?c.gold:hint.preparing||hint.approaching?c.cyan:c.muted;
    if(a&&b){const d=norm(b.x-a.x,b.y-a.y),l=len(b.x-a.x,b.y-a.y);if(d&&l>35){ctx.globalAlpha=hint.kind==='gate'?.93:.68;arrow(add(a,d,20),add(b,d,-18),color,1.7,[4,5]);}}
    if(focus&&inside(target)&&inside(gate)){
     ctx.globalAlpha=hint.kind==='gate'?.98:.78;
     // Segmented brackets avoid covering the existing target ring/model.
     const rr=23;ctx.strokeStyle=color;ctx.lineWidth=hint.kind==='gate'?2.5:1.8;
     for(const angle of [0,Math.PI/2,Math.PI,3*Math.PI/2]){ctx.beginPath();ctx.arc(target.x,target.y,rr,angle-.34,angle+.34);ctx.stroke();}
     const inward=P({x:0,y:(hint.gate||hint.prepGate).y-Math.sign((hint.gate||hint.prepGate).y)*25});
     const n=inward?norm(inward.x-gate.x,inward.y-gate.y):null;
     if(n){const t={x:-n.y,y:n.x},left=add(gate,t,14),right=add(gate,t,-14);line(left,right,color,2.5);line(left,add(left,n,8),color,2);line(right,add(right,n,8),color,2);}
     else ring(gate,11,color,2);
     if(hint.kind==='gate')arrow(b,gate,color,2,[6,5]);
     tag(gate,hint.kind==='gate'?'出口對齊':'準備 · 出口',color,gate.y<h/2?-20:20);
     tag(target,hint.kind==='gate'?'可出手':'觀察角度',color,-28);
     drawnKind=hint.kind;drawnGate=hint.gate||hint.prepGate;last.focusCue={kind:drawnKind,targetId:hint.targetId,gateSign:Math.sign(drawnGate.y)};
    }
    if(a&&!focus){ctx.globalAlpha=.97;tag(a,hint.approaching?'正在接近':hint.blocked?'路徑有障礙':'冷卻完成',color,32);}
    if(a)last.drawn++;
   }
   recordWindow(drawnKind,hint?.targetId,drawnGate,now,s?.time);

   for(const m of data.marks){
    const age=clamp((now-m.at)/m.duration,0,1),p=P(m.p);if(!p)continue;
    ctx.globalAlpha=Math.min(1,(1-age)*2.8);
    if(m.kind==='charge'){
      const a=P(point(fighter(s,m.id)))||p,b=m.d?P(add(m.p,m.d,75)):P(point(fighter(s,m.otherId)));
      // Actual accepted charge, not a claim that it made contact.
      ring(a,15+age*10,c.cyan,2.5);arrow(p,b,c.cyan,3);tag(a,'衝鋒發動',c.cyan,-30);
    }else if(m.kind==='hit'){
      const heavy=m.tier==='heavy',medium=m.tier==='medium',color=heavy?c.orange:medium?c.gold:c.white;
      const r=(heavy?19:medium?12:6)+age*(heavy?25:medium?13:9);
      ring(p,r,color,heavy?3:medium?2:1.5);
      if(heavy){ring(p,r+5,c.gold,1.4);for(let i=0;i<6;i++){const a=i*Math.PI/3,dir={x:Math.cos(a),y:Math.sin(a)};line(add(p,dir,r+5),add(p,dir,r+13),color,2.3);}}
      else{line({x:p.x-5,y:p.y-5},{x:p.x+5,y:p.y+5},color,1.8);line({x:p.x+5,y:p.y-5},{x:p.x-5,y:p.y+5},color,1.8);}
      const a=P(point(fighter(s,m.id))),b=P(point(fighter(s,m.otherId)));
      // Pair is symmetric: do not draw a fictitious attacker arrow.
      if(heavy){line(a,p,color,1.5,[3,4]);line(p,b,color,1.5,[3,4]);tag(p,m.who+' × '+m.other+' · 重擊',color,-21);}
    }else{
      const color=c.red,r=15+age*10;
      ring(p,r,color,3);line({x:p.x-r*.65,y:p.y-r*.65},{x:p.x+r*.65,y:p.y+r*.65},color,3);line({x:p.x+r*.65,y:p.y-r*.65},{x:p.x-r*.65,y:p.y+r*.65},color,3);
      if(m.confirmed){const origin=P(m.contact),mouth=P({x:0,y:Math.sign(m.p.y)*((s?.radius||230)+25)});if(origin&&mouth&&len(origin.x-mouth.x,origin.y-mouth.y)>12){const end=inside(p)?p:mouth;line(origin,end,'#111923',5);arrow(origin,end,color,2.8,[5,4]);ring(origin,8,c.orange,2.5);ring(mouth,13,c.red,3);tag(origin,'接觸 · '+m.other+' × '+m.who,c.orange,-20);tag(mouth,'門口出界 · '+m.who,c.red,mouth.y<h/2?-23:23);}else tag(p,m.other+' × '+m.who+' · 門口出界',c.red,-25);}
      else tag(p,m.who+' · 出界',c.red,-25);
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
 return {opportunity,create,attach};
});