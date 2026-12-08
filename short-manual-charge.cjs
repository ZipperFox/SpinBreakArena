'use strict';
// No target parameter. An explicit compass direction overrides the actual
// horizontal velocity; an almost stationary rotor needs explicit input.
function direction(aim,vx,vz){
 if(Number.isInteger(aim)&&aim>=0&&aim<8)return {x:Math.cos(aim*Math.PI/4),z:Math.sin(aim*Math.PI/4),mode:'cut',aim};
 const speed=Math.hypot(vx,vz);
 if(!Number.isFinite(speed)||speed<.35)return null;
 return {x:vx/speed,z:vz/speed,mode:'momentum',aim:null};
}
module.exports={direction};
