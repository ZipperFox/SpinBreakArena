'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),{execFileSync}=require('node:child_process');
const {TOPS,PARTS}=require('./server'),{init,makeEngine}=require('./physics3d');
const base='fde71f61072c9e0912c514e4a4cbc140cee267f8',oldServer=" function foxCutEligible(r,p){return !!(p.top==='fox'&&!p.bot&&!r.practice&&!r.shortMode&&!r.shortScore&&r.arena==='colosseum'&&r.chaos===false&&r.players?.length===1&&r.bots===3&&r.players[0].id===p.id);}",newServer=" function foxCutEligible(r,p){return !!(p.top==='fox'&&!p.bot&&!r.practice&&!r.shortMode&&!r.shortScore&&r.arena==='colosseum'&&r.chaos===false&&r.players?.length===1&&(r.bots===3||r.bots===1&&!r.duelExchange&&!r.launchObserve)&&r.players[0].id===p.id);}",oldClient="const foxCutEligible=()=>castEligible()&&room?.players?.[0]?.id===ownId&&room.players[0].top==='fox';",newClient="const foxCutEligible=()=>!!((castEligible()||!window.SPIN3D_READY&&room?.arena==='colosseum'&&!room.practice&&!room.shortMode&&!room.shortScore&&!room.duelExchange&&!room.launchObserve&&room.chaos===false&&room.players?.length===1&&room.bots===1&&$('graphicsQuality')?.value==='low'&&$('cameraMode')?.value==='arena')&&room?.players?.[0]?.id===ownId&&room.players[0].top==='fox');";
const before=path=>execFileSync('git',['show',base+':'+path],{encoding:'utf8',maxBuffer:4*1024*1024});
const phy=fs.readFileSync('physics3d.js','utf8'),client=fs.readFileSync('public/client.js','utf8'),html=fs.readFileSync('public/index.html','utf8');
assert.equal(phy,before('physics3d.js').replace(oldServer,newServer),'only server eligibility changed');
assert.equal(client,before('public/client.js').replace(oldClient,newClient),'only client eligibility changed');
assert.equal(html,before('public/index.html').replace('/client.js?v=11.0-rc1.183','/client.js?v=11.0-rc1.183-1v1'),'only cache revision changed');
assert.equal(fs.readFileSync('server.js','utf8'),before('server.js'),'server protocol unchanged');
assert(/<input id="foxCutTrial" type="checkbox">/.test(html),'default unchecked');
const build={ratchet:'wide7',bit:'taper',core:'alloy'},launch={power:85,angle:0,lane:0};
const members=['fox','raptor','golem','behemoth'].map((top,i)=>({id:i?'bot'+(i-1):'P1',top,name:top,bot:!!i,build:{...build},launch:{...launch}}));
const scope={code:'FIXED',round:1,host:'P1',arena:'colosseum',status:'playing',age:3,chaos:false,players:[members[0]],bots:1,shortMode:false};
const variants=[['1v1',{},true],['four',{bots:3},true],['two-ai',{bots:2},false],['zero-ai',{bots:0},false],['chaos',{chaos:true},false],['practice',{practice:{}},false],['short',{shortMode:true},false],['short-score',{shortScore:{}},false],['duel-exchange',{duelExchange:true},false],['launch-observe',{launchObserve:true},false],['other-arena',{arena:'vortex'},false],['multiplayer',{players:[members[0],{...members[1],bot:false}]},false],['wrong-owner',{players:[{...members[0],id:'P2'}]},false],['wrong-top',{players:[{...members[0],top:'phoenix'}]},false]];
const src=phy.slice(phy.indexOf(' function foxCutEligible('),phy.indexOf(' function foxCutPlan('));
const serverScope={};vm.createContext(serverScope);vm.runInContext(src+'\nthis.eligible=foxCutEligible;',serverScope);
const q=client.slice(client.indexOf('const quadEligible='),client.indexOf('const quadTrial=')),c=client.slice(client.indexOf('const castEligible='),client.indexOf('const castTrial=')),f=client.slice(client.indexOf('const foxCutEligible='),client.indexOf("$('graphicsQuality')?.addEventListener('change',syncFoxCut)"));
const input=client.slice(client.indexOf('function sendAction('),client.indexOf('function updateChargeUI('));
const controls={graphicsQuality:{value:'low'},cameraMode:{value:'arena'},foxCutTrial:{checked:false,disabled:false},foxCutOption:{hidden:true,style:{}}},sent=[];
const sandbox={window:{SPIN3D_READY:false},room:{...scope},ownId:'P1',latest:{fighters:[{id:'P1',alive:true,actionBlocked:false,cool:0,chargeCd:2.7}]},targetId:null,$:id=>controls[id],pullTrial:()=>false,fortressQuadTrial:()=>false,manualVortex:()=>false,send:m=>sent.push(m),notify:()=>{}};
vm.createContext(sandbox);vm.runInContext(q+c+f+input+'\nthis.eligible=foxCutEligible;this.trial=foxCutTrial;this.sync=syncFoxCut;this.action=sendAction;this.cast=castEligible;',sandbox);
const scopeRows=[];
for(const [name,override,expected] of variants){
 const room={...scope,...override},actor=name==='wrong-top'?{...members[0],top:'phoenix'}:members[0];
 assert.equal(serverScope.eligible(room,actor),expected,name+' server');
 sandbox.room=room;controls.foxCutTrial.checked=false;sandbox.sync();assert.equal(controls.foxCutOption.hidden,!expected,name+' UI');
 assert(!sandbox.trial());sent.length=0;sandbox.action('burst',null);assert.equal(sent.length,1);assert(!('foxCut' in sent[0]),name+' OFF wire');
 controls.foxCutTrial.checked=true;sandbox.sync();assert.equal(sandbox.trial(),expected,name+' ON');
 sent.length=0;sandbox.action('burst',6);assert.equal(sent.length,1);assert.equal('foxCut' in sent[0],expected,name+' ON wire');if(expected)assert.equal(sent[0].foxCut.aim,6);
 scopeRows.push({name,server:expected,ui:expected,offPayload:false,onPayload:expected});
}
assert(!serverScope.eligible(scope,{...members[0],bot:true}),'AI excluded');
sandbox.room={...scope};for(const [key,value] of [['graphicsQuality','high'],['cameraMode','top']]){const old=controls[key].value;controls[key].value=value;assert(!sandbox.eligible());controls[key].value=old;}
sandbox.window.SPIN3D_READY=true;assert(!sandbox.eligible());sandbox.window.SPIN3D_READY=false;
assert(!sandbox.cast(),'cast option stays four-only');sandbox.room={...scope,bots:3};assert(sandbox.cast());
function actual(bots,on){
 const events=[],e=makeEngine(TOPS,PARTS,{event:(r,kind,msg,id,amount,extra)=>events.push({kind,id,...extra}),ko:()=>{},finish:()=>{}}),r={...scope,bots};
 r.fighters=e.create(r,members.slice(0,bots+1));
 try{
  const p=r.fighters[0];p.body.setTranslation({x:2,y:.39,z:0},true);p.body.setLinvel({x:0,y:0,z:1.2},true);p.chargeCd=2.7;
  const read=f=>{const v=f.body.linvel();return [v.x,v.y,v.z];};
  const pre=r.fighters.map(read);assert(e.skill(r,p,false,false,on?{aim:null}:null));
  const after=r.fighters.map(read),receipt=events.find(e=>e.foxCut)?.foxCut??null;
  assert.equal(p.chargeCd,2.7);assert.equal(p.cool,11);assert(Math.abs(p.spinEnergy-97.2)<1e-5);
  assert.deepEqual(pre.slice(1),after.slice(1));assert.equal(!!receipt,on);
  if(!on){assert.deepEqual(pre,after);assert.equal(p.phaseUntil,4.25);assert.equal(p.boostUntil,5);}
  else{assert(Math.hypot(after[0][0]-pre[0][0],after[0][2]-pre[0][2])>2);assert.equal(p.phaseUntil,0);assert.equal(p.boostUntil,0);}
  return {bots,on,before:pre[0],after:after[0],receipt:!!receipt,spaceCd:p.chargeCd,cool:p.cool};
 }finally{e.free(r);}
}
(async()=>{await init();const a=actual(1,false),b=actual(1,true),c=actual(3,false),d=actual(3,true);
 assert.deepEqual(a.before,c.before);assert.deepEqual(a.after,c.after);assert.deepEqual(b.before,d.before);assert.deepEqual(b.after,d.after);
 console.log('RC1183_SCOPE_PASS '+JSON.stringify({scopeRows,actual:[a,b,c,d],sourceExact:true,defaultOff:true,otherTrialsUnchanged:true,noBrowser:true}));
})().catch(e=>{console.error(e);process.exitCode=1;});
