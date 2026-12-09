'use strict';
// Objective only; never writes to rigid bodies or changes controls or AI.
// 30 authoritative samples per second, exact tick count for tie comparison.
const RADIUS=2.4,TPS=30;
function create(ids){return {ticks:Object.fromEntries(ids.map(id=>[id,0])),inside:[],owner:null};}
function sample(s,fighters,award=true){
 s.inside=fighters.filter(p=>p.alive&&!p.launchPending&&Object.hasOwn(s.ticks,p.id)).filter(p=>{const v=p.body.translation();return Math.hypot(v.x,v.z)<=RADIUS;}).map(p=>p.id);
 s.owner=s.inside.length===1?s.inside[0]:null;
 if(award&&s.owner)s.ticks[s.owner]++;
}
function publicState(s){return {radius:RADIUS*40,tps:TPS,ticks:{...s.ticks},inside:s.inside.slice(),owner:s.owner};}
function compare(s,a,b){return Number(b.alive)-Number(a.alive)||(a.alive&&b.alive?s.ticks[b.id]-s.ticks[a.id]:0)||b.spin-a.spin||a.wobble-b.wobble;}
module.exports={RADIUS,TPS,create,sample,publicState,compare};
