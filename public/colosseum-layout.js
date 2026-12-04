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
 for(let i=0;i<4;i++){const a=i*P/2+.22,b=(i+1)*P/2-.22;arc('guardBase',5.47,6.16,a,b);arc('guardEdge',5.65,5.82,a,b);arc('guardRim',6.04,6.15,a,b);for(let j=0;j<7;j++){const t=a+(b-a)*(j+.5)/7;arc('guardBolt',5.91,6.01,t-.028,t+.028);}}
 for(const sign of [-1,1]){
  const mz=p=>mirror(sign,p,'z'),mx=p=>mirror(sign,p,'x');
  // Open, tapered exit throat: no cross-wall. Flat dark plate and broken
  // shoulders replace visually misleading circular trim at the mouth.
  poly('exitDark',mz([[-1.04,4.8],[1.04,4.8],[1.24,6.65],[-1.24,6.65]]));
  for(const side of [-1,1]){
   poly('exitShoulder',mz([[side*1.10,5.42],[side*1.43,5.31],[side*1.76,6.42],[side*1.32,6.64]]));
   poly('guardEdge',mz([[side*1.08,5.49],[side*1.18,5.46],[side*1.40,6.53],[side*1.30,6.56]]));
  }
  // Flush twin milled witness marks point toward the actual open throat.
  // Static geometry, no live gate indicator and no additional collider.
  for(const side of [-1,1]){strip('guardEdge',[side*.84,sign*3.90],[side*.64,sign*4.62],.065);strip('exitShoulder',[side*.96,sign*3.90],[side*.76,sign*4.62],.105);}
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
  for(let i=0;i<3;i++){const x=5.42+i*.54;poly('laneChevron',mx([[x-.25,0],[x+.13,-.49],[x+.36,-.49],[x-.03,0],[x+.36,.49],[x+.13,.49]]));}
 }
 const colors={guardBase:'#48545b',guardEdge:'#a5b0b2',guardRim:'#65737a',guardBolt:'#d4d8d2',exitDark:'#141b21',exitShoulder:'#77604b',hazardDark:'#141719',hazardLight:'#e6bf79',laneRim:'#81969a',laneDark:'#273b40',laneEdge:'#d3ded8',laneGroove:'#10272c',laneChevron:'#b1d0cd'};
 // Draw in original world coordinates (40 pixels per metre), directly on
 // the existing canvas. Polygon silhouettes carry meaning without text/color.
 function draw2D(ctx){ctx.save();ctx.scale(40,40);for(const s of shapes){ctx.beginPath();s.points.forEach(([x,z],i)=>i?ctx.lineTo(x,z):ctx.moveTo(x,z));ctx.closePath();ctx.fillStyle=colors[s.material];ctx.fill();if(['guardBase','exitShoulder','laneRim'].includes(s.material)){ctx.strokeStyle='#0e171c';ctx.lineWidth=.035;ctx.stroke();}}ctx.restore();}
 return {shapes,colors,draw2D};
});