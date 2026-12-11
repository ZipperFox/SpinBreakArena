/* RC1.180: presentation of measured planar impulse, never hit prediction. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.SPINBREAK_LEVIATHAN_PULL=api;})(typeof globalThis!=='undefined'?globalThis:this,function(){
 'use strict';
 const DURATION=.32,finite=Number.isFinite;
 function scope(room,ownId){return !!(room&&!room.practice&&!room.shortMode&&room.arena==='colosseum'&&room.chaos===false&&room.players?.length===1&&room.bots===3&&room.players[0].id===ownId&&room.players[0].top==='leviathan');}
 function accept(event,room,ownId,enabled){
  const b=event?.leviathanPull;
  if(!enabled||!scope(room,ownId)||room.status!=='playing'||event?.kind!=='skill'||event.id!==ownId||event.round!==room.round||!finite(event.at)||!b||![b.x,b.y].every(finite)||!Array.isArray(b.pulled))return null;
  const seen=new Set(),pulled=[];
  for(const q of b.pulled){
   if(!q||typeof q.id!=='string'||q.id===ownId||seen.has(q.id)||![q.x,q.y,q.dx,q.dz].every(finite))continue;
   const n=Math.hypot(q.dx,q.dz);
   if(n<=1e-5||(b.x-q.x)*q.dx+(b.y-q.y)*q.dz<=0)continue;
   seen.add(q.id);pulled.push({id:q.id,nx:q.dx/n,nz:q.dz/n});
  }
  // A malformed nonempty payload cannot be presented as an accepted empty cast.
  if(b.pulled.length&&!pulled.length)return null;
  return {key:room.code+':'+room.round,owner:ownId,seq:event.seq,at:event.at,pulled};
 }
 function keyText(me){return me?.cool>.08?'冷卻 '+me.cool.toFixed(1)+'s':'必殺技';}
 function draw(ctx,CX,CY,visual,room,ownId,enabled,mark){
  if(!enabled||!scope(room,ownId)||room.status!=='playing'||!mark||mark.owner!==ownId||mark.key!==room.code+':'+room.round||!finite(visual?.time)||!Array.isArray(visual.fighters))return null;
  const age=visual.time-mark.at;if(age<-.005||age>=DURATION)return null;
  const u=Math.max(0,age)/DURATION,alpha=1-u*u,marks=[];
  const actor=id=>visual.fighters.find(p=>p.id===id&&p.alive&&!p.launchPending&&finite(p.x)&&finite(p.y));
  ctx.save();ctx.globalAlpha=alpha;ctx.lineCap='round';ctx.lineJoin='round';
  if(!mark.pulled.length){
   const p=actor(ownId);
   if(p){ctx.save();ctx.translate(CX+p.x,CY+p.y);
    // A compact, broken self-pulse, no expanding area and no opponent mark.
    for(const angle of [-Math.PI/2,Math.PI/2]){ctx.beginPath();ctx.strokeStyle='#9ac6e5';ctx.lineWidth=2.4;ctx.arc(0,0,29+2*u,angle-.29,angle+.29);ctx.stroke();}
    ctx.restore();marks.push({id:p.id,type:'empty',x:p.x,y:p.y});
   }
  }else{
   for(const q of mark.pulled){
    const p=actor(q.id);if(!p)continue;
    ctx.save();ctx.translate(CX+p.x,CY+p.y);ctx.rotate(Math.atan2(q.nz,q.nx));
    // Two narrow ground rails outside the rotor, each ending in a small
    // inward-facing notch. Direction is the measured delta-v at cast time.
    const end=14+u*9,start=end-31;
    for(const side of [-1,1]){
     const y=side*26;
     for(const [width,color] of [[5,'#24485f'],[2.3,'#8fd8ff']]){
      ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();ctx.moveTo(start,y);ctx.lineTo(end,y);ctx.moveTo(end-7,y-4);ctx.lineTo(end,y);ctx.lineTo(end-7,y+4);ctx.stroke();
     }
    }
    ctx.restore();marks.push({id:p.id,type:'pull',x:p.x,y:p.y,nx:q.nx,nz:q.nz});
   }
  }
  ctx.restore();return {seq:mark.seq,age,marks};
 }
 return {scope,accept,keyText,draw,DURATION};
});
