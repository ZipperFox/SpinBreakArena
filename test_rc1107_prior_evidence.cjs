'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const p=JSON.parse(fs.readFileSync('captures-nextgen/rc1107-prior/results.json','utf8')),f=JSON.parse(fs.readFileSync('captures-nextgen/rc1107-rebound/fixture.json','utf8'));
const required=['hitReadable','wrong','normalCollision','midRound','ordinary','mobile','quiet','cooldowns','isolation','defaultOff','textOff','settled'];
assert(required.every(k=>p.gate[k]===true));assert.equal(p.gate.race,false);assert.equal(p.gate.pass,false);assert.equal(p.gate.errors.length,0);assert(f.gate.pass);
const R=p.rounds.find(r=>r.name==='race'),L=p.rounds.find(r=>r.name==='late');
assert(R.actions.some(x=>x.ack?.accepted));assert.equal(R.rejected.length,0);
assert(L.actions.some(x=>x.charge.at>=3&&x.miss));assert(!L.actions.some(x=>x.charge.at>=3&&x.proof));
const report={sourceRun:48025998335,sourceCommit:'05b14a6eb6baff10bd507288684169bc3de4082a',priorGate:p.gate,liveBrowserRace:'not exercised: request accepted, no rebound rejection',lateAction:'accepted miss, not hit',fixedFixture:f.gate,pass:true};fs.writeFileSync('captures-nextgen/rc1107-rebound/combined-gate.json',JSON.stringify(report,null,2));console.log('RC1107_COMBINED '+JSON.stringify(report));
