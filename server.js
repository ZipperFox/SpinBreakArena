/** SPIN//BREAK ARENA — zero-dependency authoritative Node.js multiplayer server. */
'use strict';
const http = require('node:http');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const PHYSICS = require('./physics3d');
const SHORT=require('./short-score.cjs');
const CENTER=require('./short-center-control.cjs');
const GATE=require('./short-forge-gate.cjs');
const LINE=require('./short-line-control.cjs');
const MANUAL_CHARGE=require('./short-manual-charge.cjs');
const PRACTICE=require('./practice-launch.cjs');
const {opportunity:practiceGeometry}=require('./public/combat-readability.js');
let practicePlan=null;try{const plan=JSON.parse(fs.readFileSync(path.join(__dirname,'practice-route.json'),'utf8'));if(plan.version===3&&PRACTICE.SIDE_CANDIDATES.some(x=>JSON.stringify(x)===JSON.stringify(plan.side))&&plan.pass?.readyMs>=1000&&plan.repeat?.complete&&plan.action?.complete&&plan.window?.durationMs>=450&&plan.pass?.firstKO===null&&!plan.pass?.complete&&plan.samples?.length===5&&plan.samples.every(x=>x.contact===true)&&Array.isArray(plan.rivals)&&[1,3].includes(plan.rivals.length)&&Number.isFinite(plan.startOffset)&&plan.rivals.some(q=>q.id===plan.goalTarget))practicePlan=plan;}catch{}
const practiceCatalog=()=>practicePlan?{central:PRACTICE.CENTRAL,side:practicePlan.side,seconds:PRACTICE.SECONDS,build:PRACTICE.BUILD,top:'phoenix',railEntry:practicePlan.pass.entry?.at,railExit:practicePlan.pass.exit?.at,goalTarget:practicePlan.goalTarget,rivalCount:practicePlan.rivals.length}:null;

const PORT = +(process.env.PORT || 3000);
const HOST = process.env.HOST || '0.0.0.0';
const TPS = 30, DT = 1 / TPS, MAX_PLAYERS = 4, ROOM_IDLE_MS = 45 * 60 * 1000;
const ROOT = path.join(__dirname, 'public');
const TOPS = [
  {id:'phoenix',name:'緋焰鳳凰',type:'攻擊',a:7,d:3,s:6,e:4,skill:'赤焰爆裂',power:'blast',cd:10,color:'#ff613f',accent:'#ffd36b'},
  {id:'raptor',name:'雷霆迅鷹',type:'攻擊',a:7,d:3,s:7,e:3,skill:'超電磁衝鋒',power:'dash',cd:11,color:'#f8c942',accent:'#a1f8ff'},
  {id:'mantis',name:'血月螳螂',type:'攻擊',a:8,d:3,s:5,e:4,skill:'緋紅刃舞',power:'blade',cd:11,color:'#fb436f',accent:'#ffbcce'},
  {id:'behemoth',name:'鋼鐵巨獸',type:'防禦',a:4,d:7,s:3,e:6,skill:'絕對要塞',power:'fortress',cd:10,color:'#7bb9d9',accent:'#e1f6ff'},
  {id:'glacier',name:'永凍冰壁',type:'防禦',a:3,d:8,s:3,e:6,skill:'零度封鎖',power:'ice',cd:11,color:'#7be3ff',accent:'#ffffff'},
  {id:'golem',name:'黑曜巨神',type:'防禦',a:4,d:8,s:2,e:6,skill:'大地震盪',power:'quake',cd:10,color:'#b39bff',accent:'#f7dbad'},
  {id:'lynx',name:'疾風山貓',type:'速度',a:5,d:3,s:8,e:4,skill:'暴風加速',power:'speed',cd:9,color:'#50edd1',accent:'#eaff9b'},
  {id:'fox',name:'幻影九尾',type:'速度',a:4,d:4,s:8,e:4,skill:'殘像閃避',power:'phase',cd:11,color:'#dc88ff',accent:'#fbd2ff'},
  {id:'cobra',name:'蒼嵐眼鏡蛇',type:'速度',a:5,d:4,s:7,e:4,skill:'螺旋風暴',power:'storm',cd:10,color:'#63ec9b',accent:'#d6ffd5'},
  {id:'leviathan',name:'深淵海龍',type:'平衡',a:5,d:5,s:5,e:5,skill:'深海重力',power:'vortex',cd:11,color:'#618df9',accent:'#a0e9ff'},
  {id:'solar',name:'日輪聖龍',type:'平衡',a:6,d:4,s:5,e:5,skill:'日輪穩心',power:'heal',cd:12,color:'#ffb555',accent:'#fff0af'},
  {id:'unicorn',name:'星辰獨角獸',type:'平衡',a:4,d:5,s:6,e:5,skill:'星環衝擊',power:'nova',cd:11,color:'#d3b3ff',accent:'#fcffff'},
];
// Each blade has a distinct physical footprint. Shared with the 3D garage and the server's collider builder.
const BLADE_FORMS={
 phoenix:{lobes:3,reach:.43,tip:.16,shape:'talon'},raptor:{lobes:4,reach:.42,tip:.13,shape:'swept'},
 mantis:{lobes:2,reach:.47,tip:.20,shape:'axe'},behemoth:{lobes:8,reach:.35,tip:.11,shape:'shield'},
 glacier:{lobes:10,reach:.33,tip:.095,shape:'shield'},golem:{lobes:5,reach:.42,tip:.18,shape:'hammer'},
 lynx:{lobes:3,reach:.40,tip:.12,shape:'swept'},fox:{lobes:9,reach:.34,tip:.10,shape:'shield'},
 cobra:{lobes:4,reach:.45,tip:.14,shape:'talon'},leviathan:{lobes:6,reach:.385,tip:.14,shape:'wave'},
 solar:{lobes:5,reach:.40,tip:.15,shape:'wave'},unicorn:{lobes:3,reach:.43,tip:.15,shape:'hammer'}
};
for(const top of TOPS)top.blade=BLADE_FORMS[top.id];
const TOP_BY_ID = Object.fromEntries(TOPS.map(x => [x.id, x]));
// Original fantasy parts: inspired by the real three-layer customization principle, not licensed toy parts.
const PARTS = {
 cores:[{id:'alloy',code:'AL',name:'合金標準',mass:.20,radius:.176,y:.178,stability:1,drain:1,drive:1,armor:1,desc:'標準鎖定核心'},{id:'tungsten',code:'TG',name:'高密度配重',mass:.34,radius:.164,y:.155,stability:1.17,drain:.91,drive:.90,armor:1.17,desc:'較重，穩定與持久'},{id:'carbon',code:'CF',name:'碳纖輕量',mass:.105,radius:.185,y:.195,stability:.90,drain:1.07,drive:1.12,armor:.89,desc:'輕量加速，抗撞較低'}],
 ratchets: [
  {id:'low3',name:'三翼低重心',code:'3-L',mass:-.07,stability:.10,recoil:.06,drag:0,gear:3,desc:'輕快，低重心，容易控制'},
  {id:'heavy5',name:'五爪鋼輪',code:'5-H',mass:.18,stability:.02,recoil:.04,drag:.025,gear:5,desc:'重量衝擊，機動較低'},
  {id:'wide7',name:'七星平衡輪',code:'7-B',mass:.03,stability:.14,recoil:0,drag:.035,gear:7,desc:'抗晃動，偏向穩定'},
  {id:'tall4',name:'四刃高塔輪',code:'4-T',mass:-.02,stability:-.08,recoil:.19,drag:0,gear:4,desc:'高攻擊角度，但易晃動'},
  {id:'dense9',name:'九齒密度輪',code:'9-D',mass:.11,stability:.07,recoil:-.02,drag:.045,gear:9,desc:'持久穩重，速度稍慢'},
  {id:'swift2',name:'雙刃疾速輪',code:'2-S',mass:-.13,stability:-.04,recoil:.14,drag:0,gear:2,desc:'高速反彈，抗撞較弱'}
 ],
 bits: [
  {id:'flat',name:'平面衝擊軸',code:'FL',drive:1.24,control:.88,spinDrain:1.13,grip:1.17,rail:1.03,desc:'高速亂衝，碰撞爆發強'},
  {id:'rush',name:'追擊高速軸',code:'RU',drive:1.13,control:1.06,spinDrain:1.14,grip:1.09,rail:1.28,desc:'善於咬合外圈加速軌道'},
  {id:'ball',name:'球形耐久軸',code:'BA',drive:.84,control:.93,spinDrain:.77,grip:.95,rail:.85,desc:'低摩擦，保持轉速'},
  {id:'needle',name:'尖針守心軸',code:'NE',drive:.66,control:1.12,spinDrain:.71,grip:.93,rail:.82,desc:'低速守中，靠穩定獲勝'},
  {id:'taper',name:'錐形平衡軸',code:'TA',drive:1.02,control:1.04,spinDrain:.99,grip:1,rail:1,desc:'攻守均衡，適合起步'},
  {id:'orbit',name:'環流萬向軸',code:'OR',drive:1.08,control:1.12,spinDrain:1.02,grip:1.01,rail:1.06,desc:'方向轉換靈活'},
  {id:'gear',name:'齒輪突進軸',code:'GE',drive:1.10,control:.88,spinDrain:1.18,grip:1.04,rail:1.44,desc:'軌道增速最強，但消耗轉速'},
  {id:'rubber',name:'橡膠制動軸',code:'RB',drive:.90,control:1.25,spinDrain:1.22,grip:1.28,rail:.78,desc:'抓地強，撞擊不易失控'}
 ]
};
const RAT = Object.fromEntries(PARTS.ratchets.map(p=>[p.id,p]));
const BIT = Object.fromEntries(PARTS.bits.map(p=>[p.id,p]));
const CORE=Object.fromEntries(PARTS.cores.map(p=>[p.id,p]));
const DEFAULT_BUILD={ratchet:'wide7',bit:'taper',core:'alloy'};
const hexColor=v=>typeof v==='string'&&/^#[a-f0-9]{6}$/i.test(v)?v.toLowerCase():null;
const validBuild=b=>({ratchet:RAT[b?.ratchet]?b.ratchet:DEFAULT_BUILD.ratchet,bit:BIT[b?.bit]?b.bit:DEFAULT_BUILD.bit,core:CORE[b?.core]?b.core:DEFAULT_BUILD.core,paint:hexColor(b?.paint)});
const validLaunch=o=>({angle:clamp(Number.isFinite(Number(o?.angle))?Number(o.angle):0,-40,40),power:clamp(Number.isFinite(Number(o?.power))?Number(o.power):85,55,100),lane:[-1,0,1].includes(Number(o?.lane))?Number(o.lane):0});
const buildCode=b=>RAT[b.ratchet].code+' / '+BIT[b.bit].code;
const partStats=p=>{const rat=RAT[p.build?.ratchet]||RAT.wide7,bit=BIT[p.build?.bit]||BIT.taper;return {rat,bit,mass:clamp(1+rat.mass,.78,1.23),drive:bit.drive,control:bit.control,spinDrain:bit.spinDrain,grip:bit.grip,rail:bit.rail,stability:rat.stability,recoil:rat.recoil};};
const ARENAS = [
  {id:'colosseum',name:'王者競技場',desc:'弧形防撞護欄／兩處回場加速通道／南北出界口'},
  {id:'vortex',name:'深淵漩渦',desc:'四角鑄鋼緩衝墩／斜向借墩反彈，或從墩間穿過／原回場與出界口'},
  {id:'tempest',name:'雷暴聖域',desc:'雙側加速護欄／旋轉風場／反彈再進攻'},
  {id:'volcano',name:'熔岩裂谷',desc:'高彈力障礙墩／間歇噴發／危險出界口'},
  {id:'eclipse',name:'終焉日蝕',desc:'安全護欄逐漸內縮，後期封閉回場通道'},
];
const ARENA_IDS = new Set(ARENAS.map(a=>a.id));
const CHAOS_DEFAULT=true;
const rooms = new Map();
const RESUME_WINDOW_MS = 90 * 1000;
const MAX_ROOMS = 80;
const MAX_SOCKETS = 180;
const sockets = new Set();
let nextClient = 0;
const clamp = (v,min,max) => Math.max(min, Math.min(max, v));
const rnd = (a,b) => a + Math.random() * (b-a);
const dist = (x,y) => Math.hypot(x,y);
const now = () => Date.now();
function safeName(v) { return String(v || '挑戰者').replace(/[<>\\\r\n\t]/g,'').slice(0,16).trim() || '挑戰者'; }
function code() { let s; do { s = [...crypto.randomBytes(5)].slice(0,5).map(v=>'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[v%32]).join(''); } while(rooms.has(s)); return s; }
const dualShort=r=>r.shortMode===true&&r.shortOpponent==='dual'&&r.bots===2&&SHORT.eligible(r);
const centerShort=r=>dualShort(r)&&r.centerTrial===true;
function publicRoom(r) {return {code:r.code,host:r.host,status:r.status,arena:r.arena,chaos:r.chaos!==false,teamTrial:engine.teamActive(r),...(engine.teamActive(r)&&r.teamOutcome?{teamOutcome:r.teamOutcome}:{}),openingPace:r.openingPace==='read'?'read':'original',duelExchange:r.duelExchange===true,...(!r.practice&&r.arena==='colosseum'&&r.players.length===1&&(r.bots===1||dualShort(r))?{launchObserve:!!r.launchObserve&&!r.duelExchange,shortMode:!!r.shortMode&&SHORT.eligible(r),...(r.shortMode&&SHORT.eligible(r)&&r.chaos===false?{shortOpponent:dualShort(r)?'dual':r.shortOpponent==='sentinel'?'sentinel':'pursuit',...(dualShort(r)?{centerTrial:centerShort(r),coarseCutTrial:MANUAL_CHARGE.enabled(r),holdCutTrial:MANUAL_CHARGE.eligible(r)&&r.holdCutTrial===true}:{forgeGateTrial:GATE.active(r),survivalTrial:SHORT.survivalActive(r),...(r.physics?.forgeGate?.exit?{forgeGateExit:r.physics.forgeGate.exit}:{})})}:{}),shortScore:dualShort(r)?null:SHORT.publicState(r.shortScore),...(r.shortScore&&r.shortGate&&!dualShort(r)?{shortGate:r.shortGate}:{})}:{}),bots:r.bots,players:r.players.map(p=>({id:p.id,name:p.name,top:p.top,build:p.build,launch:p.launch,bot:p.bot,connected:p.connected!==false,ready:p.connected!==false})),results:r.results||null,round:r.round,practice:r.practice?{mode:r.practice.mode,seconds:PRACTICE.SECONDS,progress:r.practice.progress,comparison:r.practice.comparison||{},launch:PRACTICE.playerLaunch(r.practice.mode,practicePlan)}:null};}
function send(ws, obj) { if (!ws || ws.closed) return; if(ws.sock.writableLength>1024*1024)return disconnect(ws); const data = Buffer.from(JSON.stringify(obj)); let head; if (data.length<126) {head=Buffer.from([0x81,data.length]);} else if(data.length<65536){head=Buffer.alloc(4);head[0]=0x81;head[1]=126;head.writeUInt16BE(data.length,2);}else {head=Buffer.alloc(10);head[0]=0x81;head[1]=127;head.writeBigUInt64BE(BigInt(data.length),2);} try{ws.sock.write(Buffer.concat([head,data]));}catch{disconnect(ws);} }
function broadcast(r,obj){for(const p of r.players){if(!p.bot)send(p.ws,obj);}}
function updateLobby(r){if(!engine.teamEligible(r)){r.teamTrial=false;r.teamRoster=null;r.teamOutcome=null;} if(!dualShort(r)){r.centerTrial=false;r.centerControl=null;}if(!GATE.eligible(r))r.forgeGateTrial=false;if(!SHORT.survivalEligible(r))r.survivalTrial=false;if(!MANUAL_CHARGE.eligible(r)){r.coarseCutTrial=false;r.holdCutTrial=false;}r.updated=now();broadcast(r,{t:'room',room:publicRoom(r)}); }
function error(ws,msg){send(ws,{t:'error',msg});}
function exitRoom(ws,temporary=false){
  const r=ws.room;if(!r)return;ws.room=null;
  const idx=r.players.findIndex(p=>p.id===ws.id && p.ws===ws);
  if(idx<0)return;const p=r.players[idx];
  if(temporary){
    p.ws=null;p.connected=false;p.lostAt=now();
    const f=r.fighters.find(x=>x.id===p.id);if(f){f.input={x:0,y:0,guard:false};f.railPrep=null;}
  }else{
    r.players.splice(idx,1);
    if(r.status==='playing'){const f=r.fighters.find(x=>x.id===p.id);if(f&&f.alive)ko(r,f,'離開競技場');}
  }
  if(r.players.length===0){if(engine)engine.free(r);rooms.delete(r.code);return;}
  if(!temporary&&r.host===ws.id)r.host=r.players.find(x=>x.connected)?.id||r.players[0].id;
  updateLobby(r);
}
function disconnect(ws){if(ws.closed)return;ws.closed=true;sockets.delete(ws);exitRoom(ws,true);try{ws.sock.destroy();}catch{}}
function resume(ws,token){
  if(typeof token!=='string'||!/^([a-f0-9]{64})$/.test(token))return send(ws,{t:'resume_failed'});
  for(const r of rooms.values()){
    const p=r.players.find(x=>x.token===token);
    if(!p)continue;
    if(p.lostAt&&now()-p.lostAt>RESUME_WINDOW_MS)return send(ws,{t:'resume_failed'});
    exitRoom(ws);
    if(p.ws&&p.ws!==ws)disconnect(p.ws);
    ws.id=p.id;ws.room=r;p.ws=ws;p.connected=true;p.lostAt=0;
    send(ws,{t:'joined',id:ws.id,room:publicRoom(r),token:p.token,resumed:true});
    if(r.status==='playing'){const snap=snapshot(r);snap.round=r.round;snap.seq=r.frameSeq;snap.serverNow=now();send(ws,snap);}
    if(r.status==='results')send(ws,{t:'result',round:r.round,results:r.results,practice:r.practice?.progress||null});
    updateLobby(r);return;
  }
  send(ws,{t:'resume_failed'});
}
function purgeAbsent(r){
  let changed=false;
  for(const p of [...r.players])if(!p.connected&&p.lostAt&&now()-p.lostAt>RESUME_WINDOW_MS){
    r.players.splice(r.players.indexOf(p),1);changed=true;
    if(r.status==='playing'){const f=r.fighters.find(x=>x.id===p.id);if(f&&f.alive)ko(r,f,'斷線逾時');}
  }
  if(!r.players.length){if(engine)engine.free(r);rooms.delete(r.code);return;}
  if(!r.players.some(x=>x.id===r.host)){r.host=r.players.find(x=>x.connected)?.id||r.players[0].id;changed=true;}
  if(changed)updateLobby(r);
}
function createRoom(ws, msg, joinCode) {
  exitRoom(ws);let r;
  if(joinCode){r=rooms.get(String(joinCode).trim().toUpperCase());if(!r)return error(ws,'找不到房間，請確認房間代碼');if(r.practice)return error(ws,'這是私人發射練習，不開放加入');if(r.status!=='lobby')return error(ws,'對戰進行中，請等待下一場');if(r.players.length>=MAX_PLAYERS)return error(ws,'房間人數已滿');while(r.players.length+1+r.bots>MAX_PLAYERS)r.bots--;r.shortMode=false;r.shortOpponent='pursuit';r.shortScore=null;}
  else {if(rooms.size>=MAX_ROOMS)return error(ws,'伺服器房間已達上限，稍後再試');r={code:code(),host:ws.id,status:'lobby',arena:'colosseum',chaos:CHAOS_DEFAULT,openingPace:'read',duelExchange:false,bots:1,players:[],fighters:[],events:[],results:null,round:0,updated:now(),age:0,hitPairs:new Map()};rooms.set(r.code,r);}
  const token=crypto.randomBytes(32).toString('hex');
  ws.room=r;r.players.push({id:ws.id,name:safeName(msg.name),top:TOP_BY_ID[msg.top]?msg.top:'phoenix',build:validBuild(msg.build),launch:validLaunch(msg.launch),bot:false,ws,connected:true,lostAt:0,token});
  send(ws,{t:'joined',id:ws.id,room:publicRoom(r),token,resumed:false});updateLobby(r);
}
// Rapier 3D runs exclusively on the server. The browser only renders snapshots.
let engine;
function event(r,kind,msg,id,amount,extra={}){const e={t:'event',kind,msg,id,amount,...extra,round:r.round,at:+r.age.toFixed(4),seq:crypto.randomBytes(3).toString('hex')};if(kind==='rail_exit'){const f=r.fighters.find(x=>x.id===id),q=f?.railPrep;if(q&&q.enteredAt===extra.enteredAt&&q.side===extra.side)q.releaseAt=e.at;}const award=dualShort(r)?null:SHORT.observe(r.shortScore,e,r.shortInput);if(award)e.scoreAward=award;if(r.shortScore&&!dualShort(r)&&kind==='ko'&&e.gateConfirmed===true&&Number.isFinite(e.x)&&Number.isFinite(e.y)&&Math.abs(e.y)>255.2&&Math.abs(e.x)<50){const f=r.fighters.find(x=>x.id===e.id),pos=f?.body?.translation(),vel=f?.body?.linvel();r.shortGate={id:e.id,seq:e.seq,round:r.round,at:e.at,side:e.y>0?'south':'north',x:e.x,y:e.y,h:pos?.y,q:f?.body?.rotation(),vx:vel?.x*40,vy:vel?.z*40};e.shortGate=r.shortGate;}r.events.push(e);if(r.events.length>12)r.events.shift();if(r.practice)PRACTICE.observeEvent(r.practice.progress,e,r.host,kind==='charge'&&r.practice.chargeObservation?.targetId===e.targetId?r.practice.chargeObservation:null);broadcast(r,e);}
function ko(r,p,reason,observation={}){if(!p.alive)return;p.railPrep=null;p.fortressArmed=false;p.alive=false;p.koReason=reason;if(p.body){try{p.body.setEnabled(false)}catch{}}
 if(observation.forgeGateExit&&GATE.active(r)&&r.shortScore){const survivor=r.fighters.find(f=>f.alive&&f.id!==p.id);if(survivor)r.shortScore.gateWinner=survivor.id;}
 const recent=p.lastContact&&r.age-p.lastContact.at<=1.6&&p.lastContact.at<=r.age?{...p.lastContact,age:+(r.age-p.lastContact.at).toFixed(3)}:null;
 event(r,'ko',`${p.name} ${reason==='擊出場外'?'出界！':reason==='停止轉動'?'翻倒／停止轉動！':reason+'！'}`,p.id,0,{x:observation.exitX??p.x,y:observation.exitY??p.y,reason,gateConfirmed:observation.gateConfirmed===true,lastContact:recent,...(observation.forgeGateExit?{forgeGateExit:observation.forgeGateExit}:{})});
 if(r.status==='playing'&&!engine.teamActive(r)&&r.fighters.filter(f=>f.alive).length<=1&&!SHORT.deferStop(r,p))finish(r);
}
function finish(r,practiceReason=null){if(r.status!=='playing')return;
 if(r.shortScore&&!dualShort(r)){const st=r.shortScore,out=SHORT.finish(st,r.age>=SHORT.SECONDS-1e-7?'time':'stopped',SHORT.survivalActive(r)?r.fighters:null);r.results=r.fighters.map(p=>({id:p.id,name:p.name,top:p.top,rank:out.draw?1:out.winnerId===p.id?1:2,points:st.points[p.id],spin:Math.round(p.spin),reason:p.koReason||(out.draw?'平手':out.winnerId===p.id?(out.reason==='survival'?'存活勝利':'搶分勝利'):'搶分落敗')})).sort((a,b)=>a.rank-b.rank);for(const f of r.fighters){f.railPrep=null;f.fortressArmed=false;}r.status='results';broadcastFrame(r);broadcast(r,{t:'result',round:r.round,results:r.results,shortScore:SHORT.publicState(st),shortGate:r.shortGate||null,practice:null});updateLobby(r);return;}
 if(r.practice){r.practice.progress.endReason=practiceReason||'自然結束';if(PRACTICE.comparisonMode(r.practice.mode)){r.practice.comparison??={};r.practice.comparison[r.practice.mode]=PRACTICE.summarize(r.practice.progress);}}const center=centerShort(r)?r.centerControl:null;if(center)CENTER.sample(center,r.fighters,false);const ranked=[...r.fighters].sort((a,b)=>center?CENTER.compare(center,a,b):Number(b.alive)-Number(a.alive)||b.spin-a.spin||a.wobble-b.wobble);
 const teams=engine.teamActive(r),living=teams?[...new Set(ranked.filter(p=>p.alive).map(engine.teamOf))]:[],winner=teams?(living.length===1?living[0]:living.length===2?engine.teamOf(ranked[0]):null):null;if(teams)r.teamOutcome={winner,reason:living.length===1?'last-team':living.length===2?'original-time-ranking':'double-elimination',originalLeader:ranked[0]?.id??null};
 r.results=ranked.map((p,i)=>({id:p.id,name:p.name,top:p.top,rank:teams?(winner===null||engine.teamOf(p)===winner?1:2):i+1,...(teams?{team:engine.teamOf(p)}:{}),spin:Math.round(p.spin),...(center?{controlTicks:center.ticks[p.id],controlSeconds:center.ticks[p.id]/CENTER.TPS}:{}),reason:p.koReason||(teams?(winner===null?'雙方淘汰':engine.teamOf(p)===winner?'隊伍勝利':'隊伍落敗'):null)|| (r.age>=(dualShort(r)?SHORT.SECONDS-1e-7:90)?(center?'時間到：中央占領／同分轉速':'時間到：轉速判定'):i===0?'最後旋轉者':'轉速判定')}));
 for(const f of r.fighters)f.railPrep=null;r.status='results';broadcastFrame(r);broadcast(r,{t:'result',round:r.round,results:r.results,practice:r.practice?.progress||null});updateLobby(r);
}
const rivalDuel=r=>!r.practice&&['colosseum','vortex'].includes(r.arena)&&r.players.length===1&&r.bots===1;
function configureMember(p,msg){if(TOP_BY_ID[msg.top])p.top=msg.top;if(msg.build)p.build=validBuild(msg.build);if(msg.launch)p.launch=validLaunch(msg.launch);if(msg.name)p.name=safeName(msg.name);}
const DUEL_ROUTES={colosseum:{central:{power:100,angle:35,lane:0},side:{power:100,angle:-30,lane:1}},vortex:{bank:{power:100,angle:-35,lane:0},gap:{power:100,angle:0,lane:0}}};
function fightersFor(r){if(r.practice)return PRACTICE.createFighters(engine,r,r.players[0],r.practice.mode,practicePlan);const members=r.players.filter(p=>!p.bot).map(p=>({...p}));const picks=TOPS.slice();for(let i=picks.length-1;i>0;i--){let j=Math.floor(Math.random()*(i+1));[picks[i],picks[j]]=[picks[j],picks[i]];}
 for(let i=0;i<r.bots;i++)members.push({id:'bot'+i,name:['烈焰','閃電','旋風'][i]+'機神',top:picks[(i+r.round*3)%picks.length].id,build:{ratchet:PARTS.ratchets[(i+r.round)%PARTS.ratchets.length].id,bit:PARTS.bits[(i*3+r.round)%PARTS.bits.length].id},launch:validLaunch({angle:(i-1)*16,power:78+(i%3)*7,lane:(i%3)-1}),bot:true});
 // A normal one-AI room keeps its randomly chosen rival loadout for a rematch.
 // No scripted physics, targeting, hit assistance or altered AI decisions.
 if(rivalDuel(r)||dualShort(r)){if(r.duelRival)members[1]={...r.duelRival,build:{...r.duelRival.build},launch:{...r.duelRival.launch}};else r.duelRival={...members[1],build:{...members[1].build},launch:{...members[1].launch}};}else r.duelRival=null;
 if(r.shortMode&&SHORT.eligible(r)&&r.chaos===false&&['sentinel','dual'].includes(r.shortOpponent)){
  // Keep the original cached pursuit rival untouched when switching back.
  const top=members[1].top==='glacier'?'golem':'glacier';
  const dual=dualShort(r);if(dual)members[1]={...members[1],build:{...members[1].build,paint:'#72bde8'}};
  members[dual?2:1]={id:dual?'bot1':'bot0',name:'堡壘機神',top,build:validBuild({ratchet:'wide7',bit:'needle',core:'alloy',paint:'#d5bc89'}),launch:validLaunch({angle:-16,power:78,lane:-1}),bot:true};
 }
 // Cache only for later opt-in comparison. OFF still draws its original random roster.
 if(engine.teamEligible(r)){if(engine.teamActive(r)&&r.teamRoster){for(let i=1;i<members.length;i++){const b=r.teamRoster[i-1];members[i]={...b,build:{...b.build},launch:{...b.launch}};}}else r.teamRoster=members.slice(1).map(b=>({...b,build:{...b.build},launch:{...b.launch}}));}else r.teamRoster=null;
 return engine.create(r,members);
}
function startTrace(r,stage,extra={}){console.info('[START_TRACE] '+JSON.stringify({at:now(),room:r?.code??null,round:r?.round??null,status:r?.status??null,host:r?.host??null,players:r?.players?.map(p=>({id:p.id,connected:p.connected!==false,bot:!!p.bot}))??[],...extra,stage}));}
function start(r,transaction=null){startTrace(r,'request');if(r.status!=='lobby'){startTrace(r,'rejected',{reason:'not-lobby'});transaction?.reject('目前不是可開局狀態');return false;}if(r.players.filter(x=>x.connected).length<1||r.players.some(x=>!x.connected)){startTrace(r,'rejected',{reason:'disconnected-player'});transaction?.reject('連線尚未恢復，請再試');return false;}if(r.players.length+r.bots<2){startTrace(r,'rejected',{reason:'insufficient-roster'});transaction?.reject('參賽者不足');return false;}
 const active=[...rooms.values()].filter(x=>x.status==='playing').length;
 if(active>=12){startTrace(r,'rejected',{reason:'room-capacity'});const msg='3D 物理房間已滿，請稍後再開房';if(transaction)transaction.reject(msg);else broadcast(r,{t:'error',msg});return false;}
 r.round++;r.frameSeq=0;r.status='playing';r.age=0;r.results=null;r.hitPairs.clear();r.events=[];if(r.practice){r.practice.progress=PRACTICE.newProgress();if(r.practice.mode!=='central')r.practice.progress.goalTarget=practicePlan.goalTarget;}
 try{
  r.shortMode=!!r.shortMode&&SHORT.eligible(r);r.shortOpponent=r.shortMode&&r.chaos===false&&['sentinel','dual'].includes(r.shortOpponent)?r.shortOpponent:'pursuit';if(!SHORT.survivalEligible(r))r.survivalTrial=false;if(!MANUAL_CHARGE.eligible(r)){r.coarseCutTrial=false;r.holdCutTrial=false;}if(!engine.teamEligible(r)){r.teamTrial=false;r.teamRoster=null;}r.teamOutcome=null;r.fighters=fightersFor(r);
  // Keep the existing short-mode control scope; the dual room never awards short-score points and uses normal ranking.
  r.shortScore=r.shortMode?SHORT.create(r.fighters.map(f=>f.id)):null;r.shortGate=null;
  r.centerControl=centerShort(r)?CENTER.create(r.fighters.map(f=>f.id)):null;if(r.centerControl)CENTER.sample(r.centerControl,r.fighters,false);
  const expected=r.players.length+r.bots;
  if(r.fighters.length!==expected||new Set(r.fighters.map(f=>f.id)).size!==expected)
   throw new Error(`Fighter roster mismatch: got ${r.fighters.length}, expected ${expected}`);
  r.rosterExpected=expected;
 }catch(e){r.status='lobby';startTrace(r,'rejected',{reason:'fighter-generation'});console.error('[physics3d]',e);if(transaction)transaction.reject('參賽者生成失敗，保留原結算，請重試');else broadcast(r,{t:'error',msg:'四人參賽者生成不完整，已取消開賽以避免不同步'});return false;}
 if(transaction)r=transaction.commit(r);
 startTrace(r,'accepted',{fighters:r.fighters.map(p=>p.id)});broadcast(r,{t:'room',room:publicRoom(r)});broadcastFrame(r);event(r,'start','3D PHYSICS / LET IT RIP!','',0);startTrace(r,'initial-broadcast',{seq:r.frameSeq,fighters:r.fighters.map(p=>p.id)});return true;
}
function broadcastFrame(r){
 if(!engine||!r.fighters?.length)return;
 const state=engine.snapshot(r);
 state.rosterExpected=r.rosterExpected??(r.players.length+r.bots);
 state.rosterActual=state.fighters.length;
 state.aliveCount=state.fighters.filter(p=>p.alive).length;
 state.round=r.round;if(centerShort(r)&&r.centerControl)state.centerControl=CENTER.publicState(r.centerControl);if(r.shortScore&&!dualShort(r)){state.shortScore=SHORT.publicState(r.shortScore);if(r.shortGate){state.shortGate=r.shortGate;const g=r.shortGate;state.fighters=state.fighters.map(f=>f.id===g.id&&!f.alive?{...f,x:g.x,y:g.y,h:Number.isFinite(g.h)?g.h:f.h,q:g.q?[g.q.x,g.q.y,g.q.z,g.q.w]:f.q,vx:Number.isFinite(g.vx)?g.vx:f.vx,vy:Number.isFinite(g.vy)?g.vy:f.vy}:f);}}
 if(r.practice){if(r.practice.progress.initial===null&&r.age===0)r.practice.progress.initial=PRACTICE.initialState(state,r.host);r.practice.lastSnapshot={radius:state.radius,geometry:state.geometry,fighters:state.fighters,time:state.time};state.practice={mode:r.practice.mode,seconds:PRACTICE.SECONDS,progress:r.practice.progress};}
 state.seq=++r.frameSeq;
 state.serverNow=now();
 broadcast(r,state);
}
// RC1.66: one explicit, expiring command bound to this guided lane entry.
function railPrepValid(r,p){return r.status==='playing'&&r.arena==='colosseum'&&!r.practice&&!p.bot&&p.alive&&!p.fallen&&p.posture!=='tumbling'&&p.spin>=13&&p.chargeCd<=0&&p.stunUntil<=r.age;}
function railPrepReply(r,p,q,status,reason,extra={}){const member=r.players.find(x=>x.id===p.id&&x.connected&&x.ws);if(member)send(member.ws,{t:'charge_ack',code:r.code,round:r.round,requestId:q.requestId,requested:q.requested,aim:q.aim,accepted:status==='accepted',...(r.shortScore?{actor:p.id,afterSeq:r.frameSeq}:{}),prepared:status==='prepared',cancelled:status==='cancelled',at:+r.age.toFixed(4),reason,...extra});}
function prepareRail(r,p,q){const lane=p.railExitObservation;
 if(!railPrepValid(r,p)||p.railTimer<=0||!lane||p.railPrep||q.aim===null)return false;
 const rivals=r.fighters.filter(x=>x.id!==p.id&&x.alive),target=q.requested?rivals.find(x=>x.id===q.requested):rivals.sort((a,b)=>Math.hypot(a.x-p.x,a.y-p.y)-Math.hypot(b.x-p.x,b.y-p.y))[0];if(!target)return false;
 p.railPrep={...q,target:target.id,side:lane.side,enteredAt:lane.enteredAt,at:r.age,expiresAt:r.age+1.1,releaseAt:null};railPrepReply(r,p,p.railPrep,'prepared','queued',{expiresAt:+p.railPrep.expiresAt.toFixed(4),spinEnergy:p.spinEnergy,chargeCd:p.chargeCd});return true;
}
function processRailPrep(r){for(const p of r.fighters){const q=p.railPrep;if(!q)continue;
 const member=r.players.find(x=>x.id===p.id&&x.connected&&x.ws),valid=member&&railPrepValid(r,p)&&!q.invalid&&r.age<=q.expiresAt&&r.fighters.some(x=>x.id===q.target&&x.id!==p.id&&x.alive);
 if(!valid||q.releaseAt===null&&!p.railExitObservation){p.railPrep=null;railPrepReply(r,p,q,'cancelled','expired-or-invalid');continue;}
 if(q.releaseAt!==null){p.railPrep=null;if(p.railTimer>0){railPrepReply(r,p,q,'cancelled','still-guided');continue;}const before=p.spinEnergy,accepted=charge(r,p,q.target,q.aim,q.requested,q.requestId);railPrepReply(r,p,q,accepted?'accepted':'cancelled',accepted?'rail-executed':'blocked',{releaseAt:q.releaseAt,spinBefore:before,spinAfter:p.spinEnergy,chargeCd:p.chargeCd});}
 }}
function tickRoom(r,dt){
 if(r.status!=='playing')return;
 engine.tick(r,dt);
 if(r.status==='playing'&&centerShort(r)&&r.centerControl)CENTER.sample(r.centerControl,r.fighters);
 if(r.status==='playing'&&r.shortScore&&(r.age>=SHORT.SECONDS-1e-7||!dualShort(r)&&Object.values(r.shortScore.points).some(n=>n>=SHORT.GOAL))){finish(r);return;}
 if(r.status==='playing')processRailPrep(r);
 if(r.status==='playing'&&r.practice){const p=r.fighters.find(x=>x.id===r.host);PRACTICE.observeRail(r.practice.progress,p,r.age);if(!p?.alive||r.age>=PRACTICE.SECONDS){finish(r,!p?.alive?'玩家已淘汰':'練習時間結束');return;}}
 if(r.status==='playing')broadcastFrame(r);
}
function charge(r,p,id,aim=null,requestedOverride=undefined,requestId=null){if(!r.practice){if(!r.shortScore)return engine.charge(r,p,id,aim,requestedOverride);r.shortInput={actor:p.id,requestId};try{return engine.charge(r,p,id,aim,requestedOverride);}finally{r.shortInput=null;}}const snap=r.practice.lastSnapshot;r.practice.chargeObservation=snap?practiceGeometry(snap,p.id,id):null;try{return engine.charge(r,p,id);}finally{r.practice.chargeObservation=null;}}
function skill(r,p){return engine.skill(r,p);}
function snapshot(r){return engine.snapshot(r);}
const massOf=p=>p.body?.mass()||engine.stats(p).mass;
const arenaFeatures=r=>engine.snapshot(r).geometry;
const arenaEdge=()=>{};const collide=()=>{};
// Private practice commands are explicitly separate from normal matchmaking.
function practiceStart(ws,mode){
 if(!practicePlan)return error(ws,'發射練習配置未通過校準，請先使用一般對戰');
 if(!PRACTICE.MODES.includes(mode))return error(ws,'無效練習路線');
 let r=ws.room;
 if(r&&(!r.practice||r.host!==ws.id||r.players.length!==1))return error(ws,'請先離開一般房，再進入私人練習');
 if(!r){
  if(rooms.size>=MAX_ROOMS)return error(ws,'伺服器房間已達上限');
  if([...rooms.values()].filter(x=>x.status==='playing').length>=12)return error(ws,'物理房間已滿，稍後再試');
  r={code:code(),host:ws.id,status:'lobby',arena:'colosseum',chaos:false,bots:PRACTICE.rivalCount(mode,practicePlan),players:[],fighters:[],events:[],results:null,round:0,updated:now(),age:0,hitPairs:new Map(),practice:{mode,progress:PRACTICE.newProgress(),comparison:{}}};
  rooms.set(r.code,r);ws.room=r;
  const token=crypto.randomBytes(32).toString('hex');
  r.players.push({id:ws.id,name:safeName(ws.practiceName),top:'phoenix',build:{...PRACTICE.BUILD},launch:PRACTICE.playerLaunch(mode,practicePlan),bot:false,ws,connected:true,lostAt:0,token});
  send(ws,{t:'joined',id:ws.id,room:publicRoom(r),token,resumed:false});
 }else{
  if(r.status!=='playing'&&[...rooms.values()].filter(x=>x.status==='playing').length>=12)return error(ws,'物理房間已滿，稍後再試');
  engine.free(r);r.fighters=[];r.status='lobby';r.results=null;r.practice={mode,progress:PRACTICE.newProgress(),comparison:r.practice.comparison||{}};r.bots=PRACTICE.rivalCount(mode,practicePlan);
  Object.assign(r.players[0],{top:'phoenix',build:{...PRACTICE.BUILD},launch:PRACTICE.playerLaunch(mode,practicePlan)});
  updateLobby(r);
 }
 start(r);
}
function practiceExit(ws,r){
 if(!r?.practice||r.host!==ws.id||r.players.length!==1)return;
 engine.free(r);r.fighters=[];r.status='lobby';r.results=null;r.events=[];r.practice=null;r.bots=3;r.chaos=false;r.arena='colosseum';updateLobby(r);
}
function handle(ws,msg){if(!msg||typeof msg!=='object'||typeof msg.t!=='string')return;const r=ws.room;
 switch(msg.t){
  case 'resume':return resume(ws,msg.token);
  case 'catalog':return send(ws,{t:'hello',id:ws.id,tops:TOPS,arenas:ARENAS,parts:PARTS,practice:practiceCatalog(),version:'11.0-rc1.138'});
  case 'ping':return send(ws,{t:'pong',sentAt:Number.isFinite(msg.sentAt)?msg.sentAt:null,serverNow:now()});
  case 'practice_start':ws.practiceName=msg.name;return practiceStart(ws,msg.mode);
  case 'practice_exit':return practiceExit(ws,r);
  case 'practice_target':if(r?.practice&&r.host===ws.id&&r.status==='playing'){const me=r.fighters.find(x=>x.id===ws.id),target=r.fighters.find(x=>x.id===msg.targetId);PRACTICE.select(r.practice.progress,me,target,r.age,r.practice.mode==='side'&&r.bots===1);}return;
  case 'create':if(r?.practice)return error(ws,'請先結束私人練習');return createRoom(ws,msg,null);
  case 'join':if(r?.practice)return error(ws,'請先結束私人練習');return createRoom(ws,msg,msg.code);
  case 'leave':return exitRoom(ws);
  case 'set':if(!r||r.practice||r.status!=='lobby')return;{const p=r.players.find(p=>p.id===ws.id);if(p){configureMember(p,msg);updateLobby(r);}}return;
  case 'arena':if(!r||r.practice||r.host!==ws.id||r.status!=='lobby'||!ARENA_IDS.has(msg.id))return; r.arena=msg.id;if(r.shortOpponent==='dual'&&r.arena!=='colosseum'){r.bots=1;r.shortOpponent='pursuit';}if(!SHORT.eligible(r)){r.shortMode=false;r.shortOpponent='pursuit';r.shortScore=null;}return updateLobby(r);
  case 'chaos':if(!r||r.practice||r.host!==ws.id||r.status!=='lobby'||typeof msg.enabled!=='boolean')return;r.chaos=msg.enabled;if(msg.enabled){if(r.shortOpponent==='dual'){r.bots=1;r.shortMode=false;r.shortScore=null;}r.shortOpponent='pursuit';}return updateLobby(r);
  case 'short_score':if(!r||!SHORT.eligible(r)||r.host!==ws.id||r.status!=='lobby'||typeof msg.enabled!=='boolean')return;if(r.shortOpponent==='dual')r.bots=1;r.shortMode=msg.enabled;r.shortOpponent='pursuit';r.shortScore=null;return updateLobby(r);
  case 'short_opponent':if(!r||!r.shortMode||r.chaos!==false||!SHORT.eligible(r)||r.host!==ws.id||r.status!=='lobby'||!['pursuit','sentinel','dual'].includes(msg.id))return;r.bots=msg.id==='dual'?2:1;r.shortOpponent=msg.id;return updateLobby(r);
  case 'team_trial':if(!r||!engine.teamEligible(r)||r.host!==ws.id||r.status!=='lobby'||typeof msg.enabled!=='boolean')return;r.teamTrial=msg.enabled;return updateLobby(r);
  case 'survival_trial':if(!r||!SHORT.survivalEligible(r)||r.host!==ws.id||r.status!=='lobby'||typeof msg.enabled!=='boolean')return;r.survivalTrial=msg.enabled;return updateLobby(r);
  case 'forge_gate_trial':if(!r||!GATE.eligible(r)||r.host!==ws.id||r.status!=='lobby'||typeof msg.enabled!=='boolean')return;r.forgeGateTrial=msg.enabled;return updateLobby(r);
  case 'hold_cut_trial':if(!r||!MANUAL_CHARGE.eligible(r)||r.host!==ws.id||r.status!=='lobby'||typeof msg.enabled!=='boolean')return;r.holdCutTrial=msg.enabled;return updateLobby(r);
  case 'coarse_cut_trial':if(!r||!MANUAL_CHARGE.eligible(r)||r.host!==ws.id||r.status!=='lobby'||typeof msg.enabled!=='boolean')return;r.coarseCutTrial=msg.enabled;return updateLobby(r);
  case 'center_trial':if(!r||!dualShort(r)||r.host!==ws.id||r.status!=='lobby'||typeof msg.enabled!=='boolean')return;r.centerTrial=msg.enabled;return updateLobby(r);
  case 'launch_observe':if(!r||r.practice||r.arena!=='colosseum'||r.players.length!==1||r.bots!==1||r.duelExchange||r.host!==ws.id||r.status!=='lobby'||typeof msg.enabled!=='boolean')return;r.launchObserve=msg.enabled;if(msg.enabled){r.shortMode=false;r.shortOpponent='pursuit';}return updateLobby(r);
  case 'duel_exchange':if(!r||!rivalDuel(r)||r.host!==ws.id||r.status!=='lobby'||typeof msg.enabled!=='boolean')return;r.duelExchange=msg.enabled;if(msg.enabled){r.shortMode=false;r.shortOpponent='pursuit';}return updateLobby(r);
  case 'opening_pace':if(!r||!rivalDuel(r)||r.arena!=='vortex'||r.host!==ws.id||r.status!=='lobby'||!['original','read'].includes(msg.mode))return;r.openingPace=msg.mode;return updateLobby(r);
  case 'bots':if(!r||r.practice||r.host!==ws.id||r.status!=='lobby')return;r.bots=clamp(Math.floor(Number(msg.count)||0),0,MAX_PLAYERS-r.players.filter(p=>!p.bot).length);if(r.shortOpponent==='dual'&&r.bots!==2)r.shortOpponent='pursuit';if(!SHORT.eligible(r)){r.shortMode=false;r.shortOpponent='pursuit';r.shortScore=null;}return updateLobby(r);
  case 'start':if(!r||r.host!==ws.id){startTrace(r,'rejected',{reason:!r?'no-room':'not-host',requester:ws.id});return;}if(r.status==='playing'){if(msg.round===r.round)engine.releaseLaunch(r,r.fighters.find(f=>f.id===ws.id),'manual');return;}return start(r);
  case 'short_again':{
   // A result-scoped request: one immutable choice, one existing room.
   const validId=typeof msg.requestId==='string'&&msg.requestId.length>0&&msg.requestId.length<=64;
   if(!validId)return;
   const reject=reason=>send(ws,{t:'short_again_rejected',code:msg.code,round:msg.round,requestId:msg.requestId,reason});
   if(!r||r.code!==msg.code||r.host!==ws.id||r.status!=='results'||r.round!==msg.round||!r.shortMode||!r.shortScore?.outcome||!SHORT.eligible(r))return reject('目前不是可快速再戰的私人短局結算');
   const member=r.players.find(p=>p.id===ws.id&&p.connected);
   if(!member)return reject('房主連線尚未恢復');
   const pair=['behemoth','phoenix'];
   if(msg.top!==member.top&&!(pair.includes(member.top)&&pair.includes(msg.top)))return reject('這次只允許原配裝或巨獸／鳳凰切換');
   // Stage through the same configuration and start functions. Do not free
   // the completed round, clear scores or change the member until generation
   // succeeds. No asynchronous gap exists between validation and commit.
   const next={...r,status:'lobby',physics:null,fighters:[],results:null,shortScore:null,shortGate:null,shortInput:null,hitPairs:new Map(),events:[],players:r.players.map(p=>({...p,build:{...p.build},launch:{...p.launch}}))};
   const target=next.players.find(p=>p.id===ws.id);
   configureMember(target,{top:msg.top,build:member.build,launch:member.launch});
   const accepted=start(next,{reject,commit:prepared=>{
    const oldPhysics=r.physics;Object.assign(r,prepared);
    try{engine.free({physics:oldPhysics});}catch(e){console.error('[short-rematch old physics]',e);}
    return r;
   }});
   if(!accepted){try{engine.free(next);}catch(e){console.error('[short-rematch staged physics]',e);}}
   return;
  }
  case 'again':if(!r||r.practice||r.host!==ws.id||r.status!=='results')return error(ws,'目前不能再戰：必須由一般房房主在結算後操作');{
   const immediate=msg.immediate===true&&rivalDuel(r),route=msg.route,routes=DUEL_ROUTES[r.arena];
   if(immediate&&route!==undefined&&route!==null&&!Object.hasOwn(routes,route))return error(ws,'未知起手路線');
   engine.free(r);r.status='lobby';r.fighters=[];r.results=null;r.shortScore=null;r.shortGate=null;r.centerControl=null;
   if(immediate){if(route)r.players[0].launch=validLaunch(routes[route]);start(r);if(r.status==='playing')return;}
   return updateLobby(r);
  }
  case 'light_control':if(!r||r.status!=='playing'||!r.shortScore||!SHORT.eligible(r)||msg.round!==r.round||!(msg.aim===null||Number.isInteger(msg.aim)&&msg.aim>=0&&msg.aim<8))return;{const p=r.fighters.find(x=>x.id===ws.id&&!x.bot&&x.alive);if(p){p.input.lightAim=msg.aim;p.input.lightLease=r.age+LINE.LEASE;}}return;
  case 'input':if(!r||r.status!=='playing')return;{const p=r.fighters.find(p=>p.id===ws.id);if(!p||!p.alive){if(r.arena==='colosseum'&&!r.practice&&msg.charge&&typeof msg.requestId==='string'&&msg.requestId.length<=64)send(ws,{t:'charge_ack',code:r.code,round:r.round,requestId:msg.requestId,accepted:false,at:+r.age.toFixed(4),reason:'not-alive'});return;}if(p.launchPending)return;p.input.guard=false;if(typeof msg.targetId==='string')p.input.targetId=msg.targetId.slice(0,64);if(msg.charge){const tracked=r.arena==='colosseum'&&!r.practice&&typeof msg.requestId==='string'&&msg.requestId.length<=64;const requested=typeof msg.targetId==='string'?msg.targetId.slice(0,64):null;const staleLock=!r.shortScore&&tracked&&requested&&!r.fighters.some(q=>q.id===requested&&engine.teamEnemy(r,p,q)&&q.alive);const aim=Number.isInteger(msg.chargeAim)&&msg.chargeAim>=0&&msg.chargeAim<8?msg.chargeAim:null;if(tracked&&msg.prepareRail===true&&!r.shortScore){if(!staleLock&&prepareRail(r,p,{requestId:msg.requestId,requested,aim}))return;send(ws,{t:'charge_ack',code:r.code,round:r.round,requestId:msg.requestId,requested,aim,accepted:false,at:+r.age.toFixed(4),reason:'rail-prep-unavailable'});return;}const blocked=r.shortScore?engine.smashBlock(r,p):null;const accepted=!blocked&&!p.railPrep&&!staleLock&&charge(r,p,p.input.targetId,aim,undefined,tracked?msg.requestId:null);if(tracked)send(ws,{t:'charge_ack',code:r.code,round:r.round,requestId:msg.requestId,requested,aim,accepted:!!accepted,at:+r.age.toFixed(4),...(r.shortScore?{actor:p.id,afterSeq:r.frameSeq}:{}),reason:staleLock?'target-unavailable':accepted?'accepted':blocked||(r.shortScore&&aim===null?'no-direction':'blocked')});}if(msg.burst)skill(r,p);if(msg.counter){if(r.shortScore){const id=msg.counterRequestId,valid=typeof id==='string'&&id.length>0&&id.length<=64,reason=engine.stanceBlock(r,p),accepted=valid&&!reason&&engine.counter(r,p,id);if(valid)send(ws,{t:'stance_ack',code:r.code,round:r.round,actor:p.id,requestId:id,accepted:!!accepted,at:+r.age.toFixed(4),afterSeq:r.frameSeq,reason:accepted?'accepted':reason||'invalid'});}else engine.counter(r,p);}}return;
 }
}
// RFC 6455 WebSocket framing (masked client frames, fragmented frame support omitted intentionally).
function parseFrames(ws,chunk){ws.buffer=Buffer.concat([ws.buffer,chunk]);if(ws.buffer.length>16384)return disconnect(ws);while(ws.buffer.length>=2){const buf=ws.buffer;const b0=buf[0],b1=buf[1],op=b0&15,masked=!!(b1&128),fin=!!(b0&128);let len=b1&127,offset=2;
  if(len===126){if(buf.length<4)return;len=buf.readUInt16BE(2);offset=4;}else if(len===127){if(buf.length<10)return;const big=buf.readBigUInt64BE(2);if(big>8192n)return disconnect(ws);len=Number(big);offset=10;}
  if(len>8192||!masked||!fin)return disconnect(ws);if(buf.length<offset+4+len)return;const key=buf.subarray(offset,offset+4);offset+=4;const payload=Buffer.from(buf.subarray(offset,offset+len));for(let i=0;i<len;i++)payload[i]^=key[i%4];ws.buffer=buf.subarray(offset+len);
  if(op===8)return disconnect(ws);if(op===9){try{ws.sock.write(Buffer.from([0x8a,payload.length,...payload]));}catch{return disconnect(ws);}continue;}
  if(op===10)continue;if(op!==1) return disconnect(ws);
  const timestamp=now();if(timestamp-ws.rateStart>1000){ws.rateStart=timestamp;ws.rateCount=0;}if(++ws.rateCount>80)return disconnect(ws);
  try{handle(ws,JSON.parse(payload.toString('utf8')));}catch{}
  if(ws.closed)return;
 } }
const mime={'.webmanifest':'application/manifest+json','.png':'image/png','.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.ico':'image/x-icon','.wav':'audio/wav','.ogg':'audio/ogg'};
const server=http.createServer((req,res)=>{
  if(req.url==='/health'){res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify({ok:true,game:'spin-break-arena',version:'11.0-rc1.138',physics:'rapier3d',rooms:rooms.size,uptime:Math.round(process.uptime())}));return;}
  if(req.method!=='GET'&&req.method!=='HEAD'){res.writeHead(405);res.end('Method not allowed');return;}
  let uri;try{uri=decodeURIComponent((req.url||'/').split('?')[0]);}catch{res.writeHead(400);res.end('Invalid path');return;}const file=path.resolve(ROOT,'.'+(uri==='/'?'/index.html':uri));
  if(!file.startsWith(ROOT+path.sep)){res.writeHead(403);res.end();return;}
  fs.readFile(file,(err,data)=>{if(err){res.writeHead(404);res.end('Not found');return;}res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Cache-Control':/\.(html|js|mjs|css)$/.test(file)?'no-store':'no-cache','X-Content-Type-Options':'nosniff'});res.end(data);});
});
server.on('upgrade',(req,sock,head)=>{
  if(sockets.size>=MAX_SOCKETS){sock.destroy();return;}
  if(req.url!=='/ws'||req.headers.upgrade?.toLowerCase()!=='websocket'||!req.headers['sec-websocket-key']){sock.destroy();return;}
  // Reject cross-origin browser sockets; the client and game server share one origin.
  if(req.headers.origin){try{if(new URL(req.headers.origin).host!==req.headers.host){sock.destroy();return;}}catch{sock.destroy();return;}}
  const key=crypto.createHash('sha1').update(req.headers['sec-websocket-key']+'258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  sock.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: '+key+'\r\n\r\n');
  const ws={id:'P'+(++nextClient),sock,closed:false,buffer:Buffer.alloc(0),room:null,rateStart:now(),rateCount:0};sockets.add(ws);
  sock.on('data',c=>{if(!ws.closed)parseFrames(ws,c);});sock.on('close',()=>disconnect(ws));sock.on('error',()=>disconnect(ws));sock.setNoDelay(true);if(head.length)parseFrames(ws,head);
  send(ws,{t:'hello',id:ws.id,tops:TOPS,arenas:ARENAS,parts:PARTS,practice:practiceCatalog(),version:'11.0-rc1.138' });
});
if (require.main === module) {
  PHYSICS.init().then(()=>{engine=PHYSICS.makeEngine(TOPS,PARTS,{event,ko,finish});console.log('[SPIN//BREAK] RAPier 3D engine initialized');}) .catch(e=>{console.error('[SPIN//BREAK] Rapier initialization failed:',e);process.exit(1);});
  setInterval(()=>{for(const r of rooms.values())if(r.status==='playing')tickRoom(r,DT);},1000/TPS);
  setInterval(()=>{for(const r of rooms.values()){if(r.updated<now()-ROOM_IDLE_MS&&r.status!=='playing'){if(r.physics)engine.free(r);for(const p of r.players)if(!p.bot){send(p.ws,{t:'error',msg:'房間已逾時'});if(p.ws)p.ws.room=null;}rooms.delete(r.code);}}},50);
  setInterval(()=>{for(const r of rooms.values())purgeAbsent(r);},2000);
  const launch=setInterval(()=>{if(engine){clearInterval(launch);server.listen(PORT,HOST,()=>console.log(`[SPIN//BREAK] V11.0 RC1.27 / Rapier 3D | http://localhost:${PORT} | WebSocket /ws`));}},80);
  process.on('SIGINT',()=>{server.close();process.exit(0);});
}
module.exports={TOPS,PARTS,BLADE_FORMS,validLaunch,ARENAS,fightersFor,tickRoom,skill,charge,start,snapshot,publicRoom,server,massOf,arenaFeatures,arenaEdge,collide,validBuild,ko,finish};
