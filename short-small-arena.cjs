'use strict';
// Geometry only. Scope to the existing opt-in pure private 20-second 1v1.
const SHORT=require('./short-score.cjs');
const eligible=r=>SHORT.survivalEligible(r)&&!r.survivalTrial;
const active=r=>eligible(r)&&r.smallArenaTrial===true;
const scale=r=>active(r)?.75:1;
module.exports={eligible,active,scale};
