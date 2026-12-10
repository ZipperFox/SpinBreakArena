/* RC1.15: visual-only geometry shared by the normal 2D and 3D arena.
   Metres, with x/z corresponding to authoritative x/y divided by 40.
   No collision or simulation calls. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;if(root)root.SPINBREAK_COLOSSEUM_LAYOUT=api;})(typeof window==='undefined'?null:window,function(){
 'use strict';
 const P=Math.PI,TAU=P*2;
 // RC1.160: one physical floor profile shared by Rapier and 2D. Four flat
 // gate corridors and a flat inner disc; no attraction or steering force.
 const bowlProfile=Object.freeze({inner:3.25,outer:5.35,rise:.30,corridor:1.60,blend:.78,back:6.75});
 const bowlEligible=r=>r?.shortMode===true&&!r.practice&&r.arena==='colosseum'&&r.chaos===false&&r.players?.length===1&&r.bots===1&&r.shortOpponent!=='dual'&&!r.duelExchange&&!r.launchObserve&&!r.forgeGateTrial;
 const bowlEnabled=r=>bowlEligible(r)&&r.bowlTrial===true;
 const ease=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x);};
 function bowlHeight(x,z,b=bowlProfile){
  const rr=Math.hypot(x,z);
  return b.rise*ease((rr-b.inner)/(b.outer-b.inner))*ease((Math.min(Math.abs(x),Math.abs(z))-b.corridor)/b.blend)*(1-ease((rr-5.65)/(b.back-5.65)));
 }
 function bowlMesh(b=bowlProfile){
  // A single upward-wound welded floor mesh, including the original square
  // floor footprint. Adjacent triangles share vertex indices.
  const n=128,rings=Array.from({length:30},(_,i)=>(i+1)*.25),verts=[0,-.02,0],indices=[];
  rings.push(null);
  for(const rad of rings)for(let j=0;j<n;j++){
   const a=j*TAU/n,c=Math.cos(a),s=Math.sin(a),rr=rad??(8.15/Math.max(Math.abs(c),Math.abs(s))),x=rr*c,z=rr*s;
   verts.push(x,-.02+bowlHeight(x,z,b),z);
  }
  for(let j=0;j<n;j++)indices.push(0,1+(j+1)%n,1+j);
  for(let k=0;k<rings.length-1;k++)for(let j=0;j<n;j++){
   const a=1+k*n+j,d=1+k*n+(j+1)%n,e=a+n,g=d+n;
   indices.push(a,d,e,d,g,e);
  }
  return {vertices:new Float32Array(verts),indices:new Uint32Array(indices)};
 }
 function drawBowl2D(ctx,b){
  // Surface bands use the same height function and leave original mouths
  // and hardware drawn on top, not replaced by arrows or a HUD.
  ctx.save();const steps=96,radial=[b.inner,3.55,3.85,4.15,4.45,4.75,5.05,b.outer,5.55];
  const xy=(r,a)=>[r*Math.cos(a),r*Math.sin(a)];
  for(let k=0;k<radial.length-1;k++)for(let j=0;j<steps;j++){
   const a=j*TAU/steps,d=(j+1)*TAU/steps,r0=radial[k],r1=radial[k+1],pts=[xy(r0,a),xy(r1,a),xy(r1,d),xy(r0,d)],heights=pts.map(p=>bowlHeight(...p,b)),h=heights.reduce((s,v)=>s+v,0)/4;
   if(Math.max(...heights)<.002)continue;
   const u=Math.min(1,h/b.rise),shade=Math.round(47+35*u+5*Math.cos((a+d)/2+.7));
   ctx.beginPath();pts.forEach(([x,z],i)=>i?ctx.lineTo(x,z):ctx.moveTo(x,z));ctx.closePath();ctx.fillStyle='rgb('+shade+','+(shade+11)+','+(shade+13)+')';ctx.fill();
  }
  for(let q=0;q<4;q++)for(const rad of [3.55,4.15,4.75,5.35]){
   ctx.beginPath();let started=false;for(let j=0;j<=32;j++){const a=q*P/2+j*P/64,p=xy(rad,a),h=bowlHeight(...p,b);if(h<.025){started=false;continue;}if(started)ctx.lineTo(...p);else ctx.moveTo(...p);started=true;}ctx.strokeStyle=rad===5.35?'#9da9a5':'#637476';ctx.lineWidth=rad===5.35?.043:.023;ctx.stroke();
  }
  ctx.restore();
 }
 const shapes=[];
 const poly=(material,points)=>shapes.push({material,points});
 const box=(material,x,z,w,d)=>poly(material,[[x-w/2,z-d/2],[x+w/2,z-d/2],[x+w/2,z+d/2],[x-w/2,z+d/2]]);
 const mirror=(sign,points,axis)=>points.map(([x,z])=>axis==='z'?[x,z*sign]:[x*sign,z]);
 const strip=(m,a,b,w)=>{const dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz),nx=-dz/l*w/2,nz=dx/l*w/2;poly(m,[[a[0]+nx,a[1]+nz],[b[0]+nx,b[1]+nz],[b[0]-nx,b[1]-nz],[a[0]-nx,a[1]-nz]]);};
 const arc=(material,r0,r1,a,b)=>{const pts=[],n=Math.max(4,Math.ceil((b-a)*r1*5));for(let i=0;i<=n;i++){const t=a+(b-a)*i/n;pts.push([r1*Math.cos(t),r1*Math.sin(t)]);}for(let i=n;i>=0;i--){const t=a+(b-a)*i/n;pts.push([r0*Math.cos(t),r0*Math.sin(t)]);}poly(material,pts);};
 // Solid segmented perimeter plating only in actual guard sectors.
 for(let i=0;i<4;i++){const a=i*P/2+.22,b=(i+1)*P/2-.22;arc('guardBase',5.47,6.16,a,b);arc('guardEdge',5.65,5.82,a,b);arc('guardRim',6.04,6.15,a,b);for(let j=0;j<7;j++){const t=a+(b-a)*(j+.5)/7;arc('guardBolt',5.91,6.01,t-.028,t+.028);if(j>0)strip('guardSeam',[5.48*Math.cos(t),5.48*Math.sin(t)],[6.03*Math.cos(t),6.03*Math.sin(t)],.045);}for(let j=0;j<6;j++){const t=a+(b-a)*(j+.5)/6;arc('flowEtch',5.50,5.55,t-.035,t+.035);}}
 for(const sign of [-1,1]){
  const mz=p=>mirror(sign,p,'z'),mx=p=>mirror(sign,p,'x');
  // Open, tapered exit throat: no cross-wall. Flat dark plate and broken
  // shoulders replace visually misleading circular trim at the mouth.
  poly('exitDark',mz([[-1.04,4.8],[1.04,4.8],[1.24,6.65],[-1.24,6.65]]));
  for(const side of [-1,1]){
   poly('exitShoulder',mz([[side*1.10,5.42],[side*1.43,5.31],[side*1.76,6.42],[side*1.32,6.64]]));
   poly('guardEdge',mz([[side*1.08,5.49],[side*1.18,5.46],[side*1.40,6.53],[side*1.30,6.56]]));
  }
  // High-contrast stop bar composed of diagonal alternating segments, below
  // the rotor contact surface visually (not a raised physical threshold).
  box('hazardDark',0,sign*5.30,1.98,.39);
  for(let i=0;i<6;i++){const x=-.96+i*.32;poly('hazardLight',mz([[x,5.115],[x+.16,5.115],[x+.32,5.485],[x+.16,5.485]]));}
  // A short flush metal inlay just inside each return mouth. Fixed terrain,
  // not a prediction of the top's future position or an extra collider.
  poly('laneEdge',mx([[4.14,0],[4.53,-.28],[4.70,-.28],[4.34,0],[4.70,.28],[4.53,.28]]));
  // Recessed lane with two tapered edge grooves and inward-facing chevrons.
  poly('laneRim',mx([[5.05,-1.02],[6.18,-2.04],[6.95,-1.64],[7.19,0],[6.95,1.64],[6.18,2.04],[5.05,1.02]]));
  poly('laneDark',mx([[5.04,-.76],[6.19,-1.70],[6.72,-1.36],[6.96,0],[6.72,1.36],[6.19,1.70],[5.04,.76]]));
  for(const side of [-1,1]){
   strip('laneEdge',mx([[5.12,side*.82],[6.22,side*1.76]])[0],mx([[5.12,side*.82],[6.22,side*1.76]])[1],.12);
   strip('laneEdge',mx([[6.22,side*1.76],[6.85,side*.97]])[0],mx([[6.22,side*1.76],[6.85,side*.97]])[1],.12);
   for(let i=0;i<4;i++)strip('laneGroove',[sign*(5.62+i*.29),side*.90],[sign*(5.62+i*.29),side*1.24],.065);
  }
  // Recessed channel bed, raised-looking cheeks outside the traversable throat,
  // and a flush bevel on the inner edge. Decorative only, not a collision rail.
  poly('returnBed',mx([[4.92,-.64],[5.45,-.92],[6.34,-1.24],[6.84,-.55],[6.84,.55],[6.34,1.24],[5.45,.92],[4.92,.64]]));
  for(const s of [-1,1]){poly('returnShoulder',mx([[5.02,s*.86],[5.42,s*.97],[6.26,s*1.55],[6.54,s*1.45],[6.13,s*1.21],[5.44,s*.79],[5.06,s*.63]]));strip('returnEdge',[sign*5.06,s*.66],[sign*5.44,s*.83],.07);strip('returnEdge',[sign*5.44,s*.83],[sign*6.13,s*1.23],.055);}
  poly('returnBevel',mx([[4.86,-.70],[5.12,-.60],[5.27,-.34],[5.27,.34],[5.12,.60],[4.86,.70],[4.98,.39],[5.03,0],[4.98,-.39]]));
  for(const s of [-1,1])strip('flowEtch',[sign*4.86,s*.62],[sign*4.37,s*.35],.045);
  for(const side of [-1,1]){strip('flowEtch',[sign*4.98,side*.66],[sign*5.54,side*1.13],.075);strip('flowEtch',[sign*5.54,side*1.13],[sign*6.25,side*1.48],.075);strip('guardSeam',[sign*5.12,side*.82],[sign*5.27,side*1.16],.10);}for(let i=0;i<3;i++){const x=5.42+i*.54;poly('laneChevron',mx([[x-.25,0],[x+.13,-.49],[x+.36,-.49],[x-.03,0],[x+.36,.49],[x+.13,.49]]));}
 }
 const colors={returnBed:'#172b30',returnShoulder:'#46585d',returnEdge:'#8eaaac',returnBevel:'#70898b',guardSeam:'#202a2e',flowEtch:'#657e80',guardBase:'#354348',guardEdge:'#b0bdbf',guardRim:'#65767b',guardBolt:'#cbd0cc',exitDark:'#0d1417',exitShoulder:'#896a49',hazardDark:'#14191b',hazardLight:'#cba667',laneRim:'#6e8b90',laneDark:'#1e343a',laneEdge:'#a3c3c5',laneGroove:'#10272c',laneChevron:'#b8ddda'};
 // Draw in original world coordinates (40 pixels per metre), directly on
 // the existing canvas. Polygon silhouettes carry meaning without text/color.
 function draw2D(ctx,quietDuel=false,gate=null,bowl=null){ctx.save();ctx.scale(40,40);if(bowl)drawBowl2D(ctx,bowl);if(gate){ctx.save();ctx.beginPath();ctx.rect(-20,-20,40,40);for(const side of [-1,1]){const a=side>0?0:P;ctx.moveTo(0,0);ctx.lineTo(10*Math.cos(a-gate.angle),10*Math.sin(a-gate.angle));ctx.arc(0,0,10,a-gate.angle,a+gate.angle);ctx.closePath();}ctx.clip('evenodd');}for(const s of shapes){ctx.beginPath();s.points.forEach(([x,z],i)=>i?ctx.lineTo(x,z):ctx.moveTo(x,z));ctx.closePath();ctx.fillStyle=quietDuel&&s.material==='laneChevron'?'#4f686c':quietDuel&&s.material==='laneEdge'?'#769194':colors[s.material];ctx.fill();if(['guardBase','exitShoulder','laneRim','returnShoulder','returnBevel'].includes(s.material)){ctx.strokeStyle='#0e171c';ctx.lineWidth=.035;ctx.stroke();}}if(gate){ctx.restore();drawForgeGate(ctx,gate);}ctx.restore();}
 // Physical segment centers are supplied by the server. The steel lip stays
 // across the throat until atomic removal; recessed sockets remain afterwards.
 function drawForgeGate(ctx,g){
  const open=g.phase==='open',warning=g.phase==='warning',progress=warning?Math.max(0,Math.min(1,g.progress)):0,travel=warning?Math.max(0,Math.min(1,(progress-.65)/.35)):open?1:0;
  const fillPoly=(points,color,edge=null)=>{ctx.beginPath();points.forEach(([x,z],i)=>i?ctx.lineTo(x,z):ctx.moveTo(x,z));ctx.closePath();ctx.fillStyle=color;ctx.fill();if(edge){ctx.strokeStyle=edge;ctx.lineWidth=.035;ctx.stroke();}};
  for(const side of [-1,1]){
   const a=side>0?0:P,half=g.angle;
   const band=(r0,r1,color)=>{ctx.beginPath();ctx.arc(0,0,r1,a-half,a+half);ctx.arc(0,0,r0,a+half,a-half,true);ctx.closePath();ctx.fillStyle=color;ctx.fill();};
   // Keep the original closed rendering, including its continuous guard.
   if(!open){
    band(4.25,7.38,'#182226');band(4.3,5.05,'#2d373a');
    for(let i=0;i<10;i++){const b=a-half+(i+.12)*(2*half/10),e=b+2*half/10*.58;ctx.beginPath();ctx.arc(0,0,5.13,b,e);ctx.arc(0,0,4.83,e,b,true);ctx.closePath();ctx.fillStyle=warning?'#caa050':'#665c46';ctx.fill();}
    for(const p of g.segments.filter(p=>Math.sign(p.x)===side)){ctx.beginPath();ctx.arc(p.x,p.z,p.rad+.045,0,TAU);ctx.fillStyle='#0e171b';ctx.fill();ctx.beginPath();ctx.arc(p.x,p.z,p.rad*(1-.28*travel),0,TAU);ctx.fillStyle=p.kind==='guard'?'#58666a':'#424f54';ctx.fill();ctx.strokeStyle='#939c98';ctx.lineWidth=.035;ctx.stroke();}
    band(5.70,5.79,'#a6afa8');band(6.79,6.87,'#657278');
   }else{
    // Same dark exit material, chamfered shoulders and diagonal warning
    // strip as N/S. No transverse metal line across the open throat.
    const mx=pts=>pts.map(([x,z])=>[side*x,z]),halfWidth=g.half;
    band(4.25,7.38,'#182226');
    fillPoly(mx([[4.48,-1.78],[5.34,-halfWidth],[g.exitX,-halfWidth],[7.38,-halfWidth],[7.38,halfWidth],[g.exitX,halfWidth],[5.34,halfWidth],[4.48,1.78]]),'#0d1417');
    // Yellow/black flush approach marking, never an arrow or raised barrier.
    fillPoly(mx([[4.78,-1.76],[5.17,-1.76],[5.17,1.76],[4.78,1.76]]),'#14191b');
    for(let i=0;i<10;i++){const z=-1.75+i*.35;fillPoly(mx([[4.78,z],[5.17,z+.16],[5.17,z+.33],[4.78,z+.17]]),'#cba667');}
    // End plates sit outside the true crossing width; no false center gate.
    for(const s of [-1,1]){
     const pts=[[5.10,s*1.98],[5.48,s*2.28],[6.58,s*2.88],[7.25,s*2.48],[7.25,s*2.10],[6.25,s*2.10],[5.60,s*1.97]];
     fillPoly(mx(pts),'#354348','#0e171c');
     fillPoly(mx([[5.48,s*2.09],[6.25,s*2.23],[7.12,s*2.23],[7.12,s*2.43],[6.50,s*2.55],[5.48,s*2.30]]),'#896a49','#202a2e');
     fillPoly(mx([[5.52,s*2.09],[6.25,s*2.13],[7.10,s*2.13],[7.10,s*2.23],[6.25,s*2.23],[5.52,s*2.19]]),'#b0bdbf');
     for(const x of [5.8,6.4,7]){ctx.beginPath();ctx.arc(side*x,s*(x<6.1?2.22:2.36),.055,0,TAU);ctx.fillStyle='#cbd0cc';ctx.fill();}
    }
   }
   if(warning){
    // Mechanical latch blocks slide outward along the fixed guard ends.
    // Steel lip and all physical segments remain across the throat.
    const mx=pts=>pts.map(([x,z])=>[side*x,z]);
    for(const s of [-1,1]){
     const z=s*(1.46+progress*.62),x=5.43;
     fillPoly(mx([[x-.21,z-s*.26],[x+.50,z-s*.26],[x+.59,z+s*.20],[x-.21,z+s*.20]]),'#151e23','#6b7777');
     fillPoly(mx([[x-.15,z-s*.19],[x+.26,z-s*.19],[x+.36,z+s*.13],[x-.15,z+s*.13]]),'#89918c','#303b3d');
     fillPoly(mx([[x-.11,z-s*.14],[x+.16,z-s*.14],[x+.22,z+s*.06],[x-.11,z+s*.06]]),'#b0bdbf');
    }
   }
  }
 }
 // RC1.102: static machined floor seams, calibrated from RC1.101 measured
 // ground tracks (Lynx/Fox) and rendered decision-to-charge delay .49-.56 s.
 // Centres are in metres; both lines cross the observed approach, not a
 // projected future target. No state/time/charge-dependent animation.
 const crossingLines=Object.freeze([{id:'entry',center:[1.50,.35]},{id:'exit',center:[.875,.80]}].map(({id,center})=>{
  const [x,z]=center,t=[.60,.80],half=.90;
  return Object.freeze({id,center:Object.freeze(center),a:Object.freeze([x-t[0]*half,z-t[1]*half]),b:Object.freeze([x+t[0]*half,z+t[1]*half])});
 }));
 const crossingColors={groove:'#151e23',edge:'#9aa9ab'};
 function crossingVisible(r){return false;} // RC1.104: no timing gates or special floor hints.
 function drawCrossing2D(ctx){ctx.save();ctx.scale(40,40);ctx.lineCap='butt';for(const l of crossingLines){ctx.beginPath();ctx.moveTo(...l.a);ctx.lineTo(...l.b);ctx.strokeStyle=crossingColors.groove;ctx.lineWidth=.145;ctx.stroke();ctx.strokeStyle=crossingColors.edge;ctx.lineWidth=.060;ctx.stroke();}ctx.restore();}
 // Gate score is a confirmed server outcome, not a proximity or collision cue.
 function gateScoreReceipt(room,visual,event){
  const g=room?.shortGate,o=room?.shortScore?.outcome,e=event;
  if(!room?.shortMode||room.arena!=='colosseum'||room.status!=='results'||room.practice||room.players?.length!==1||room.bots!==1||o?.reason!=='gate'||o.draw||!g||!e||e.kind!=='ko'||e.reason!=='擊出場外'||e.gateConfirmed!==true||e.round!==room.round||g.round!==room.round||g.seq!==e.seq||g.id!==e.id||o.winnerId!==e.lastContact?.otherId||o.winnerId===e.id||!o.winnerId||e.shortGate?.seq!==g.seq)return null;
  if(![g.x,g.y,g.at].every(Number.isFinite)||Math.abs(g.x)>=50||Math.abs(g.y)<=255.2||g.side!==(g.y>0?'south':'north')||visual?.round!==room.round||!Number.isFinite(visual.time)||visual.time<g.at-.005)return null;
  const actor=visual.fighters?.find(f=>f.id===g.id);
  if(!actor||actor.alive||!Number.isFinite(actor.y)||!Number.isFinite(actor.x)||Math.abs(actor.x)>=50||Math.abs(actor.y)<=255.2||Math.sign(actor.y)!==Math.sign(g.y))return null;
  return {seq:g.seq,side:g.side,sign:Math.sign(g.y),id:g.id,winner:o.winnerId,at:g.at};
 }
 // Reuse the existing two machined gate shoulders. In the 2D base layer
 // only their inlay is emissive; the open throat stays empty.
 function drawGateScore2D(ctx,sign,age){
  if(Math.abs(sign)!==1||!Number.isFinite(age)||age<0||age>=620)return null;
  const stage=age<250?1:2,from=stage===1?5.51:6.04,to=stage===1?5.96:6.49;
  const x=z=>1.17+(z-5.46)*.205;
  ctx.save();ctx.scale(40,40);
  for(const side of [-1,1]){
   ctx.beginPath();const pts=[[x(from),from],[x(from)+.16,from-.035],[x(to)+.16,to-.035],[x(to),to]];
   pts.forEach(([a,z],i)=>i?ctx.lineTo(side*a,sign*z):ctx.moveTo(side*a,sign*z));ctx.closePath();
   ctx.globalAlpha=stage===1?1:Math.min(1,(620-age)/110);ctx.fillStyle='#fff0b1';ctx.fill();ctx.strokeStyle='#513b21';ctx.lineWidth=.045;ctx.stroke();
   ctx.beginPath();ctx.moveTo(side*(x(from)+.045),sign*(from+.04));ctx.lineTo(side*(x(to)+.045),sign*(to-.04));ctx.strokeStyle='#fffdf1';ctx.lineWidth=.045;ctx.stroke();
  }
  ctx.restore();return {stage,segments:2,sign,from,to};
 }
 return {shapes,colors,draw2D,bowlProfile,bowlEligible,bowlEnabled,bowlHeight,bowlMesh,crossingLines,crossingColors,crossingVisible,drawCrossing2D,gateScoreReceipt,drawGateScore2D};
});