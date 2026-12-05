'use strict';
// Compare the exact historical engines and layouts with the same legal launch.
// No seed, physics time, AI tuning or body placement changes.
const {execFileSync}=require('node:child_process'),Module=require('node:module'),path=require('node:path'),assert=require('node:assert/strict');
const {TOPS,PARTS}=require('../server'),P=require('../practice-launch.cjs');
const refs={old:'354a3a28335e055026dd823cae0af9a737b865c7',broken:'066e159b728fa0475bd03ac60ca73f02b3685057'};
const source=(ref,file)=>execFileSync('git',['show',ref+':'+file],{encoding:'utf8'});
function compile(ref,shift=0,offset=0){
 const filename=path.resolve('physics3d.js'),m=new Module(filename,module);m.filename=filename;m.paths=Module._nodeModulePaths(path.dirname(filename));
 const layoutFile=path.resolve('public/colosseum-layout.js'),layout=new Module(layoutFile,module);layout.filename=layoutFile;layout.paths=Module._nodeModulePaths(path.dirname(layoutFile));layout._compile(source(ref,'public/colosseum-layout.js'),layoutFile);
 if((shift||offset)&&layout.exports.mouthPosts)layout.exports.mouthPosts=layout.exports.mouthPosts.map(p=>({...p,z:p.z+Math.sign(p.z)*(offset+shift*Math.max(0,(5.47-Math.abs(p.x))/1.26))}));
 const req=m.require.bind(m);m.require=id=>id==='./public/colosseum-layout.js'?layout.exports:req(id);
 let src=source(ref,'physics3d.js');
 src=src.replace('spinStop(r,p);if(p.railPrep','spinStop(r,p);if(p.id==="you")callbacks.probe(r,p);if(p.railPrep');
 if(src.includes('const mouth=phy.mouthColliders'))src=src.replace('const mouth=phy.mouthColliders.get(c.collider1())||phy.mouthColliders.get(c.collider2());','const mouth=phy.mouthColliders.get(c.collider1())||phy.mouthColliders.get(c.collider2());if(mouth&&who.id==="you")callbacks.mouth(r,mouth,impulse);');
 m._compile(src,filename);return m.exports;
}
async function trial(label,ref,shift,roster,offset=0){
 const mod=compile(ref,shift,offset);await mod.init();const events=[],probe=[],contacts=[];
 const r={arena:'colosseum',status:'playing',chaos:false,age:0};
 const engine=mod.makeEngine(TOPS,PARTS,{event:(r,kind,msg,id,amount,extra)=>events.push({kind,id,at:r.age,...extra}),ko:(r,p,reason)=>{p.alive=false;p.koReason=reason;p.body.setEnabled(false)},finish:r=>{r.status='results'},mouth:(r,m,f)=>contacts.push({t:r.age,post:m,force:f}),probe:(r,p)=>{if(r.age<2.7||r.age>3.3)return;const q=p.body.rotation();probe.push({t:r.age,x:p.x,y:p.y,axisY:1-2*(q.x*q.x+q.z*q.z),height:p.body.translation().y,posture:p.posture,grounded:p.bodyGrounded,fall:p.groundedFall,rail:p.railTimer,spin:p.spin,cd:p.chargeCd,stun:p.stunUntil,invalid:!!p.railPrep?.invalid});}});
 const members=[{id:'you',name:'Phoenix',top:'phoenix',build:{...P.BUILD},launch:{power:100,angle:-30,lane:1},bot:false},...roster.map(o=>({...o,build:{...P.BUILD},bot:false}))];
 try{r.fighters=engine.create(r,members);const p=r.fighters[0];let armed=false;
 for(let i=0;i<105&&r.status==='playing'&&p.alive;i++){engine.tick(r,1/30);if(!armed&&r.age>=2.93&&p.railTimer>0){p.railPrep={aim:5,invalid:false};armed=true;}}
 const release=events.find(e=>e.kind==='rail_exit'&&e.id==='you');const bad=probe.filter(v=>v.posture==='tumbling'||v.posture==='fallen');
 return {label,shift,offset,release,armed,invalid:p.railPrep?.invalid||false,maxHeight:Math.max(...probe.map(v=>v.height)),releasePose:probe.filter(v=>v.t<=3.13334).at(-1),minAxis:Math.min(...probe.map(v=>v.axisY)),bad,contacts,around:probe.filter(v=>v.t>=2.93&&v.t<=3.1667).filter((_,i)=>i%3===0)};
 }finally{engine.free(r)}
}
(async()=>{for(const [rosterName,roster] of [['fixed',P.RIVALS],['alternate-fixed',P.SIDE_RIVALS]]){const rows=[];for(const [label,ref] of [['RC1.43',refs.old],['RC1.44-broken',refs.broken],['RC1.44-fixed','HEAD']]){const r=await trial(label,ref,0,roster);rows.push(r);console.log('RC144_DIAG '+JSON.stringify({rosterName,...r}));}const [old,broken,fixed]=rows;assert(old.armed&&old.release&&!old.invalid);assert(broken.armed&&broken.release&&broken.invalid&&broken.contacts.length>0);assert(fixed.armed&&fixed.release&&!fixed.invalid&&fixed.bad.length===0);assert(fixed.maxHeight<=old.maxHeight+.05);assert(Math.hypot(fixed.release.x-old.release.x,fixed.release.y-old.release.y)<.05);assert(Math.hypot(fixed.release.vx-old.release.vx,fixed.release.vy-old.release.vy)<.05);}console.log('RC144_CLEARANCE_PASS original-invalid-reproduced=true legal-return-restored=true no-rule-relaxation=true');})().catch(e=>{console.error(e);process.exitCode=1});
