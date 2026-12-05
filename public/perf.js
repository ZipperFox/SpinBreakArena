'use strict';
(() => {
 const local=/^(localhost|127\.0\.0\.1)$/.test(location.hostname);
 const config=local?Object.freeze({...window.__SPINBREAK_PERF_TEST}):Object.freeze({});
 const MAX=2048,groups=new Map();let started=performance.now(),lastFrame=null,renderCount=0,hiddenMs=0,hiddenAt=document.hidden?started:null,sceneInfo={},visibleChanges=0;
 // Lifetime counters independent of the aggregate profiling reset, for a cheap visible diagnostic.
 let device={renderer:null,vendor:null,kind:'unknown',webgl:null,samples:null},rafCount=0,rafAt=null,rafGap=null,submitted=0,submitAt=null,submitGap=null,submitCPU=null,hudAt=null,hudWrites=0,hudText=null,hudChangedAt=null,garageCount=0,garageBattleCount=0;
 const raf=t=>{if(document.hidden)return;const n=performance.now();rafGap=rafAt===null?null:n-rafAt;rafAt=n;rafCount++;};
 const hud=text=>{const n=performance.now();hudAt=n;hudWrites++;if(text!==hudText){hudText=text;hudChangedAt=n;}};
 const garageSubmitted=playing=>{garageCount++;if(playing)garageBattleCount++;};
 const setDevice=info=>{device={...device,...info};};
 const diagnostic=()=>({now:performance.now(),visibility:document.visibilityState,focus:document.hasFocus(),device,rafCount,rafAt,rafGap,submitted,submitAt,submitGap,submitCPU,hudAt,hudWrites,hudText,hudChangedAt,garageCount,garageBattleCount,visibleChanges,scene:sceneInfo});
 const group=k=>{if(!groups.has(k))groups.set(k,{count:0,total:0,max:0,values:[]});return groups.get(k)};
 function mark(k,ms){if(document.hidden||!Number.isFinite(ms)||ms<0)return;const g=group(k);g.count++;g.total+=ms;g.max=Math.max(g.max,ms);if(g.values.length<MAX)g.values.push(ms);else g.values[(g.count-1)%MAX]=ms;}
 function frame(ms,info){if(document.hidden)return;const now=performance.now();submitGap=submitAt===null?null:now-submitAt;submitAt=now;submitCPU=ms;submitted++;if(lastFrame!==null)mark('canvasFrameInterval',now-lastFrame);lastFrame=now;renderCount++;mark('arenaRenderSubmit',ms);sceneInfo=info;}
 function stat(g){const a=g.values.slice().sort((a,b)=>a-b);return {count:g.count,totalMs:+g.total.toFixed(2),meanMs:g.count?+(g.total/g.count).toFixed(2):null,p50Ms:a.length?+a[Math.floor((a.length-1)*.50)].toFixed(2):null,p95Ms:a.length?+a[Math.floor((a.length-1)*.95)].toFixed(2):null,maxMs:+g.max.toFixed(2)};}
 function snapshot(){const elapsed=performance.now()-started,visible=Math.max(0,elapsed-hiddenMs-(hiddenAt===null?0:performance.now()-hiddenAt));return {version:'RC1.3',method:'completed Three.js render submissions; not display/compositor refresh or GPU completion',elapsedMs:+elapsed.toFixed(1),foregroundMs:+visible.toFixed(1),hiddenMs:+(elapsed-visible).toFixed(1),visibleChanges,visible:!document.hidden,renderCount,fps:visible>0?+(renderCount/(visible/1000)).toFixed(2):0,groups:Object.fromEntries([...groups].map(([k,g])=>[k,stat(g)])),scene:sceneInfo,config};}
 function reset(){groups.clear();started=performance.now();lastFrame=null;renderCount=0;hiddenMs=0;hiddenAt=document.hidden?started:null;visibleChanges=0;}
 document.addEventListener('visibilitychange',()=>{visibleChanges++;rafAt=null;rafGap=null;submitAt=null;submitGap=null;const now=performance.now();if(document.hidden){hiddenAt=now;lastFrame=null;}else if(hiddenAt!==null){hiddenMs+=now-hiddenAt;hiddenAt=null;lastFrame=null;}});
 window.SPINBREAK_PERF={mark,frame,snapshot,reset,config,raf,hud,garageSubmitted,setDevice,diagnostic};
})();
