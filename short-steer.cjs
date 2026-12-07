'use strict';
// No target, position assignment, collision change, or extra forward drive.
const MAX=.75, RATE=110*Math.PI/180,COST=3,LEASE=.22,REST=.65;
const state=()=>({dir:0,held:false,used:0,cost:0,turn:0,lease:-1,rest:0,session:0});
function command(p,dir,age){
 const s=p.steer||(p.steer=state());
 if(dir===0){if(s.held)s.rest=Math.max(s.rest,age+REST);s.held=false;s.dir=0;return;}
 if(!s.held){if(age<s.rest)return;s.held=true;s.used=0;s.session++;}
 s.dir=dir;s.lease=age+LEASE;
}
function cancel(p,age){if(p.steer?.held){p.steer.dir=0;p.steer.used=MAX;p.steer.rest=Math.max(p.steer.rest,age+REST);}}
function step(p,age,dt){
 const s=p.steer;if(!s?.held||!s.dir||s.used>=MAX)return;
 if(age>s.lease||!p.alive||p.launchPending||p.fallen||p.posture==='tumbling'||p.railTimer>0||p.stunUntil>age||p.chargeUntil>age||p.spinEnergy<13){cancel(p,age);return;}
 const b=p.body,v=b.linvel(),speed=Math.hypot(v.x,v.z);if(speed<.65){cancel(p,age);return;}
 const t=Math.min(dt,MAX-s.used),angle=s.dir*RATE*t,co=Math.cos(angle),si=Math.sin(angle);
 const x=v.x*co-v.z*si,z=v.x*si+v.z*co,m=b.mass();
 b.applyImpulse({x:(x-v.x)*m,y:0,z:(z-v.z)*m},true);
 s.used+=t;s.cost+=COST*t;s.turn+=angle;p.spinEnergy=Math.max(0,p.spinEnergy-COST*t);
}
function snapshot(p){const s=p.steer;return s?{session:s.session,dir:s.dir,held:s.held,used:s.used,cost:s.cost,turn:s.turn,active:s.held&&!!s.dir&&s.used<MAX}:null;}
module.exports={MAX,RATE,COST,LEASE,REST,command,cancel,step,snapshot};
