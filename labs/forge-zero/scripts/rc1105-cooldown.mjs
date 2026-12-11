// An accepted response identifies the room, round, actor, request, time and
// last server frame already emitted at acceptance. Never use that older frame.
export function cooldownAfter({ticks,ack,charge,actor,room,round}){
 if(!ack?.accepted||ack.prepared||ack.cancelled||ack.actor!==actor||ack.code!==room||ack.round!==round||charge?.id!==actor||charge.round!==round||charge.spinSmash?.owner!==actor||charge.spinSmash?.requestId!==ack.requestId||!Number.isInteger(ack.afterSeq)||!Number.isFinite(ack.at)||Math.abs(ack.at-charge.at)>.0001)return null;
 const samples=ticks.filter(t=>t.round===round&&Number.isInteger(t.seq)&&t.seq>ack.afterSeq&&Number.isFinite(t.time)&&t.time>=ack.at&&t.time<=ack.at+.25+1e-8).sort((a,b)=>a.seq-b.seq);
 const f=samples[0]?.fighters?.find(x=>x.id===actor);
 if(!f||!Number.isFinite(f.chargeCd)||typeof f.chargeAvailable!=='boolean')return null;
 return {seq:samples[0].seq,time:samples[0].time,afterSeq:ack.afterSeq,cd:f.chargeCd,available:f.chargeAvailable,pass:f.chargeCd>3.5&&f.chargeCd<=4.0&&!f.chargeAvailable};
}
