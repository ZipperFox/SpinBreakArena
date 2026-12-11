'use strict';
(() => {
const $ = id => document.getElementById(id);
const perf=window.SPINBREAK_PERF,legacy=!!perf?.config.legacy;let lastHudUpdate=-Infinity;let hudPending=false;
const els = Object.fromEntries(['roster','profile','topType','bigTop','topName','topSkill','topStats','statTotal','typeFilters','netDot','netState','btnSound','soundText','bladeSelect','ratchetSelect','bitSelect','coreSelect','buildInfo','garage3d','paintSelect','paintReset','presetSelect','presetSave','presetLoad','launchPower','launchAngle','launchLane','launchPowerValue','launchAngleValue','stage','stageFrame','stageTitle','gameTimer','roundState','fightHud','centerOverlay','overlayPlay','impactBanner','eventToast','playerName','roomInput','btnCreate','btnJoin','roomMessage','lobbyHeading','lobbyStatus','roomCode','btnCopy','btnShare','participants','arenaSelect','arenaDescription','botCount','btnStart','btnAgain','btnLeave','scoreboard','combatLog','touchTarget','touchBurst','touchGuard','touchCounter','touchController','chaosSelect','openingPace','openingPacePanel','duelExchange','duelExchangePanel','anomalyStatus','arenaRosterStatus'].map(x=>[x,$(x)]));
const ctx=els.stage.getContext('2d',{alpha:false});
window.SPINBREAK_CUES=window.SPINBREAK_COMBAT_READABILITY?.attach(window);
let soundEngine=window.SPINBREAK_FORGE_AUDIO||window.SPINBREAK_AUDIO?.create?.();
window.addEventListener('forge-audio-ready',()=>{if(!audioOn){soundEngine=window.SPINBREAK_FORGE_AUDIO;soundEngine.setVolume(Number(document.getElementById('effectsVolume')?.value??50)/100);soundEngine.setMusic(Number(document.getElementById('musicVolume')?.value??32)/100)}});document.getElementById('musicVolume')?.addEventListener('input',e=>soundEngine?.setMusic?.(+e.target.value/100));
const effectsVolume=document.getElementById('effectsVolume');
try{const volume=localStorage.getItem('spinbreak-effects-volume');if(volume!==null&&effectsVolume)effectsVolume.value=String(Math.min(100,Math.max(0,+volume)));}catch{}
soundEngine?.setVolume?.(Number(effectsVolume?.value ?? 50)/100);
effectsVolume?.addEventListener('input',()=>{soundEngine?.setVolume?.(Number(effectsVolume.value)/100);try{localStorage.setItem('spinbreak-effects-volume',effectsVolume.value);}catch{}});
let ws,ownId=null,room=null,tops=[],arenas=[],parts={ratchets:[],bits:[],cores:[]},selected='phoenix',build={ratchet:'wide7',bit:'taper',core:'alloy',paint:null},launch={power:85,angle:0,lane:0},filter='全部',latest=null,vis={},particles=[],shockwaves=[],trails={},logEntries=[],lastEvent='',status='offline',audioOn=false;
let playTime=0,flash=0,shake=0,bannerTimer=null,toastTimer=null,gameOverShown=false;
let combatText=false;try{combatText=localStorage.getItem('spinbreak-combat-text')==='1';}catch{}
const textToggle=$('combatText');function applyCombatText(){document.body.classList.toggle('combat-text-off',!combatText);if(textToggle)textToggle.checked=combatText;if(!combatText){els.impactBanner.classList.remove('show');els.eventToast.classList.remove('show');}}applyCombatText();textToggle?.addEventListener('change',()=>{combatText=textToggle.checked;try{localStorage.setItem('spinbreak-combat-text',combatText?'1':'0');}catch{}applyCombatText();});
// Local presentation preference only. No server messages or saved gameplay state.
const readableEligible=()=>!!(room?.shortMode&&!room.practice&&room.arena==='colosseum'&&room.chaos===false&&room.players?.length===1&&room.bots===1&&!room.forgeGateTrial&&!room.duelExchange&&!room.launchObserve);
const readableTrial=()=>readableEligible()&&$('readableTrial')?.checked===true;
function syncReadableTrial(){const el=$('readableTrialOption');if(!el)return;el.hidden=!readableEligible();el.style.display=el.hidden?'none':'';document.body.classList.toggle('readable-trial',readableTrial());}
$('readableTrial')?.addEventListener('change',syncReadableTrial);
const quadEligible=()=>!!(!window.SPIN3D_READY&&room?.arena==='colosseum'&&!room.practice&&!room.shortMode&&room.chaos===false&&room.players?.length===1&&room.bots===3&&$('graphicsQuality')?.value==='low');
const quadTrial=()=>quadEligible()&&$('quadTrial')?.checked===true;
function syncQuadTrial(){const e=$('quadTrialOption');if(e){e.hidden=!quadEligible();e.style.display=e.hidden?'none':'';}}
$('graphicsQuality')?.addEventListener('change',syncQuadTrial);
$('quadTrial')?.addEventListener('change',syncQuadTrial);
const castEligible=()=>quadEligible()&&$('cameraMode')?.value==='arena';
const castTrial=()=>castEligible()&&$('castSteelTrial')?.checked===true;
function syncCastTrial(){const e=$('castSteelOption');if(e){e.hidden=!castEligible();e.style.display=e.hidden?'none':'';}}
$('graphicsQuality')?.addEventListener('change',syncCastTrial);
$('cameraMode')?.addEventListener('change',syncCastTrial);
$('castSteelTrial')?.addEventListener('change',syncCastTrial);
const pullFX=window.SPINBREAK_LEVIATHAN_PULL;
const pullEligible=()=>castEligible()&&pullFX.scope(room,ownId);
const pullTrial=()=>pullEligible()&&$('leviathanPullTrial')?.checked===true;
let pullMark=null;
function syncPullTrial(){const e=$('leviathanPullOption');if(e){e.hidden=!pullEligible();e.style.display=e.hidden?'none':'';}if(!pullTrial()||pullMark?.key!==room?.code+':'+room?.round)pullMark=null;}
function pullSettingChanged(){syncPullTrial();if(room?.status==='playing'&&latest)updateChargeUI();}
$('graphicsQuality')?.addEventListener('change',pullSettingChanged);
$('cameraMode')?.addEventListener('change',pullSettingChanged);
$('leviathanPullTrial')?.addEventListener('change',pullSettingChanged);
// Local opt-in, selected before the round. Existing short-duel scope stays separate.
const fortressQuadEligible=()=>castEligible()&&room?.players?.[0]?.id===ownId&&room.players[0].top==='behemoth';
const fortressQuadTrial=()=>fortressQuadEligible()&&$('fortressQuadTrial')?.checked===true;
function syncFortressQuad(){const e=$('fortressQuadOption'),c=$('fortressQuadTrial');if(e){e.hidden=!fortressQuadEligible();e.style.display=e.hidden?'none':'';}if(c)c.disabled=room?.status==='playing';}
$('graphicsQuality')?.addEventListener('change',syncFortressQuad);
$('cameraMode')?.addEventListener('change',syncFortressQuad);
$('fortressQuadTrial')?.addEventListener('change',syncFortressQuad);
const foxCutEligible=()=>!!((castEligible()||!window.SPIN3D_READY&&room?.arena==='colosseum'&&!room.practice&&!room.shortMode&&!room.shortScore&&!room.duelExchange&&!room.launchObserve&&room.chaos===false&&room.players?.length===1&&room.bots===1&&$('graphicsQuality')?.value==='low'&&$('cameraMode')?.value==='arena')&&room?.players?.[0]?.id===ownId&&room.players[0].top==='fox');
const foxCutTrial=()=>foxCutEligible()&&$('foxCutTrial')?.checked===true;
function syncFoxCut(){const e=$('foxCutOption'),c=$('foxCutTrial');if(e){e.hidden=!foxCutEligible();e.style.display=e.hidden?'none':'';}if(c)c.disabled=room?.status==='playing';}
$('graphicsQuality')?.addEventListener('change',syncFoxCut);
$('cameraMode')?.addEventListener('change',syncFoxCut);
$('foxCutTrial')?.addEventListener('change',syncFoxCut);
const ringBreakScope=()=>!!(room&&!room.practice&&!room.shortMode&&!room.shortScore&&!room.duelExchange&&!room.launchObserve&&room.arena==='colosseum'&&room.chaos===false&&room.players?.length===1&&room.bots===1&&room.host===ownId);
const ringBreakEligible=()=>ringBreakScope()&&!window.SPIN3D_READY&&$('graphicsQuality')?.value==='low'&&$('cameraMode')?.value==='arena';
function syncRingBreak(){const el=$('ringBreakOption'),c=$('ringBreakTrial');if(el){el.hidden=!ringBreakEligible();el.style.display=el.hidden?'none':'';}if(c){c.checked=room?.ringBreakTrial===true;c.disabled=room?.status!=='lobby';}}
$('graphicsQuality')?.addEventListener('change',syncRingBreak);$('cameraMode')?.addEventListener('change',syncRingBreak);
$('ringBreakTrial')?.addEventListener('change',e=>{if(room?.status==='lobby'&&ringBreakEligible())send({t:'ring_break_trial',enabled:e.target.checked});});
let castCache=null,castCacheKey='',castBuilds=0,castFrame=null,castFit=false;
const timeline=new window.SPINBREAK_SYNC.Timeline(160);
const pendingEvents=[];let resultTimer=null,shownRound=null,shortResultJob=null;
// The room's authoritative final snapshot owns the result card. The earlier
// result notification is optional and must never consume the only attempt.
function cancelShortResult(){if(shortResultJob)clearTimeout(shortResultJob.timer);shortResultJob=null;}
function scheduleShortResult(){if(!room?.shortMode||room.status!=='results'||(!dualShort()&&!room.shortScore?.outcome)||!Array.isArray(room.results)||!room.results.length)return;const key=room.code+':'+room.round;if(shortResultJob?.key===key||gameOverShown&&!els.centerOverlay.classList.contains('hidden'))return;cancelShortResult();const job={key,started:performance.now(),timer:null};shortResultJob=job;const poll=()=>{if(shortResultJob!==job)return;if(!room?.shortMode||room.code+':'+room.round!==key||room.status!=='results'){cancelShortResult();return;}const now=performance.now(),g=room.shortScore?.outcome?.reason==='gate'?room.shortGate:null,receipt=g&&shortGatePaint?.key===key&&shortGatePaint.seq===g.seq?shortGatePaint:null,ready=g?(receipt&&now-receipt.wall>=850||now-job.started>=3500):now-job.started>=Math.max(1100,timeline.delayMs+140);if(ready){showResults(room.results);cancelShortResult();return;}job.timer=setTimeout(poll,35);};job.timer=setTimeout(poll,35);}
let practiceCatalog=null,practicePending=false,practicePendingTimer=null,rematchPending=false,rematchTimer=null,lastRail=false,railReadyAt=null,lessonAttempt=null;
let shortRematchRequest=null,shortRematchSerial=0;
function clearRematch(){rematchPending=false;shortRematchRequest=null;clearTimeout(rematchTimer);}
const rivalDuel=()=>!!room&&!room.practice&&['colosseum','vortex'].includes(room.arena)&&room.players.length===1&&room.bots===1;
function requestRematch(immediate=false,route=null){if(rematchPending||status!=='online'||room?.practice||room?.host!==ownId||room?.status!=='results')return;rematchPending=true;els.btnAgain.disabled=true;const action=$('dynamicOverlayBtn');if(action){action.disabled=true;action.textContent=immediate?'正在開始下一局':'正在返回大廳';}const alt=$('duelAlternate');if(alt)alt.disabled=true;send({t:'again',...(immediate===true&&rivalDuel()?{immediate:true,route}:{})});rematchTimer=setTimeout(()=>{clearRematch();renderLobby();if(room?.status==='results'){gameOverShown=false;showResults(room.results);}showMsg('尚未收到再戰確認，請重試。','error');},4000);}
function shortRematchChoice(){
 if(!room?.shortMode||!productDuel()||room.host!==ownId||room.status!=='results'||!room.shortScore?.outcome)return null;
 return room.players.find(p=>p.id===ownId)||null;
}
const shortJDescription=top=>top==='phoenix'?'J · 主動推開近身對手':top==='behemoth'?'J · 先架住下一次有效碰撞':('J · '+(getTop(top)?.skill||'原必殺技'));
function shortRematchFailed(reason){
 clearRematch();renderLobby();
 if(room?.status==='results'&&shortRematchChoice()){
  gameOverShown=false;showResults(room.results);
  const el=$('shortRematchError');if(el){el.hidden=false;el.textContent=reason;}
 }
 showMsg(reason,'error');
}
function requestShortRematch(top){
 const mine=shortRematchChoice();if(rematchPending||!mine)return;
 if(status!=='online'||ws?.readyState!==WebSocket.OPEN){shortRematchFailed('目前未連線，保留結算，請重連後再試');return;}
 const requestId=room.round+'-'+(++shortRematchSerial)+'-'+Math.floor(performance.now());
 shortRematchRequest={code:room.code,round:room.round,requestId};rematchPending=true;
 els.btnAgain.disabled=true;
 for(const id of ['dynamicOverlayBtn','shortSwapBtn']){const b=$(id);if(b)b.disabled=true;}
 const el=$('shortRematchError');if(el){el.hidden=false;el.textContent='正在準備下一局…';}
 send({t:'short_again',...shortRematchRequest,top});
 rematchTimer=setTimeout(()=>{if(shortRematchRequest?.requestId===requestId)shortRematchFailed('尚未收到開局確認，原結算保留；請重試');},5000);
}
function practiceBusy(value){practicePending=value;clearTimeout(practicePendingTimer);if(value)practicePendingTimer=setTimeout(()=>{practicePending=false;renderPractice();},4000);}
function requestPractice(mode){if(practicePending||waitForResume||status!=='online'||!practiceCatalog||room&&!room.practice)return;practiceBusy(true);send({t:'practice_start',mode,name:els.playerName.value});renderPractice();}
function requestPracticeExit(){if(practicePending||!room?.practice||status!=='online')return;practiceBusy(true);send({t:'practice_exit'});renderPractice();}
function reportPracticeTarget(id){if(room?.practice&&room.status==='playing')send({t:'practice_target',targetId:id});}
function renderPractice(){const panel=$('practicePanel');if(!panel)return;const active=!!room?.practice,available=!!practiceCatalog&&status==='online';panel.hidden=!!room&&!active;
 $('practiceRoutes').hidden=active&&room.status==='playing';$('practiceActions').hidden=!active;$('practiceIntro').hidden=active;
 $('practiceCentral').disabled=!available||practicePending;$('practiceSide').disabled=!available||practicePending;$('practiceRetry').disabled=!available||practicePending;$('practiceExit').disabled=practicePending||status!=='online';
 const p=(room?.status==='playing'&&latest?.round===room?.round&&latest?.practice?.progress)||room?.practice?.progress;
 const cfg=active?room.practice.launch:practiceCatalog?.side,mode=room?.practice?.mode,compare=mode==='side-angle'||mode==='side-ready';
 const line=active?(mode==='side-angle'?'側邊／等角度':mode==='side-ready'?'側邊／冷卻即撞':mode==='side'?'側邊弧線':'中央切入')+' · '+cfg.power+'% / '+cfg.angle+'°':practiceCatalog?'固定緋焰鳳凰 7-B／TA／AL，'+practiceCatalog.seconds+' 秒，導槽練習 '+practiceCatalog.rivalCount+' 位巡航對手，不記勝負。':'發射練習尚未就緒；一般對戰不受影響。';
 $('practiceTitle').textContent=active?'發射練習 · '+line:'發射路線練習';
 const duelLesson=active&&mode==='side'&&room.bots===1;
 let message=duelLesson?(!p?'等待開場':room.status==='results'?(p.complete?'完成：回場後已與 A 實際接觸。':'尚未完成，可重試。'):p.complete?'已與 A 實際接觸。':targetId!==p.goalTarget?'TAB／點選 A 鎖定；灰色等待；青色短線準備；金色箭頭由內側指向 A 時衝鋒。':p.railExit==null?'沿導槽回場；灰色等待；青色短線準備；金色箭頭由內側指向 A 時衝鋒。':'已回場。灰色等待；青色短線準備；金色箭頭由內側指向 A 時衝鋒。'):active?(compare?(room.status==='results'?'本次對照已結束；不必出界。可重試或換另一種出手方式。':p?.railExit!=null?(mode==='side-angle'?'回場後，觀察自己、對手與缺口是否同向，再自行選擇衝鋒時機。':'回場後，選定對手，衝鋒可用就按。'):'先觀察自主巡航，兩種策略都在首次回場後開始衝鋒。'):(!p?'等待開場':p.complete?'完成：回場後，已與指定對手實際接觸。':room.status==='results'?'本次練習未完成，可重試或換路線。':p.railExit!==null?'已回場：等對手到缺口內側，從靠中央的一側衝鋒。':p.railEntry!==null?'已進入回場道，等待返回場內。':'沿導槽向內箭紋觀察回場；先不要衝鋒。')):line;
 if(duelLesson&&p){
  const attempt=lessonAttempt?.key===room.code+':'+room.round?lessonAttempt:null;
  if(attempt){const charge=p.charges[attempt.acceptedBefore],settled=room.status==='results'||!!charge&&latest?.time>=charge.at+.76;
   const phase=attempt.phase==='strike'?'金色時出手':attempt.phase==='prepare'?'準備時出手，偏早':attempt.phase==='wait'?(attempt.sawStrike?'金色已消失，偏晚':'尚未對線，偏早'):'未鎖定或未看見有效標記';
   if(!p.complete&&(attempt.blocked||settled))message=phase+'；'+(attempt.blocked||(!charge?'未確認衝鋒被接受':charge.contact?'已接觸':'衝鋒已接受，未接觸 A'))+'。可重試。';
  }
 }
 if($('practiceStatus').textContent!==message)$('practiceStatus').textContent=message;
 if(active&&room.status==='results'&&p){
  const rows=room.practice.comparison||{},a=rows['side-angle'],b=rows['side-ready'];
  const describe=(label,x)=>label+'：'+x.afterReturn+' 次回場後衝鋒／'+x.paired+' 次指定對手接觸／'+x.heavy+' 次重擊／'+(x.chargeGateExits||0)+' 次衝鋒相關門口出界';
  const equal=a&&b&&a.initial&&b.initial?JSON.stringify(a.initial)===JSON.stringify(b.initial):null;
  $('practiceReport').textContent=compare?([a&&describe('等角度',a),b&&describe('冷卻即撞',b),equal===null?'完成兩種策略即可對照。':equal?'開局物理快照一致；接觸統計為衝鋒後 0.75 秒內同一對手的實際事件，不代表單次命中必然由衝鋒造成。':'初始快照不一致，不能直接比較。'].filter(Boolean).join(' ｜ ')):(p.complete?'已完成指定對手接觸。':'未完成指定對手接觸，可重試。')+' 回場後指定對手接觸 '+p.charges.filter(c=>c.afterReturn&&c.explicit&&c.contact&&(!p.goalTarget||c.id===p.goalTarget)).length+' 次；衝鋒相關門口出界 '+(p.chargeGateExits||0)+' 次。';
 }else $('practiceReport').textContent='';
 $('practiceAngle').disabled=!available||practicePending;$('practiceReady').disabled=!available||practicePending;
 if(practiceCatalog){$('practiceCentral').textContent='中央切入 '+practiceCatalog.central.angle+'°';$('practiceSide').textContent='導槽回場練習';}
 const locked=active;for(const id of ['bladeSelect','ratchetSelect','bitSelect','coreSelect','paintSelect','paintReset','presetSave','presetLoad','launchPower','launchAngle','launchLane'])els[id].disabled=locked;
 if(!active&&status==='online'&&boot?.state.catalog==='ready'){els.btnCreate.disabled=false;els.btnJoin.disabled=false;}
 if(active){for(const id of ['btnCreate','btnJoin','btnCopy','btnShare','arenaSelect','chaosSelect','botCount','btnStart','btnAgain'])els[id].disabled=true;els.btnAgain.classList.add('hidden');els.btnStart.classList.add('hidden');els.lobbyHeading.textContent='私人發射練習';els.participants.querySelectorAll('.participant .p-tag').forEach((e,i)=>{if(i>0)e.textContent='CRUISE';});}
}
function syncPracticeMember(){const mine=room?.players?.find(p=>p.id===ownId);if(!mine)return;selected=mine.top;build=mine.build;launch=mine.launch;syncGarageControls();renderBuildOptions();renderRoster();renderProfile();}
for(const [id,fn] of [['practiceCentral',()=>requestPractice('central')],['practiceSide',()=>requestPractice('side')],['practiceAngle',()=>requestPractice('side-angle')],['practiceReady',()=>requestPractice('side-ready')],['practiceRetry',()=>requestPractice(room?.practice?.mode||'side')],['practiceExit',requestPracticeExit]])$(id)?.addEventListener('click',fn);
const closeDuelTimeline=()=>!!room&&!room.practice&&room.arena==='colosseum'&&room.players?.length===1&&(room.bots===1||dualShort())&&!room.duelExchange&&!room.launchObserve&&['playing','results'].includes(room.status);
let frameVisual=null,frameSampling=false;
function presentationState(){if(frameSampling)return frameVisual;timeline.setLowLatency(closeDuelTimeline());return timeline.sample(Date.now(),!!room?.shortMode&&closeDuelTimeline())||latest;}
function showSyncedEvents(){
 const now=Date.now(),visualTime=timeline.visualTime;
 for(let i=0;i<pendingEvents.length;){const x=pendingEvents[i];
  if(x.round===timeline.round&&visualTime+0.005>=x.at){
   pendingEvents.splice(i,1);handleEvent(x);
  }else if(timeline.round!==null&&x.round!==timeline.round&&now-x.receivedAt>1500){pendingEvents.splice(i,1);}else i++;
 }
}
const storageKey='spinbreak-session-v2';
let reconnectTimer=null,everConnected=false,waitForResume=false,lastServerSeen=Date.now(),helloTimer=null,connectTimer=null,helloSocket=null;
const boot=window.SPINBREAK_BOOT;const bootUpdate=v=>boot?.update(v);
const touchDevice=()=>navigator.maxTouchPoints>0||matchMedia('(any-pointer: coarse)').matches||matchMedia('(max-width: 720px)').matches||matchMedia('(max-width: 950px) and (max-height: 520px)').matches;
// A suggestion is acknowledged only by an actual dismissal or rotation while visible.
// A room transition must never silently record an acknowledgement.
let portraitHintSeen=false,wasPlaying=false,hintRound=null,hintDecision='idle';
const hintHistory=[];
try{portraitHintSeen=localStorage.getItem('spinbreak-portrait-hint-v2')==='1'}catch{}
function hintState(){return {round:room?.round??null,code:room?.code??null,status:room?.status??null,ownId,orientation:innerWidth>=innerHeight?'landscape':'portrait',seen:portraitHintSeen,decision:hintDecision,visible:!$('rotateHint').hidden,hintRound};}
function traceHint(reason,extra={}){hintHistory.push({at:performance.now(),reason,...hintState(),...extra});if(hintHistory.length>64)hintHistory.shift();}
window.SPINBREAK_ENTRY_DIAGNOSTICS=()=>({state:hintState(),history:hintHistory.map(x=>({...x}))});
function setHint(show,reason){const el=$('rotateHint');if(el.hidden===!show)return;el.hidden=!show;traceHint(reason);}
function acknowledgeHint(reason){portraitHintSeen=true;try{localStorage.setItem('spinbreak-portrait-hint-v2','1')}catch{}hintDecision=reason;setHint(false,reason);traceHint('acknowledged');}
function applyOrientation(){
 const touch=touchDevice(),landscape=innerWidth>=innerHeight;
 document.body.classList.toggle('touch-device',touch);
 if(!wasPlaying||room?.status!=='playing')return;
 if(!$('rotateHint').hidden&&(!touch||landscape)){if(touch&&landscape)acknowledgeHint('rotated');else{hintDecision='not-touch';setHint(false,'not-touch');}}
}
// Entry layout is a synchronous DOM operation, independent of GPU/rAF cadence.
// The desktop battle column is pinned by CSS; scrolling is only a fallback
// for non-playing screens (results). Do not defer focus until a rendered frame.
function bringBattleIntoView(){
 const frame=els.stageFrame;
 if(!touchDevice()&&room?.status!=='playing')document.querySelector('.stage-col').scrollIntoView({block:'start',inline:'nearest',behavior:'instant'});
 frame.focus({preventScroll:true});
}
function entryBounds(reason){
 const r=els.stageFrame.getBoundingClientRect(),col=document.querySelector('.stage-col').getBoundingClientRect();
 traceHint(reason,{stage:{top:r.top,bottom:r.bottom,left:r.left,right:r.right,width:r.width,height:r.height},column:{top:col.top,bottom:col.bottom},viewport:[innerWidth,innerHeight],scrollY,full:r.top>=-1&&r.bottom<=innerHeight+1&&r.left>=-1&&r.right<=innerWidth+1&&r.height>0,renderer:!!window.SPIN3D_READY});
}
function updateBattleLayout(playing){
 const roundKey=playing?room?.code+':'+room?.round:null,newRound=playing&&(!wasPlaying||hintRound!==roundKey);
 // Carry the focused battle viewport into this private short result only.
 // Do not steal focus or scroll a player who is interacting elsewhere.
 const shortResult=!playing&&room?.status==='results'&&room.shortMode&&productDuel()&&room.host===ownId;
 if(!shortResult)document.body.classList.remove('short-result-focus');
 else if(wasPlaying){
  const col=document.querySelector('.stage-col'),active=document.activeElement,rect=els.stageFrame.getBoundingClientRect();
  const visible=Math.max(0,Math.min(innerHeight,rect.bottom)-Math.max(0,rect.top));
  const elsewhere=active&&active!==document.body&&active!==document.documentElement&&!col.contains(active);
  const settingsOpen=!!document.querySelector('.settings-fold[open]');
  document.body.classList.toggle('short-result-focus',!elsewhere&&!settingsOpen&&visible>=Math.min(rect.height*.5,innerHeight*.4));
 }
 document.body.classList.toggle('round-playing',playing);
 if(newRound){
   hintRound=roundKey;lastHudUpdate=-Infinity;
   hintDecision=!touchDevice()?'not-touch':portraitHintSeen?'already-acknowledged':innerWidth>=innerHeight?'landscape-at-entry':'offered';
   wasPlaying=true;applyOrientation();setHint(hintDecision==='offered','round-entry');traceHint('round-entry-decision');
   bringBattleIntoView();entryBounds('entry-layout-sync');
 }else if(!playing){
   if(wasPlaying){hintDecision='round-ended';setHint(false,'round-ended');traceHint('round-ended');if(room?.status==='results'&&!room.shortMode)requestAnimationFrame(()=>{if(room?.status==='results'&&!room.shortMode)bringBattleIntoView();});}
   wasPlaying=false;hintRound=null;
 }else applyOrientation();
}
$('continuePortrait').addEventListener('click',e=>{
 if(room?.status!=='playing'||$('rotateHint').hidden)return;
 traceHint('dismiss-click',{trusted:e.isTrusted});acknowledgeHint('dismissed');els.stageFrame.focus({preventScroll:true});
});
window.addEventListener('resize',()=>{applyOrientation();traceHint('resize');},{passive:true});applyOrientation();
const queryRoom=(new URLSearchParams(location.search).get('room')||'').slice(0,5).toUpperCase();
const saveSession=(token,code)=>{try{sessionStorage.setItem(storageKey,JSON.stringify({token,code}));}catch{}};
const readSession=()=>{try{return JSON.parse(sessionStorage.getItem(storageKey)||'null');}catch{return null;}};
const clearSession=()=>{try{sessionStorage.removeItem(storageKey);}catch{}};
try{const previousName=localStorage.getItem('spinbreak-player-name');if(previousName)els.playerName.value=previousName;const b=JSON.parse(localStorage.getItem('spinbreak-build-v4')||'null');if(b?.top)selected=b.top;if(b?.ratchet)build.ratchet=b.ratchet;if(b?.bit)build.bit=b.bit;if(b?.core)build.core=b.core;if(/^#[0-9a-f]{6}$/i.test(b?.paint||''))build.paint=b.paint;const l=JSON.parse(localStorage.getItem('spinbreak-launch-v9')||'null');if(l)launch={power:Math.max(55,Math.min(100,+l.power||85)),angle:Math.max(-40,Math.min(40,+l.angle||0)),lane:[-1,0,1].includes(+l.lane)?+l.lane:0};}catch{}
const input={charge:false,burst:false};let targetId=null;
const manualVortex=()=>room?.arena==='vortex'&&rivalDuel();
const manualCharge=()=>!!room&&!room.practice&&(room.arena==='colosseum'||manualVortex());
const aimKeys=new Set(),aimMap={arrowright:[1,0],d:[1,0],arrowleft:[-1,0],a:[-1,0],arrowup:[0,-1],w:[0,-1],arrowdown:[0,1],s:[0,1]};let aimTouch=null,chargeGesture=null,suppressChargeClick=0;
const compass=(x,y)=>Math.hypot(x,y)>.1?(Math.round(Math.atan2(y,x)/(Math.PI/4))+8)%8:null;
function aimSelection(){if(aimTouch!==null)return aimTouch;let x=0,y=0;for(const k of aimKeys){x+=aimMap[k][0];y+=aimMap[k][1];}return compass(x,y);}
let lightSent=null,lightKey=null;
function syncLightControl(heartbeat=false){
 const on=room?.shortMode&&room.status==='playing'&&ws?.readyState===WebSocket.OPEN;
 const key=on?room.code+':'+room.round:null;
 if(key!==lightKey){lightKey=key;lightSent=null;}
 if(!on)return;
 let x=0,y=0;for(const k of aimKeys){x+=aimMap[k][0];y+=aimMap[k][1];}
 const a=document.hidden||!document.hasFocus()?null:compass(x,y);
 if(a===lightSent&&!(heartbeat&&a!==null))return;
 lightSent=a;send({t:'light_control',round:room.round,aim:a});
}
// Desktop input only. No server queue, saved target or delayed dispatch.
let heldCut=null;
const cancelHeldCut=()=>{heldCut=null;};
const desktopHoldEnabled=()=>!!(room?.holdCutTrial&&room.shortMode&&room.arena==='colosseum'&&!room.practice&&room.chaos===false&&room.players?.length===1&&room.bots===2&&room.shortOpponent==='dual'&&!room.centerTrial&&room.players[0].id===ownId&&room.players[0].top==='phoenix');
const heldActor=()=>latest?.round===room?.round?latest?.fighters?.find(p=>p.id===ownId):null;
function validHeldCut(){return !!(heldCut&&desktopHoldEnabled()&&room.status==='playing'&&heldCut.code===room.code&&heldCut.round===room.round&&heldCut.owner===ownId&&heldCut.socket===ws&&ws?.readyState===1&&!document.hidden&&document.hasFocus()&&heldActor()?.alive);}
function heldCutState(){
 if(!validHeldCut())return null;
 const me=heldActor(),pending=smashPending?.key===smashKey()?smashPending:null;
 const v=smashControlState(me,aimSelection(),null,pending,latest.seq,true,performance.now());
 return v.ready&&!me.rail?'ready':'blocked';
}
const clearAim=()=>{cancelHeldCut();aimKeys.clear();aimTouch=null;chargeGesture=null;syncLightControl();};
setInterval(()=>syncLightControl(true),80);
window.addEventListener('blur',clearAim);document.addEventListener('visibilitychange',()=>{if(document.hidden)clearAim();});document.addEventListener('focusin',e=>{if(['INPUT','SELECT','TEXTAREA'].includes(e.target?.tagName))cancelHeldCut();});
window.SPINBREAK_3D_BRIDGE={getMeta:()=>({latest,room,tops,parts,selected,build,launch,ownId,targetId,combatText,chargeAim:aimSelection(),heldCut:heldCutState()}),getState:()=>{recordShortGatePaint();const visual=presentationState();showSyncedEvents();return {latest:visual,room,tops,parts,selected,build,launch,ownId,targetId,combatText,chargeAim:aimSelection()};},setTarget:id=>{if(latest?.fighters?.some(p=>p.id===id&&p.alive&&id!==ownId)){targetId=id;reportPracticeTarget(id);notify('鎖定 '+latest.fighters.find(p=>p.id===id).name);updateChargeUI();}}};
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const hypot=(x,y)=>Math.hypot(x,y);
const escapeHTML = s => String(s).replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const getTop=id=>tops.find(t=>t.id===id)||tops[0];
const getArena=id=>arenas.find(a=>a.id===id)||arenas[0];
const color=(hex,alpha)=>{if(!hex||!hex.startsWith('#'))return 'rgba(150,190,255,'+alpha+')';let h=hex.slice(1);return `rgba(${parseInt(h.slice(0,2),16)},${parseInt(h.slice(2,4),16)},${parseInt(h.slice(4,6),16)},${alpha})`;};
const send=obj=>{if(ws&&ws.readyState===1)ws.send(JSON.stringify(obj));};
function network(){
 if(ws&&(ws.readyState===WebSocket.OPEN||ws.readyState===WebSocket.CONNECTING))return;
 const scheme=location.protocol==='https:'?'wss:':'ws:';
 status='connecting';netUI();clearTimeout(reconnectTimer);clearTimeout(helloTimer);clearTimeout(connectTimer);helloSocket=null;bootUpdate({network:'connecting',catalog:'waiting',detail:'正在連接多人伺服器。'});
 let sock;try{sock=new WebSocket(`${scheme}//${location.host}/ws`);}catch{status='offline';netUI();bootUpdate({network:'offline',detail:'無法建立 WebSocket。請確認網路並重試。'});reconnectTimer=setTimeout(network,2300);return;}
 ws=sock;
 connectTimer=setTimeout(()=>{if(ws===sock&&sock.readyState===WebSocket.CONNECTING){bootUpdate({network:'offline',detail:'伺服器握手逾時，正在自動重試。'});sock.close();}},10000);
 sock.onopen=()=>{if(ws!==sock)return;clearTimeout(connectTimer);status='online';everConnected=true;lastServerSeen=Date.now();netUI();bootUpdate({network:'socket',detail:'WebSocket 已連線，等待陀螺及零件資料。'});send({t:'ping',sentAt:Date.now()});helloTimer=setTimeout(()=>{if(ws!==sock||helloSocket===sock)return;bootUpdate({detail:'伺服器未送達陀螺資料，重新請求選單。'});send({t:'catalog'});helloTimer=setTimeout(()=>{if(ws===sock&&helloSocket!==sock){bootUpdate({detail:'陀螺資料仍未到達，正在重連。'});sock.close();}},5000);},3500);};
 sock.onclose=()=>{if(ws!==sock)return;if(room?.shortMode)clearAim();clearTimeout(helloTimer);clearTimeout(connectTimer);status='offline';clearRematch();renderLobby();netUI();bootUpdate({network:'offline',detail:'伺服器連線已中斷，正在重試。'});if(room){showMsg('網路暫時中斷，正在保留你的席位並自動重連…','error');showOverlay('連線中斷，正在重連','請保持此頁開啟。網路恢復後將自動返回原房間，約 90 秒內可保留席位。','立即重連',()=>{ws=null;network();});}
 else if(!everConnected)showMsg('伺服器啟動中，正在自動重試…','error');
 reconnectTimer=setTimeout(network,2300);
 };
 sock.onerror=()=>{if(ws===sock)bootUpdate({network:'offline',detail:'WebSocket 連線錯誤，將自動重試。'});};
 sock.onmessage=e=>{if(ws!==sock)return;lastServerSeen=Date.now();let m;const begin=performance.now();try{m=JSON.parse(e.data);const parsed=performance.now();perf?.mark('networkJSON',parsed-begin);onMessage(m);perf?.mark(m.t==='tick'?'networkTickHandler':'networkEventHandler',performance.now()-parsed);}catch(err){console.error(err);if(m?.t==='hello')bootUpdate({catalog:'failed',detail:'陀螺選單初始化錯誤：'+String(err.message).slice(0,100),error:String(err.message)});}finally{perf?.mark('networkTotal',performance.now()-begin);}};
}
boot?.setRetry(()=>{clearTimeout(reconnectTimer);clearTimeout(helloTimer);clearTimeout(connectTimer);const old=ws;ws=null;try{old?.close()}catch{}network();});
function inviteOverlay(){
 if(!queryRoom)return;
 els.roomInput.value=queryRoom;
 showMsg('朋友邀請你加入房間 '+queryRoom+'。選擇暱稱後按加入。');
 showOverlay('收到戰鬥邀請！',`房間 ${escapeHTML(queryRoom)} · 直接加入朋友的戰場`, '加入這場對戰',()=>els.btnJoin.click());
}
function netUI(){els.netState.textContent=({online:'伺服器已連線',offline:'伺服器未連線',connecting:'正在連線'})[status];els.netDot.className='live-dot '+(status==='online'?'online':status==='offline'?'offline':'');}
function onMessage(m){switch(m.t){
 case 'hello':if(helloSocket===ws&&boot?.state.catalog==='ready')return;helloSocket=ws;clearTimeout(helloTimer);bootUpdate({network:'ready',catalog:'loading',helloCount:(boot?.state.helloCount||0)+1,detail:'正在建立陀螺及零件選單。'});if(!Array.isArray(m.tops)||m.tops.length!==12||!Array.isArray(m.arenas)||!m.parts?.cores||!m.parts?.ratchets||!m.parts?.bits)throw Error('伺服器選單資料不完整');ownId=m.id;tops=m.tops;arenas=m.arenas;parts=m.parts||parts;practiceCatalog=m.practice||null;renderPractice();if(!tops.some(t=>t.id===selected))selected='phoenix';renderBuildOptions();renderRoster();renderProfile();renderArenaOptions();bootUpdate({catalog:'ready',topCount:tops.length,detail:''});{const old=readSession();if(old?.token&&(!queryRoom||old.code===queryRoom)){waitForResume=true;send({t:'resume',token:old.token});}else{waitForResume=false;inviteOverlay();}}return;
 case 'resume_failed':clearRematch();waitForResume=false;clearSession();timeline.reset();pendingEvents.length=0;room=null;latest=null;renderLobby();if(queryRoom)inviteOverlay();else showOverlay('準備進入戰場','點擊建立房間，即可與 AI 練習或邀請朋友','立即開始對戰',()=>els.btnCreate.click());return;
 case 'joined':if(!m.resumed||!fortressMark?.quad||fortressMark.key!==m.room?.code+':'+m.room?.round||fortressMark.owner!==m.id)fortressMark=null;pullMark=null;cancelHeldCut();cancelShortResult();clearSmashFeedback();ownId=m.id;room=m.room;clearRematch();practiceBusy(false);waitForResume=false;{const mine=room.players.find(p=>p.id===ownId);if(mine){selected=mine.top;build=mine.build||build;launch=mine.launch||launch;syncGarageControls();renderBuildOptions();renderRoster();renderProfile();}}if(m.token)saveSession(m.token,room.code);if(m.resumed){timeline.reset();pendingEvents.length=0;}if(!m.resumed){timeline.reset();pendingEvents.length=0;latest=null;vis={};trails={};particles=[];logEntries=[];gameOverShown=false;targetId=null;}renderLobby();
 if(room.practice){hideOverlay();}else if(room.status==='lobby'){showOverlay(m.resumed?'歡迎回到競技場！':'集結！準備開戰','分享邀請連結給朋友，所有玩家選好陀螺後由房主開戰',room.host===ownId?'開始戰鬥':'等待房主開始',()=>room?.host===ownId?(productDuel()?els.btnStart.click():send({t:'start'})):notify('等待房主開始戰鬥'));}
 else if(room.status==='playing')hideOverlay();else if(room.status==='results'){gameOverShown=false;showResults(room.results);}
 showMsg((m.resumed?'已恢復連線：':'已進入房間：')+room.code,'success');return;
 case 'room':{const oldStatus=room?.status,oldRound=room?.round,wasPractice=!!room?.practice;room=m.room;if(heldCut&&!validHeldCut())cancelHeldCut();if(!room.shortMode||room.status!=='results'||shortResultJob&&shortResultJob.key!==room.code+':'+room.round)cancelShortResult();if(room.shortMode&&room.status!=='playing')clearAim();if(rematchPending&&room.status!=='results')clearRematch();if(wasPractice||room.practice){practiceBusy(false);syncPracticeMember();}if(room.status==='lobby'&&(oldStatus==='results'||oldStatus==='playing')){timeline.reset();pendingEvents.length=0;latest=null;trails={};particles=[];shockwaves=[];window.SPINBREAK_CUES?.clear?.();}if(room.status==='playing'&&oldRound!==room.round){clearSmashFeedback();const mine=room.players.find(p=>p.id===ownId);if(mine?.launch){launch={...mine.launch};if(room.shortMode){selected=mine.top;build={...mine.build};renderBuildOptions();renderRoster();renderProfile();saveBuild();}else syncGarageControls();}clearAim();timeline.reset();pendingEvents.length=0;latest=null;gameOverShown=false;targetId=null;lastRail=false;railReadyAt=null;lessonAttempt=null;trails={};particles=[];shockwaves=[];window.SPINBREAK_CUES?.clear?.();}renderLobby();if(room.shortMode&&room.status==='results')scheduleShortResult();else if(room.status==='playing')hideOverlay();else if(wasPractice&&!room.practice)showOverlay('準備正式對戰','保留練習配裝與發射設定；三 AI、關閉異變。','開始戰鬥',()=>els.btnStart.click());else if(oldStatus==='results'&&room.status==='lobby'&&!room.practice){clearTimeout(resultTimer);gameOverShown=false;showOverlay('再戰準備','房間、配裝及發射設定已保留。','開始下一局',()=>els.btnStart.click());}return;}
 case 'tick':timeline.setLowLatency(closeDuelTimeline());if(!timeline.receive(m))return;latest=m;if(heldCut&&!validHeldCut())cancelHeldCut();if(room?.shortMode&&room.status==='playing')updateChargeUI();if(room&&room.status==='playing'){if(legacy){refreshBattleHUD();}else{hudPending=true;if(!document.hidden&&performance.now()-lastHudUpdate>=100){const first=lastHudUpdate===-Infinity;refreshBattleHUD();if(first)entryBounds('entry-first-tick-hud');}}}return;
 case 'stance_ack':if(room?.shortMode&&room.code===m.code&&room.round===m.round)window.SPINBREAK_CUES?.stanceAction?.({...m,status:m.accepted?'accepted':'rejected'});return;
 case 'charge_ack':if(room?.code===m.code&&room?.round===m.round){if(railPrepRequest?.id===m.requestId){if(m.prepared)railPrepRequest.until=m.expiresAt;else railPrepRequest=null;}chargeStatus({...m,status:m.prepared?'prepared':m.cancelled?'cancelled':m.accepted?'accepted':'rejected'});if(room.shortMode&&smashPending?.key===smashKey()&&smashPending.requestId===m.requestId){if(m.accepted){clearSmashFeedback();smashPending={key:smashKey(),requestId:m.requestId,accepted:true,afterSeq:m.afterSeq,until:performance.now()+900};updateChargeUI();}else{smashPending=null;if(!m.prepared&&!m.cancelled)smashFeedback(m.reason,m.afterSeq);}}}return;
 case 'event':if(m.kind==='start'){handleEvent(m);return;}if(Number.isFinite(m.at)&&Number.isFinite(m.round)){pendingEvents.push({...m,receivedAt:Date.now()});}else handleEvent(m);return;
 case 'result':if(room?.round===m.round)cancelHeldCut();if(room?.shortMode){if(room.round===m.round)scheduleShortResult();return;}clearTimeout(resultTimer);resultTimer=setTimeout(()=>{if(room?.round===m.round&&room.status==='results')showResults(m.results);},room?.arena==='colosseum'?Math.max(1100,timeline.delayMs+140):Math.max(280,timeline.delayMs+140));return;
 case 'short_again_rejected':if(shortRematchRequest&&m.code===shortRematchRequest.code&&m.round===shortRematchRequest.round&&m.requestId===shortRematchRequest.requestId)shortRematchFailed(m.reason||'再戰未成功');return;
 case 'error':practiceBusy(false);if(rematchPending){clearRematch();renderLobby();if(room?.status==='results'){gameOverShown=false;showResults(room.results);}}renderPractice();showMsg(m.msg,'error');notify(m.msg);if(queryRoom&&!room)inviteOverlay();return;
 case 'pong':timeline.pong(m);return;
}}
function refreshBattleHUD(){const t=performance.now();lastHudUpdate=t;hudPending=false;renderAnomaly();const timer=formatTime((room?.shortMode?20:room?.practice?.seconds||90)-latest.time);if(els.gameTimer.textContent!==timer)els.gameTimer.textContent=timer;const launchWait=latest.fighters?.some(p=>p.id===ownId&&p.launchPending),roundLabel=launchWait?'待發射 · SPACE':'BATTLE LIVE';if(els.roundState.textContent!==roundLabel)els.roundState.textContent=roundLabel;renderScores();renderHud();updateChargeUI();if(room?.practice)renderPractice();perf?.mark('battleHUD',performance.now()-t);}
function renderAnomaly(){
 const a=latest?.anomaly;
 if(!els.anomalyStatus)return;
 if(!a||a.phase==='idle'){els.anomalyStatus.textContent='';els.anomalyStatus.className='anomaly-status';return;}
 const remain=Math.max(0,(a.until||0)-(latest?.time||0));
 els.anomalyStatus.textContent=(a.phase==='warning'?'⚠ 異變預警：':'◆ 異變中：')+a.name+' · '+remain.toFixed(1)+'s';
 els.anomalyStatus.className='anomaly-status '+(a.phase==='warning'?'warning':'active');
}
function formatTime(secs){secs=Math.ceil(Math.max(0,secs));return `${String(Math.floor(secs/60)).padStart(2,'0')}:${String(secs%60).padStart(2,'0')}`;}
function topMarkup(t){return `<div class="top-disc" style="--base:${t.color};--highlight:${t.accent};--glow:${t.color}"><div class="disc-shadow"></div><div class="disc-body"></div></div>`;}
function renderRoster(){els.roster.innerHTML=tops.filter(t=>filter==='全部'||t.type===filter).map(t=>`<button class="top-card ${t.id===selected?'active':''}" data-top="${t.id}" title="${t.name} · ${t.skill}"><span class="card-type">${t.type}型</span>${topMarkup(t)}<div class="card-name">${t.name}</div><div class="card-detail">${t.skill}</div></button>`).join('');for(const card of els.roster.querySelectorAll('[data-top]'))card.addEventListener('click',()=>{if(room?.status==='playing'||room?.practice){notify('對戰或固定配裝練習中無法更換陀螺');return;}selected=card.dataset.top;els.bladeSelect.value=selected;syncGarageControls();renderRoster();renderProfile();saveBuild();if(room)send({t:'set',top:selected,build,launch,name:els.playerName.value});});}
function saveBuild(){try{localStorage.setItem('spinbreak-build-v4',JSON.stringify({top:selected,...build}));}catch{}}
function partName(group,id){return parts[group].find(p=>p.id===id)?.name||id;}
function partCode(group,id){return parts[group].find(p=>p.id===id)?.code||id;}
function renderBuildOptions(){
 els.bladeSelect.innerHTML=tops.map(t=>`<option value="${t.id}">${t.name} · ${t.type}</option>`).join('');
 for(const [el,group] of [[els.ratchetSelect,'ratchets'],[els.bitSelect,'bits'],[els.coreSelect,'cores']])el.innerHTML=(parts[group]||[]).map(p=>`<option value="${p.id}">${p.code} · ${p.name}</option>`).join('');
 if(!parts.ratchets.some(p=>p.id===build.ratchet))build.ratchet='wide7';
 if(!parts.bits.some(p=>p.id===build.bit))build.bit='taper';if(!(parts.cores||[]).some(p=>p.id===build.core))build.core='alloy';
 els.bladeSelect.value=selected;els.ratchetSelect.value=build.ratchet;els.bitSelect.value=build.bit;els.coreSelect.value=build.core;syncGarageControls();updateBuildInfo();
}
function updateBuildInfo(){
 const r=parts.ratchets.find(p=>p.id===build.ratchet),b=parts.bits.find(p=>p.id===build.bit),core=(parts.cores||[]).find(p=>p.id===build.core);
 els.buildInfo.innerHTML=`<strong>${escapeHTML(getTop(selected)?.name||'')} · ${escapeHTML(r?.code||'')} / ${escapeHTML(b?.code||'')} / ${escapeHTML(core?.code||'')}</strong><span>${escapeHTML(r?.desc||'')}<br>${escapeHTML(b?.desc||'')}<br>${escapeHTML(core?.desc||'')} · 核心質量 ${core?.mass??'—'}（設計值）<br>發射 ${launch.power}%／${launch.angle}°，${launch.lane===0?'中央':launch.lane<0?'偏左':'偏右'}路線</span>`;window.dispatchEvent(new Event('spinbreak-garage-change'));
}
for(const id of ['bladeSelect','ratchetSelect','bitSelect','coreSelect'])els[id].addEventListener('change',()=>{
 if(room?.status==='playing'||room?.practice){notify('固定配裝練習或戰鬥中無法修改零件');renderBuildOptions();return;}
 selected=els.bladeSelect.value;build={ratchet:els.ratchetSelect.value,bit:els.bitSelect.value,core:els.coreSelect.value,paint:build.paint};saveBuild();updateBuildInfo();renderRoster();renderProfile();
 if(room)send({t:'set',top:selected,build,launch,name:els.playerName.value});
});
function renderProfile(){const t=getTop(selected);if(!t)return;updateBuildInfo();els.topType.textContent=t.type+'型';els.bigTop.innerHTML=topMarkup(t);els.topName.textContent=t.name;els.topSkill.textContent='✦ 必殺技 · '+t.skill;els.topStats.innerHTML=[['攻擊','a'],['防禦','d'],['速度','s'],['續航','e']].map(([name,k])=>`<div class="stat"><span>${name}</span><div class="stat-track"><div class="stat-fill" style="width:${t[k]*12.5}%"></div></div><strong>${t[k]}</strong></div>`).join('');els.statTotal.textContent=`刀刃 ${t.a+t.d+t.s+t.e} 點 · ${partCode('ratchets',build.ratchet)} / ${partCode('bits',build.bit)}`;
}
// V8 / V9 launch configuration + offline garage presets.
const OPENING_ROUTES=Object.freeze({central:{power:100,angle:35,lane:0},side:{power:100,angle:-30,lane:1}});
const VORTEX_ROUTES=Object.freeze({bank:{power:100,angle:-35,lane:0},gap:{power:100,angle:0,lane:0}});
const roomRoutes=()=>room?.arena==='vortex'?VORTEX_ROUTES:OPENING_ROUTES;
const dualShort=()=>!!(room?.shortMode&&room.shortOpponent==='dual'&&room.bots===2&&room.chaos===false);
const productDuel=()=>room?.arena==='colosseum'&&!room.practice&&room.players?.length===1&&(room.bots===1||dualShort());
let duelWitness={key:null,normal:null,heavy:null,return:null,exit:null};
function witnessDuel(e){
 if(!productDuel()||e.round!==room.round)return null;
 const key=room.code+':'+room.round;if(duelWitness.key!==key)duelWitness={key,normal:null,heavy:null,return:null,exit:null};
 const me=e.id===ownId||e.otherId===ownId,n=id=>id===ownId?'你的陀螺':'對手',other=e.id===ownId?e.otherId:e.id;
 let kind=null,phrase=null;
 if(e.kind==='rail_exit'&&e.railExit===true){kind='return';phrase=n(e.id)+'沿'+(e.side>0?'東':'西')+'側導槽回到場內。';}
 if(e.kind==='hit'&&me&&e.otherId){
  if(e.counterBy){kind='heavy';phrase=n(e.counterBy)+'反擊成功，兩顆陀螺從接點分離。';}
  else if(e.impactTier==='heavy'){kind='heavy';phrase='重擊｜兩顆陀螺在接點猛烈反彈。';}
  else{kind='normal';phrase='碰撞｜兩顆陀螺接觸後改變滑行方向。';}
 }
 if(e.kind==='ko'){kind='exit';phrase=e.gateConfirmed===true?n(e.id)+'穿過'+(e.y<0?'北':'南')+'側出界口，遭淘汰。':e.reason==='擊出場外'?n(e.id)+'離開競技場，遭淘汰。':n(e.id)+'因'+(e.reason||'淘汰')+'結束對戰。';}
 if(kind){if(kind!=='return')duelWitness[kind]=phrase;else if(!duelWitness.return||(e.id===ownId&&duelWitness.returnActor!==ownId)){duelWitness.return=phrase;duelWitness.returnActor=e.id;}const el=$('duelCause');el.textContent=phrase;}
 return phrase;
}
function recordShortGatePaint(mark){if(!mark||shortGatePaint?.key===mark.key&&shortGatePaint.seq===mark.seq)return;shortGatePaint={key:mark.key,seq:mark.seq,wall:mark.wall};playEffect('gate_score',{...shortGateEvent,amount:100});}
function drawScoredGate(visual){
 const layout=window.SPINBREAK_COLOSSEUM_LAYOUT,receipt=layout?.gateScoreReceipt(room,visual,shortGateEvent);
 if(!receipt)return null;
 const key=room.code+':'+room.round,now=performance.now(),prior=shortGatePaint?.key===key&&shortGatePaint.seq===receipt.seq?shortGatePaint:null,wall=prior?.wall??now;
 ctx.save();ctx.translate(CX,CY);const drawn=(readableTrial()?layout.drawReadableGate:layout.drawGateScore2D)(ctx,receipt.sign,now-wall);ctx.restore();
 if(!drawn)return null;
 const mark={...receipt,...drawn,key,wall,age:now-wall};
 recordShortGatePaint(mark);return mark;
}
function syncShortScore(){const el=$('shortScoreBoard'),st=room?.shortScore,on=!!room?.shortMode&&!dualShort()&&['playing','results'].includes(room.status);el.hidden=!on;el.style.display=on?'':'none';if(on){const points=shortVisible||st?.points||{};el.textContent='搶分 · 你 '+(points[ownId]||0)+' : '+(points.bot0||0)+' 對手';}else el.textContent='';}
let shortVisible=null,shortRound=null,shortGatePaint=null,shortGateEvent=null;
function syncProductDuel(){
 const duel=productDuel(),dock=$('duelRouteDock'),panel=$('launchRoutePanel'),home=$('launchRouteHome'),lobby=duel&&room.status==='lobby';
 syncReadableTrial();document.body.classList.toggle('product-duel',duel);dock.hidden=!lobby;const opt=$('launchObserveOption'),check=$('launchObserve');opt.hidden=!lobby||dualShort()||room.duelExchange===true;opt.style.display=opt.hidden?'none':'';check.disabled=opt.hidden;check.checked=!!room?.launchObserve;const so=$('shortScoreOption'),sc=$('shortScoreMode');so.hidden=!lobby||room.duelExchange===true||room.launchObserve===true;so.style.display=so.hidden?'none':'';sc.disabled=so.hidden;sc.checked=!!room?.shortMode;const ro=$('shortOpponentOption'),rs=$('shortOpponent');ro.hidden=so.hidden||!room?.shortMode||room.chaos!==false||room.host!==ownId;ro.style.display=ro.hidden?'none':'';rs.disabled=ro.hidden;rs.value=dualShort()?'dual':room?.shortOpponent==='sentinel'?'sentinel':'pursuit';const co=$('centerTrialOption'),cc=$('centerTrial');co.hidden=ro.hidden||!dualShort();co.style.display=co.hidden?'none':'';cc.disabled=co.hidden;cc.checked=!!room?.centerTrial;const ao=$('coarseCutTrialOption'),ac=$('coarseCutTrial');ao.hidden=co.hidden||room?.centerTrial===true||room?.players?.find(p=>p.id===ownId)?.top!=='phoenix';ao.style.display=ao.hidden?'none':'';ac.disabled=ao.hidden;ac.checked=!!room?.coarseCutTrial;const ho=$('holdCutTrialOption'),hc=$('holdCutTrial');ho.hidden=ao.hidden;ho.style.display=ho.hidden?'none':'';hc.disabled=ho.hidden;hc.checked=!!room?.holdCutTrial;const go=$('forgeGateTrialOption'),gc=$('forgeGateTrial');go.hidden=ro.hidden||dualShort();go.style.display=go.hidden?'none':'';gc.disabled=go.hidden;gc.checked=!!room?.forgeGateTrial;const vo=$('survivalTrialOption'),vc=$('survivalTrial');vo.hidden=ro.hidden||dualShort()||room?.forgeGateTrial===true;vo.style.display=vo.hidden?'none':'';vc.disabled=vo.hidden;vc.checked=!!room?.survivalTrial;const sr=room?.shortMode&&room.status!=='lobby'?room.code+':'+room.round:null;if(sr!==shortRound){shortGatePaint=null;shortGateEvent=null;shortRound=sr;shortVisible=sr?{...(room.shortScore?.points||{})}:null;}syncShortScore();
 if(lobby&&panel.parentNode!==dock)dock.append(panel);
 else if(!lobby&&panel.parentNode===dock)home.after(panel);
 const key=duel?room.code+':'+room.round:null;if(key!==duelWitness.key){duelWitness={key,normal:null,heavy:null,return:null,exit:null};$('duelCause').textContent='';}
}
const routeMode=()=>Object.keys(roomRoutes()).find(k=>Object.keys(roomRoutes()[k]).every(n=>launch[n]===roomRoutes()[k][n]))||'custom';
const routeName=k=>({central:'中央 +35°',side:'側槽 −30°',bank:'借墩折返',gap:'穿過墩間'})[k]||'原發射';
// True initial heading from physics3d.create, shown only as a short
// engraving at the player's spawn. Never draw a predicted trajectory.
function vortexLaunchPlate(angle){
 const theta=-Math.PI/2+.48,x=1.92*Math.cos(theta)*40,y=1.92*Math.sin(theta)*40,h=.48+angle*Math.PI/180;
 const dx=Math.cos(h),dy=Math.sin(h),nx=-dy,ny=dx;
 const tick=[[-8,-8],[0,-8],[0,8],[-8,8]].map(([a,b])=>[x+a*dx+b*nx,y+a*dy+b*ny].join(',')).join(' ');
 const mark=[[-1,-3],[66,-3],[66,3],[-1,3]].map(([a,b])=>[x+a*dx+b*nx,y+a*dy+b*ny].join(',')).join(' ');
 return '<svg class="vortex-route-plate" viewBox="-246 -246 492 492" aria-hidden="true"><circle r="230" fill="#293438" stroke="#607075" stroke-width="5"/><path d="M225 44 A230 230 0 0 1 44 225 M-44 225 A230 230 0 0 1 -225 44 M-225 -44 A230 230 0 0 1 -44 -225 M44 -225 A230 230 0 0 1 225 -44" fill="none" stroke="#859395" stroke-width="15"/><path d="M-35 -225 H35 M-35 225 H35" stroke="#c1a16b" stroke-width="12" stroke-dasharray="10 7"/><path d="M-220 0 H-241 M220 0 H241" stroke="#8da7aa" stroke-width="24"/><g fill="#718084" stroke="#baa17c" stroke-width="4"><circle cx="-112" cy="-94" r="16.8"/><circle cx="112" cy="94" r="16.8"/><circle cx="-144" cy="94" r="15.2"/><circle cx="112" cy="-86" r="15.2"/></g><polygon points="'+tick+'" fill="#1a2225" stroke="#ead9b8" stroke-width="4"/><polygon points="'+mark+'" fill="#d8c49a"/><circle cx="'+x+'" cy="'+y+'" r="11" fill="#c16b49" stroke="#f0d7a6" stroke-width="4"/></svg>';
}
function syncOpeningRoute(){
 const panel=$('launchRoutePanel'),select=$('launchRoute');if(!panel||!select)return;
 const vortex=room?.arena==='vortex',visible=room?.status==='lobby'&&!room.practice&&(room.arena==='colosseum'||vortex&&rivalDuel());
 panel.classList.toggle('hidden',!visible);select.disabled=!visible;
 const mode=routeMode();
 const choices=$('duelOpeningChoices'),kind=vortex?'vortex':'colosseum';
 if(panel.dataset.arena!==kind){
  panel.dataset.arena=kind;panel.querySelector('label').textContent=(vortex?'深淵漩渦':'王者競技場')+' · 起手路線';
  select.innerHTML=vortex?'<option value="custom">自訂發射</option><option value="bank">借墩折返 · −35°</option><option value="gap">穿過墩間 · 0°</option>':'<option value="custom">自訂發射</option><option value="central">中央切入 · +35°</option><option value="side">側導槽迴旋 · −30°</option>';
  choices.innerHTML=vortex?'<button type="button" data-route="bank" aria-pressed="false">'+vortexLaunchPlate(-35)+'<span><strong>借墩折返</strong><small>−35° · 朝東北墩</small></span></button><button type="button" data-route="gap" aria-pressed="false">'+vortexLaunchPlate(0)+'<span><strong>穿過墩間</strong><small>0° · 朝東側空隙</small></span></button>':'<button type="button" data-route="central" aria-pressed="false"><strong>中央切入</strong><small>+35° · 面向中央直接交鋒</small></button><button type="button" data-route="side" aria-pressed="false"><strong>側導槽迴旋</strong><small>−30° · 借外側導槽回場</small></button>';
 }
 select.value=mode;if(choices){choices.classList.toggle('hidden',!visible||!rivalDuel()||!!room?.shortMode);for(const b of choices.querySelectorAll('button')){b.classList.toggle('chosen',b.dataset.route===mode);b.setAttribute('aria-pressed',String(b.dataset.route===mode));}}select.classList.toggle('duel-native-hidden',visible&&rivalDuel());select.disabled=!visible||!!room?.shortMode;$('launchRouteHint').textContent=room?.shortMode?'短局直接場內接戰；不使用發射路線。':mode==='bank'?'100% · −35° · 中央道｜朝墩借力，可能較早折返，也可能被截。':mode==='gap'?'100% · 0° · 中央道｜朝兩墩空隙，保留外線；不保證避碰。':mode==='central'?'100% · +35° · 中央道｜向中央切入，爭取早期接觸。':mode==='side'?'100% · −30° · 右道｜向外側起步，嘗試入槽再回場。':'保留手動發射設定；兩條預設皆不保證路徑或命中。';
}
function syncGarageControls(){
 if(!els.launchPower)return;
 els.launchPower.value=String(launch.power);els.launchAngle.value=String(launch.angle);els.launchLane.value=String(launch.lane);
 els.launchPowerValue.textContent=launch.power+'%';els.launchAngleValue.textContent=launch.angle+'°';syncOpeningRoute();
 els.paintSelect.value=build.paint||getTop(selected)?.color||'#ff613f';
}
function applyGarage(){saveBuild();try{localStorage.setItem('spinbreak-launch-v9',JSON.stringify(launch));}catch{}
 syncGarageControls();updateBuildInfo();renderRoster();renderProfile();
 if(room?.status==='lobby')send({t:'set',top:selected,build,launch,name:els.playerName.value});
}
els.paintSelect.addEventListener('input',()=>{if(room?.status==='playing'||room?.practice)return;build.paint=els.paintSelect.value;applyGarage();});
els.paintReset.addEventListener('click',()=>{if(room?.status==='playing'||room?.practice)return;build.paint=null;applyGarage();});
for(const id of ['launchPower','launchAngle','launchLane'])els[id].addEventListener('input',()=>{
 if(room?.status==='playing'||room?.practice){syncGarageControls();return;}
 launch={power:+els.launchPower.value,angle:+els.launchAngle.value,lane:+els.launchLane.value};applyGarage();
});
$('shortScoreMode').addEventListener('change',e=>{if(productDuel()&&room.status==='lobby'&&!room.duelExchange&&!room.launchObserve)send({t:'short_score',enabled:e.target.checked});});
$('shortOpponent').addEventListener('change',e=>{if(productDuel()&&room.shortMode&&room.status==='lobby'&&room.chaos===false&&room.host===ownId)send({t:'short_opponent',id:e.target.value});});
$('survivalTrial').addEventListener('change',e=>{if(room?.shortMode&&!dualShort()&&room.status==='lobby'&&room.host===ownId)send({t:'survival_trial',enabled:e.target.checked});});
$('forgeGateTrial').addEventListener('change',e=>{if(room?.shortMode&&!dualShort()&&room.status==='lobby'&&room.host===ownId)send({t:'forge_gate_trial',enabled:e.target.checked});});
$('holdCutTrial').addEventListener('change',e=>{if(dualShort()&&room.status==='lobby'&&room.host===ownId)send({t:'hold_cut_trial',enabled:e.target.checked});});
$('coarseCutTrial').addEventListener('change',e=>{if(dualShort()&&room.status==='lobby'&&room.host===ownId)send({t:'coarse_cut_trial',enabled:e.target.checked});});
$('centerTrial').addEventListener('change',e=>{if(dualShort()&&room.status==='lobby'&&room.host===ownId)send({t:'center_trial',enabled:e.target.checked});});
$('launchObserve').addEventListener('change',e=>{if(productDuel()&&room.status==='lobby'&&!room.duelExchange)send({t:'launch_observe',enabled:e.target.checked});});
$('duelOpeningChoices').addEventListener('click',e=>{const b=e.target.closest('button[data-route]');if(!b||!rivalDuel()||room.status!=='lobby')return;$('launchRoute').value=b.dataset.route;$('launchRoute').dispatchEvent(new Event('change'));});
$('launchRoute').addEventListener('change',()=>{if(room?.status!=='lobby'||room.practice||!(room.arena==='colosseum'||room.arena==='vortex'&&rivalDuel())){syncOpeningRoute();return;}const preset=roomRoutes()[$('launchRoute').value];if(preset){launch={...preset};applyGarage();}else syncOpeningRoute();});
const presetStorage='spinbreak-presets-v9';
function readPresets(){try{return JSON.parse(localStorage.getItem(presetStorage)||'{}')||{};}catch{return {};}}
els.presetSave.addEventListener('click',()=>{const p=readPresets();p[els.presetSelect.value]={top:selected,build:{...build},launch:{...launch}};try{localStorage.setItem(presetStorage,JSON.stringify(p));notify('已儲存配裝 '+(+els.presetSelect.value+1));}catch{notify('瀏覽器無法儲存配裝');}});
els.presetLoad.addEventListener('click',()=>{if(room?.status==='playing'||room?.practice){notify('請在一般房的下一回合換裝');return;}const p=readPresets()[els.presetSelect.value];if(!p){notify('這個欄位還沒有配裝');return;}if(tops.some(t=>t.id===p.top))selected=p.top;build={ratchet:p.build?.ratchet||'wide7',bit:p.build?.bit||'taper',core:p.build?.core||'alloy',paint:p.build?.paint||null};launch={power:+p.launch?.power||85,angle:+p.launch?.angle||0,lane:+p.launch?.lane||0};renderBuildOptions();applyGarage();notify('已套用配裝 '+(+els.presetSelect.value+1));});
syncGarageControls();
els.typeFilters.addEventListener('click',e=>{const b=e.target.closest('[data-filter]');if(!b)return;filter=b.dataset.filter;for(const x of els.typeFilters.querySelectorAll('[data-filter]'))x.classList.toggle('active',x===b);renderRoster();});
function renderArenaOptions(){els.arenaSelect.innerHTML=arenas.map(a=>`<option value="${a.id}">${a.name}</option>`).join('');}
function showMsg(s,type=''){els.roomMessage.textContent=s;els.roomMessage.className='room-message '+type;}
function renderLobby(){syncQuadTrial();syncCastTrial();syncPullTrial();syncFortressQuad();syncFoxCut();syncRingBreak();syncFortressMark();if(room?.status!=='playing'||!room?.shortMode){const b=$('burstKeyText');if(b)b.textContent='必殺技';}syncProductDuel();const preview=!!room?.shortMode;window.SPINBREAK_PREVIEW_2D=preview;const glStage=$('stage3d');if(preview){els.stage.style.visibility='visible';if(glStage)glStage.style.visibility='hidden';}else if(window.SPIN3D_READY){els.stage.style.visibility='hidden';if(glStage)glStage.style.visibility='visible';}const tip=$('battleTip');const targetHelp=$('touchController')?.querySelector('.target-zone span');if(targetHelp)targetHelp.textContent=preview?'爆旋不鎖敵 · 點按沿慣性，拖曳定向':'點對手鎖定；衝鋒鍵拖曳切入';if(tip)tip.textContent=room?.shortMode?'私人 2D｜SPACE 沿慣性爆旋；方向＋SPACE 定向。手機點按沿慣性、拖曳定向；K 反震。':'SPACE 直追；WASD／方向鍵＋SPACE 定向切入。手機點按衝鋒直追，拖曳方向後放開切入；槽內方向＋衝鋒可預備一次。';if(room?.status==='lobby'||!room){els.fightHud.innerHTML='';els.arenaRosterStatus.textContent='';}document.body.classList.toggle('pure-competition',room?.chaos===false);els.stageFrame.classList.toggle('playing',room?.status==='playing');els.touchController?.classList.toggle('active',room?.status==='playing');updateBattleLayout(room?.status==='playing');const inRoom=!!room;const isHost=inRoom&&room.host===ownId;const paceVisible=!!(isHost&&room.status==='lobby'&&!room.practice&&room.arena==='vortex'&&room.players.length===1&&room.bots===1);els.openingPacePanel.classList.toggle('hidden',!paceVisible);els.openingPace.disabled=!paceVisible;els.openingPace.value=room?.openingPace==='read'?'read':'original';const exchangeVisible=!!(isHost&&room.status==='lobby'&&rivalDuel());els.duelExchangePanel.classList.toggle('hidden',!exchangeVisible);els.duelExchange.disabled=!exchangeVisible;els.duelExchange.checked=room?.duelExchange===true;els.roomCode.textContent=room?.code||'-----';els.lobbyHeading.textContent=inRoom?(room.status==='lobby'?'挑戰者集結中':room.status==='playing'?'戰鬥進行中':'本局對戰結束'):'尚未加入房間';els.lobbyStatus.textContent=room?.status==='playing'?'FIGHT':room?.status==='results'?'RESULT':'WAITING';els.btnStart.disabled=!(isHost&&room.status==='lobby'&&room.players.length+room.bots>=2&&room.players.every(p=>p.connected!==false));els.btnStart.classList.toggle('hidden',!isHost||room.status!=='lobby');els.btnAgain.disabled=!(isHost&&room.status==='results'&&!room.practice&&!rematchPending&&status==='online');els.btnAgain.classList.toggle('hidden',!isHost||room.status!=='results'||!!room.practice);els.btnLeave.classList.toggle('hidden',!inRoom);els.arenaSelect.disabled=!isHost||room.status!=='lobby';els.chaosSelect.disabled=!isHost||room.status!=='lobby';els.chaosSelect.value=room?.chaos===false?'off':'on';els.botCount.disabled=!isHost||room.status!=='lobby';els.btnCopy.disabled=!inRoom;els.btnShare.disabled=!inRoom;els.arenaSelect.value=room?.arena||'colosseum';els.arenaDescription.textContent=getArena(room?.arena)?.desc||'每座競技場都有不同的規則。';els.stageTitle.innerHTML=escapeHTML(getArena(room?.arena)?.name||'王者競技場')+(rivalDuel()?' <span>· 宿敵對決 / 1V1</span>':' <span>· ARENA</span>');els.btnAgain.textContent=rivalDuel()?'返回大廳 · 調整對戰':'重新選角 / 再戰一場';if(room){const maxBots=Math.max(0,4-room.players.length);els.botCount.innerHTML=Array.from({length:maxBots+1},(_,n)=>`<option value="${n}">${n} 位</option>`).join('');els.botCount.value=String(Math.min(room.bots,maxBots));}
 els.participants.innerHTML=inRoom?room.players.map((p,i)=>{const t=getTop(p.top);return `<div class="participant"><span class="p-number">0${i+1}</span><div class="p-detail"><strong>${escapeHTML(p.name)}${p.id===ownId?' (你)':''}</strong><small>${escapeHTML(t?.name||'未知陀螺')} · ${escapeHTML(partCode('ratchets',p.build?.ratchet))} / ${escapeHTML(partCode('bits',p.build?.bit))}${p.id===room.host?' · 房主':''}</small></div><span class="p-tag ${p.connected===false?'disconnected':''}">${p.connected===false?'重連中':'READY'}</span></div>`;}).join('')+Array.from({length:room.bots},(_,i)=>`<div class="participant"><span class="p-number">AI</span><div class="p-detail"><strong>AI 對手 #${i+1}</strong><small>自動選角 · 智慧對戰</small></div><span class="p-tag">CPU</span></div>`).join(''):'<div class="placeholder-person">◎ 建立房間，準備開戰</div>';
 if(room?.status==='lobby'){els.roundState.textContent='STANDBY';els.gameTimer.textContent='01:30';}if(room?.status==='results')els.roundState.textContent='FINISHED';updateRosterStatus();renderPractice();syncOpeningRoute();if(room?.status==='playing'&&hintRound===room.code+':'+room.round&&lastHudUpdate===-Infinity)entryBounds('entry-room-complete');
}
els.btnCreate.addEventListener('click',()=>{if(status!=='online'||boot?.state.catalog!=='ready'){showMsg('請先完成伺服器連線及陀螺選單載入','error');return;}try{localStorage.setItem('spinbreak-player-name',els.playerName.value);}catch{}send({t:'create',name:els.playerName.value,top:selected,build,launch});});
els.btnJoin.addEventListener('click',()=>{if(status!=='online'||boot?.state.catalog!=='ready'){showMsg('請先完成伺服器連線及陀螺選單載入','error');return;}const code=els.roomInput.value.toUpperCase().trim();if(code.length!==5){showMsg('請輸入五位房間代碼','error');return;}try{localStorage.setItem('spinbreak-player-name',els.playerName.value);}catch{}send({t:'join',code,name:els.playerName.value,top:selected,build,launch});});
els.roomInput.addEventListener('keydown',e=>{if(e.key==='Enter')els.btnJoin.click();});
els.btnStart.addEventListener('click',()=>{els.btnStart.blur();if(!audioOn&&soundEngine){audioOn=soundEngine.enable();els.soundText.textContent=audioOn?'音效開':'音效關';}send({t:'start'});});els.btnAgain.addEventListener('click',()=>requestRematch());els.btnLeave.addEventListener('click',()=>{if(room?.practice){requestPracticeExit();return;}clearRematch();send({t:'leave'});clearSession();room=null;latest=null;vis={};trails={};renderLobby();showOverlay('準備好燃燒鬥志了嗎？','建立房間即可與 AI 對戰，或邀請朋友加入 2～4 人競技','立即開始對戰',()=>els.btnCreate.click());});
els.duelExchange.addEventListener('change',()=>send({t:'duel_exchange',enabled:els.duelExchange.checked}));els.openingPace.addEventListener('change',()=>send({t:'opening_pace',mode:els.openingPace.value}));els.arenaSelect.addEventListener('change',()=>send({t:'arena',id:els.arenaSelect.value}));els.chaosSelect.addEventListener('change',()=>send({t:'chaos',enabled:els.chaosSelect.value==='on'}));els.botCount.addEventListener('change',()=>send({t:'bots',count:+els.botCount.value}));els.playerName.addEventListener('change',()=>{if(room?.status==='lobby')send({t:'set',top:selected,build,launch,name:els.playerName.value});});
function inviteLink(){const url=new URL(location.href);url.search='';url.hash='';url.searchParams.set('room',room.code);return url.toString();}
async function copyInvite(){if(!room)return;const link=inviteLink();try{await navigator.clipboard.writeText(link);notify('邀請連結已複製，可傳給朋友');}catch{window.prompt('長按並複製這個邀請網址：',link);}}
els.btnCopy.addEventListener('click',copyInvite);
els.btnShare.addEventListener('click',async()=>{
 if(!room)return;const url=inviteLink();
 if(navigator.share){try{await navigator.share({title:'SPIN//BREAK 陀螺對戰邀請',text:`快來加入我的戰鬥陀螺房間 ${room.code}！`,url});return;}catch(e){if(e.name==='AbortError')return;}}
 await copyInvite();
});
if(queryRoom){els.roomInput.value=queryRoom;showMsg('已讀取朋友的邀請：'+queryRoom);}
function showOverlay(title,subtitle,buttonText,action){els.centerOverlay.classList.remove('hidden');els.centerOverlay.classList.toggle('match-results',room?.status==='results');els.centerOverlay.classList.remove('duel-results','short-rematch');els.centerOverlay.innerHTML=`<div class="overlay-heading">${title}</div><div class="overlay-sub">${subtitle}</div><button class="primary-btn big-btn" id="dynamicOverlayBtn">${buttonText} <span>↗</span></button>`;els.centerOverlay.querySelector('#dynamicOverlayBtn').onclick=action;}
function hideOverlay(){els.centerOverlay.classList.add('hidden');}
els.overlayPlay.addEventListener('click',()=>els.btnCreate.click());
function notify(s,opening=false){if(!opening&&!combatText&&room?.status==='playing')return;els.eventToast.textContent=s;els.eventToast.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>els.eventToast.classList.remove('show'),2300);}
function banner(s){if(!combatText)return;els.impactBanner.textContent=s;els.impactBanner.classList.add('show');clearTimeout(bannerTimer);bannerTimer=setTimeout(()=>els.impactBanner.classList.remove('show'),900);}
function log(s){logEntries.unshift(s);logEntries=logEntries.slice(0,18);els.combatLog.innerHTML=logEntries.map(x=>`<div class="log-line">${escapeHTML(x)}</div>`).join('');}
// One short floor-plane thermal front from the authoritative cast centre.
const blastTraceEnabled=true;
let blastHeatMark=null;
function acceptBlastHeat(m){
 const b=m.blastHeat;
 if(!room?.shortMode||!productDuel()||m.kind!=='skill'||m.round!==room.round||m.id!==ownId||!b||![b.x,b.y,b.radius,m.at].every(Number.isFinite)||b.radius<=0||!Array.isArray(b.pushed))return;
 const key=room.code+':'+room.round;
 if(blastHeatMark?.key===key&&blastHeatMark.seq===m.seq)return;
 const pushed=b.pushed.filter(q=>q.id!==m.id&&Array.isArray(q.dv)&&q.dv.length===3&&q.dv.every(Number.isFinite)&&Math.hypot(...q.dv)>.01&&Number.isFinite(q.x)&&Number.isFinite(q.y));
 blastHeatMark={key,seq:m.seq,at:m.at,x:b.x,y:b.y,radius:b.radius,pushed};
 // A real radial impulse is not a body collision. Do not synthesize a hit
 // event, score, recoil or flash. Reuse the short metallic sound only if pushed.
 if(pushed.length)playEffect('stance_impact',{...m,x:pushed[0].x,y:pushed[0].y,otherId:pushed[0].id,amount:115,blastPush:true});
}
function drawBlastHeat(visual){
 const m=blastHeatMark;
 if(!room?.shortMode||!productDuel()||!m||m.key!==room.code+':'+room.round||!Number.isFinite(visual?.time))return null;
 const age=visual.time-m.at;if(age<-.005||age>=.24)return null;
 const t=Math.max(0,age),u=Math.min(1,t/.16),r=22+(m.radius-22)*(1-(1-u)*(1-u)),alpha=t<.16?1-.38*u:Math.max(0,.62*(1-(t-.16)/.08));
 ctx.save();ctx.translate(CX+m.x,CY+m.y);ctx.lineCap='butt';
 // The narrow, broken metal front reaches the exact server range. No area
 // fill, smoke, glow, camera effects, extrapolated hit or over-rotor layer.
 for(let i=0;i<10;i++){
  const a=i*TAU/10+.09,b=a+TAU/10*.78;
  ctx.globalAlpha=alpha*.9;ctx.strokeStyle='#362b29';ctx.lineWidth=5;ctx.beginPath();ctx.arc(0,0,r,a,b);ctx.stroke();
  ctx.globalAlpha=alpha;ctx.strokeStyle='#c37c49';ctx.lineWidth=2.8;ctx.beginPath();ctx.arc(0,0,r,a,b);ctx.stroke();
  ctx.globalAlpha=alpha*.7;ctx.strokeStyle='#e5c39c';ctx.lineWidth=1;ctx.beginPath();ctx.arc(0,0,Math.max(1,r-1),a+.025,b-.025);ctx.stroke();
 }
 ctx.restore();return {seq:m.seq,age:t,radius:m.radius,front:r,center:{x:m.x,y:m.y},pushed:m.pushed.map(q=>q.id),layer:'floor-before-rotors'};
}
// Single amber metallic gouge, offset beyond the pushed rotor silhouette.
// The receipt supplies the impulse direction; rendered rotor position supplies
// only placement. No simulated movement, contact, extra sound or particles.
function drawBlastTrace(visual){
 const m=blastHeatMark;
 if(!blastTraceEnabled||!room?.shortMode||!productDuel()||!m||m.key!==room.code+':'+room.round||!Number.isFinite(visual?.time))return [];
 const age=visual.time-m.at,life=.32;
 if(age<-.005||age>=life)return [];
 const t=Math.max(0,age),alpha=t<.19?1:Math.max(0,(life-t)/(life-.19)),marks=[];
 for(const q of m.pushed){
  const p=visual.fighters?.find(f=>f.id===q.id&&f.alive&&!f.launchPending);
  const len=Math.hypot(q.dv[0],q.dv[2]);
  if(!p||len<.01)continue;
  const nx=q.dv[0]/len,ny=q.dv[2]/len;
  // One tapered cut, drawn below both rotors, outside the 22px body.
  ctx.save();ctx.translate(CX+p.x,CY+p.y);ctx.rotate(Math.atan2(ny,nx));ctx.globalAlpha=alpha;
  ctx.beginPath();ctx.moveTo(28,0);ctx.lineTo(36,-4.5);ctx.lineTo(62,-1);ctx.lineTo(54,4);ctx.lineTo(35,3);ctx.closePath();
  ctx.fillStyle='#503722';ctx.fill();ctx.strokeStyle='#362b29';ctx.lineWidth=1.5;ctx.stroke();
  ctx.beginPath();ctx.moveTo(31,0);ctx.lineTo(39,-2);ctx.lineTo(59,-.5);ctx.lineTo(52,1.8);ctx.lineTo(38,1.7);ctx.closePath();ctx.fillStyle='#c98a43';ctx.fill();
  ctx.beginPath();ctx.moveTo(36,-1.2);ctx.lineTo(54,-.7);ctx.strokeStyle='#f0c27b';ctx.lineWidth=1.2;ctx.stroke();
  ctx.restore();marks.push({seq:m.seq,id:q.id,age:t,heading:[nx,ny],center:{x:p.x,y:p.y},start:28,end:62,alpha,layer:'floor-before-rotors'});
 }
 return marks;
}
// One contact-local steel glint, only from a consumed server guard receipt.
let fortressMark=null;
// RC1.182: retain only a receipt-proven closure through this round's results.
// Never infer success from fortressUsed, a missing armed flag, cooldown, KO,
// or a new snapshot. No server or collision changes.
function syncFortressMark(){
 if(fortressMark&&(fortressMark.key!==room?.code+':'+room?.round||!(room?.status==='playing'||fortressMark.quad&&room?.status==='results')))fortressMark=null;
}
function fortressLatchState(p,poseTime){
 if(!fortressQuadTrial()||!['playing','results'].includes(room?.status)||p?.id!==ownId||p.top!=='behemoth'||p.fortressQuad!==true||!Number.isFinite(poseTime))return null;
 const mark=fortressMark;
 if(mark?.quad&&mark.key===room.code+':'+room.round&&mark.owner===p.id&&poseTime>=mark.at-.005)return 'closed';
 return room.status==='playing'&&p.alive&&!p.actionBlocked&&p.fortressArmed===true?'armed':null;
}
function acceptFortressHit(m){
 const h=m.fortressHit;
 if(!(h?.quad===true?fortressQuadTrial()&&['playing','results'].includes(room?.status)&&!m.counterBy:room?.shortMode&&productDuel())||m.kind!=='hit'||m.round!==room.round||h?.owner!==ownId||![m.x,m.y,m.at,h.trim,h.retreat].every(Number.isFinite)||h.trim<=0||h.retreat<=0||!Array.isArray(h.normal)||h.normal.length!==2||!h.normal.every(Number.isFinite)||![m.id,m.otherId].includes(h.owner)||![m.id,m.otherId].includes(h.attacker)||h.attacker===h.owner)return;
 const key=room.code+':'+room.round;if(fortressMark?.key===key&&fortressMark.seq===m.seq)return;
 const pt=h.quad===true?h.point:null;if(h.quad===true&&(!pt||![pt.x,pt.y].every(Number.isFinite)))return;
 fortressMark={key,seq:m.seq,at:m.at,x:pt?.x??m.x,y:pt?.y??m.y,normal:h.normal,owner:h.owner,quad:h.quad===true};
}
function drawFortressHit(visual){
 const h=fortressMark;if(!h||!(h.quad?fortressQuadTrial()&&room?.status==='playing':room?.shortMode)||h.key!==room.code+':'+room.round||!Number.isFinite(visual?.time))return null;
 const age=visual.time-h.at;if(age<-.005||age>=.36)return null;
 const a=Math.max(0,age),phase=a<.13?'fold':'scar',alpha=a<.28?1:Math.max(0,(.36-a)/.08);
 // Anchor to the authoritative contact, never to a moving rotor. The normal
 // points from the attacker toward the defender. Draw below rotor bodies.
 ctx.save();
 // Preserve the north/south exit mouths, even if the contact is beside one.
 ctx.beginPath();ctx.rect(0,0,W,H);ctx.rect(CX-52,CY-300,104,84);ctx.rect(CX-52,CY+216,104,84);if(h.quad){ctx.rect(CX-310,CY-52,94,104);ctx.rect(CX+216,CY-52,94,104);}ctx.clip('evenodd');
 ctx.translate(CX+h.x,CY+h.y);ctx.rotate(Math.atan2(h.normal[1],h.normal[0]));
 ctx.globalAlpha=alpha;ctx.lineJoin='miter';ctx.lineCap='butt';
 if(phase==='fold'){
  // A hard, paired steel fold: bright leading edge facing the blow, dark
  // backing on the defender side. No glow, particles, or expanding ring.
  for(const side of [-1,1]){
   ctx.save();ctx.scale(1,side);
   ctx.beginPath();ctx.moveTo(-9,24);ctx.lineTo(2,17);ctx.lineTo(7,9);ctx.lineTo(3,3);ctx.lineTo(-3,5);ctx.lineTo(-1,10);ctx.lineTo(-6,15);ctx.lineTo(-13,20);ctx.closePath();
   ctx.fillStyle='#52758a';ctx.fill();ctx.strokeStyle='#152630';ctx.lineWidth=2.6;ctx.stroke();
   ctx.beginPath();ctx.moveTo(-12,21);ctx.lineTo(-4,15);ctx.lineTo(2,9);ctx.lineTo(-2,5);ctx.strokeStyle='#edfaff';ctx.lineWidth=3.2;ctx.stroke();ctx.restore();
  }
 }else{
  // Same fixed contact point and direction; one short, sharply bent scrape.
  // Hold the contrast, then disappear without sliding after either fighter.
  ctx.beginPath();ctx.moveTo(-9,-23);ctx.lineTo(1,-15);ctx.lineTo(5,-6);ctx.lineTo(5,6);ctx.lineTo(1,15);ctx.lineTo(-9,23);
  ctx.strokeStyle='#172a36';ctx.lineWidth=7;ctx.stroke();
  ctx.strokeStyle='#779aaf';ctx.lineWidth=4.2;ctx.stroke();
  ctx.translate(-1.6,0);ctx.strokeStyle='#e7f8ff';ctx.lineWidth=2.2;
  ctx.beginPath();ctx.moveTo(-9,-22);ctx.lineTo(1,-14);ctx.lineTo(5,-6);ctx.lineTo(5,6);ctx.lineTo(1,14);ctx.lineTo(-9,22);ctx.stroke();
 }
 ctx.restore();return {seq:h.seq,owner:h.owner,age:a,x:h.x,y:h.y,phase};
}
function handleEvent(m){const pull=pullFX.accept(m,room,ownId,pullTrial());if(pull&&pull.seq!==pullMark?.seq)pullMark=pull;if(m.kind==='forge_gate_warning'||m.kind==='forge_gate_open'){if(room?.forgeGateTrial&&m.round===room.round)playEffect(m.kind==='forge_gate_open'?'stance_impact':'gate_score',{...m,amount:80});return;}acceptFortressHit(m);if(room?.shortMode&&m.kind==='ko'&&m.shortGate&&m.gateConfirmed===true&&m.round===room.round&&shortGateEvent?.seq!==m.seq){shortGateEvent=m;}if(room?.shortMode&&m.scoreAward){shortVisible={...shortVisible,[m.scoreAward.id]:m.scoreAward.points};syncShortScore();}witnessDuel(m);window.dispatchEvent(new CustomEvent('spinbreak-impact',{detail:m}));if(m.kind==='duel_windup'){playEffect('duel_windup',m);return;}if(m.kind==='rail_exit'){if(m.id===ownId&&room?.arena==='colosseum'&&!room.practice&&m.railExit===true)playEffect('rail_exit',m);return;}log(m.msg);if(m.kind==='start'){gameOverShown=false;banner('LET IT RIP!');hideOverlay();playEffect('start',m);if(room?.shortMode&&productDuel()&&room.chaos===false)notify(dualShort()?'烈焰機神＋堡壘機神':room.shortOpponent==='sentinel'?'堡壘機神 · 中央巡防，近身迎撞':'烈焰機神 · 主動追撞',true);return;}const f=latest?.fighters?.find(x=>x.id===m.id);if((f||Number.isFinite(m.x))&&!['colosseum','vortex'].includes(room?.arena)){const t=getTop(f?.top);const fx=m.x??f?.x,fy=m.y??f?.y;spawnBurst(fx,fy,t?.color||'#ff8749',m.kind==='skill'?45:m.kind==='charge'?42:m.kind==='hit'?34:20,m.kind==='hit'?Math.max(100,m.amount*.9):120);shockwaves.push({x:fx,y:fy,r:10,life:m.kind==='hit'?.7:m.kind==='skill'?1.2:.5,max:m.kind==='hit'?.7:m.kind==='skill'?1.2:.5,c:t?.color||'#ffaa55'});}if(m.kind==='anomaly_warning'){notify(m.msg);banner('ARENA WARNING!');playEffect('warning',m);return;}if(m.kind==='anomaly_start'){notify(m.msg);banner('ARENA CHAOS!');shake=8;playEffect('anomaly',m);return;}if(m.kind==='anomaly_end'){notify(m.msg);return;}if(m.kind==='counter_ready'&&room?.shortMode){playEffect('counter_ready',m);return;}if(m.kind==='counter_success'){if(!window.SPINBREAK_CUES?.feedback?.(m.seq)?.deferCounterSound){banner('PERFECT COUNTER!');if(!['colosseum','vortex'].includes(room?.arena))shake=12;playEffect('counter',m);}}if(m.kind==='precision'){banner('強力碰撞');}if(m.kind==='skill'){notify(m.msg);banner('BURST!!');if(!['colosseum','vortex'].includes(room?.arena)){shake=6;flash=.2;}playEffect('skill',m);acceptBlastHeat(m);}else if(m.kind==='charge'){if(room?.arena!=='vortex'||combatText)banner(m.spinSmash?'爆旋重擊！':'EXTREME CHARGE!');if(!['colosseum','vortex'].includes(room?.arena)){shake=10;flash=.2;}playEffect('charge',m);}else if(m.kind==='ko'){if(m.id===ownId){notify(`你的陀螺已淘汰：${m.msg}`);banner('你已淘汰');}else{notify(m.msg);banner(m.msg.includes('場外')?'RING OUT!':'SPIN FINISH!');}if(!['colosseum','vortex'].includes(room?.arena)){shake=15;flash=.5;}playEffect('ko',m);}else if(m.kind==='hit'){if(m.impactTier==='heavy'&&(room?.arena!=='vortex'||combatText)){banner(m.critical?'強力碰撞！':'重擊！');}playEffect('hit',m);}else if(m.kind==='wall'){if(m.impactTier==='heavy'&&!['colosseum','vortex'].includes(room?.arena))shake=Math.max(shake,5);playEffect('wall',m);}else if(m.kind==='rail'){notify('外圈通道 · 加速準備！');if(!['colosseum','vortex'].includes(room?.arena)){shake=7;playEffect('skill');}else if(room.practice)playEffect('skill');}else if(m.kind==='return'){banner('RAIL RETURN!');if(!['colosseum','vortex'].includes(room?.arena))shake=9;playEffect('charge',m);}}
// Read only the current authoritative room result; never consult buffered
// collision events, previous-round UI state or inferred skill causality.
function shortResultReason(r,own){
 const neutral='本局結束，依結果結算',s=r?.shortScore,o=s?.outcome,rows=r?.results;
 if(r?.status!=='results'||!r.shortMode||r.arena!=='colosseum'||r.practice||r.players?.length!==1||r.bots!==1||r.chaos!==false||r.players[0].id!==own||!Number.isInteger(r.round)||r.round<1||!o||!Array.isArray(rows)||rows.length!==2)return neutral;
 const ids=[own,'bot0'];if(own==='bot0'||!ids.every(id=>rows.filter(p=>p.id===id).length===1)||!s.points||Object.keys(s.points).length!==2||s.goal!==2||s.seconds!==20)return neutral;
 if(!rows.every(p=>Number.isInteger(p.points)&&p.points>=0&&p.points<=s.goal&&p.points===s.points[p.id]))return neutral;
 if(typeof o.draw!=='boolean'||(o.draw?o.winnerId!==null||rows.some(p=>p.rank!==1):!ids.includes(o.winnerId)||rows.some(p=>p.rank!==(p.id===o.winnerId?1:2))))return neutral;
 // The survival outcome is authoritative, not inferred from the score or RPM.
 if(o.reason==='survival'||o.reason==='double-stop'){
  if(r.survivalTrial!==true||r.shortGate||r.forgeGateExit||Object.values(s.points).some(n=>n>=s.goal))return neutral;
  const stopped=p=>['倒地停轉','停止轉動'].includes(p.reason);
  if(o.reason==='double-stop')return o.draw&&rows.every(stopped)?'雙方停轉，本局平手':neutral;
  const loser=rows.find(p=>p.id!==o.winnerId),winner=rows.find(p=>p.id===o.winnerId);
  if(o.draw||!winner||winner.reason!=='存活勝利'||!loser||!stopped(loser))return neutral;
  return (loser.id===own?'己方':'對手')+loser.reason+'，'+(winner.id===own?'己方':'對手')+'仍在場';
 }
 const same=s.points[own]===s.points.bot0,scoreWinner=same?null:s.points[own]>s.points.bot0?own:'bot0';
 if(o.reason!=='gate'&&(o.draw!==same||o.winnerId!==scoreWinner))return neutral;
 const koReasons=['倒地停轉','停止轉動','擊出場外'],kos=rows.filter(p=>koReasons.includes(p.reason));
 if(rows.some(p=>!koReasons.includes(p.reason)&&p.reason!==(o.draw?'平手':p.id===o.winnerId?'搶分勝利':'搶分落敗')))return neutral;
 const who=id=>id===own?'己方':'對手';
 if(o.reason==='goal'){
  if(o.draw||kos.length||s.points[o.winnerId]!==s.goal||!Array.isArray(s.awards))return neutral;
  const counts={[own]:0,bot0:0},seen=new Set();let prev=-Infinity;
  for(const a of s.awards){
   if(!a||!ids.includes(a.id)||!ids.includes(a.otherId)||a.id===a.otherId||typeof a.hitSeq!=='string'||!a.hitSeq||typeof a.chargeSeq!=='string'||!a.chargeSeq||seen.has(a.hitSeq)||seen.has(a.chargeSeq)||a.hitSeq===a.chargeSeq||![a.at,a.chargeAt,a.directionDot,a.approach].every(Number.isFinite)||a.at<prev||a.at<0||a.at>s.seconds+.0001||a.chargeAt<0||a.at<a.chargeAt||a.at-a.chargeAt>.7502||a.directionDot<=0||a.approach<=0||a.points!==counts[a.id]+1||a.points>s.goal)return neutral;
   if(Object.values(counts).some(n=>n===s.goal))return neutral;
   counts[a.id]++;seen.add(a.hitSeq);seen.add(a.chargeSeq);prev=a.at;
  }
  const last=s.awards.at(-1);if(!last||last.id!==o.winnerId||last.points!==s.goal||!ids.every(id=>counts[id]===s.points[id]))return neutral;
  return (last.id===own?'你':'對手')+'靠衝鋒撞擊拿到第 '+last.points+' 分';
 }
 if(o.reason==='time')return kos.length||Object.values(s.points).some(n=>n>=s.goal)?neutral:'時間到，依得分結算';
 if(o.reason!=='stopped'&&o.reason!=='gate'||kos.length!==1)return neutral;
 const p=kos[0];
 if(o.reason==='gate'){
  if(o.draw||p.id===o.winnerId||p.reason!=='擊出場外')return neutral;
  const g=r.shortGate,forge=r.forgeGateExit;
  if(g&&forge)return neutral;
  if(g){
   if(g.round!==r.round||g.id!==p.id)return neutral;
   if(['north','south'].includes(g.side)&&[g.x,g.y,g.at].every(Number.isFinite)&&g.at>=0&&g.at<=s.seconds+.0001&&Math.abs(g.x)<50&&Math.abs(g.y)>255.2&&g.side===(g.y>0?'south':'north')&&typeof g.seq==='string'&&g.seq)return who(p.id)+'從'+(g.side==='south'?'南門':'北門')+'出界';
  }
  // Forge trial receipt has no round field; never infer a named door from it.
  if(forge&&forge.id!==p.id)return neutral;
  return who(p.id)+'出界';
 }
 if(Object.values(s.points).some(n=>n>=s.goal)||r.shortGate||r.forgeGateExit)return neutral;
 return who(p.id)+(p.reason==='擊出場外'?'出界':p.reason==='倒地停轉'?'倒地停轉':'停止轉動')+'，依得分結算';
}
function showResults(results){syncReadableTrial();
 if(gameOverShown&&!els.centerOverlay.classList.contains('hidden'))return;if(room?.practice){gameOverShown=true;renderPractice();hideOverlay();return;}if(room?.shortMode&&(!dualShort()&&!room.shortScore?.outcome||!Array.isArray(results)||!results.length))return;if(!room?.shortMode||dualShort())gameOverShown=true;
 if(room?.shortMode&&room.shortScore?.outcome){const st=room.shortScore,o=st.outcome,iWon=o.winnerId===ownId;shortVisible={...st.points};syncShortScore();const privateResult=productDuel()&&room.bots===1&&room.chaos===false;const g=o.reason==='gate'?room.shortGate:null;const legacyWhy=o.reason==='gate'?(room.forgeGateExit?(room.forgeGateExit.id===ownId?'己方':'對手')+' · '+(room.forgeGateExit.side==='east'?'東鍛門':'西鍛門')+'出界':g&&['south','north'].includes(g.side)?(g.id===ownId?'己方':'對手')+' · '+(g.side==='south'?'南門':'北門')+'出界':'缺口出界 · 門位未確認'):o.reason==='goal'?'先取得 2 分':o.reason==='time'?'20 秒到時':'停轉結束 · 只比較得分';const why=privateResult?shortResultReason(room,ownId):legacyWhy;const rows=results.map(p=>'<div class="result-row '+(p.id===ownId?'own-result':'')+'"><b>'+p.points+'</b><span>'+escapeHTML(p.name)+(p.id===ownId?'（你）':'')+'</span><small>分</small></div>').join('');showOverlay(o.draw?'搶分短局 · 平手':iWon?'搶分短局 · 勝利':'搶分短局 · 落敗',(privateResult||o.reason==='gate'?'<p'+(o.reason==='gate'?' class="short-gate-result"':'')+'>'+ (o.reason==='gate'?'<strong>':'')+escapeHTML(why)+(o.reason==='gate'?'</strong>':'')+'</p>':'')+'<div class="result-list">'+rows+'</div>'+(privateResult||o.reason==='gate'?'':'<p>'+escapeHTML(why)+'</p>'),'原配裝再戰',()=>{const mine=shortRematchChoice();if(mine)requestShortRematch(mine.top);});els.centerOverlay.classList.add('duel-results');const mine=shortRematchChoice(),original=$('dynamicOverlayBtn');if(mine){els.centerOverlay.classList.add('short-rematch');original.innerHTML='<strong>原配裝再戰 · '+escapeHTML(getTop(mine.top)?.name||'目前陀螺')+'</strong><small>'+escapeHTML(shortJDescription(mine.top))+'</small>';const swap=mine.top==='behemoth'?'phoenix':mine.top==='phoenix'?'behemoth':null;if(swap){const b=document.createElement('button');b.type='button';b.id='shortSwapBtn';b.className='secondary-btn duel-alternate';b.innerHTML='<strong>換陀螺再戰 · '+escapeHTML(getTop(swap).name)+'</strong><small>'+escapeHTML(shortJDescription(swap))+'</small>';b.onclick=()=>requestShortRematch(swap);els.centerOverlay.append(b);}const err=document.createElement('div');err.id='shortRematchError';err.className='short-rematch-error';err.setAttribute('role','status');err.hidden=true;els.centerOverlay.append(err);}else{original.disabled=true;original.textContent='等待房主';}gameOverShown=true;banner(o.draw?'DRAW':iWon?'VICTORY!':'BATTLE OVER');if(!o.draw)playEffect(iWon?'win':'ko');return;}
 const win=results?.find(x=>x.rank===1),iWon=win?.id===ownId,duel=rivalDuel(),isHost=room?.host===ownId;
 banner(iWon?'VICTORY!':'BATTLE OVER');playEffect(iWon?'win':'ko');
 const scoreboard=results?.map(p=>`<div class="result-row ${p.id===ownId?'own-result':''}"><b>${p.rank}</b><span>${escapeHTML(p.name)}${p.id===ownId?'（你）':''}</span><small>${room?.centerTrial&&Number.isFinite(p.controlSeconds)?p.controlSeconds.toFixed(2)+'s · ':''}${p.spin}% · ${escapeHTML(p.reason||'')}</small></div>`).join('')||'';
 const mode=routeMode(),alternate=room.arena==='vortex'?(mode==='bank'?'gap':'bank'):(mode==='central'?'side':'central'),product=productDuel();
 const evidence=product?['normal','heavy','return','exit'].map(k=>duelWitness[k]).filter(Boolean):[];
 const recap=evidence.length?'<div class="duel-recap">'+evidence.map(t=>'<p>'+escapeHTML(t)+'</p>').join('')+'</div>':'';
 showOverlay(duel?(iWon?'宿敵對決 · 勝利':'宿敵對決 · 本局結束'):(iWon?'第 1 名 · 勝利':`第 ${results?.find(x=>x.id===ownId)?.rank??'—'} 名 · 本局結束`),`<div class="result-list">${scoreboard}</div>${recap}`,isHost?(duel?(product?routeName(alternate)+' · 換線再戰':routeName(mode)+' · 立即再戰'):'再戰準備'):'等待房主',()=>{if(isHost)requestRematch(duel,product?alternate:null);else notify('等待房主重開房間');});
 if(!isHost)$('dynamicOverlayBtn').disabled=true;
 if(duel&&isHost){els.centerOverlay.classList.add('duel-results');const b=document.createElement('button');b.type='button';b.id='duelAlternate';b.className='secondary-btn duel-alternate';b.textContent=product?routeName(mode)+' · 原線再戰':routeName(alternate)+' · 換角再戰';b.onclick=()=>requestRematch(true,product?null:alternate);els.centerOverlay.append(b);}
}
function updateRosterStatus(){
 const el=els.arenaRosterStatus;if(!el)return;
 if(!room||!['playing','results'].includes(room.status)||!latest?.fighters){el.textContent='';el.classList.remove('warn');return;}
 const count=latest.fighters.length,alive=latest.fighters.filter(p=>p.alive).length;
 const expected=Number.isFinite(latest.rosterExpected)?latest.rosterExpected:room.players.length+room.bots;
 const mine=latest.fighters.find(p=>p.id===ownId),diag=window.SPINBREAK_RENDER_DIAGNOSTICS;
 const missing=(diag?.missingModels||[]).length;
 let warning=false;
 if(count!==expected){el.textContent=`⚠ 陀螺資料 ${count}/${expected} · 連線狀態異常`;warning=true;}
 else if(!mine){el.textContent=`⚠ 找不到你自己的陀螺資料 · 場上 ${alive}/${count}`;warning=true;}
 else if(!mine.alive){el.textContent=`你的陀螺已淘汰：${mine.reason||'對戰淘汰'} · 場上 ${alive}/${count}`;warning=true;}
 else if(missing||diag?.own?.id===ownId&&(!diag.own.model||!diag.own.visible)){
  el.textContent=`⚠ 你的陀螺畫面異常 · 場上 ${alive}/${count}`;warning=true;
 }else{el.textContent=`★ 你的陀螺在場上 · ${alive}/${count} 顆仍在旋轉`;}
 el.classList.toggle('warn',warning);
}
function renderScores(){updateRosterStatus();if(!latest?.fighters)return;const markup=[...latest.fighters].sort((a,b)=>Number(b.alive)-Number(a.alive)||b.spin-a.spin).map(p=>{const t=getTop(p.top);return `<div class="score-item ${p.alive?'':'dead'}" style="--sc:${t?.color||'#fff'}"><span class="score-name">${escapeHTML(p.name)}${p.id===ownId?' (你)':''}</span><span class="score-value">${p.alive?p.spin+'% SPIN':'OUT'}</span></div>`;}).join('');if(legacy||els.scoreboard.dataset.lastMarkup!==markup){els.scoreboard.innerHTML=markup;els.scoreboard.dataset.lastMarkup=markup;}}
function renderHud(){if(!latest?.fighters)return;const live=latest.fighters.filter(p=>p.alive);soundEngine?.speed?.(live.reduce((n,p)=>n+(p.rpm||0),0)/Math.max(1,live.length));els.fightHud.innerHTML=latest.fighters.map(p=>{const t=getTop(p.top);return `<div class="hud-card ${p.id===ownId?'me':''} ${p.alive?'':'dead'}" style="--pcolor:${t?.color||'#fff'}"><div class="hud-name">${p.id===ownId?'★ ':''}${escapeHTML(p.name)}</div><div class="hud-meters"><div class="hud-meter spin"><i style="width:${p.spin}%"></i></div></div><div class="hud-nums"><span>${p.launchPending?'待發射':Number.isFinite(p.rpm)?Math.round(p.rpm)+' RPM':'轉速 '+p.spin+'%'}</span><span>${p.launchPending?'尚未入場':p.alive?(p.wobble>45?'不穩定':'旋轉中'):(p.reason||'淘汰')}</span></div></div>`;}).join('');}
// V5: no movement controls. Each command is a one-shot, server-authoritative skill.
function selectNextTarget(){
 if(room?.shortMode)return;
 const alive=latest?.fighters?.filter(p=>p.alive&&p.id!==ownId&&!p.rail)||[];
 if(!alive.length){targetId=null;return;}
 const i=alive.findIndex(p=>p.id===targetId);
 targetId=alive[(i+1)%alive.length].id;reportPracticeTarget(targetId);
 notify('鎖定 '+alive.find(p=>p.id===targetId).name);updateChargeUI();
}
let stanceRequestSeq=0;let chargeRequestSeq=0,railPrepRequest=null,smashNotice=null,smashNoticeTimer=null,smashPending=null;
const smashKey=()=>room?.code+':'+room?.round;
function smashLabel(reason){return ({rebound:'反彈回穩',cooldown:'冷卻中',rail:'導槽中',stunned:'失衡',blocked:'失衡','low-spin':'轉速不足','no-opponent':'無對手','no-direction':'需方向',offline:'未連線','not-alive':'已停轉','not-playing':'非戰鬥中'})[reason]||'暫不可用';}
function smashControlState(me,aim,notice,pending,seq,online,now){const cd=me.chargeCd||0,reason=!me.alive?'not-alive':me.actionBlocked?'blocked':me.chargeAvailable!==true?me.chargeBlock||'not-ready':!online?'offline':null,needsDirection=!reason&&aim===null&&Math.hypot(me.vx,me.vy)<14,waiting=pending&&now<pending.until&&(pending.accepted?seq<=pending.afterSeq:true),state=reason==='cooldown'?'cooldown':reason?'blocked':waiting?(pending.accepted?'sent':'pending'):needsDirection?'direction':'ready',label=state==='cooldown'?'冷卻 '+cd.toFixed(1)+'s':state==='blocked'?smashLabel(reason)+' · 不可出手':state==='pending'?'確認中':state==='sent'?'已出手':state==='direction'?'需方向':'可出手';const recent=notice&&now<notice.until?'｜未出手：'+notice.label:'';return {state,label:label+recent,disabled:!!reason||!online,ready:state==='ready'};}
function refreshSmashControl(me){const key=$('chargeKeyText'),now=performance.now(),notice=smashNotice?.key===smashKey()?smashNotice:null,pending=smashPending?.key===smashKey()?smashPending:null,v=smashControlState(me,aimSelection(),notice,pending,latest.seq,ws?.readyState===1,now);els.touchGuard.disabled=v.disabled;els.touchGuard.classList.toggle('cooling',!v.ready&&v.state!=='direction');els.touchGuard.classList.remove('return-ready');els.touchGuard.dataset.smashState=v.state;els.touchGuard.innerHTML='爆旋重擊 <small>'+v.label+'</small>';if(key){key.dataset.smashState=v.state;key.textContent='爆旋 · '+v.label;key.style.opacity=v.state==='blocked'?'0.78':'';}}
function clearSmashFeedback(){smashPending=null;smashNotice=null;clearTimeout(smashNoticeTimer);}
function smashFeedback(reason,seq){smashNotice={key:smashKey(),label:smashLabel(reason),until:performance.now()+900};clearTimeout(smashNoticeTimer);smashNoticeTimer=setTimeout(()=>{smashNotice=null;updateChargeUI();},900);updateChargeUI();}
function chargeStatus(d){window.SPINBREAK_CUES?.action?.(d);}
function sendAction(type,selectedAim=aimSelection()){
 if(room?.status!=='playing')return;
 const me=latest?.fighters?.find(p=>p.id===ownId);
 if(me?.launchPending){if(type==='charge')send({t:'start',round:room.round});return;}
 if(type==='counter'&&room.shortMode){if(!me?.stanceAvailable||ws?.readyState!==1)return;const requestId=room.round+':K'+(++stanceRequestSeq);window.SPINBREAK_CUES?.stanceAction?.({code:room.code,round:room.round,requestId,status:'pending'});send({t:'input',counter:true,counterRequestId:requestId});return;}
 if(type==='charge'&&room.arena==='colosseum'&&!room.practice){const requestId=String(room.round)+':'+(++chargeRequestSeq),requested=room.shortMode?null:targetId,base={code:room.code,round:room.round,requestId,requested,at:latest?.time};
  const prepare=!room.shortMode&&me?.rail&&me.railPrepAvailable===true&&Number.isInteger(selectedAim)&&selectedAim>=0&&selectedAim<8;
  if(me?.railPrep||railPrepRequest?.key===room.code+':'+room.round&&latest?.time<=railPrepRequest.until)return;
  const reason=!me?.alive?'not-alive':me.actionBlocked?'blocked':me.rail&&!prepare?'rail':!prepare&&me.chargeAvailable!==true?(room.shortMode?me.chargeBlock||'not-ready':'not-ready'):room.shortMode&&!prepare&&selectedAim===null&&Math.hypot(me.vx,me.vy)<14?'no-direction':ws?.readyState!==1?'offline':null;
  if(reason){chargeStatus({...base,status:'rejected',reason,local:true});if(room.shortMode)smashFeedback(reason,latest?.seq);return;}
  if(prepare)railPrepRequest={id:requestId,key:room.code+':'+room.round,until:latest.time+1.3};
  if(room.shortMode){clearSmashFeedback();smashPending={key:smashKey(),requestId,accepted:false,until:performance.now()+900};updateChargeUI();}chargeStatus({...base,status:'pending'});send({t:'input',charge:true,targetId:requested,requestId,chargeAim:selectedAim,prepareRail:!!prepare});return;
 }
 if(!me?.alive||me.actionBlocked)return;
 if(type==='charge'&&room.practice?.mode==='side'&&room.bots===1){const d=window.SPINBREAK_CUES?.diagnostic?.()?.lesson;const cue=d&&d.id===targetId&&performance.now()-d.wall<=250?d:null;lessonAttempt={key:room.code+':'+room.round,phase:cue?.phase||null,sawStrike:!!cue?.sawStrike,acceptedBefore:latest.practice?.progress?.charges?.length||0,blocked:me.rail?'仍在導槽，未送出':me.chargeCd>.08?'衝鋒冷卻中，未送出':null};}
 if(type==='charge'&&me.rail)return;
 if(type==='charge'&&me.chargeCd>.08){notify(`衝鋒冷卻 ${me.chargeCd.toFixed(1)} 秒`);return;}
 if(type==='burst'&&fortressQuadTrial()&&me.fortressUsed)return;
 if(type==='burst'&&me.cool>.08){notify(`必殺冷卻 ${me.cool.toFixed(1)} 秒`);return;}
 send({t:'input',charge:type==='charge',burst:type==='burst',counter:type==='counter',targetId,...(type==='burst'&&pullTrial()?{leviathanPull:true}:{}),...(type==='burst'&&fortressQuadTrial()?{fortressQuad:true}:{}),...(type==='burst'&&foxCutTrial()?{foxCut:{aim:Number.isInteger(selectedAim)&&selectedAim>=0&&selectedAim<8?selectedAim:null}}:{}),...(type==='charge'&&manualVortex()?{chargeAim:Number.isInteger(selectedAim)&&selectedAim>=0&&selectedAim<8?selectedAim:null}:{})});
}
function updateChargeUI(){
 const me=latest?.fighters?.find(p=>p.id===ownId);
 if(!me)return;
 if(me.launchPending){els.touchGuard.disabled=false;els.touchGuard.classList.remove('cooling','return-ready');els.touchGuard.innerHTML='發射 <small>LET IT RIP</small>';els.touchCounter.disabled=true;els.touchBurst.disabled=true;els.touchTarget.disabled=true;const key=$('chargeKeyText');if(key)key.textContent='發射';return;}els.touchTarget.disabled=false;
 for(const [el,cd] of [[els.touchGuard,me.chargeCd],[els.touchCounter,me.counterCd],[els.touchBurst,me.cool]]){el.classList.toggle('cooling',cd>.08);el.disabled=!me.alive||me.actionBlocked;}
 els.touchCounter.innerHTML=me.counterCd>0?`反擊 <small>${me.counterCd.toFixed(1)}s</small>`:me.countering?'反擊 <small>ACTIVE</small>':'反擊 <small>PARRY</small>';const ck=$('counterKeyText');if(room?.shortMode){const active=!!me.stance,ready=me.stanceAvailable===true;els.touchCounter.disabled=!ready;els.touchCounter.classList.toggle('cooling',!ready&&!active);els.touchCounter.innerHTML='反震架勢 <small>'+(active?'架勢中':ready?'K':me.counterCd>0?me.counterCd.toFixed(1)+'s':'回穩中')+'</small>';if(ck){ck.textContent=active?'反震架勢中':'反震架勢';ck.style.opacity=ready||active?'':'0.55';}}else if(ck){ck.textContent='反擊';ck.style.opacity='';}
 if(lastRail&&!me.rail)railReadyAt=latest.time;lastRail=me.rail;
 const duelLesson=room?.practice?.mode==='side'&&room.bots===1;
 const returnReady=!duelLesson&&me.alive&&!me.actionBlocked&&!me.rail&&me.chargeCd<=.08&&me.spin>=13&&railReadyAt!==null&&latest.time>=railReadyAt&&latest.time-railReadyAt<=1.4;
 els.touchGuard.disabled=!me.alive||me.actionBlocked||!!me.railPrep||me.rail&&!me.railPrepAvailable;els.touchGuard.classList.toggle('return-ready',returnReady);
 els.touchGuard.innerHTML=me.railPrep?'衝鋒 <small>已預備</small>':me.rail&&me.railPrepAvailable?'衝鋒 <small>拖曳預備</small>':me.rail?'衝鋒 <small>軌道中</small>':me.chargeCd>0?`衝鋒 <small>${me.chargeCd.toFixed(1)}s</small>`:returnReady?'衝鋒 <small>回場可出手</small>':'衝鋒 <small>SPACE</small>';
 if(!room?.shortMode)delete els.touchGuard.dataset.smashState;
 const key=$('chargeKeyText');if(key)key.textContent=me.rail?'軌道中':returnReady?'回場可出手':me.chargeCd>.08?'冷卻 '+me.chargeCd.toFixed(1)+'s':room?.shortMode?'爆旋重擊':'衝鋒';
 if(room?.shortMode)refreshSmashControl(me);else if(key){key.style.opacity='';delete key.dataset.smashState;}
 els.touchBurst.innerHTML=me.cool>0?`必殺 <small>${me.cool.toFixed(1)}s</small>`:'必殺 <small>SKILL</small>';
 const burstKey=$('burstKeyText');if(burstKey)burstKey.textContent=pullTrial()?pullFX.keyText(me):blastTraceEnabled&&room?.shortMode&&productDuel()&&me.top==='phoenix'&&me.cool>0?'必殺 · '+me.cool.toFixed(1)+'s':'必殺技';
 const lock=latest?.fighters?.find(p=>p.id===targetId&&p.alive);const ready=!duelLesson&&me.alive&&!me.actionBlocked&&!me.rail&&me.spin>=13&&me.chargeCd<=.08&&latest.fighters.some(p=>p.alive&&p.id!==ownId);
 els.touchTarget.textContent=room?.shortMode?'手動方向': '◎ '+(lock?.name||'最近對手');els.touchTarget.disabled=!!room?.shortMode;els.touchTarget.classList.toggle('lock-ready',!room?.shortMode&&!!lock&&ready);const keyTarget=$('targetKeyText');if(keyTarget){keyTarget.textContent=room?.shortMode?'手動方向':lock?.name||'最近對手';keyTarget.classList.toggle('lock-ready',!room?.shortMode&&!!lock&&ready);}
}
window.addEventListener('keydown',e=>{
 if(['INPUT','SELECT','TEXTAREA'].includes(document.activeElement?.tagName))return;
 const k=e.key.toLowerCase();
 if(room?.status==='playing'&&manualCharge()&&aimMap[k]){e.preventDefault();aimKeys.add(k);if(room.shortMode&&!e.repeat){syncLightControl();updateChargeUI();}return;}
 if(room?.status==='playing'&&[' ','j','k','tab'].includes(k)){e.preventDefault();if(e.repeat)return;
 if(k===' '){if(desktopHoldEnabled()){const me=heldActor();if(me?.alive&&ws?.readyState===1&&!document.hidden&&document.hasFocus())heldCut={code:room.code,round:room.round,owner:ownId,socket:ws};}else sendAction('charge');}else if(k==='tab')selectNextTarget();else if(k==='k')sendAction('counter');else sendAction('burst');}
});
window.addEventListener('keyup',e=>{
 const k=e.key.toLowerCase();
 if(k===' '&&(heldCut||desktopHoldEnabled()&&room.status==='playing')){
  e.preventDefault();const release=heldCutState()==='ready',aim=aimSelection();cancelHeldCut();
  // No firing on the readiness transition; only this physical key release
  // can send the original command. Early release consumes the preparation.
  if(release&&!['INPUT','SELECT','TEXTAREA'].includes(document.activeElement?.tagName))sendAction('charge',aim);
 }
 aimKeys.delete(k);if(room?.shortMode){syncLightControl();updateChargeUI();}
});
// Touch uses the existing charge control: tap direct, drag and release a compass cut.
const guard=els.touchGuard;
guard.addEventListener('pointerdown',e=>{if(e.pointerType==='mouse'||room?.status!=='playing'||!manualCharge()||guard.disabled)return;chargeGesture={id:e.pointerId,x:e.clientX,y:e.clientY};aimTouch=null;guard.setPointerCapture?.(e.pointerId);});
guard.addEventListener('pointermove',e=>{if(chargeGesture?.id!==e.pointerId)return;const x=e.clientX-chargeGesture.x,y=e.clientY-chargeGesture.y;aimTouch=Math.hypot(x,y)>=14?compass(x,y):null;});
guard.addEventListener('pointerup',e=>{if(chargeGesture?.id!==e.pointerId)return;const x=e.clientX-chargeGesture.x,y=e.clientY-chargeGesture.y,choice=Math.hypot(x,y)>=14?compass(x,y):null;chargeGesture=null;aimTouch=null;suppressChargeClick=performance.now()+500;sendAction('charge',choice);});
for(const ev of ['pointercancel','lostpointercapture'])guard.addEventListener(ev,e=>{if(chargeGesture?.id===e.pointerId){chargeGesture=null;aimTouch=null;}});
guard.addEventListener('click',()=>{if(performance.now()>=suppressChargeClick)sendAction('charge');});els.touchCounter.addEventListener('click',()=>sendAction('counter'));
els.touchBurst.addEventListener('click',()=>sendAction('burst'));
els.touchTarget.addEventListener('click',selectNextTarget);
els.stage.addEventListener('pointerdown',e=>{
 if(room?.status!=='playing'||!latest?.fighters)return;
 const rect=els.stage.getBoundingClientRect();
 const x=(e.clientX-rect.left)*W/rect.width-CX;
 const y=(e.clientY-rect.top)*H/rect.height-CY;
 const hit=latest.fighters.filter(p=>p.alive&&p.id!==ownId).find(p=>Math.hypot(p.x-x,p.y-y)<36);
 if(hit){targetId=hit.id;reportPracticeTarget(targetId);notify('鎖定 '+hit.name);updateChargeUI();}
});
// Event-driven metal impacts. Music/percussion loop removed: the old 117ms beep rhythm
// masked collisions, and sounded distorted on some mobile devices.
function playEffect(kind,detail){if(audioOn&&soundEngine){const d=detail||{},ordinary=room?.arena==='colosseum'&&!room.practice,feedback=window.SPINBREAK_CUES?.feedback?.(d.seq);
 if(room?.shortMode&&kind==='counter_ready'){if(!window.SPINBREAK_CUES?.takeStanceSound?.(d.seq,'ready'))return false;return soundEngine.play('stance_lock',{...d,amount:80});}
 if(room?.shortMode&&kind==='hit'&&window.SPINBREAK_CUES?.takeStanceSound?.(d.seq,'hit'))return soundEngine.play('stance_impact',{...d,amount:180});
 if(kind==='hit'&&feedback?.exchangeCounter)return soundEngine.play('counter_rebound',{...d,amount:180});
 if(ordinary&&kind==='charge'&&d.kind==='charge'){if(d.id!==ownId)return;if(room?.shortMode){if(!window.SPINBREAK_CUES?.takeSmashSound?.(d.seq,'charge'))return false;return soundEngine.play('spin_smash_start',{...d,amount:100});}return soundEngine.play('charge',{...d,industrialCharge:true,amount:25});}
 if(ordinary&&kind==='hit'){const ownPair=d.id===ownId||d.otherId===ownId,heavy=room?.shortMode?window.SPINBREAK_CUES?.takeSmashSound?.(d.seq,'hit')===true:feedback?.ownHeavy===true;return soundEngine.play(kind,{...d,industrial:true,ownPair,ownHeavy:heavy,impactTier:heavy?'heavy':'light',amount:heavy?d.amount:ownPair?70:30});}
 return soundEngine.play(kind,d);}}
els.btnSound.addEventListener('click',()=>{
 if(!soundEngine)return;
 if(audioOn){soundEngine.disable();audioOn=false;}
 else audioOn=soundEngine.enable();
 els.soundText.textContent=audioOn?'音效載入中':'音效關';
 if(audioOn)soundEngine.ready?.().then(()=>{if(audioOn)els.soundText.textContent=soundEngine.loadedCount()>0?'音效開':'音效無法載入';});
});
// Canvas rendering system. World: -285 .. 285, centered at (500,H/2).
const PI=Math.PI,TAU=2*Math.PI;
let W=1000,H=740,CX=500,CY=370,scale=1,renderLast=performance.now();
function canvasResize(){
 // Keep the normal 2D coordinate mapping and camera. Only constrain the
 // actual canvas container on narrow landscape screens to prevent clipping.
 const fit=castTrial()&&touchDevice()&&innerWidth>innerHeight&&room?.status==='playing';
 if(fit){const max=Math.max(1,Math.floor(els.stageFrame.clientHeight*1000/620));const width=Math.min(els.stageFrame.parentElement.clientWidth,max)+'px';if(els.stageFrame.style.maxWidth!==width){els.stageFrame.style.maxWidth=width;els.stageFrame.style.alignSelf='center';}castFit=true;}else if(castFit){els.stageFrame.style.removeProperty('max-width');els.stageFrame.style.removeProperty('align-self');castFit=false;}
 const rect=els.stage.getBoundingClientRect();if(!rect.width||!rect.height)return;const dpr=Math.min(window.devicePixelRatio||1,2);const ww=Math.round(rect.width*dpr),hh=Math.round(rect.height*dpr);if(els.stage.width!==ww||els.stage.height!==hh){els.stage.width=ww;els.stage.height=hh;}scale=productDuel()?Math.min(ww/616,hh/580):ww/1000;W=ww/scale;CX=W/2;H=hh/scale;CY=H/2;ctx.setTransform(scale,0,0,scale,0,0);}
function pathCircle(x,y,r){ctx.beginPath();ctx.arc(x,y,r,0,TAU);}
function glowCircle(x,y,r,col,blur=14){ctx.save();ctx.shadowColor=col;ctx.shadowBlur=blur;ctx.fillStyle=col;pathCircle(x,y,r);ctx.fill();ctx.restore();}
function line(x1,y1,x2,y2,color,width=1){ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();}
function rotRing(x,y,r,n,rot,color,width=2){ctx.save();ctx.strokeStyle=color;ctx.lineWidth=width;for(let i=0;i<n;i++){const a=i*TAU/n+rot;ctx.beginPath();ctx.arc(x,y,r,a,a+TAU/n*.6);ctx.stroke();}ctx.restore();}
function bg(t){if(productDuel()){const g=ctx.createRadialGradient(CX,CY,160,CX,CY,Math.max(340,Math.hypot(W,H)/2));g.addColorStop(0,'#20282b');g.addColorStop(.65,'#141b1e');g.addColorStop(1,'#0c1113');ctx.fillStyle=g;ctx.fillRect(0,0,W,H);return;}const g=ctx.createLinearGradient(0,0,W,H);g.addColorStop(0,'#071020');g.addColorStop(.52,'#101a30');g.addColorStop(1,'#070b16');ctx.fillStyle=g;ctx.fillRect(0,0,W,H);const radial=ctx.createRadialGradient(CX,CY,30,CX,CY,650);radial.addColorStop(0,'rgba(42,86,126,.27)');radial.addColorStop(1,'transparent');ctx.fillStyle=radial;ctx.fillRect(0,0,W,H);
 ctx.save();ctx.strokeStyle='rgba(118,159,199,.055)';ctx.lineWidth=1;let spacing=42;for(let x=0;x<W;x+=spacing)line(x,0,x,H,'rgba(110,160,190,.04)');for(let y=0;y<H;y+=spacing)line(0,y,W,y,'rgba(110,160,190,.04)');ctx.restore();
 for(let i=0;i<60;i++){const x=(i*173.7+43)%W,y=(i*132.7+17)%H;ctx.fillStyle=`rgba(153,197,247,${.08+Math.sin(t*1.4+i)*.06})`;ctx.fillRect(x,y,1.4,1.4);}
}
// Single static raster per backing size; existing moving actors, pillars
// and event/cue code remain separate. No animated texture or pixel readback.
function drawCastStage(){
 const key=els.stage.width+'x'+els.stage.height;
 if(!castCache||castCacheKey!==key){castCache=document.createElement('canvas');castCache.width=els.stage.width;castCache.height=els.stage.height;const g=castCache.getContext('2d',{alpha:false});g.setTransform(scale,0,0,scale,0,0);
 const bg=g.createRadialGradient(CX,CY,150,CX,CY,Math.max(340,Math.hypot(W,H)/2));bg.addColorStop(0,'#242c2f');bg.addColorStop(.7,'#151c1f');bg.addColorStop(1,'#101517');g.fillStyle=bg;g.fillRect(0,0,W,H);g.translate(CX,CY);window.SPINBREAK_COLOSSEUM_LAYOUT.drawCastSteel2D(g);castCacheKey=key;castBuilds++;}
 const start=performance.now();ctx.drawImage(castCache,0,0,W,H);castFrame={builds:castBuilds,key,blitMs:performance.now()-start,worldWidth:W,worldHeight:H,scale,fit:castFit,ports:[[-287,0],[287,0],[0,-266],[0,266]]};
}
function drawArena(t,arena,radius,age){ctx.save();ctx.translate(CX,CY);
 if(readableTrial()){ctx.fillStyle='#161f23';pathCircle(0,0,radius+10);ctx.fill();ctx.fillStyle='#344145';pathCircle(0,0,radius-6);ctx.fill();ctx.strokeStyle='#667477';ctx.lineWidth=1.5;pathCircle(0,0,118);ctx.stroke();ctx.strokeStyle='#455459';ctx.lineWidth=1;pathCircle(0,0,64);ctx.stroke();for(let i=0;i<12;i++){const a=i*TAU/12;line(Math.cos(a)*165,Math.sin(a)*165,Math.cos(a)*205,Math.sin(a)*205,'#48565a',1);}ctx.restore();return;}const palette=({colosseum:['#263138','#303a3f','#86765a'],vortex:['#232b38','#343d4b','#79848d'],tempest:['#101e30','#223851','#5fe3f2'],volcano:['#2b1c24','#49262b','#ff7552'],eclipse:['#18162e','#2c2443','#d792ff']})[arena]||['#1a273b','#28354a','#ffb66f'];
 ctx.shadowColor='#000';ctx.shadowBlur=38;ctx.shadowOffsetY=30;ctx.fillStyle='#030710';pathCircle(0,0,radius+20);ctx.fill();ctx.shadowBlur=0;ctx.shadowOffsetY=0;
 ctx.fillStyle='#060e1c';pathCircle(0,0,radius+19);ctx.fill();ctx.lineWidth=8;ctx.strokeStyle='#354560';ctx.stroke();ctx.lineWidth=5;ctx.strokeStyle=palette[2];pathCircle(0,0,radius+10);ctx.stroke();
 const gradient=ctx.createRadialGradient(0,0,20,0,0,radius);gradient.addColorStop(0,palette[1]);gradient.addColorStop(.75,palette[0]);gradient.addColorStop(1,'#101728');ctx.fillStyle=gradient;pathCircle(0,0,radius);ctx.fill();ctx.save();pathCircle(0,0,radius-3);ctx.clip();
 // Mechanical radial floor markings
 for(let i=0;i<28;i++){const ang=i*TAU/28+(['colosseum','vortex'].includes(arena)?0:t*.012);line(Math.cos(ang)*118,Math.sin(ang)*118,Math.cos(ang)*radius,Math.sin(ang)*radius,i%2?'#ffffff08':'#ffffff12',1.1);}
 for(const rr of [64,119,184,238]){ctx.strokeStyle=arena==='colosseum'?'rgba(156,183,190,.065)':'rgba(156,183,217,.14)';ctx.lineWidth=1;pathCircle(0,0,rr);ctx.stroke();}
 if(!['colosseum','vortex'].includes(arena)){rotRing(0,0,221,16,t*.05,color(palette[2],.32),5);rotRing(0,0,98,12,-t*.11,color(palette[2],.36),3);rotRing(0,0,radius-22,28,0,color(palette[2],.4),9);}
 for(let i=0;i<8;i++){const a=i*TAU/8;ctx.save();ctx.translate(Math.cos(a)*148,Math.sin(a)*148);ctx.rotate(a);ctx.fillStyle=color(palette[2],arena==='colosseum'?.06:.18);ctx.beginPath();ctx.moveTo(0,-9);ctx.lineTo(15,0);ctx.lineTo(0,9);ctx.lineTo(-15,0);ctx.closePath();ctx.fill();ctx.restore();}
 if(arena==='vortex'){
  // Static machined plates: dark crossed lanes between the four physical
  // bumpers. No animated gravity illusion or decorative collision glow.
  for(const sign of [-1,1])for(const side of [-1,1]){
   ctx.save();const x=sign===-1&&side===1&&rivalDuel()?-144:sign*112,y=sign===1&&side===-1&&rivalDuel()?-86:side*94;ctx.translate(x,y);ctx.rotate(Math.atan2(y,x));
   ctx.fillStyle='#202932';ctx.fillRect(-34,-26,68,52);ctx.strokeStyle='#59656e';ctx.lineWidth=1;ctx.strokeRect(-34,-26,68,52);
   for(const z of [-22,22]){line(-29,z,29,z,'#87909655',1.1);for(const x of [-28,28]){ctx.fillStyle='#949997';pathCircle(x,z,1.5);ctx.fill();}}
   ctx.restore();
  }
 }
 if(arena==='tempest'){for(let i=0;i<8;i++){const a=t*.43+i*TAU/8;ctx.strokeStyle='#6fe1f236';ctx.lineWidth=3;ctx.beginPath();ctx.arc(0,0,155+i%2*24,a,a+.75);ctx.stroke();line(Math.cos(a)*190,Math.sin(a)*190,Math.cos(a+.15)*225,Math.sin(a+.15)*225,'#75eaf251',2);}}
 if(arena==='volcano'){const wave=age%9,hot=wave>5.8&&wave<7.8,warn=wave>4.6;for(const x of [-128,128]){const grd=ctx.createRadialGradient(x,0,0,x,0,69);grd.addColorStop(0,hot?'#ff4c456f':warn?'#ffa14665':'#e94e2d22');grd.addColorStop(1,'transparent');ctx.fillStyle=grd;pathCircle(x,0,69);ctx.fill();ctx.strokeStyle=hot?'#ffcf73':warn?'#ff9b54':'#8c3d4d';ctx.lineWidth=hot?4:2;ctx.setLineDash([7,7]);pathCircle(x,0,57);ctx.stroke();ctx.setLineDash([]);if(hot)for(let j=0;j<7;j++){const a=j*TAU/7+t*3;glowCircle(x+Math.cos(a)*rnd(8,42),Math.sin(a)*rnd(8,40),2+Math.random()*2,'#ffba4e',10);}}}
 if(arena==='eclipse'){for(let i=0;i<12;i++){const a=i*TAU/12-t*.12;ctx.strokeStyle='#c090ff39';ctx.lineWidth=4;ctx.beginPath();ctx.arc(0,0,radius+13,a,a+.27);ctx.stroke();}const gr=ctx.createRadialGradient(0,0,radius-30,0,0,radius+50);gr.addColorStop(0,'transparent');gr.addColorStop(.5,'#db59f81c');gr.addColorStop(1,'#dc5af84a');ctx.fillStyle=gr;pathCircle(0,0,radius+42);ctx.fill();}
 // Central insignia
 ctx.save();ctx.rotate(['colosseum','vortex'].includes(arena)?0:t*.065);ctx.strokeStyle=color(palette[2],arena==='colosseum'?.085:.23);ctx.lineWidth=2;for(let i=0;i<4;i++){const a=i*PI/2;line(Math.cos(a)*16,Math.sin(a)*16,Math.cos(a)*51,Math.sin(a)*51,color(palette[2],arena==='colosseum'?.10:.35),3);}ctx.restore();if(!['colosseum','vortex'].includes(arena))glowCircle(0,0,8,color(palette[2],.9),18);
 ctx.restore();ctx.strokeStyle=palette[2];ctx.lineWidth=3;pathCircle(0,0,radius-7);ctx.stroke();ctx.restore();
 // perimeter field warning markers
 ctx.save();ctx.translate(CX,CY);for(let i=0;i<12;i++){const a=i*TAU/12;ctx.save();ctx.translate(Math.cos(a)*(radius+31),Math.sin(a)*(radius+31));ctx.rotate(a+PI/2);ctx.fillStyle=color(palette[2],.7);ctx.beginPath();ctx.moveTo(-6,0);ctx.lineTo(0,-8);ctx.lineTo(6,0);ctx.closePath();ctx.fill();ctx.restore();}ctx.restore();
}
function drawGeometry(geometry,radius,t,forgeGate=null){
 // Physical guard segments, recessed exit pockets, outside acceleration lanes and contact bumpers.
 ctx.save();ctx.translate(CX,CY);
 if(['colosseum','vortex'].includes(room?.arena||'colosseum')&&window.SPINBREAK_COLOSSEUM_LAYOUT){if(!castTrial()){if(readableTrial())window.SPINBREAK_COLOSSEUM_LAYOUT.drawReadable2D(ctx);else window.SPINBREAK_COLOSSEUM_LAYOUT.draw2D(ctx,productDuel(),forgeGate);}if(window.SPINBREAK_COLOSSEUM_LAYOUT.crossingVisible(room))window.SPINBREAK_COLOSSEUM_LAYOUT.drawCrossing2D(ctx);}else{
 for(let i=0;i<4;i++){
  const start=-Math.PI+i*Math.PI/2+.26,end=-Math.PI+(i+1)*Math.PI/2-.26;
  ctx.beginPath();ctx.strokeStyle='#8ce7ff55';ctx.lineWidth=15;ctx.arc(0,0,radius+11,start,end);ctx.stroke();
  ctx.beginPath();ctx.strokeStyle='#b9e8ff';ctx.lineWidth=4;ctx.arc(0,0,radius+11,start,end);ctx.stroke();
 }
 // Danger pockets open at north and south. Entry is only fatal with sufficient impact momentum.
 for(const a of [-Math.PI/2,Math.PI/2]){
  ctx.beginPath();ctx.arc(0,0,radius+12,a-.23,a+.23);ctx.strokeStyle='#ff654d';ctx.lineWidth=13;ctx.stroke();
  ctx.fillStyle='#ffbd83';ctx.font='bold 12px system-ui';ctx.textAlign='center';ctx.fillText('OUT',Math.cos(a)*(radius+40),Math.sin(a)*(radius+40));
 }
 if(geometry?.lanes!==false){
  for(const a of [0,Math.PI]){
   const offset=a===0?1:-1;
   ctx.save();ctx.shadowColor='#61f5ff';ctx.shadowBlur=14;ctx.strokeStyle='#54e8ffb8';ctx.lineWidth=8;ctx.beginPath();ctx.arc(0,0,radius+25,a-.24,a+.9*(offset===1?1:-1),offset===-1);ctx.stroke();ctx.restore();
   ctx.fillStyle='#7fffff';ctx.font='bold 10px system-ui';ctx.textAlign='center';ctx.fillText('RETURN',Math.cos(a)*(radius+57),Math.sin(a)*(radius+57));
  }
 }
 }
 for(const ob of geometry?.pillars||(room?.arena==='vortex'?[{x:-112,y:-94,r:16.8},{x:112,y:94,r:16.8},{x:rivalDuel()?-144:-112,y:94,r:15.2},{x:112,y:rivalDuel()?-86:-94,r:15.2}]:[{x:0,y:-125,r:16},{x:0,y:125,r:16}])){
  const pulse=.55+Math.sin(t*4+ob.x)*.13,quiet=room?.arena==='vortex'||(room?.arena||'colosseum')==='colosseum'&&['playing','results'].includes(room?.status);
  ctx.save();ctx.shadowColor='#e5a96c';ctx.shadowBlur=quiet?0:17;ctx.fillStyle=quiet?'#141d21':'#0b2234';pathCircle(ob.x,ob.y,ob.r+6);ctx.fill();ctx.lineWidth=quiet?3:5;ctx.strokeStyle=quiet?'#687476':`rgba(255,184,109,${pulse})`;pathCircle(ob.x,ob.y,ob.r+2);ctx.stroke();ctx.fillStyle=quiet?'#777261':'#f6c382';pathCircle(ob.x,ob.y,ob.r-4);ctx.fill();ctx.fillStyle=quiet?'#303b3f':'#334050';pathCircle(ob.x,ob.y,ob.r-9);ctx.fill();
  if(quiet){
   // Cast-steel bumper: recessed base, bevel and dense machined face.
   // Plan-view silhouette stays at the actual pillar radius; no glow.
   const x=ob.x,y=ob.y,r=ob.r;
   ctx.fillStyle='#10181b';pathCircle(x,y,r+3);ctx.fill();
   const bevel=ctx.createLinearGradient(x-r,y-r,x+r,y+r);bevel.addColorStop(0,'#788587');bevel.addColorStop(.38,'#465458');bevel.addColorStop(1,'#222c30');ctx.fillStyle=bevel;pathCircle(x,y,r);ctx.fill();
   const face=ctx.createRadialGradient(x-r*.30,y-r*.32,1,x,y,r*.80);face.addColorStop(0,'#697577');face.addColorStop(.66,'#4c585b');face.addColorStop(1,'#344145');ctx.fillStyle=face;pathCircle(x,y,r-3.5);ctx.fill();
   ctx.strokeStyle='#1c2629';ctx.lineWidth=1.4;pathCircle(x,y,r-4);ctx.stroke();
   ctx.strokeStyle='#879191';ctx.lineWidth=1.2;ctx.beginPath();ctx.arc(x,y,r-1.8,Math.PI*1.10,Math.PI*1.70);ctx.stroke();
   ctx.fillStyle='#273235';pathCircle(x,y,r*.26);ctx.fill();
   for(let i=0;i<3;i++){const a=i*TAU/3+.38;ctx.fillStyle='#253034';pathCircle(x+Math.cos(a)*r*.58,y+Math.sin(a)*r*.58,1.5);ctx.fill();}
  }
  if(room?.arena==='vortex'){const x=ob.x,y=ob.y,r=ob.r;ctx.strokeStyle='#b9a27d';ctx.lineWidth=2.2;pathCircle(x,y,r-1.5);ctx.stroke();ctx.strokeStyle='#2a3031';ctx.lineWidth=1;pathCircle(x,y,r-4.5);ctx.stroke();}
  ctx.restore();
 }
 ctx.restore();
}
function spawnBurst(x,y,c,n=30,strength=140){for(let i=0;i<n;i++){const a=Math.random()*TAU,s=(.2+Math.random())*strength;particles.push({x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s,life:.35+Math.random()*.5,max:.85,size:Math.random()*3+1,c});}if(particles.length>420)particles.splice(0,particles.length-420);}
function drawParticles(dt){for(let i=particles.length-1;i>=0;i--){const p=particles[i];p.life-=dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.vx*=.98;p.vy*=.98;if(p.life<=0){particles.splice(i,1);continue;}ctx.save();ctx.globalAlpha=clamp(p.life/.55,0,1);glowCircle(CX+p.x,CY+p.y,p.size,p.c,8);ctx.restore();}}
function drawWaves(dt){for(let i=shockwaves.length-1;i>=0;i--){const p=shockwaves[i];p.life-=dt;p.r+=dt*230;if(p.life<=0){shockwaves.splice(i,1);continue;}ctx.globalAlpha=clamp(p.life/p.max,0,1);ctx.strokeStyle=p.c;ctx.lineWidth=3;pathCircle(CX+p.x,CY+p.y,p.r);ctx.stroke();ctx.globalAlpha=1;}}
const spinSamples=new Map();let spinRound=null,spinDrawn=[];
function witnessFor(p,sim){const key=room?.code+':'+room?.round;if(key!==spinRound){spinSamples.clear();spinRound=key;}const w=window.SPINBREAK_SYNC.spinWitness(p,sim,spinSamples.get(p.id));spinSamples.set(p.id,w);return w;}
// RC1.86: identity is material, not a targeting indicator. Scope to the
// actual AI rotor in the ordinary Colosseum pair. Never recolor the player.
function rotorIdentity(p,t){
 if(!productDuel()||!p.bot||p.id===ownId||!ownId)return false;
 const me=presentationState()?.fighters?.find(f=>f.id===ownId);
 if(!me)return false;
 if(me.top===p.top)return true;
 const rgb=x=>/^#[0-9a-f]{6}$/i.test(x||'')?[1,3,5].map(i=>parseInt(x.slice(i,i+2),16)):null;
 const a=rgb(me.build?.paint||getTop(me.top)?.color),b=rgb(p.build?.paint||t.color);
 return !!a&&!!b&&Math.hypot(...a.map((v,i)=>v-b[i]))<=90;
}
function identityEdge(r){
 const edge=ctx.createLinearGradient(-r,-r,r,r);
 edge.addColorStop(0,'#f2f4ef');edge.addColorStop(.28,'#b8d1d7');
 edge.addColorStop(.55,'#869fa9');edge.addColorStop(.79,'#c6d9dc');edge.addColorStop(1,'#e7eeed');
 return edge;
}
// Dark machined land and six pale inlaid pads: all inside the existing
// face, same tilt and spin transform, no additional silhouette or glow.
function drawIdentityPads(r){
 ctx.save();ctx.lineCap='butt';
 pathCircle(0,0,r*.53);ctx.strokeStyle='#18252b';ctx.lineWidth=r*.235;ctx.stroke();
 for(let i=0;i<6;i++){
  const a=i*TAU/6;ctx.beginPath();ctx.arc(0,0,r*.53,a+.12,a+.75);
  ctx.strokeStyle='#dce9e7';ctx.lineWidth=r*.17;ctx.stroke();
 }
 ctx.restore();
}
// Four solid mechanical clamps attached to the rotor rim, not a halo.
function drawFortressLatch(r,state='armed'){
 ctx.save();
 if(state==='closed'){
  // The same four steel tabs retract into the rim and close across their
  // former raised gap. A quiet dark seat and bright metal seam remain.
  // No new halo, no expansion, no timer; the receipt alone selects this form.
  for(let i=0;i<4;i++){ctx.save();ctx.rotate(i*TAU/4+Math.PI/4);ctx.beginPath();ctx.moveTo(r-12,-6);ctx.lineTo(r-3,-6);ctx.lineTo(r,-3);ctx.lineTo(r,3);ctx.lineTo(r-3,6);ctx.lineTo(r-12,6);ctx.closePath();ctx.fillStyle='#243640';ctx.fill();ctx.strokeStyle='#8ba9b9';ctx.lineWidth=1.5;ctx.stroke();ctx.fillStyle='#9eb7c4';ctx.fillRect(r-9,-4,6,8);ctx.fillStyle='#263d4b';ctx.fillRect(r-7,-4,2,8);ctx.restore();}
  ctx.restore();return;
 }
 for(let i=0;i<4;i++){ctx.save();ctx.rotate(i*TAU/4+Math.PI/4);ctx.beginPath();ctx.moveTo(r-5,-6);ctx.lineTo(r+3,-6);ctx.lineTo(r+5,-3);ctx.lineTo(r+5,3);ctx.lineTo(r+3,6);ctx.lineTo(r-5,6);ctx.closePath();ctx.fillStyle='#35536a';ctx.fill();ctx.strokeStyle='#a6d6ec';ctx.lineWidth=1.5;ctx.stroke();ctx.fillStyle='#dcf0f7';ctx.fillRect(r-2,-4,4,8);ctx.restore();}
 ctx.restore();
}
function drawHoldCutLatch(r,ready){
 // One non-spinning metal latch attached to the rendered rotor, not a HUD.
 // Blocked: closed horizontal bar. Ready: lifted fork with a clear open gap.
 ctx.save();ctx.translate(0,-r*.52);ctx.lineJoin='round';
 ctx.fillStyle='#30383a';ctx.strokeStyle='#141a1d';ctx.lineWidth=1.7;ctx.fillRect(-8,-3,16,8);ctx.strokeRect(-8,-3,16,8);
 ctx.beginPath();
 if(ready){ctx.moveTo(-7,2);ctx.lineTo(-7,-10);ctx.lineTo(-3,-10);ctx.lineTo(-3,-3);ctx.lineTo(3,-3);ctx.lineTo(3,-10);ctx.lineTo(7,-10);ctx.lineTo(7,2);ctx.closePath();}
 else{ctx.moveTo(-8,-4);ctx.lineTo(8,-4);ctx.lineTo(8,1);ctx.lineTo(-8,1);ctx.closePath();}
 ctx.fillStyle=ready?'#c5ceca':'#9a9e94';ctx.fill();ctx.stroke();ctx.strokeStyle='#e3dfce';ctx.lineWidth=1.3;ctx.beginPath();if(ready){ctx.moveTo(-6,-8);ctx.lineTo(-4,-8);ctx.moveTo(4,-8);ctx.lineTo(6,-8);}else{ctx.moveTo(-6,-3);ctx.lineTo(6,-3);}ctx.stroke();ctx.restore();
}
// Only the accepted server motion receipt, and actual distance travelled.
 // No predicted trail or hit effect; contact/KO/block removes the receipt.
function drawFoxCut(visual){
 if(!foxCutTrial()||room?.status!=='playing'||!Number.isFinite(visual?.time))return null;
 const p=visual.fighters?.find(f=>f.id===ownId&&f.top==='fox'&&f.alive&&!f.actionBlocked),s=p?.foxCut;
 if(!s||![s.at,s.until,s.x,s.y,p.x,p.y].every(Number.isFinite)||visual.time<s.at-.005||visual.time>=s.until)return null;
 const dx=p.x-s.x,dy=p.y-s.y,len=Math.hypot(dx,dy);if(len<2)return null;
 const nx=dx/len,ny=dy/len,end=Math.min(20,len*.35),tail=Math.min(36,len);
 if(tail<=end+1)return null;
 ctx.save();ctx.globalAlpha=Math.max(.2,1-(visual.time-s.at)/.28);ctx.lineCap='round';
 // Cut behind the actual rotor, short brushed-steel line, no glow or ring.
 const x=CX+p.x,y=CY+p.y;
 ctx.beginPath();ctx.rect(0,0,W,H);ctx.rect(CX-52,CY-300,104,84);ctx.rect(CX-52,CY+216,104,84);ctx.rect(CX-310,CY-52,94,104);ctx.rect(CX+216,CY-52,94,104);ctx.clip('evenodd');
 for(const [width,col] of [[5,'#26363d'],[2.5,'#c5d6dc']]){ctx.strokeStyle=col;ctx.lineWidth=width;ctx.beginPath();ctx.moveTo(x-nx*tail,y-ny*tail);ctx.lineTo(x-nx*end,y-ny*end);ctx.stroke();}
 ctx.restore();return {owner:p.id,at:s.at,age:visual.time-s.at,travel:len,tail};
}
function drawBreakableBody(p,poseTime,x,y,r,col,acc,ang,build,id,w,identity){
 const b=room?.ringBreakTrial&&p?.ringBreak&&poseTime>=p.ringBreak.at-.005?p.ringBreak:null;
 if(!b){drawTopBody(x,y,r,col,acc,ang,build,id,w,identity);return;}
 ctx.save();ctx.translate(x,y);ctx.beginPath();
 if(b.count===1){ctx.rect(-r*2,-r*2,r*4,r*4);const a=b.angle+ang,inner=r*.61,outer=r*1.65;ctx.moveTo(Math.cos(a-.55)*inner,Math.sin(a-.55)*inner);ctx.arc(0,0,inner,a-.55,a+.55);ctx.lineTo(Math.cos(a+.55)*outer,Math.sin(a+.55)*outer);ctx.arc(0,0,outer,a+.55,a-.55,true);ctx.closePath();ctx.clip('evenodd');}
 else{ctx.arc(0,0,r*.61,0,TAU);ctx.clip();}
 drawTopBody(0,0,r,col,acc,ang,build,id,w,identity);ctx.restore();
}
function drawRingPieces(visual){
 if(!room?.ringBreakTrial||!visual?.fighters||!Number.isFinite(visual.time))return [];
 const marks=[];
 for(const p of visual.fighters){const b=p.ringBreak;if(!b||visual.time<b.at-.005||visual.time-b.at>.60)continue;
  const age=Math.max(0,visual.time-b.at),speed=Math.hypot(...b.velocity),nx=b.velocity[0]/speed,ny=b.velocity[1]/speed;
  if(!Number.isFinite(nx+ny))continue;
  for(let i=0;i<(b.count===1?1:3);i++){
   const spread=b.count===1?0:(i-1)*.42,dx=nx*Math.cos(spread)-ny*Math.sin(spread),dy=nx*Math.sin(spread)+ny*Math.cos(spread),travel=Math.min(speed*40,300)*age*.55;
   const x=b.point.x+dx*travel,y=b.point.y+dy*travel;ctx.save();ctx.translate(CX+x,CY+y);ctx.rotate(Math.atan2(dy,dx)+age*7);
   ctx.globalAlpha=age>.44?Math.max(0,(.60-age)/.16):1;ctx.beginPath();ctx.moveTo(-6,-10);ctx.lineTo(8,-7);ctx.lineTo(11,5);ctx.lineTo(-3,9);ctx.closePath();ctx.fillStyle='#526166';ctx.fill();ctx.strokeStyle='#141c20';ctx.lineWidth=1.5;ctx.stroke();ctx.beginPath();ctx.moveTo(-6,-10);ctx.lineTo(8,-7);ctx.lineTo(11,5);ctx.strokeStyle='#c7d2d0';ctx.lineWidth=2.4;ctx.stroke();ctx.restore();
   marks.push({victim:p.id,count:b.count,x,y,source:b.point.source});
  }
 }
 return marks;
}
function drawTop(p,t,tm,dt){
 if(p.launchPending)return;
 const ordinary=['colosseum','vortex'].includes(room?.arena),w=ordinary?witnessFor(p,presentationState()?.time):null,identity=rotorIdentity(p,t);
 if(!p.alive){
  if(['colosseum','vortex'].includes(room?.arena)&&p.reason==='擊出場外'){const g=room?.shortMode&&room.shortGate,k=room.code+':'+room.round,shown=shortGatePaint?.key===k&&shortGatePaint.seq===g?.seq?performance.now()-shortGatePaint.wall:0;if(!g||g.id!==p.id||shown>=520||presentationState()?.time<g.at-.005)return;}
  const x=CX+p.x,y=CY+p.y;
  ctx.save();ctx.globalAlpha=p.reason==='擊出場外'&&room?.shortMode?Math.max(.12,.88*(1-(shortGatePaint?.key===room.code+':'+room.round?performance.now()-shortGatePaint.wall:0)/520)):ordinary?.82:p.reason==='擊出場外'?.25:.42;ctx.translate(x,y);
  if(ordinary&&w){const a=w.axis,lean=Math.atan2(a[2],a[0]);ctx.rotate(lean);ctx.scale(Math.max(.22,Math.min(1,Math.abs(a[1]))),1);ctx.rotate(-lean);}else if(p.reason!=='擊出場外')ctx.scale(1,p.posture==='stopped'?.65:.36);
  drawBreakableBody(p,presentationState()?.time,0,0,22,ordinary?(p.build?.paint||t.color):p.posture==='stopped'?'#485159':t.color,ordinary?t.accent:p.posture==='stopped'?'#b9b7a3':t.accent,p.spinPhase||0,p.build,t.id,w,identity);const spent=fortressLatchState(p,presentationState()?.time)==='closed';if(spent)drawFortressLatch(22,'closed');ctx.restore();if(w)spinDrawn.push({id:p.id,top:p.top,posture:p.posture,alive:false,...w,...(fortressQuadTrial()&&p.id===ownId?{fortressLatchState:spent?'closed':'none'}:{}),identity:identity?'steel-six-pad':null,paint:p.build?.paint||t.color});return;
 }let x=CX+p.x,y=CY+p.y;const col=p.build?.paint||t.color,acc=t.accent,ang=Number.isFinite(p.spinPhase)?p.spinPhase:0,r=22;const wobble=(p.wobble||0)/100; if(!['colosseum','vortex'].includes(room?.arena)){x+=Math.sin(tm*23)*wobble*3;y+=Math.cos(tm*27)*wobble*3;}let tr=trails[p.id]||(trails[p.id]=[]);const poseTime=presentationState()?.time;if(['colosseum','vortex'].includes(room?.arena)){const prev=tr.at(-1);if(prev&&(!Number.isFinite(poseTime)||poseTime<prev.t||poseTime-prev.t>.28||Math.hypot(p.x-prev.px,p.y-prev.py)>112))tr.length=0;if(Number.isFinite(poseTime)&&(!tr.length||poseTime-tr.at(-1).t>.035)&&(!tr.length||Math.hypot(p.x-tr.at(-1).px,p.y-tr.at(-1).py)>1.8))tr.push({x:CX+p.x,y:CY+p.y,px:p.x,py:p.y,t:poseTime});while(tr.length&&poseTime-tr[0].t>.28)tr.shift();}else tr.push({x,y,alpha:1});if(tr.length>15)tr.shift();if(tr.length>1){ctx.save();ctx.lineCap='round';for(let i=1;i<tr.length;i++){ctx.strokeStyle=color(col,i/tr.length*(['colosseum','vortex'].includes(room?.arena)?.25:.35));ctx.lineWidth=['colosseum','vortex'].includes(room?.arena)?1+i/tr.length*3:2+i/tr.length*7;ctx.beginPath();ctx.moveTo(tr[i-1].x,tr[i-1].y);ctx.lineTo(tr[i].x,tr[i].y);ctx.stroke();}ctx.restore();}
 if(!['colosseum','vortex'].includes(room?.arena)&&p.boost&&Math.random()<.28)spawnBurst(p.x,p.y,col,2,40);
 if(p.phase&&!['colosseum','vortex'].includes(room?.arena)){ctx.save();ctx.globalAlpha=.33;drawTopBody(x-17,y+10,r,col,acc,ang-.4);drawTopBody(x+18,y-8,r,col,acc,ang+.4);ctx.restore();}
 ctx.save();ctx.translate(x,y);ctx.fillStyle='#0009';ctx.beginPath();ctx.ellipse(3,15,27,10,0,0,TAU);ctx.fill();ctx.restore();
 if(p.id===targetId&&!['colosseum','vortex'].includes(room?.arena)){ctx.save();ctx.setLineDash([5,5]);ctx.strokeStyle='#ffec73';ctx.lineWidth=3;pathCircle(x,y,34);ctx.stroke();ctx.restore();}
 if(p.charging&&!['colosseum','vortex'].includes(room?.arena)){ctx.save();ctx.strokeStyle='#ffe0a0';ctx.lineWidth=2;ctx.shadowBlur=0;pathCircle(x,y,32);ctx.stroke();ctx.restore();}
 if(p.shield){ctx.save();ctx.strokeStyle='#b6eafd';ctx.lineWidth=2;ctx.shadowColor='#71d6ff';ctx.shadowBlur=['colosseum','vortex'].includes(room?.arena)?0:15;ctx.setLineDash([8,5]);ctx.lineDashOffset=-tm*28;pathCircle(x,y,30);ctx.stroke();ctx.restore();}
 if(p.blade){rotRing(x,y,['colosseum','vortex'].includes(room?.arena)?29:34,4,-tm*3,color(acc,.65),['colosseum','vortex'].includes(room?.arena)?1.5:4);}
 if(p.impact&&!['colosseum','vortex'].includes(room?.arena))glowCircle(x,y,27,'rgba(255,243,220,.62)',20);if(p.rail&&!['colosseum','vortex'].includes(room?.arena)){rotRing(x,y,31,3,tm*8,'#9bc8cd',2);}
 // Use the authoritative spin phase and tilt; show the underside when inverted.
 const measuredAxis=p.axis||(Array.isArray(p.q)?[2*(p.q[0]*p.q[1]-p.q[2]*p.q[3]),1-2*(p.q[0]**2+p.q[2]**2),2*(p.q[1]*p.q[2]+p.q[0]*p.q[3])]:[0,1,0]);
 const tell=window.SPINBREAK_COMBAT_READABILITY.windupPose(p,poseTime),a=tell?[tell.dx*Math.sin(tell.angle),Math.cos(tell.angle),tell.dz*Math.sin(tell.angle)]:measuredAxis;
 const lean=Math.atan2(a[2],a[0]),flat=Math.max(.22,Math.min(1,Math.abs(a[1])));
 ctx.save();ctx.translate(x,y);
 // Override the visual tilt during the tell; never stack natural wobble on it.
 if(tell){ctx.translate(tell.dx*2.5*tell.progress,tell.dz*2.5*tell.progress);ctx.translate(0,tell.lower*40);}
 // The visible thickness follows the measured axis, not a cosmetic wobble oscillator.
 if(ordinary&&Math.hypot(a[0],a[2])>.20){const sx=-a[0]*8,sy=-a[2]*8;ctx.save();ctx.translate(sx,sy);ctx.rotate(lean);ctx.scale(flat,1);ctx.rotate(-lean);drawBreakableBody(p,poseTime,0,0,r,'#303c43','#9da9a9',ang,p.build,t.id);ctx.restore();}
 ctx.rotate(lean);ctx.scale(flat,1);ctx.rotate(-lean);
 drawBreakableBody(p,poseTime,0,0,r,a[1]<0?'#485159':col,a[1]<0?'#b9b7a3':acc,ang,p.build,t.id,w,identity);
 const broken=fortressMark?.key===room?.code+':'+room?.round&&fortressMark.owner===p.id&&poseTime>=fortressMark.at-.005;
 const quadLatch=fortressLatchState(p,poseTime);
 const latch=quadLatch==='armed'||(room?.shortMode&&room.status==='playing'&&p.id===ownId&&p.top==='behemoth'&&p.fortressArmed===true&&!broken);
 if(latch||quadLatch==='closed')drawFortressLatch(r,quadLatch||'armed');
 const holdLatch=p.id===ownId?heldCutState():null;if(holdLatch)drawHoldCutLatch(r,holdLatch==='ready');
 if(w)spinDrawn.push({id:p.id,top:p.top,posture:p.posture,alive:true,...w,...(p.top==='behemoth'&&p.id===ownId&&(room?.shortMode||fortressQuadTrial())?{fortressLatch:!!latch,...(fortressQuadTrial()?{fortressLatchState:quadLatch||'none'}:{})}:{}),...(holdLatch?{holdCutLatch:holdLatch}:{}),windupVisible:tell,identity:identity?'steel-six-pad':null,paint:p.build?.paint||t.color});
 if(a[1]<0){ctx.fillStyle='#252c30';pathCircle(0,0,8);ctx.fill();ctx.fillStyle='#b9b7a3';pathCircle(0,0,3);ctx.fill();}
 ctx.restore();
 // fighter callout
 ctx.fillStyle=p.id===ownId?'#fff1c9':'#dfebff';ctx.shadowColor='#000';ctx.shadowBlur=7;ctx.textAlign='center';ctx.font=`${p.id===ownId?'bold ':''}12px system-ui`;if(combatText&&(p.id===ownId||p.id===targetId))ctx.fillText((p.id===ownId?'★ ':'')+p.name,x,y-38);else if(p.id===ownId&&(room?.practice||!['colosseum','vortex'].includes(room?.arena))){ctx.fillStyle='#e4f1f0';ctx.beginPath();ctx.moveTo(x,y-29);ctx.lineTo(x-4,y-36);ctx.lineTo(x+4,y-36);ctx.closePath();ctx.fill();}ctx.shadowBlur=0;
 if(['colosseum','vortex'].includes(room?.arena))return;
 if(p.cool===0){ctx.fillStyle=color(acc,.8);ctx.fillRect(x-13,y+30,26,3);}else{ctx.fillStyle='#101a2b';ctx.fillRect(x-13,y+30,26,3);ctx.fillStyle=color(col,.8);ctx.fillRect(x-13,y+30,26*clamp(1-p.cool/(t.cd||10),0,1),3);}
}
// Four representative attack-ring silhouettes, independent of ratchet teeth.
function drawColosseumRotor(x,y,r,col,acc,ang,build,id,w,identity=false){
 const styles={phoenix:{lobes:3,root:.70,tip:1.27,land:.72,segments:3},solar:{lobes:5,root:1.01,tip:1.11,land:.83,segments:0},glacier:{lobes:8,root:1.03,tip:1.14,land:.89,segments:0},leviathan:{lobes:6,root:.79,tip:1.20,land:.68,segments:6}};
 const s=styles[id];if(!s)return false;
 ctx.save();ctx.translate(x,y);ctx.rotate(ang);
 const contour=(factor=1)=>{ctx.beginPath();for(let i=0;i<=144;i++){const a=i*TAU/144,u=(a*s.lobes/TAU)%1;let p=id==='phoenix'?(u<.72?u/.72:(1-u)/.28):id==='glacier'?Math.pow(Math.sin(Math.PI*u),.45):Math.sin(Math.PI*u)**(id==='leviathan'?.72:1.8);p=Math.max(0,p);const rr=r*factor*(s.root+(s.tip-s.root)*p);if(i)ctx.lineTo(Math.cos(a)*rr,Math.sin(a)*rr);else ctx.moveTo(Math.cos(a)*rr,Math.sin(a)*rr);}ctx.closePath();};
 contour();ctx.fillStyle='#11191e';ctx.fill();ctx.strokeStyle='#10171a';ctx.lineWidth=productDuel()?1.5:3;ctx.stroke();
 contour(.94);if(productDuel()){const edge=ctx.createLinearGradient(-r,-r,r,r);edge.addColorStop(0,'#e5e9e1');edge.addColorStop(.24,'#b0b9b7');edge.addColorStop(.55,'#707e82');edge.addColorStop(.78,'#a6b4b4');edge.addColorStop(1,'#e0d4bb');ctx.fillStyle=identity?identityEdge(r):edge;}else ctx.fillStyle='#a5b0b1';ctx.fill();contour(.83);ctx.fillStyle=col;ctx.fill();
 // Distinct radial masses remain recognizable even when rotational phase blurs.
 pathCircle(0,0,r*s.land);ctx.fillStyle='#202a30';ctx.fill();
 if(id==='solar'){pathCircle(0,0,r*.76);ctx.strokeStyle=acc;ctx.lineWidth=r*.23;ctx.stroke();pathCircle(0,0,r*.38);ctx.fillStyle=col;ctx.fill();}
 else if(id==='glacier'){pathCircle(0,0,r*.89);ctx.strokeStyle='#c7d0ce';ctx.lineWidth=r*.18;ctx.stroke();pathCircle(0,0,r*.53);ctx.strokeStyle='#64787c';ctx.lineWidth=r*.15;ctx.stroke();}
 else {for(let i=0;i<s.segments;i++){const a=i*TAU/s.segments;ctx.beginPath();ctx.arc(0,0,r*(id==='phoenix'?.82:.91),a+.13,a+TAU/s.segments-(id==='phoenix'?.47:.29));ctx.strokeStyle=id==='phoenix'?acc:'#bccdca';ctx.lineWidth=r*(id==='phoenix'?.19:.15);ctx.stroke();}pathCircle(0,0,r*.43);ctx.strokeStyle=id==='leviathan'?col:acc;ctx.lineWidth=r*.13;ctx.stroke();}
 drawSpinEtch(r,id,w);if(identity)drawIdentityPads(r);pathCircle(0,0,r*.20);ctx.fillStyle='#10181b';ctx.fill();pathCircle(0,0,r*.105);ctx.fillStyle='#c3c9c4';ctx.fill();
 ctx.restore();return true;
}
// Off-centre machined notch, attached to the same transform as the rotor.
function drawSpinEtch(r,id,w){
 if(!w)return;
 const band=({solar:.76,glacier:.89,phoenix:.82,leviathan:.91})[id]||.80,rad=r*band,start=.21,width=.36;
 const sweep=Math.min(w.exposure,TAU-width),from=start-(w.direction>0?sweep:w.direction===0?sweep*.5:0),to=start+width+(w.direction<0?sweep:w.direction===0?sweep*.5:0);
 ctx.save();ctx.lineCap='butt';ctx.globalAlpha*=Math.max(.27,width/(width+sweep));
 ctx.beginPath();ctx.arc(0,0,rad,from,to);ctx.strokeStyle='#10191f';ctx.lineWidth=r*.23;ctx.stroke();
 ctx.beginPath();ctx.arc(0,0,rad+r*.066,from,to);ctx.strokeStyle='#d4d9cf';ctx.lineWidth=r*.085;ctx.stroke();ctx.restore();
}
function drawTopBody(x,y,r,col,acc,ang,build,id,w,identity=false){if((room?.arena||'colosseum')==='colosseum'&&drawColosseumRotor(x,y,r,col,acc,ang,build,id,w,identity))return;ctx.save();ctx.translate(x,y);ctx.rotate(ang);ctx.shadowColor='#000';ctx.shadowBlur=3;ctx.fillStyle='#202a30';pathCircle(0,3,r+3);ctx.fill();ctx.shadowBlur=0;
 // Cutting teeth and outer chassis
 const teeth=Math.max(2,Math.min(9,+(parts.ratchets.find(x=>x.id===build?.ratchet)?.gear||5)));for(let i=0;i<teeth;i++){const a=i*TAU/teeth;ctx.save();ctx.rotate(a);ctx.fillStyle=i%2?col:acc;ctx.beginPath();ctx.moveTo(r-2,-6);ctx.lineTo(r+7,-5);ctx.lineTo(r+5,5);ctx.lineTo(r-2,6);ctx.closePath();ctx.fill();if(productDuel()){ctx.strokeStyle='#182124';ctx.lineWidth=1;ctx.stroke();ctx.beginPath();ctx.moveTo(r+5.8,-4);ctx.lineTo(r+4,4);ctx.strokeStyle='#c9d4d3';ctx.lineWidth=1.2;ctx.stroke();}ctx.restore();}
 const g=ctx.createRadialGradient(-6,-7,1,0,0,r);g.addColorStop(0,acc);g.addColorStop(.32,col);g.addColorStop(.55,'#1b2741');g.addColorStop(.82,col);g.addColorStop(1,'#0d1528');ctx.fillStyle=g;pathCircle(0,0,r);ctx.fill();ctx.strokeStyle=acc;ctx.lineWidth=2;pathCircle(0,0,r-2);ctx.stroke();if(productDuel()){const edge=ctx.createLinearGradient(-r,-r,r,r);edge.addColorStop(0,'#eef1e9');edge.addColorStop(.55,'#75868a');edge.addColorStop(1,'#d3dedb');ctx.strokeStyle=identity?identityEdge(r):edge;ctx.lineWidth=1.4;pathCircle(0,0,r-1);ctx.stroke();}ctx.strokeStyle='#dceef0aa';ctx.lineWidth=1;pathCircle(0,0,r-8);ctx.stroke();
 for(let i=0;i<5;i++){const a=i*TAU/5;ctx.save();ctx.rotate(a);ctx.fillStyle=acc;ctx.beginPath();ctx.moveTo(-3,-8);ctx.lineTo(0,-17);ctx.lineTo(5,-8);ctx.closePath();ctx.fill();ctx.restore();}
 ctx.fillStyle='#16253a';pathCircle(0,0,8);ctx.fill();const bitId=build?.bit||'taper';ctx.fillStyle=bitId==='gear'?'#8ef5ff':bitId==='rubber'?'#ffbb66':acc;if(bitId==='needle'){ctx.beginPath();ctx.moveTo(0,-8);ctx.lineTo(8,5);ctx.lineTo(-8,5);ctx.closePath();ctx.fill();}else if(bitId==='flat'||bitId==='rush'){ctx.fillRect(-6,-6,12,12);}else{pathCircle(0,0,bitId==='ball'?6.6:5.3);ctx.fill();}glowCircle(0,0,2.3,'#fff8e8',5);drawSpinEtch(r,id,w);if(identity)drawIdentityPads(r);ctx.restore();}
function introDuel(t){const top=getTop(selected)||getTop('phoenix'),rival=tops.find(p=>p.id==='raptor'&&p.id!==top?.id)||tops.find(p=>p.id!==top?.id);if(!top||!rival)return;drawTopBody(CX-74,CY+40,22,build.paint||top.color,top.accent,.35,build,top.id);drawTopBody(CX+74,CY-22,22,rival.color,rival.accent,1.1,{ratchet:'wide7',bit:'taper',core:'alloy'},rival.id);}
// Machined floor seam only: no collider, glow, projected ring or overlay.
// Consume the very same authoritative sampled state used for scoring.
function drawCenterControl(visual){
 const s=visual?.centerControl;if(!dualShort()||!room.centerTrial||!s||visual.round!==room.round)return;
 const r=s.radius,actors=visual.fighters||[],ids=[ownId,'bot0','bot1'];
 const paint=id=>id===ownId?'#df7658':id==='bot0'?'#72bde8':'#d5bc89';
 const signal=s.inside.length>1?'#dfddd0':s.owner?paint(s.owner):'#5b6668';
 ctx.save();ctx.translate(CX,CY);
 ctx.beginPath();ctx.arc(0,0,r,0,TAU);ctx.strokeStyle='#152025';ctx.lineWidth=6;ctx.stroke();
 ctx.strokeStyle='#718084';ctx.lineWidth=1;ctx.stroke();
 // Eight narrow inset segments: steady owner colour, alternate short pale
 // marks when contested, dark unclaimed. No flashing or area fill.
 for(let i=0;i<8;i++){const a=i*TAU/8+.09;ctx.beginPath();ctx.arc(0,0,r,a,a+.25);ctx.lineWidth=4;ctx.strokeStyle=s.inside.length>1&&i%2?'#786f5d':signal;ctx.stroke();}
 // One embedded three-channel ruler, outside the objective but well inside
 // the guard. 20 seconds full scale, muted eliminated channels.
 ctx.translate(0,r+8);ctx.fillStyle='#182226';ctx.fillRect(-77,-2,154,15);ctx.strokeStyle='#576265';ctx.lineWidth=.8;ctx.strokeRect(-77,-2,154,15);
 for(let i=0;i<3;i++){const id=ids[i],x=-72+i*50,ticks=s.ticks[id]||0,live=actors.find(p=>p.id===id)?.alive;ctx.globalAlpha=live===false?.38:1;ctx.fillStyle='#39464a';ctx.fillRect(x,2,44,3);ctx.fillStyle=paint(id);ctx.fillRect(x,2,44*Math.min(1,ticks/(20*s.tps)),3);
  ctx.font='bold 9px system-ui';ctx.textAlign='center';ctx.fillText((i===0?'你':i===1?'A':'B')+' '+(ticks/s.tps).toFixed(1),x+22,12);}
 ctx.restore();
}
function frame(now){if(window.SPIN3D_READY&&!room?.shortMode){requestAnimationFrame(frame);return;}if(closeDuelTimeline()){frameVisual=presentationState();frameSampling=true;}showSyncedEvents();const dt=clamp((now-renderLast)/1000,0,.055);renderLast=now;playTime+=dt;canvasResize();ctx.save();ctx.setTransform(scale,0,0,scale,0,0);ctx.clearRect(0,0,W,H);const offs=shake>0?(Math.random()-.5)*shake:0;ctx.translate(offs,offs*.7);shake=Math.max(0,shake-dt*24);castFrame=null;const arenaStart=performance.now();if(castTrial())drawCastStage();else{bg(playTime);drawArena(playTime,room?.arena||'colosseum',presentationState()?.radius||235,presentationState()?.time||0);}const arenaMs=performance.now()-arenaStart;drawGeometry(presentationState()?.geometry||null,presentationState()?.radius||235,playTime,presentationState()?.forgeGate||null);
 const visual=presentationState();const ringPieces=drawRingPieces(visual);const foxCut=drawFoxCut(visual);const leviathanPull=pullFX.draw(ctx,CX,CY,visual,room,ownId,pullTrial(),pullMark);drawCenterControl(visual);const gateScore=drawScoredGate(visual),blastHeat=drawBlastHeat(visual),blastTrace=drawBlastTrace(visual),fortressHit=drawFortressHit(visual);spinDrawn=[];if(visual?.fighters&&(room?.status==='playing'||room?.status==='results')){const ids=new Set();for(const p of visual.fighters){ids.add(p.id);let v=vis[p.id];if(!v){v=vis[p.id]={x:p.x,y:p.y};}v.x=p.x;v.y=p.y;const t=getTop(p.top);if(t)drawTop({...p,x:v.x,y:v.y},t,playTime,dt);}
 for(const id of Object.keys(trails))if(!ids.has(id))delete trails[id];}else if(tops.length)introDuel(playTime);
 window.SPINBREAK_SPIN_DIAGNOSTICS={...(room?.ringBreakTrial?{ringPieces,ringDamage:visual?.fighters?.map(p=>({id:p.id,count:p.ringBreak?.count||0}))}:{}),...(foxCutTrial()?{foxCut}:{}),...(fortressQuadTrial()?{fortressHit}:{}),...(pullTrial()?{leviathanPull}:{}),renderer:'2d',time:visual?.time,round:room?.round,actors:spinDrawn,readableTrial:readableTrial(),quadTrial:quadTrial(),castSteel:castTrial(),castFrame,arenaMs,world:{width:W,height:H,scale},...(room?.shortMode?{blastHeat,blastTrace,fortressHit,gateScore,forgeGate:visual?.forgeGate||null}: {})};drawWaves(dt);drawParticles(dt);ctx.restore();const cueW=els.stage.clientWidth,cueH=els.stage.clientHeight;window.SPINBREAK_CUES?.draw({latest:visual,room:quadTrial()?{...room,quadTrial:true}:readableTrial()?{...room,readableTrial:true}:room,ownId,targetId,combatText,launch},p=>({x:(CX+p.x+offs)*cueW/W,y:(CY+p.y+offs*.7)*cueH/H}),cueW,cueH);if(flash>0){flash-=dt;ctx.save();ctx.fillStyle=`rgba(255,246,227,${flash*.4})`;ctx.fillRect(0,0,W,H);ctx.restore();}frameSampling=false;frameVisual=null;requestAnimationFrame(frame);}
window.addEventListener('visibilitychange',()=>{if(!document.hidden&&ws?.readyState===WebSocket.OPEN){send({t:'ping',sentAt:Date.now()});if(hudPending&&room?.status==='playing'&&latest)refreshBattleHUD();}});
network();setInterval(()=>{if(ws?.readyState===WebSocket.OPEN){if(Date.now()-lastServerSeen>50000)ws.close();else send({t:'ping',sentAt:Date.now()});}},8000);requestAnimationFrame(frame);
})();
