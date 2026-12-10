/* RC1.15: visual-only geometry shared by the normal 2D and 3D arena.
   Metres, with x/z corresponding to authoritative x/y divided by 40.
   No collision or simulation calls. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;if(root)root.SPINBREAK_COLOSSEUM_LAYOUT=api;})(typeof window==='undefined'?null:window,function(){
 'use strict';
 const P=Math.PI,TAU=P*2;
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
 function draw2D(ctx,quietDuel=false,gate=null){ctx.save();ctx.scale(40,40);if(gate){ctx.save();ctx.beginPath();ctx.rect(-20,-20,40,40);for(const side of [-1,1]){const a=side>0?0:P;ctx.moveTo(0,0);ctx.lineTo(10*Math.cos(a-gate.angle),10*Math.sin(a-gate.angle));ctx.arc(0,0,10,a-gate.angle,a+gate.angle);ctx.closePath();}ctx.clip('evenodd');}for(const s of shapes){ctx.beginPath();s.points.forEach(([x,z],i)=>i?ctx.lineTo(x,z):ctx.moveTo(x,z));ctx.closePath();ctx.fillStyle=quietDuel&&s.material==='laneChevron'?'#4f686c':quietDuel&&s.material==='laneEdge'?'#769194':colors[s.material];ctx.fill();if(['guardBase','exitShoulder','laneRim','returnShoulder','returnBevel'].includes(s.material)){ctx.strokeStyle='#0e171c';ctx.lineWidth=.035;ctx.stroke();}}if(gate){ctx.restore();drawForgeGate(ctx,gate);}ctx.restore();}
 // Physical segment centers are supplied by the server. The steel lip stays
 // across the throat until atomic removal; recessed sockets remain afterwards.
 // RC1.167 presentation only: original guard openings, recessed continuous
 // east/west floor channels and faceted north/south cut faces. No colliders.
 function drawReadable2D(ctx){
  ctx.save();ctx.scale(40,40);ctx.lineJoin='round';
  const poly=(pts,fill,edge=null)=>{ctx.beginPath();pts.forEach(([x,z],i)=>i?ctx.lineTo(x,z):ctx.moveTo(x,z));ctx.closePath();ctx.fillStyle=fill;ctx.fill();if(edge){ctx.strokeStyle=edge;ctx.lineWidth=.025;ctx.stroke();}};
  const stroke=(pts,col,width)=>{ctx.beginPath();pts.forEach(([x,z],i)=>i?ctx.lineTo(x,z):ctx.moveTo(x,z));ctx.strokeStyle=col;ctx.lineWidth=width;ctx.stroke();};
  const arc=(a,b,r,col,w)=>{ctx.beginPath();ctx.arc(0,0,r,a,b);ctx.strokeStyle=col;ctx.lineWidth=w;ctx.stroke();};
  // Four actual guard sectors: use the physical E/W .19 sine and N/S .185 rad cuts.
  for(let i=0;i<4;i++){const a=i*P/2+(i%2===0?Math.asin(.19):.185),b=(i+1)*P/2-(i%2===0?.185:Math.asin(.19));arc(a,b,5.75,'#172125',.66);arc(a,b,5.75,'#637478',.44);arc(a,b,5.49,'#a8b3ae',.065);arc(a,b,6.02,'#39464a',.09);
   for(let j=1;j<7;j++){const q=a+(b-a)*j/7;stroke([[5.52*Math.cos(q),5.52*Math.sin(q)],[5.98*Math.cos(q),5.98*Math.sin(q)]],'#394649',.028);}
   for(const q of [a,b]){const n=[Math.cos(q),Math.sin(q)],t=[-n[1],n[0]],v=(r,z)=>[n[0]*r+t[0]*z,n[1]*r+t[1]*z];poly([v(5.44,-.075),v(6.10,-.075),v(6.1,.075),v(5.44,.075)],'#86928e','#303b3c');}
  }
  for(const sign of [-1,1]){
   const X=p=>p.map(([x,z])=>[sign*x,z]),Z=p=>p.map(([x,z])=>[x,sign*z]);
   // A dark uninterrupted floor channel, recessed shoulders, inward folded ribs.
   poly(X([[4.72,-.76],[5.52,-1.09],[6.37,-1.52],[6.83,-.68],[6.83,.68],[6.37,1.52],[5.52,1.09],[4.72,.76]]),'#14262b','#44585d');
   for(const s of [-1,1]){
    const x=p=>X(p.map(([a,b])=>[a,s*b]));
    poly(x([[4.72,.76],[5.48,1.10],[6.38,1.57],[6.61,1.37],[5.52,.91],[4.75,.57]]),'#46575a','#27363a');
    stroke(x([[4.73,.61],[5.47,.94],[6.36,1.43]]),'#a0b2ae',.052);
    stroke(x([[4.78,.46],[5.50,.63],[6.42,.98]]),'#283e42',.040);
    for(let i=0;i<3;i++){const a=5.38+i*.41,b=.87+i*.18;poly(x([[a-.18,b-.14],[a+.14,b+.15],[a+.32,b+.15],[a-.02,b-.22]]),'#778c89','#243337');}
   }
   arc((sign===1?0:P)-.46,(sign===1?0:P)+.46,6.84,'#34474c',.43);
   arc((sign===1?0:P)-.46,(sign===1?0:P)+.46,6.65,'#758889',.064);
   // One flush inward chevron per return channel. Mirror the actual
   // silhouette, not the whole text layer. No glow or prediction.
   poly(X([[5.84,-.36],[5.53,-.36],[5.10,0],[5.53,.36],[5.84,.36],[5.41,0]]),'#9bafaa','#26373a');
   stroke(X([[5.80,-.32],[5.54,-.32],[5.15,0],[5.54,.32],[5.80,.32]]),'#c4d1c8',.028);
   // N/S is an open throat, not a transverse glowing wall. Cut end faces
   // extend alongside the actual exit, with a dark floor all the way out.
   poly(Z([[-1.03,4.85],[1.03,4.85],[1.24,6.68],[-1.24,6.68]]),'#10181c');
   for(const s of [-1,1]){const z=p=>Z(p.map(([a,b])=>[s*a,b]));poly(z([[1.06,5.32],[1.55,5.26],[1.81,6.39],[1.27,6.66]]),'#655747','#282e2e');poly(z([[1.06,5.32],[1.22,5.34],[1.42,6.46],[1.27,6.66]]),'#b3a58a','#323738');stroke(z([[1.42,5.52],[1.65,6.37]]),'#8b785a',.06);}
   // One flush warning stencil per exit, no inward arrow or light.
   // Preserve the open floor; the existing amber slashes are paint.
   for(let i=0;i<5;i++){const x=-.92+i*.37;poly(Z([[x,5.18],[x+.14,5.18],[x+.30,5.43],[x+.16,5.43]]),'#b69a64');}
   ctx.save();ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='700 .38px system-ui,sans-serif';ctx.fillStyle='#bca477';ctx.fillText('OUT',0,sign*5.85);ctx.restore();
  }
  ctx.restore();
 }
 // RC1.177 static cast-steel table, same plan-view world and guard sectors.
 // Relief is painted in the existing material footprint, never a collider.
 function drawCastSteel2D(ctx){
  ctx.save();ctx.scale(40,40);ctx.lineJoin='miter';ctx.lineCap='butt';
  const poly=(pts,fill,edge=null,w=.025)=>{ctx.beginPath();pts.forEach(([x,z],i)=>i?ctx.lineTo(x,z):ctx.moveTo(x,z));ctx.closePath();ctx.fillStyle=fill;ctx.fill();if(edge){ctx.strokeStyle=edge;ctx.lineWidth=w;ctx.stroke();}};
  const stroke=(pts,col,w)=>{ctx.beginPath();pts.forEach(([x,z],i)=>i?ctx.lineTo(x,z):ctx.moveTo(x,z));ctx.strokeStyle=col;ctx.lineWidth=w;ctx.stroke();};
  const disc=(x,z,r,fill)=>{ctx.beginPath();ctx.arc(x,z,r,0,TAU);ctx.fillStyle=fill;ctx.fill();};
  const polar=(r,a)=>[r*Math.cos(a),r*Math.sin(a)];
  const band=(r0,r1,a,b,fill,edge=null)=>{ctx.beginPath();ctx.arc(0,0,r1,a,b);ctx.arc(0,0,r0,b,a,true);ctx.closePath();ctx.fillStyle=fill;ctx.fill();if(edge){ctx.strokeStyle=edge;ctx.lineWidth=.028;ctx.stroke();}};
  const steel=ctx.createLinearGradient(-4,-5,3,6);steel.addColorStop(0,'#646b6b');steel.addColorStop(.32,'#42494b');steel.addColorStop(.7,'#30383b');steel.addColorStop(1,'#222a2d');
  const floor=ctx.createRadialGradient(-.8,-1.4,.6,0,0,5.6);floor.addColorStop(0,'#343d40');floor.addColorStop(.74,'#30383b');floor.addColorStop(1,'#252e31');
  const base=ctx.createLinearGradient(0,-6.5,0,6.5);base.addColorStop(0,'#252c2f');base.addColorStop(.53,'#161d20');base.addColorStop(1,'#0d1215');
  // Four independent foundation quadrants. Open mouths are never crossed by a rim.
  for(let i=0;i<4;i++){
   const a=i*P/2+.22,b=(i+1)*P/2-.22;
   band(5.36,6.53,a,b,'#0b1012');band(5.43,6.46,a,b,base,'#2b3436');
   band(6.18,6.42,a,b,'#252d30');band(6.38,6.46,a,b,'#0e1518');
   for(let j=0;j<3;j++){const t=a+(b-a)*(j+.5)/3;
    ctx.save();ctx.translate(...polar(6.30,t));ctx.rotate(t);poly([[-.23,-.19],[.19,-.16],[.24,.13],[-.23,.19]],'#343c3e','#101618');stroke([[-.16,-.13],[.14,-.10]],'#68706d',.035);disc(.04,0,.056,'#0c1215');ctx.restore();
   }
  }
  disc(0,0,5.51,floor);disc(0,0,2.75,'#323b3d');
  // Low-contrast segmented floor plates, broad unmarked center.
  for(let i=0;i<8;i++){const a=i*TAU/8+.025,b=(i+1)*TAU/8-.025;
   band(2.76,5.40,a,b,i%2?'#323b3d':'#343d3f');stroke([polar(2.79,a),polar(5.36,a)],'#242c2f',.045);
   stroke([polar(2.79,a+.012),polar(5.36,a+.012)],'#41494a',.022);
  }
  ctx.strokeStyle='#40494a';ctx.lineWidth=.025;ctx.beginPath();ctx.arc(0,0,2.75,0,TAU);ctx.stroke();
  // Original shared silhouettes for the four guard sectors and lanes.
  // Darker flat materials give the existing contours tangible depth.
  const metal={...colors,guardBase:'#424c4e',guardEdge:'#78827f',guardRim:'#515b5c',guardBolt:'#8f9892',guardSeam:'#252c2e',flowEtch:'#5f7272',exitDark:'#11181b',exitShoulder:'#785e48',hazardDark:'#1b2020',hazardLight:'#ba9e70',laneRim:'#43595e',laneDark:'#202e32',laneEdge:'#77989a',laneGroove:'#152226',laneChevron:'#a5beb9',returnBed:'#19282c',returnShoulder:'#43555a',returnEdge:'#758f91',returnBevel:'#657a7c'};
  for(const s of shapes){
   const fill=s.material==='guardBase'?steel:metal[s.material];poly(s.points,fill,['guardBase','exitShoulder','laneRim','returnShoulder','returnBevel'].includes(s.material)?'#1a2325':null);
  }
  // Sculpted guard bevels, recessed shadow, sparse hex-head fasteners.
  for(let i=0;i<4;i++){
   const a=i*P/2+.22,b=(i+1)*P/2-.22;
   band(5.47,5.57,a,b,'#1b2528');band(5.57,5.65,a,b,'#78817d');
   band(5.91,6.03,a,b,'#343e41');band(6.04,6.13,a,b,'#687270');
   for(let j=0;j<4;j++){const t=a+(b-a)*(j+.5)/4;
    ctx.save();ctx.translate(...polar(5.86,t));ctx.rotate(t);disc(0,0,.115,'#20282a');poly(Array.from({length:6},(_,k)=>polar(.083,k*TAU/6)),'#727b78','#31393b');stroke([[-.039,-.025],[.039,.025]],'#333b3b',.022);ctx.restore();
   }
   for(const t of [a,b]){const n=polar(1,t),v=[-n[1],n[0]],pt=(r,u)=>[n[0]*r+v[0]*u,n[1]*r+v[1]*u];poly([pt(5.45,-.04),pt(6.16,-.04),pt(6.42,.12),pt(5.55,.12)],'#343a3b','#161e20');stroke([pt(5.47,-.04),pt(6.16,-.04)],'#8a8d81',.045);}
  }
  for(const sign of [-1,1]){
   const X=p=>p.map(([x,z])=>[sign*x,z]),Z=p=>p.map(([x,z])=>[x,sign*z]);
   // E/W: enclosed continuous recessed return channel, a single inward arrow.
   poly(X([[4.92,-.64],[5.45,-.92],[6.34,-1.24],[6.84,-.55],[6.84,.55],[6.34,1.24],[5.45,.92],[4.92,.64]]),'#1c2a2e');
   for(const side of [-1,1]){const Y=p=>X(p.map(([x,z])=>[x,z*side]));
    poly(Y([[5.03,.68],[5.42,.97],[6.26,1.55],[6.54,1.45],[6.13,1.21],[5.44,.79],[5.06,.63]]),'#4c5c5d','#243134');
    stroke(Y([[5.06,.66],[5.44,.83],[6.13,1.23]]),'#8ba4a2',.05);
    for(let i=0;i<3;i++){const x=5.54+i*.28,z=.88+i*.16;poly(Y([[x-.1,z-.07],[x+.08,z+.13],[x+.16,z+.13],[x-.03,z-.12]]),'#627b7a','#293a3b');}
   }
   poly(X([[6.07,-.38],[5.68,-.38],[5.13,0],[5.68,.38],[6.07,.38],[5.52,0]]),'#aac0b9','#263638',.04);
   stroke(X([[6.00,-.34],[5.70,-.34],[5.19,0],[5.70,.34],[6.00,.34]]),'#c0d0c8',.026);
   // N/S: open dark cut, warm side-wall sections and transverse safety inlay.
   poly(Z([[-1.04,4.80],[1.04,4.80],[1.24,6.65],[-1.24,6.65]]),'#10171a');
   for(const s of [-1,1]){const Y=p=>Z(p.map(([x,z])=>[x*s,z]));poly(Y([[1.08,5.49],[1.43,5.31],[1.76,6.42],[1.32,6.64]]),'#594b3c','#252b2b');poly(Y([[1.08,5.49],[1.19,5.46],[1.42,6.53],[1.30,6.56]]),'#af9b7b','#383631');poly(Y([[1.19,5.46],[1.43,5.31],[1.76,6.42],[1.42,6.53]]),'#786651');stroke(Y([[1.08,5.49],[1.30,6.56]]),'#ccb28b',.046);}
   poly(Z([[-.99,5.10],[.99,5.10],[.99,5.49],[-.99,5.49]]),'#232725');
   for(let i=0;i<5;i++){const x=-.96+i*.36;poly(Z([[x,5.115],[x+.17,5.115],[x+.32,5.48],[x+.15,5.48]]),'#c0a77c');}
   ctx.save();ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='700 .36px system-ui,sans-serif';ctx.fillStyle='#a99577';ctx.fillText('OUT',0,sign*5.87);ctx.restore();
  }
  ctx.restore();
 }
 function drawReadableGate(ctx,sign,age){
  if(Math.abs(sign)!==1||!Number.isFinite(age)||age<0||age>=620)return null;
  const u=Math.min(1,age/150),back=age<260?u:Math.max(0,1-(age-260)/360);
  ctx.save();ctx.scale(40,40);
  for(const s of [-1,1]){ctx.save();ctx.translate(s*(1.34+back*.18),sign*5.82);ctx.scale(s,sign);ctx.fillStyle='#151c20';ctx.fillRect(-.08,-.46,.25,.92);ctx.fillStyle='#c3aa78';ctx.strokeStyle='#3a3124';ctx.lineWidth=.035;ctx.beginPath();ctx.moveTo(-.13,-.38);ctx.lineTo(.07,-.44);ctx.lineTo(.18,.37);ctx.lineTo(-.01,.44);ctx.closePath();ctx.fill();ctx.stroke();ctx.strokeStyle='#f4dca7';ctx.beginPath();ctx.moveTo(-.10,-.32);ctx.lineTo(.02,.34);ctx.stroke();ctx.restore();}
  ctx.restore();return {stage:age<260?1:2,segments:2,sign,mechanical:true,travel:back*.18};
 }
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
 return {shapes,colors,draw2D,drawReadable2D,drawCastSteel2D,drawReadableGate,crossingLines,crossingColors,crossingVisible,drawCrossing2D,gateScoreReceipt,drawGateScore2D};
});