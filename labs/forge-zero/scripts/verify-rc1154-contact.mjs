import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {singleContactRetreat}=require('../../../public/combat-readability.js');
// Original artifact 16357458266, exact event receipt and matching tick actor
// positions, all in original snapshot units. Only unrelated fields omitted.
const recorded=[
 [1,'8953bb',.9,'medium',53.3721661567688,41.56979441642761,[.94,.68],[1.18,5],[-1.92,1.79],[-2.08,-1.66],[52.89,63.07],[53.25,21.46]],
 [1,'abe701',2.2333,'heavy',37.620214223861694,27.486934661865234,[1.12,-13.77],[30.77,-2.69],[3.87,6.39],[-19.3,-1.91],[62.22,30.89],[12.73,19.63]],
 [2,'e9b50f',.9,'heavy',49.63583946228027,42.0303213596344,[1.36,.44],[1.92,15.66],[-1.92,1.79],[-2.26,-9.72],[45.96,68.73],[53.12,15.67]],
 [2,'5c32ee',3.0333,'heavy',-38.3988618850708,-187.10779190063477,[12.14,-.67],[-23.94,-5.77],[-9.24,-4.28],[16.77,-1.59],[-62.07,-194.88],[-13.64,-182.65]]
];
function unpack([round,seq,at,impactTier,x,y,before,after,otherBefore,otherAfter,a,b]){
 return [{round,seq,at,impactTier,kind:'hit',id:'P1',otherId:'bot0',x,y,contact:{before,after,otherBefore,otherAfter}},{round,time:at,fighters:[{id:'P1',alive:true,x:a[0],y:a[1]},{id:'bot0',alive:true,x:b[0],y:b[1]}]}];
}
for(const row of recorded){const [e,f]=unpack(row),selected=singleContactRetreat(e,f);assert.equal(selected,null);console.log('RC1155_ARCHIVED '+JSON.stringify({seq:e.seq,tier:e.impactTier,at:e.at,selected,originalSparks:true}));}
// One isolated positive and mirrored case exercise attribution, not play.
// Not natural evidence; never use these as a deployment gate.
const [e,f]=unpack([1,'fixture',1,'heavy',0,0,[1,0],[-8,0],[-1,0],[.5,0],[-20,0],[20,0]]);
assert.equal(singleContactRetreat(e,f)?.id,'P1');
const mirrored={...e,id:e.otherId,otherId:e.id,contact:{before:e.contact.otherBefore,after:e.contact.otherAfter,otherBefore:e.contact.before,otherAfter:e.contact.after}};
assert.equal(singleContactRetreat(mirrored,f)?.id,'P1');
assert.equal(singleContactRetreat(e,{...f,fighters:[f.fighters[0]]}),null);
console.log('RC1155_DIRECTION_PASS only; no natural uniquely attributable sample, no new video or deployment');
