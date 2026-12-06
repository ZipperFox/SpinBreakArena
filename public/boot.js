'use strict';
(() => {
 const $=id=>document.getElementById(id);
 const state={network:'waiting',catalog:'waiting',renderer:'waiting',detail:'',helloCount:0,topCount:0,error:''};
 const labels={network:{waiting:'等待連線',connecting:'連線中',socket:'已連線・等待伺服器資料',ready:'已連線',offline:'連線失敗／已中斷'},catalog:{waiting:'等待資料',loading:'建立陀螺選單中',ready:'已就緒',failed:'資料或選單建立失敗'},renderer:{waiting:'準備中',loading:'載入 WebGL 資源',ready:'3D 已就緒',failed:'3D 無法啟動・使用 2D 備援'}};
 let changed=Date.now(),retryNetwork=null;
 function render(){
   const s=$('startupStatus');if(!s)return;
   for(const [k,id,title] of [['network','startupNetwork','伺服器'],['catalog','startupCatalog','陀螺選單'],['renderer','startupRenderer','畫面']])$(id).textContent=title+'：'+(labels[k][state[k]]||state[k])+(k==='catalog'&&state.catalog==='ready'?'（'+state.topCount+' 款）':'');
   const ready=state.network==='ready'&&state.catalog==='ready';
   for(const id of ['btnCreate','btnJoin']){const b=$(id);if(b)b.disabled=!ready;}
   const stalled=Date.now()-changed>9000&&(!ready||state.renderer!=='ready');
   const bad=state.network==='offline'||state.catalog==='failed'||state.renderer==='failed';
   $('startupDetail').textContent=state.detail||(stalled?'載入未完成：請查看上方未就緒的項目，必要時重試。':ready&&state.renderer==='ready'?'連線、陀螺選單與 3D 已就緒。':'等待上方各項資源完成。');
   $('startupRetry').hidden=!(bad||stalled);
   s.dataset.network=state.network;s.dataset.catalog=state.catalog;s.dataset.renderer=state.renderer;
   s.classList.toggle('startup-ready',ready&&state.renderer==='ready');
 }
 function update(values){if(Object.keys(values).some(k=>state[k]!==values[k]))changed=Date.now();Object.assign(state,values);render();}
 window.SPINBREAK_BOOT={state,update,setRetry(fn){retryNetwork=fn;}};
 function retry(){
   if(document.body.classList.contains('round-playing')){update({detail:'對戰中請勿重新整理，系統將保留房間並自動重連。'});retryNetwork?.();return;}
   if(state.renderer==='failed'||state.catalog==='failed'||!window.SPINBREAK_3D_BRIDGE){location.reload();return;}
   retryNetwork?.();
 }
 $('startupRetry')?.addEventListener('click',retry);
 window.addEventListener('error',e=>{
   const src=e.target?.src||e.filename||'';
   const message=String(e.message||'資源載入失敗').slice(0,160);
   if(/arena3d|three|forge\//.test(src))update({renderer:'failed',detail:'3D 資源錯誤：'+message,error:message});
   else if(/client\.js|sync\.js/.test(src))update({catalog:'failed',detail:'遊戲程式啟動失敗：'+message,error:message});
 },true);
 window.addEventListener('unhandledrejection',e=>{if(state.renderer==='loading')update({renderer:'failed',detail:'3D 初始化失敗：'+String(e.reason?.message||e.reason).slice(0,120)});});
 setInterval(render,1000);render();
})();
