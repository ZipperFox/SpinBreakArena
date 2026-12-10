import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import vm from 'node:vm';
const require=createRequire(import.meta.url),GATE=require('../../../short-forge-gate.cjs'),PHYSICS=require('../../../physics3d.js'),SHORT=require('../../../short-score.cjs'),{TOPS,PARTS,validBuild,validLaunch}=require('../../../server.js');
const out='captures-nextgen/rc1158',url='http://127.0.0.1:31996',sleep=ms=>new Promise(r=>setTimeout(r,ms));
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

const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31996',HOST:'127.0.0.1'},stdio:'inherit'});
let browser,ctx;const report={rule:'Existing result packet fixtures + two real same-room 2D results, swap and layout. No new physics or scoring test.',rounds:[]};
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
 const initial=await read(),code=initial.room.code,own=initial.ownId;const originalTop=initial.room.players.find(p=>p.id===own).top;
 await tap('#dynamicOverlayBtn');await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='playing');
 for(let i=0;i<2;i++){
  const live=await read(),round=live.room.round;assert.equal(live.room.code,code);
  await wait(r=>window.SPINBREAK_3D_BRIDGE.getMeta().latest?.round===r,round);
  const first=wire.find(e=>e.t==='tick'&&e.round===round);assert(first&&first.shortScore.awards.length===0&&Object.values(first.shortScore.points).every(v=>v===0));
  assert.equal(live.room.players.find(p=>p.id===own).top,i===0?originalTop:'behemoth');
  await p.keyboard.down('ArrowRight');await sleep(550);await p.keyboard.up('ArrowRight');
  await wait(()=>window.SPINBREAK_3D_BRIDGE.getMeta().room?.status==='results',null,30000);
  await wait(()=>!document.getElementById('centerOverlay').classList.contains('hidden')&&document.getElementById('centerOverlay').classList.contains('short-rematch')&&document.getElementById('shortSwapBtn'),null,12000);
  const end=await read(),packet=end.room,expected=reason(packet,own),view=await p.evaluate(()=>{const o=document.getElementById('centerOverlay'),sub=o.querySelector('.overlay-sub'),a=document.getElementById('dynamicOverlayBtn'),b=document.getElementById('shortSwapBtn'),stage=document.getElementById('stage'),rect=e=>{const r=e.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height};};return {text:sub.firstElementChild?.textContent,tag:sub.firstElementChild?.tagName,paragraphs:sub.querySelectorAll('p').length,textOff:!document.getElementById('combatText').checked,a:rect(a),b:rect(b),o:rect(o),stage:rect(stage),viewport:[innerWidth,innerHeight],buttons:[a.disabled,b.disabled],visible:getComputedStyle(sub.firstElementChild).display!=='none'};});
  assert.equal(view.text,expected);assert.equal(view.tag,'P');assert.equal(view.paragraphs,1);assert(view.textOff&&view.visible&&view.buttons.every(x=>!x));
  const disjoint=(a,b)=>a.right<=b.left+1||b.right<=a.left+1||a.bottom<=b.top+1||b.bottom<=a.top+1;
  assert(disjoint(view.a,view.b)&&disjoint(view.o,view.stage));for(const z of [view.a,view.b])assert(z.width>=100&&z.height>=44&&z.left>=-1&&z.top>=-1&&z.right<=view.viewport[0]+1&&z.bottom<=view.viewport[1]+1);
  const events=wire.filter(e=>e.t==='event'&&e.round===round),result=wire.find(e=>e.t==='result'&&e.round===round);assert(result&&JSON.stringify(result.shortScore)===JSON.stringify(packet.shortScore));
  report.rounds.push({round,code,expected,view,packet,events});await p.screenshot({path:out+'/result-'+round+'.png'});
  console.log('RC1158_RESULT '+JSON.stringify({round,code,expected,outcome:packet.shortScore.outcome,points:packet.shortScore.points,view}));
  if(i===0){await tap('#shortSwapBtn');await wait(r=>{const m=window.SPINBREAK_3D_BRIDGE.getMeta();return m.room?.round===r+1&&m.room.status==='playing';},round);assert.equal((await read()).room.code,code);await wait(()=>document.getElementById('centerOverlay').classList.contains('hidden'));assert.equal((await read()).room.shortScore.awards.length,0);}
 }
 assert.equal(report.rounds.length,2);assert.deepEqual(errors.filter(e=>!/WebGL|Error creating WebGL context/i.test(e)),[]);console.log('RC1158_PASS existing result packets, current round isolation and two normal results; not gameplay acceptance');
}finally{await fs.writeFile(out+'/results.json',JSON.stringify(report,null,2));await ctx?.close();await browser?.close();server.kill();}
