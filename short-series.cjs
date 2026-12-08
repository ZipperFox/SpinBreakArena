'use strict';
const RULE=require('./short-score.cjs'),SECONDS=6,GOAL=2,MAX_ROUNDS=3;
function create(ids,series=null,route=null){
 const match=series||{points:Object.fromEntries(ids.map(id=>[id,0])),rounds:[],outcome:null};
 return {local:RULE.create(ids),match,route,terminal:null,outcome:null,award:null};
}
function observe(s,e,input){
 if(!s||s.outcome||s.terminal)return null;
 if(e.kind==='ko'&&e.gateConfirmed===true&&Object.hasOwn(s.match.points,e.id)){
  const winner=Object.keys(s.match.points).find(id=>id!==e.id);
  if(winner)s.terminal={winnerId:winner,reason:'gate',at:e.at,seq:e.seq,exitId:e.id};
  return null;
 }
 const award=RULE.observe(s.local,e,input);
 if(!award)return null;
 s.terminal={winnerId:award.id,reason:'hit',at:e.at,seq:e.seq};
 s.award={...award,points:s.match.points[award.id]+1};return s.award;
}
function finish(s,reason){
 if(s.outcome)return s.outcome;
 const t=s.terminal||{winnerId:null,reason};
 if(t.winnerId)s.match.points[t.winnerId]++;
 s.outcome={...t,draw:!t.winnerId};
 s.match.rounds.push({index:s.match.rounds.length+1,route:s.route,...s.outcome,award:s.award,points:{...s.match.points}});
 const entries=Object.entries(s.match.points).sort((a,b)=>b[1]-a[1]);
 if(entries[0][1]>=GOAL||s.match.rounds.length>=MAX_ROUNDS){
  const winnerId=entries[0][1]>entries[1][1]?entries[0][0]:null;
  s.match.outcome={winnerId,draw:!winnerId,reason:entries[0][1]>=GOAL?'goal':'rounds'};
 }
 return s.outcome;
}
function publicState(s){
 if(!s)return null;const m=s.match,points={...m.points};
 if(!s.outcome&&s.terminal?.winnerId)points[s.terminal.winnerId]++;
 return {seconds:SECONDS,goal:GOAL,maxRounds:MAX_ROUNDS,index:m.rounds.length+(s.outcome?0:1),points,awards:s.award?[s.award]:[],outcome:s.outcome,matchOutcome:m.outcome,rounds:m.rounds.slice(),route:s.route};
}
module.exports={SECONDS,GOAL,MAX_ROUNDS,eligible:RULE.eligible,create,observe,finish,publicState};
