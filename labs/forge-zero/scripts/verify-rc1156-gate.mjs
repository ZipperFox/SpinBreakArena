import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import vm from 'node:vm';
const require=createRequire(import.meta.url),GATE=require('../../../short-forge-gate.cjs'),PHYSICS=require('../../../physics3d.js'),SHORT=require('../../../short-score.cjs'),{TOPS,PARTS,validBuild,validLaunch,ko,finish,publicRoom}=require('../../../server.js');
const out='captures-nextgen/rc1162',url='http://127.0.0.1:31996',sleep=ms=>new Promise(r=>setTimeout(r,ms));
await fs.mkdir(out,{recursive:true});
// Execute the production pure formatter, with real score module receipts
// for the goal case. Fixtures are isolated from the real browser room.
const source=await fs.readFile('public/client.js','utf8'),begin=source.indexOf('function shortResultReason('),end=source.indexOf('function showResults(results){',begin);assert(begin>=0&&end>begin);
const reason=vm.runInNewContext('('+source.slice(begin,end).trim()+')');
const make=(points,why,ko=null,awards=[],round=1,gateWinner=null)=>{
 const winner=gateWinner||(points.P1===points.bot0?null:points.P1>points.bot0?'P1':'bot0'),draw=winner===null;
 return {status:'results',shortMode:true,arena:'colosseum',practice:null,chaos:false,players:[{id:'P1'}],bots:1,round,shortScore:{seconds:20,goal:2,points,awards,outcome:{winnerId:winner,draw,reason:why}},results:['P1','bot0'].map(id=>({id,points:points[id],rank:draw||id===winner?1:2,reason:ko?.id===id?ko.reason:draw?'平手':id===winner?'搶分勝利':'搶分落敗'}))};
};
const st=SHORT.create(['P1','bot0']);
for(let i=1;i<=2;i++){const at=i*3;SHORT.observe(st,{kind:'charge',id:'bot0',at,seq:'c'+i,dx:1,dz:0});const a=SHORT.observe(st,{kind:'hit',id:'bot0',otherId:'P1',at:at+.2,seq:'h'+i,force:200,dx:1,dz:0,chargedIds:['bot0'],contact:{approach:2,before:[2,0]}});assert(a);}
SHORT.finish(st,'stopped');const goal=make({...st.points},'goal',null,st.awards),neutral='本局結束，依結果結算';
const north={...make({P1:0,bot0:1},'gate',{id:'P1',reason:'擊出場外'},[],1,'bot0'),shortGate:{id:'P1',round:1,side:'north',x:4,y:-260,at:7,seq:'g1'}};
const cases=[
 ['goal',goal,'對手靠衝鋒撞擊拿到第 2 分'],
 ['ownGoal',make({P1:2,bot0:0},'goal',null,st.awards.map(a=>({...a,id:'P1',otherId:'bot0'}))),'你靠衝鋒撞擊拿到第 2 分'],
 ['stopped',make({P1:0,bot0:1},'stopped',{id:'P1',reason:'倒地停轉'}),'己方倒地停轉，依得分結算'],
 ['spin',make({P1:1,bot0:0},'stopped',{id:'bot0',reason:'停止轉動'}),'對手停止轉動，依得分結算'],
 ['exitUnknown',make({P1:0,bot0:0},'stopped',{id:'P1',reason:'擊出場外'}),'己方出界，依得分結算'],
 ['north',north,'己方從北門出界'],
 ['gateUnknown',{...north,shortGate:null},'己方出界'],
 ['time',make({P1:0,bot0:0},'time'),'時間到，依得分結算'],
 ['missingAward',{...goal,shortScore:{...goal.shortScore,awards:[]}},neutral],
 ['lastWrong',{...goal,shortScore:{...goal.shortScore,awards:[...st.awards,{...st.awards[0],id:'P1',otherId:'bot0',at:7,chargeAt:6.8,hitSeq:'extra',chargeSeq:'extra-c'}]}},neutral],
 ['wrongScore',{...goal,results:goal.results.map(p=>p.id==='bot0'?{...p,points:1}:p)},neutral],
 ['oldGate',{...north,round:2},neutral],
 ['conflictingKo',{...north,results:north.results.map(p=>({...p,reason:'擊出場外'}))},neutral],
 ['newRoundMissing',make({P1:0,bot0:0},'stopped',null,[],2),neutral],
 ['noResult',{...goal,status:'playing',round:2},neutral],
 ['outsideScope',{...goal,bots:2},neutral]
];
for(const [name,packet,expected] of cases){assert.equal(reason(packet,'P1'),expected,name);console.log('RC1158_CASE '+JSON.stringify({name,expected}));}

// Minimal fixed regressions through the actual server ko/finish path.
// Historical RC1.159 round 2 had P1 stopped at 4%, bot at 79%, both 0.
function fixture(on=true,points={P1:0,bot0:0}){
 const p={id:'P1',name:'玩家',top:'phoenix',alive:true,spin:4},b={id:'bot0',name:'對手',top:'phoenix',alive:true,spin:79};
 const r={code:'FIXED',host:'P1',status:'playing',arena:'colosseum',chaos:false,shortMode:true,shortOpponent:'pursuit',survivalTrial:on,players:[{id:'P1',name:'玩家',top:'phoenix',build:{},launch:{}}],bots:1,round:1,age:8,events:[],fighters:[p,b],shortScore:SHORT.create(['P1','bot0'])};
 Object.assign(r.shortScore.points,points);return {r,p,b};
}
const checks=[];
for(const [name,on,points,stops,age,gate,expected] of [
 ['offHistorical',false,{P1:0,bot0:0},['P1'],8,null,{winnerId:null,draw:true,reason:'stopped'}],
 ['onHistorical',true,{P1:0,bot0:0},['P1'],8,null,{winnerId:'bot0',draw:false,reason:'survival'}],
 ['opponentStop',true,{P1:0,bot0:1},['bot0'],8,null,{winnerId:'P1',draw:false,reason:'survival'}],
 ['doubleStop',true,{P1:1,bot0:0},['P1','bot0'],8,null,{winnerId:null,draw:true,reason:'double-stop'}],
 ['doubleStopReverse',true,{P1:0,bot0:1},['bot0','P1'],8,null,{winnerId:null,draw:true,reason:'double-stop'}],
 ['timeZero',true,{P1:0,bot0:0},[],20,null,{winnerId:null,draw:true,reason:'time'}],
 ['timeLead',true,{P1:1,bot0:0},[],20,null,{winnerId:'P1',draw:false,reason:'time'}],
 ['goal',true,{P1:2,bot0:0},[],5,null,{winnerId:'P1',draw:false,reason:'goal'}],
 ['goalPriority',true,{P1:2,bot0:0},['P1'],5,null,{winnerId:'P1',draw:false,reason:'goal'}],
 ['gatePriority',true,{P1:0,bot0:0},['P1'],5,'P1',{winnerId:'P1',draw:false,reason:'gate'}],
 ['unknownExit',true,{P1:0,bot0:0},['exit'],5,null,{winnerId:null,draw:true,reason:'stopped'}],
 ['wobbleNoKo',true,{P1:0,bot0:0},[],20,null,{winnerId:null,draw:true,reason:'time'}]
]){
 const {r,p,b}=fixture(on,points);r.age=age;r.shortScore.gateWinner=gate;
 if(name==='wobbleNoKo'){p.fallen=true;p.posture='tumbling';p.spin=.1;}
 for(const id of stops){const actor=id==='bot0'?b:p;ko(r,actor,id==='exit'?'擊出場外':id==='bot0'?'倒地停轉':'停止轉動');if(on&&id!=='exit')assert.equal(r.status,'playing',name+' deferred');}
 if(r.status==='playing')finish(r);
 assert.deepEqual(r.shortScore.outcome,expected,name);assert.deepEqual(r.shortScore.points,points);
 const packet=publicRoom(r),why=reason(packet,'P1');if(expected.reason==='survival')assert.equal(why,expected.winnerId==='P1'?'對手倒地停轉，己方仍在場':'己方停止轉動，對手仍在場');if(expected.reason==='double-stop')assert.equal(why,'雙方停轉，本局平手');
 checks.push({name,outcome:r.shortScore.outcome,results:r.results,why});console.log('RC1162_FIXED '+JSON.stringify(checks.at(-1)));
}
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31996',HOST:'127.0.0.1'},stdio:'inherit'});
let browser,ctx;const report={rule:'Existing result fixtures, production stop callbacks and one ordinary opt-in round. No reroll or gameplay acceptance claim.',rounds:[]};
try{
 let healthy=false;for(let i=0;i<120;i++){try{healthy=(await(await fetch(url+'/health')).json()).version==='11.0-rc1.138';if(healthy)break;}catch{}await sleep(100);}assert(healthy);
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 ctx=await browser.newContext({viewport:{width:1348,height:936},recordVideo:{dir:out,size:{width:1348,height:936}}});
 const p=await ctx.newPage(),wire=[],errors=[];p.on('pageerror',e=>errors.push(e.message));
 p.on('websocket',ws=>ws.on('framereceived',f=>{try{wire.push(JSON.parse(String(f.payload)));}catch{}}));
 const wait=(f,a,t=30000)=>p.waitForFunction(f,a,{timeout:t,polling:50}),tap=id=>p.locator(id).click({timeout:20000}),read=()=>p.evaluate(()=>window.SPINBREAK_3D_BRIDGE.getMeta());
 await p.goto(url);await wait(()=>window.SPINBREAK_BOOT?.state.catalog==='ready'&&!document.getElementById('btnCreate').disabled);
 await wait(()=>window.SPIN3D_READY===true&&window.SPINBREAK_CADENCE_CONTROL?.config?.quality!==undefined,null,90000);
 await tap('#overlayPlay');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.code);
 await p.selectOption('#botCount','1');await p.selectOption('#chaosSelect','off');await p.selectOption('#arenaSelect','colosseum');await p.selectOption('#cameraMode','arena');
 await p.locator('.settings-fold summary').click();await p.locator('#graphicsQuality').selectOption({label:'流暢'});await p.locator('#combatText').uncheck();await p.locator('.settings-fold summary').click();
 await p.locator('.workshop-fold summary').click();await p.selectOption('#bladeSelect','phoenix');await p.selectOption('#ratchetSelect','wide7');await p.selectOption('#bitSelect','taper');await p.selectOption('#coreSelect','alloy');await p.locator('.workshop-fold summary').click();
 await p.locator('#duelExchange').setChecked(false);await p.locator('#launchObserve').setChecked(false);await p.locator('#shortScoreMode').check();await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.shortMode);
 assert.equal(await p.locator('#shortOpponent').inputValue(),'pursuit');assert(!await p.locator('#centerTrial').isVisible());
 assert(!await p.locator('#forgeGateTrial').isChecked());
 assert(!await p.locator('#survivalTrial').isChecked());await p.locator('#survivalTrial').check();await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.survivalTrial);
 const initial=await read(),code=initial.room.code,own=initial.ownId;
 await tap('#dynamicOverlayBtn');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='playing');const round=(await read()).room.round;await wait(r=>window.SPINBREAK_3D_BRIDGE.getMeta().latest?.round===r,round);
 const first=wire.find(e=>e.t==='tick'&&e.round===round);assert(first&&first.shortScore.seconds===20&&first.shortScore.awards.length===0&&!first.forgeGate);const actor=first.fighters.find(f=>f.id===own);assert(Math.abs(actor.x-16)<1&&Math.abs(actor.y-54)<1);
 await p.screenshot({path:out+'/start.png'});
 // Ordinary passive opening: no timed input, position injection or reroll.
 await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='results',null,30000);
 await wait(()=>!document.getElementById('centerOverlay').classList.contains('hidden')&&document.getElementById('centerOverlay').classList.contains('short-rematch')&&document.getElementById('shortSwapBtn'),null,12000);
 const end=await read(),packet=end.room,frames=wire.filter(e=>e.t==='tick'&&e.round===round),events=wire.filter(e=>e.t==='event'&&e.round===round),last=frames.at(-1),kos=events.filter(e=>e.kind==='ko'),o=packet.shortScore.outcome;
 const expected=SHORT.finish({...packet.shortScore,outcome:null,gateWinner:o.reason==='gate'?o.winnerId:null},last.time>=20-1e-7?'time':'stopped',last.fighters.map(f=>({...f,koReason:f.reason})));assert.deepEqual(o,expected);
 assert.equal(packet.code,code);assert.equal(packet.survivalTrial,true);assert.equal(last.shortScore.seconds,20);
 if(o.reason==='survival'){assert(kos.some(e=>e.id!==o.winnerId&&['停止轉動','倒地停轉'].includes(e.reason)));assert(last.fighters.find(f=>f.id===o.winnerId).alive);}
 const view=await p.evaluate(()=>{const o=document.getElementById('centerOverlay'),a=document.getElementById('dynamicOverlayBtn'),b=document.getElementById('shortSwapBtn'),rect=e=>{const r=e.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom};};return {text:o.querySelector('.overlay-sub p')?.textContent,textOff:!document.getElementById('combatText').checked,a:rect(a),b:rect(b),stage:rect(document.getElementById('stage')),overlay:rect(o),viewport:[innerWidth,innerHeight],enabled:!a.disabled&&!b.disabled};});
 assert.equal(view.text,reason(packet,own));assert(view.enabled&&view.textOff);for(const z of [view.a,view.b])assert(z.left>=-1&&z.top>=-1&&z.right<=view.viewport[0]+1&&z.bottom<=view.viewport[1]+1);
 report.fixed=checks;report.rounds.push({code,round,packet,frames,events,view});report.errors=errors;console.log('RC1162_NATURAL '+JSON.stringify({code,round,outcome:o,points:packet.shortScore.points,results:packet.results,kos,finish:last.time,view}));await p.screenshot({path:out+'/result.png'});
 assert.deepEqual(errors.filter(e=>!/WebGL|Error creating WebGL context/i.test(e)),[]);console.log('RC1162_PASS fixed settlement regressions and one ordinary round; natural single stop observed='+String(o.reason==='survival'));
}finally{await fs.writeFile(out+'/results.json',JSON.stringify(report,null,2));await ctx?.close();await browser?.close();server.kill();}
