'use strict';
// No target parameter. An explicit compass direction overrides the actual
// horizontal velocity; an almost stationary rotor needs explicit input.
function direction(aim,vx,vz){
 if(Number.isInteger(aim)&&aim>=0&&aim<8)return {x:Math.cos(aim*Math.PI/4),z:Math.sin(aim*Math.PI/4),mode:'cut',aim};
 const speed=Math.hypot(vx,vz);
 if(!Number.isFinite(speed)||speed<.35)return null;
 return {x:vx/speed,z:vz/speed,mode:'momentum',aim:null};
}
// RC1.163: explicit compass input only, one accepted onset, dual Phoenix.
// No target tracking, no prediction, and no additional speed budget.
const eligible=r=>!!(r.shortMode===true&&!r.practice&&r.arena==='colosseum'&&r.chaos===false&&r.players?.length===1&&r.players[0].top==='phoenix'&&r.bots===2&&r.shortOpponent==='dual'&&!r.duelExchange&&!r.launchObserve&&!r.centerTrial);
const enabled=r=>eligible(r)&&r.coarseCutTrial===true;
const scope=(r,p)=>enabled(r)&&!p.bot&&p.top==='phoenix'&&r.players[0].id===p.id;
const HALF=Math.PI/4,MAX=Math.PI/9,RANGE=3.8;
function select(aim,origin,actors){
 if(!Number.isInteger(aim)||aim<0||aim>=8)return null;
 const angle=aim*Math.PI/4;
 const choices=actors.map(p=>{const dx=p.x-origin.x,dz=p.z-origin.z,distance=Math.hypot(dx,dz),a=Math.atan2(dz,dx),offset=Math.atan2(Math.sin(a-angle),Math.cos(a-angle));return {id:p.id,distance,offset};}).filter(p=>p.distance>0&&p.distance<=RANGE&&Math.abs(p.offset)<=HALF).sort((a,b)=>Math.abs(a.offset)-Math.abs(b.offset)||a.distance-b.distance||a.id.localeCompare(b.id));
 const q=choices[0];if(!q)return {selected:null,angle,turn:0,candidates:choices};
 const turn=Math.max(-MAX,Math.min(MAX,q.offset));return {selected:q.id,angle,turn,candidates:choices};
}
function capSpeed(candidate,original,vx,vz){
 const ceiling=Math.hypot(vx+original.x,vz+original.z),speed=Math.hypot(vx+candidate.x,vz+candidate.z);
 if(speed<=ceiling+1e-9)return {...candidate,scale:1};
 const a=candidate.x*candidate.x+candidate.z*candidate.z,b=vx*candidate.x+vz*candidate.z,c=vx*vx+vz*vz-ceiling*ceiling,d=b*b-a*c;
 if(a<=0||d<0)return null;
 const scale=Math.min(1,(-b+Math.sqrt(d))/a);
 if(!Number.isFinite(scale)||scale<=0||Math.hypot(vx+candidate.x*scale,vz+candidate.z*scale)>ceiling+1e-7)return null;
 return {...candidate,x:candidate.x*scale,z:candidate.z*scale,scale};
}
module.exports={direction,eligible,enabled,scope,select,capSpeed,HALF,MAX,RANGE};
