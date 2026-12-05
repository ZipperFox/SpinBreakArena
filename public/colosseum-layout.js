/* RC1.15: visual-only geometry shared by the normal 2D and 3D arena.
   Metres, with x/z corresponding to authoritative x/y divided by 40.
   No collision or simulation calls. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;if(root)root.SPINBREAK_COLOSSEUM_LAYOUT=api;})(typeof window==='undefined'?null:window,function(){
 'use strict';
 const P=Math.PI,TAU=P*2;
 const shapes=[],mouthPosts=[];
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
 // RC1.44: four mirror-symmetric steel guard ends. Shared footprint is
 // the real Rapier cylinder layout, not a decorative barrier in the throat.
 for(const sign of [-1,1])for(const zsign of [-1,1]){
  // Keep the original guided rotor sweep clear: all five guard ends
  // move .25 m laterally away from the throat, mirrored on both sides.
  const pts=[[5.47,1.63],[5.15,1.70],[4.83,1.78],[4.51,1.89],[4.21,2.04]];
  for(const [x,z] of pts){const cx=sign*x,cz=zsign*z,r=.225;mouthPosts.push({x:cx,z:cz,r,halfHeight:1.68,y:1.50});const outline=Array.from({length:16},(_,i)=>[cx+r*Math.cos(i*TAU/16),cz+r*Math.sin(i*TAU/16)]);poly('mouthSteel',outline);poly('mouthCap',outline.map(([a,b])=>[cx+(a-cx)*.64,cz+(b-cz)*.64]));}
  // Continuous brushed edge lane: follows the inner shoulder around the bend.
  const edge=[[4.36,.15],[3.89,.70],[3.44,1.38],[2.98,2.04],[2.63,2.56]].map(([x,z])=>[sign*x,zsign*z]);
  for(let i=1;i<edge.length;i++){strip('edgeBed',edge[i-1],edge[i],.18);strip('edgeTrack',edge[i-1],edge[i],.055);}
  // A separate interrupted inward cut seam terminates at a flush crossing.
  const cut=[[4.10,.22],[3.38,.32],[2.64,.51],[1.92,.75]].map(([x,z])=>[sign*x,zsign*z]);
  for(let i=1;i<cut.length;i++){const a=cut[i-1],b=cut[i],dx=b[0]-a[0],dz=b[1]-a[1];strip('cutTrack',[a[0]+dx*.12,a[1]+dz*.12],[a[0]+dx*.79,a[1]+dz*.79],.075);}
  const x=sign*1.92,z=zsign*.75;for(const k of [-1,1]){strip('cutTrack',[x+k*.19,z-.17],[x+k*.19,z+.17],.05);}
 }
 const colors={mouthSteel:'#49585b',mouthCap:'#96a7a6',edgeBed:'#223a3d',edgeTrack:'#82a7a6',cutTrack:'#b39a70',returnBed:'#172b30',returnShoulder:'#46585d',returnEdge:'#8eaaac',returnBevel:'#70898b',guardSeam:'#202a2e',flowEtch:'#657e80',guardBase:'#3e4a50',guardEdge:'#9da9ad',guardRim:'#586970',guardBolt:'#cbd0cc',exitDark:'#13191d',exitShoulder:'#725b43',hazardDark:'#121619',hazardLight:'#bd985b',laneRim:'#6e8b90',laneDark:'#1e343a',laneEdge:'#a3c3c5',laneGroove:'#10272c',laneChevron:'#b8ddda'};
 // Draw in original world coordinates (40 pixels per metre), directly on
 // the existing canvas. Polygon silhouettes carry meaning without text/color.
 function draw2D(ctx){ctx.save();ctx.scale(40,40);for(const s of shapes){ctx.beginPath();s.points.forEach(([x,z],i)=>i?ctx.lineTo(x,z):ctx.moveTo(x,z));ctx.closePath();ctx.fillStyle=colors[s.material];ctx.fill();if(['guardBase','exitShoulder','laneRim','returnShoulder','returnBevel'].includes(s.material)){ctx.strokeStyle='#0e171c';ctx.lineWidth=.035;ctx.stroke();}}ctx.restore();}
 return {shapes,colors,mouthPosts,draw2D};
});