'use strict';
const assert=require('node:assert/strict'),{create}=require('./public/combat-readability.js');
const state={room:{code:'ABCDE',round:1,status:'playing',arena:'colosseum',shortMode:true,players:[{}],bots:1},ownId:'P1',latest:{time:1,fighters:[{id:'P1'},{id:'bot0'}]}};
const make=(id,seq='c')=>({kind:'charge',round:1,id:'P1',targetId:'bot0',at:1,seq,x:0,y:0,dx:1,dz:0,spinSmash:{owner:'P1',requestId:id,chargeAt:1}});
const hit=(id,seq='h')=>({kind:'hit',round:1,id:'P1',otherId:'bot0',at:1.2,seq,x:20,y:0,impactTier:'heavy',chargedIds:['P1'],contact:{before:[4,0],after:[-3,0],otherBefore:[-1,0],otherAfter:[6,0],rebound:14},spinSmash:{owner:'P1',requestId:id,chargeAt:1}});
const action=(layer,id,status)=>layer.action({code:'ABCDE',round:1,requestId:id,actor:'P1',at:1,status},state,0);
let l=create();action(l,'a','pending');action(l,'a','rejected');l.event(make('a'),state,1);l.event(hit('a'),state,2);assert(!l.takeSmashSound('c','charge'));assert(!l.takeSmashSound('h','hit'));
l=create();action(l,'a','pending');action(l,'a','accepted');l.event(make(null),state,1);assert(!l.takeSmashSound('c','charge'));l.event(make('a','c2'),state,2);assert(l.takeSmashSound('c2','charge'));assert(!l.takeSmashSound('c2','charge'));l.event(hit('b'),state,3);assert(!l.takeSmashSound('h','hit'));l.event(hit('a','h2'),state,4);assert(l.takeSmashSound('h2','hit'));assert(!l.takeSmashSound('h2','hit'));l.event(hit('a','h3'),state,5);assert(!l.takeSmashSound('h3','hit'));l.reset();l.event(hit('a','h4'),state,6);assert(!l.takeSmashSound('h4','hit'));console.log('RC1107_RECEIPT PASS');
