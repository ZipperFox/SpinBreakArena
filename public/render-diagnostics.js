'use strict';
(() => {
 const button=document.getElementById('renderDiagToggle'),panel=document.getElementById('renderDiagPanel'),output=document.getElementById('renderDiagText'),close=document.getElementById('renderDiagClose');
 if(!button||!panel||!output||!close)return;
 let timer=null,previous=null;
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
   '車庫：總提交 '+d.garageCount+'；戰鬥中 '+d.garageBattleCount+'；本次取樣 '+(garage??'未知')+' 次',
   '診斷每秒更新，不測螢幕刷新或 GPU 完成。'
  ].join('\n');
  previous=d;
 }
 function toggle(on){panel.hidden=!on;button.setAttribute('aria-expanded',String(on));if(timer!==null){clearInterval(timer);timer=null;}previous=null;if(on){sample();timer=setInterval(sample,1000);}}
 const restoreBattleFocus=()=>{if(window.SPINBREAK_3D_BRIDGE?.getMeta?.().room?.status==='playing')document.getElementById('stageFrame')?.focus({preventScroll:true});};
 button.addEventListener('click',()=>{toggle(panel.hidden);restoreBattleFocus();});close.addEventListener('click',()=>{toggle(false);if(window.SPINBREAK_3D_BRIDGE?.getMeta?.().room?.status==='playing')restoreBattleFocus();else button.focus();});toggle(false);
})();