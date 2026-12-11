'use strict';
(() => {
 const button=document.getElementById('renderDiagToggle'),panel=document.getElementById('renderDiagPanel'),output=document.getElementById('renderDiagText'),close=document.getElementById('renderDiagClose');
 if(!button||!panel||!output||!close)return;
 let timer=null,previous=null,probe=null;
 const run=document.getElementById('cadenceRun'),stop=document.getElementById('cadenceStop'),result=document.getElementById('cadenceResult'),track=document.getElementById('cadenceTrack'),dot=document.getElementById('cadenceDot');
 const fmt=x=>Number.isFinite(x)?x.toFixed(1):'未知';
 const age=(n,t)=>t===null||t===undefined?'未知':fmt(n-t)+' ms';
 function sample(){
  const d=window.SPINBREAK_PERF?.diagnostic?.();if(!d){output.textContent='診斷尚未就緒';return;}
  const active=d.visibility==='visible',same=previous&&previous.visibleChanges===d.visibleChanges&&active&&previous.visibility==='visible',dt=same?(d.now-previous.now)/1000:0;
  const raf=dt>0?(d.rafCount-previous.rafCount)/dt:null,draw=dt>0?(d.submitted-previous.submitted)/dt:null,garage=dt>0?d.garageCount-previous.garageCount:null;
  const scene=d.scene||{},hud=document.getElementById('graphicsFps')?.textContent||'未知';
  const hudStatus=!active?'背景暫停':!Number.isFinite(d.hudAt)?'尚未更新':d.now-d.hudAt>4500?'更新逾 4.5 秒（可能停滯）':hud!==d.hudText?'顯示與最後寫入不一致':'近期有更新（數值相同不代表卡住）';
  output.textContent=[
   'WebGL 路徑：'+({software:'軟體渲染',hardware:'回報實體 GPU 型號（非加速保證）',unknown:'未知',unavailable:'WebGL 不可用'})[d.device.kind],
   'Renderer：'+(d.device.renderer||'未知（瀏覽器未公開）'),
   'Vendor：'+(d.device.vendor||'未知'),
   'API / MSAA：'+(d.device.webgl||'未知')+' / '+(d.device.samples??'未知'),
   '頁面：'+d.visibility+'；焦點 '+(d.focus?'有':'無'),
   '前景 rAF：'+fmt(raf)+' Hz；最近間隔 '+fmt(d.rafGap)+' ms；距最近 '+age(d.now,d.rafAt),
   '渲染提交：'+fmt(draw)+' 次/秒；最近間隔 '+fmt(d.submitGap)+' ms；距最近 '+age(d.now,d.submitAt),
   '單次提交 CPU：'+fmt(d.submitCPU)+' ms（不等於 GPU 完成時間）',
   'FPS HUD：'+hud+'；寫入 '+d.hudWrites+' 次；距寫入 '+age(d.now,d.hudAt)+'；'+hudStatus,
   '畫質：'+(scene.quality||'未知')+' / '+(scene.tier||'未知')+'；像素比例 '+(scene.ratio??'未知')+'；畫布 '+(scene.canvas?.join('×')||'未知'),
   '戰鬥：'+(scene.room||'未知')+'；存活模型 '+(scene.activeModels??'未知')+'；繪製 '+(scene.drawCalls??'未知')+' 次',
   '陰影：'+(scene.shadows===undefined?'未知':scene.shadows?'開':'關')+'；後製：'+(scene.postprocess===undefined?'未知':scene.postprocess?'開':'關'),
   '護欄：'+(scene.guardSinglePass===undefined?'未知':scene.guardSinglePass?'雙面單次提交':'原雙面兩次提交'),
   '車庫：總提交 '+d.garageCount+'；戰鬥中 '+d.garageBattleCount+'；本次取樣 '+(garage??'未知')+' 次',
   '診斷每秒更新，不測螢幕刷新或 GPU 完成。'
  ].join('\n');
  previous=d;if(run)run.disabled=!!probe||!window.SPINBREAK_CADENCE_CONTROL||window.SPINBREAK_3D_BRIDGE?.getMeta?.().room?.status==='playing'||!active;
 }
 function toggle(on){if(!on&&probe)finishProbe('已關閉診斷，恢復正常畫面');panel.hidden=!on;button.setAttribute('aria-expanded',String(on));if(timer!==null){clearInterval(timer);timer=null;}previous=null;if(on){sample();timer=setInterval(sample,1000);}}
 // Identical foreground, same page and same small 2D animation in both phases.
 // No renderer/quality/OS changes. Settle queued work for 1.5 s, measure 6 s each.
 const SETTLE=1500,MEASURE=6000;
 const read=()=>window.SPINBREAK_PERF.diagnostic();
 const ctl=()=>window.SPINBREAK_CADENCE_CONTROL;
 const signature=c=>JSON.stringify([c.arena,c.room,c.status,c.quality,c.tier,c.ratio,c.canvas,c.viewport]);
 const summary=(start,end,gaps,frames)=>{const seconds=(end.now-start.now)/1000,sorted=gaps.slice().sort((a,b)=>a-b),at=q=>sorted.length?sorted[Math.floor((sorted.length-1)*q)]:null;return {seconds,rafHz:(end.rafCount-start.rafCount)/seconds,drawHz:(end.submitted-start.submitted)/seconds,independent2DHz:frames/seconds,gapP50:at(.5),gapP95:at(.95),draws:end.submitted-start.submitted,garageDraws:end.garageCount-start.garageCount,focus:end.focus,visibility:end.visibility,renderer:end.device.renderer};};
 function valid(){const d=read(),c=ctl();return !!probe&&!!c&&d.focus&&d.visibility==='visible'&&d.visibleChanges===probe.visibilityChanges&&c.config.status!=='playing'&&signature(c.config)===probe.signature&&c.paused===(probe.mode==='no-scene');}
 function finishProbe(reason){
  if(!probe)return;
  const p=probe;probe=null;clearTimeout(p.timer);cancelAnimationFrame(p.raf);ctl()?.setPaused(false);track.hidden=true;stop.disabled=true;run.disabled=false;previous=null;
  const completed=p.rows.length===2&&p.rows[1].draws===0&&p.rows[1].garageDraws===0;
  const lines=p.rows.map((r,i)=>[i===0?'正常場景':'不提交場景',' rAF '+fmt(r.rafHz)+' Hz｜2D '+fmt(r.independent2DHz)+' Hz',' 提交 '+fmt(r.drawHz)+' 次/秒（共 '+r.draws+' 次）｜車庫 '+r.garageDraws+' 次',' 2D 更新間隔 P50 '+fmt(r.gapP50)+' / P95 '+fmt(r.gapP95)+' ms｜'+fmt(r.seconds)+' 秒'].join('\n'));
  result.textContent=(completed?'完成；已恢復正常畫面。':reason||'未完成有效對照')+'\n'+lines.join('\n\n')+(completed?'\n\n兩段皆為同頁前景；不提交段不代表 GPU／作業系統已完全排除。':'');
  window.SPINBREAK_CADENCE_RESULT={completed,reason:reason||null,rows:p.rows,config:p.config};
 }
 function frame(t){
  if(!probe)return;if(!valid()){finishProbe('焦點、場景、畫質或視窗改變；本次對照無效。');return;}
  // A DOM transform is updated by the independent rAF; not a WebGL draw or CSS autonomous animation.
  dot.style.transform='translateX('+(Math.sin(t*.004)*.5+.5)*100+'px)';
  if(probe.start){probe.frames++;if(probe.last!==null)probe.gaps.push(t-probe.last);probe.last=t;}
  probe.raf=requestAnimationFrame(frame);
 }
 function phase(mode){
  if(!probe)return;
  probe.mode=mode;probe.start=null;probe.last=null;probe.frames=0;probe.gaps=[];
  if(!ctl().setPaused(mode==='no-scene')){finishProbe('無法安全切換場景提交');return;}
  result.textContent=(mode==='normal'?'① 正常場景':'② 暫停 3D 與車庫提交')+'：準備 1.5 秒後量測 6 秒。可隨時停止。';
  probe.timer=setTimeout(()=>{
   if(!valid()){finishProbe('前景或設定已改變，本次對照無效。');return;}
   probe.start=read();
   probe.timer=setTimeout(()=>{
    if(!valid()){finishProbe('前景或設定已改變，本次對照無效。');return;}
    const end=read(),row=summary(probe.start,end,probe.gaps,probe.frames);probe.rows.push(row);
    if(mode==='normal'){if(row.draws<1){finishProbe('正常段未取得場景提交，本次對照無效。');return;}phase('no-scene');}else finishProbe(row.draws||row.garageDraws?'不提交段仍有場景或車庫提交；本次對照無效。':null);
   },MEASURE);
  },SETTLE);
 }
 run?.addEventListener('click',()=>{
  if(probe||!ctl()||!window.SPIN3D_READY||!read().focus||document.hidden||ctl().config.status==='playing'){if(result)result.textContent='請在前景大廳、3D 已就緒時開始。';return;}
  const config=ctl().config;probe={config,signature:signature(config),visibilityChanges:read().visibleChanges,rows:[],mode:'normal',start:null,raf:null,timer:null};
  window.SPINBREAK_CADENCE_RESULT=null;run.disabled=true;stop.disabled=false;track.hidden=false;phase('normal');if(probe)probe.raf=requestAnimationFrame(frame);
 });
 stop?.addEventListener('click',()=>finishProbe('手動停止，已恢復正常畫面。'));
 window.addEventListener('blur',()=>finishProbe('失去前景焦點，已恢復正常畫面。'));
 document.addEventListener('visibilitychange',()=>{if(document.hidden)finishProbe('切至背景，已恢復正常畫面。');});
 const restoreBattleFocus=()=>{if(window.SPINBREAK_3D_BRIDGE?.getMeta?.().room?.status==='playing')document.getElementById('stageFrame')?.focus({preventScroll:true});};
 button.addEventListener('click',()=>{toggle(panel.hidden);restoreBattleFocus();});close.addEventListener('click',()=>{toggle(false);if(window.SPINBREAK_3D_BRIDGE?.getMeta?.().room?.status==='playing')restoreBattleFocus();else button.focus();});toggle(false);
})();