'use strict';
const WARNING=8,OPEN=10,ANGLE=.46,EXIT_X=6.95,HALF=2.1;
const eligible=r=>r.shortMode===true&&!r.practice&&r.arena==='colosseum'&&r.chaos===false&&r.players.length===1&&r.bots===1&&r.shortOpponent!=='dual'&&!r.duelExchange&&!r.launchObserve;
const active=r=>eligible(r)&&r.forgeGateTrial===true;
const sector=a=>Math.abs(Math.sin(a))<Math.sin(ANGLE);
function create(){return {phase:'closed',segments:[],exit:null};}
function publicState(g,age){return {phase:g.phase,warningAt:WARNING,openAt:OPEN,progress:g.phase==='open'?1:g.phase==='warning'?Math.max(0,Math.min(1,(age-WARNING)/(OPEN-WARNING))):0,angle:ANGLE,exitX:EXIT_X,half:HALF,segments:g.segments.map(s=>({x:s.x,z:s.z,rad:s.rad,kind:s.kind})),colliders:g.phase==='open'?0:g.segments.length,exit:g.exit};}
function update(g,age,remove){if(!g||g.phase==='open')return null;if(age>=OPEN-1e-7){for(const s of g.segments)remove(s);g.phase='open';return 'open';}if(age>=WARNING-1e-7&&g.phase==='closed'){g.phase='warning';return 'warning';}return null;}
function corridor(g,p){return g?.phase==='open'&&Math.abs(p.x)>4.5&&Math.abs(p.z)<2.65;}
function crossing(g,a,b){if(g?.phase!=='open'||!a||!b)return null;const side=Math.sign(b.x);if(!side||side*a.x>=EXIT_X||side*b.x<EXIT_X||side*(b.x-a.x)<=0)return null;const t=(side*EXIT_X-a.x)/(b.x-a.x),z=a.z+(b.z-a.z)*t;if(Math.abs(z)>HALF||Math.abs(b.z)>2.65)return null;return {side:side>0?'east':'west',x:b.x,z:b.z,crossZ:z};}
module.exports={WARNING,OPEN,ANGLE,EXIT_X,HALF,eligible,active,sector,create,publicState,update,corridor,crossing};
