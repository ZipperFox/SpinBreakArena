// Four-browser entry diagnostics. No gameplay hooks, no quality changes, no synthetic input.
import {appendFileSync} from 'node:fs';
import path from 'node:path';
// Serializable read of the actual page, shared by the observer and direct checkpoint.
export function readEntryPage(){
 const s=window.SPINBREAK_3D_BRIDGE?.getMeta?.(),r=s?.room;
 const rect=e=>{if(!e)return null;const q=e.getBoundingClientRect(),c=getComputedStyle(e);return {x:q.x,y:q.y,w:q.width,h:q.height,bottom:q.bottom,right:q.right,display:c.display,visibility:c.visibility,opacity:c.opacity,text:e.textContent?.trim().slice(0,300)};};
 const visible=q=>q&&q.w>0&&q.h>0&&q.display!=='none'&&q.visibility==='visible'&&Number(q.opacity)>0&&q.x>=-1&&q.y>=-1&&q.right<=innerWidth+1&&q.bottom<=innerHeight+1&&!document.hidden;
 const cards=[...document.querySelectorAll('#fightHud .hud-card')],cardRects=cards.map(rect),hud=rect(document.getElementById('fightHud')),arena=rect(document.getElementById('stageFrame')),banner=rect(document.getElementById('impactBanner'));
 const canvas=document.getElementById('stage3d'),canvasRect=rect(canvas),overlay=document.getElementById('centerOverlay'),overlayVisible=!!overlay&&!overlay.classList.contains('hidden')&&getComputedStyle(overlay).display!=='none';
 const hit=(q,el)=>{if(!visible(q)||!el)return false;const target=document.elementFromPoint(q.x+q.w/2,q.y+q.h/2);return target===el||el.contains(target);};
 const hudVisible=cards.length===4&&visible(hud)&&cardRects.every(visible)&&cards.every((el,i)=>hit(cardRects[i],el)||getComputedStyle(el).pointerEvents==='none');
 const canvasHit=hit(canvasRect,canvas);
 const arenaVisible=!!(visible(arena)&&visible(canvasRect)&&canvasHit&&!overlayVisible&&hud?.bottom<=arena.y+1&&banner?.bottom<=arena.y+1);
 const d=window.SPINBREAK_RENDER_DIAGNOSTICS,p=window.SPINBREAK_PERF?.snapshot?.();
 const actor=s?.latest?.fighters?.find(f=>f.id===s.ownId),controls=['touchTarget','touchCounter','touchGuard','touchBurst','continuePortrait'].map(id=>{const el=document.getElementById(id),q=rect(el);return {id,rect:q,hit:hit(q,el),enabled:!!el&&!el.disabled,visible:!!visible(q)};});
 return {at:Date.now(),browserMs:performance.now(),room:r?.code??null,round:r?.round??null,status:r?.status??null,playerId:s?.ownId??null,role:r?.host===s?.ownId?'host':'guest',device:navigator.maxTouchPoints>0?'touch':'desktop',visibility:document.visibilityState,hasFocus:document.hasFocus(),activeElement:document.activeElement?.id||document.activeElement?.tagName,viewport:{w:innerWidth,h:innerHeight},hud,arena,banner,canvas:canvasRect,canvasHit,overlayVisible,controls,actor:actor?{id:actor.id,alive:actor.alive,reason:actor.reason,chargeCd:actor.chargeCd,counterCd:actor.counterCd,cool:actor.cool}:null,cardRects,cardText:cards.map(e=>e.textContent),hudVisible,arenaVisible,playingLayout:document.body.classList.contains('round-playing'),fighters:s?.latest?.fighters?.map(f=>f.id)??[],snapshotRound:s?.latest?.round,seq:s?.latest?.seq,ownModel:d?.own,models:d?.models,activeModels:d?.activeModels,missingModels:d?.missingModels,framedIds:d?.framedIds,renderScene:p?.scene,renderCount:p?.renderCount,entry:window.SPINBREAK_ENTRY_DIAGNOSTICS?.()};
}
export function observeEntryBrowser(read){
 const seen=new Set(),timeline=[];window.__qaEntryTimeline=timeline;
 // Metadata cannot be overwritten by geometry or model payloads.
 const report=(event,s,detail={})=>{
  const room=s?.room,round=room?.round??null,key=[room?.code,round,event].join(':');
  if(seen.has(key))return;seen.add(key);
  const row={event,at:Date.now(),browserMs:performance.now(),room:room?.code??null,round,status:room?.status??null,playerId:s?.ownId??null,detail};
  timeline.push(row);Promise.resolve(window.__qaEntryTrace?.(row)).catch(()=>{});
 };
 let lastRAFKey=null,completedKey=null;
 function sample(){
  const s=window.SPINBREAK_3D_BRIDGE?.getMeta?.();if(!s?.room)return;
  const r=s.room;
  if(r.status==='lobby'&&r.players?.length===4&&r.players.every(p=>p.connected!==false&&p.ready!==false))report('lobby-ready',s,{players:r.players.map(p=>({id:p.id,ready:p.ready,connected:p.connected})),bots:r.bots});
  if(r.status==='results'){report('results',s);return;}
  if(r.status!=='playing')return;
  const roundKey=r.code+':'+r.round;if(completedKey===roundKey)return;
  const info=read();
  report('room-applied',s,{players:r.players?.map(p=>p.id),visibility:info.visibility,hasFocus:info.hasFocus,activeElement:info.activeElement,role:info.role,device:info.device});
  if(info.snapshotRound===r.round&&info.fighters.length===4)report('snapshot-applied',s,{seq:info.seq,fighters:info.fighters});
  if(info.cardText.length===4)report('hud-dom',s,info);
  if(info.hudVisible)report('hud-visible-layout',s,info);
  if(info.activeElement==='stageFrame')report('stage-focused',s,info);
  // Keyboard ownership is not a visibility condition. Test each frontmost page separately.
  if(info.hudVisible&&info.arenaVisible&&info.playingLayout){
   report('entry-layout-ready',s,info);
   if(lastRAFKey!==roundKey){lastRAFKey=roundKey;requestAnimationFrame(()=>{
    const current=window.SPINBREAK_3D_BRIDGE?.getMeta?.();if(current?.room?.code===r.code&&current.room.round===r.round&&current.room.status==='playing')report('entry-raf',current,{note:'rAF callback, not compositor presentation proof',activeElement:document.activeElement?.id,hasFocus:document.hasFocus()});
   });}
  }
  if(info.models===4&&info.ownModel?.present&&info.ownModel?.model&&info.renderScene?.room==='playing'&&info.renderCount>0)report('four-model-render-submitted',s,info);
  if(info.hudVisible&&info.arenaVisible&&seen.has([r.code,r.round,'four-model-render-submitted'].join(':'))&&seen.has([r.code,r.round,'snapshot-applied'].join(':')))completedKey=roundKey;
 }
 let scheduled=false;const queue=()=>{if(scheduled)return;scheduled=true;setTimeout(()=>{scheduled=false;sample();},0);};
 const install=()=>{new MutationObserver(queue).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['class','hidden']});queue();};
 if(document.body)install();else document.addEventListener('DOMContentLoaded',install,{once:true});
 setInterval(sample,150);
}
// A separate live DOM read, armed before start, not a late remote evaluation of the slowest page.
export function directEntryBrowser(read){
 let roundKey=null,done=false,firstHud=false,lastSignature='',lastAt=0;
 const emit=(event,info)=>{const row={event,at:Date.now(),browserMs:performance.now(),room:info.room,round:info.round,status:info.status,playerId:info.playerId,detail:info};Promise.resolve(window.__qaEntryTrace?.(row)).catch(()=>{});};
 function sample(){
  const r=window.SPINBREAK_3D_BRIDGE?.getMeta?.().room;if(!r)return;
  const key=r.code+':'+r.round;if(key!==roundKey){roundKey=key;done=false;firstHud=false;lastSignature='';lastAt=0;}
  if(done||r.status!=='playing')return;
  const v=read();
  const touchReady=v.device!=='touch'||v.controls.slice(0,4).every(c=>c.visible&&c.rect.w>=44&&c.rect.h>=44&&c.hit&&c.enabled);
  v.touchReady=touchReady;v.inputReady=!!(v.actor?.alive&&(v.device==='touch'?touchReady:v.activeElement==='stageFrame'));
  if(v.hudVisible&&!firstHud){firstHud=true;emit('direct-first-hud',v);}
  const good=v.status==='playing'&&v.snapshotRound===v.round&&v.fighters.length===4&&v.hudVisible&&v.arenaVisible&&v.playingLayout&&v.visibility==='visible'&&v.models===4&&v.ownModel?.present&&v.ownModel?.model&&v.ownModel?.meshCount>0&&v.missingModels?.length===0&&(!v.actor?.alive||v.ownModel.visible)&&v.renderScene?.room==='playing'&&v.renderCount>0;
  if(good&&touchReady){done=true;emit('direct-live-checkpoint',v);return;}
  const sig=JSON.stringify([v.hudVisible,v.arenaVisible,v.canvasHit,v.overlayVisible,v.activeElement,v.hasFocus,v.models,v.actor?.alive,touchReady,v.missingModels]);
  if(sig!==lastSignature||Date.now()-lastAt>=1000){lastSignature=sig;lastAt=Date.now();emit('direct-pending',v);}
 }
 setInterval(sample,150);
}
export function entryRecorder(out,report){
 const file=path.join(out,'entry-timeline.ndjson');
 const emit=(i,row)=>{const item={client:i+1,receivedAt:Date.now(),...row};appendFileSync(file,JSON.stringify(item)+'\n');return item;};
 const browser=(i,row)=>{const c=report.clients[i];if(c)c.entryBrowser.push(emit(i,{source:'browser',...row}));};
 const wire=(i,direction,m)=>{
  const c=report.clients[i];if(!c)return;
  let row=null;
  if(direction==='sent'&&['create','join','start','arena','chaos','bots'].includes(m.t))row={stage:m.t,message:m};
  else if(direction==='received'&&['joined','room','error','result'].includes(m.t)){
   const room=m.room;row={stage:m.t,room:room?.code,round:room?.round??m.round,status:room?.status,host:room?.host,bots:room?.bots,players:room?.players?.map(p=>({id:p.id,connected:p.connected,ready:p.ready})),error:m.t==='error'?m.msg:undefined};
  }else if(direction==='received'&&m.t==='tick'&&!c.entryWire.some(x=>x.stage==='first-tick'&&x.round===m.round))row={stage:'first-tick',round:m.round,seq:m.seq,serverNow:m.serverNow,time:m.time,fighters:m.fighters?.map(f=>f.id)};
  else if(direction==='received'&&m.t==='event'&&m.kind==='start')row={stage:'start-event',round:m.round,seq:m.seq,at:m.at};
  if(row)c.entryWire.push(emit(i,{source:'wire',direction,...row}));
 };
 return {wire,browser};
}
export function summarizeEntry(report,code,round,expected=4){
 const clients=report.clients.map(c=>{
  const received=c.entryWire.filter(x=>x.direction==='received'),sent=c.entryWire.filter(x=>x.direction==='sent');
  const room=received.find(x=>['room','joined'].includes(x.stage)&&x.room===code&&x.round===round&&x.status==='playing');
  const tick=received.find(x=>x.stage==='first-tick'&&x.round===round&&x.fighters?.length===expected);
  const start=received.find(x=>x.stage==='start-event'&&x.round===round);
  const rows=c.entryBrowser.filter(x=>x.room===code&&x.round===round);
  const milestone=k=>rows.find(x=>x.event===k);
  const direct=milestone('direct-live-checkpoint');
  const browser={roomApplied:milestone('room-applied'),snapshotApplied:milestone('snapshot-applied'),hudDOM:milestone('hud-dom'),hudVisible:milestone('hud-visible-layout'),stageFocused:milestone('stage-focused'),entryReady:milestone('entry-layout-ready'),entryRAF:milestone('entry-raf'),fourModels:milestone('four-model-render-submitted')};
  const ready=!!(room&&tick&&start&&browser.roomApplied&&browser.snapshotApplied&&browser.hudDOM&&browser.hudVisible&&browser.entryReady&&browser.fourModels&&browser.fourModels.detail.missingModels?.length===0&&browser.fourModels.detail.ownModel?.meshCount>0&&(!browser.fourModels.detail.ownModel?.alive||browser.fourModels.detail.ownModel?.visible));
  const needsDirect=report.mode==='four independent browsers, NO recording';const directReady=!!(direct&&direct.detail.status==='playing'&&direct.detail.hudVisible&&direct.detail.arenaVisible&&direct.detail.models===4&&direct.detail.missingModels?.length===0&&direct.detail.touchReady);
  return {client:c.client,direct,directReady,lastDirect:rows.filter(x=>x.event.startsWith('direct-')).at(-1),startSent:sent.find(x=>x.stage==='start'),room,tick,start,browser,ready:ready&&(!needsDirect||directReady),missing:[...(needsDirect&&!directReady?['direct-live-checkpoint']:[]),...(!room?['wire-playing']:[]),...(!tick?['wire-first-tick']:[]),...(!start?['wire-start-event']:[]),...Object.entries(browser).filter(([k,v])=>!v&&!['entryRAF','stageFocused'].includes(k)).map(([k])=>k)]};
 });
 return {room:code,round,clients,passed:clients.length===(report.mode==='single desktop foreground, NO recording'?1:4)&&clients.every(c=>c.ready)};
}
