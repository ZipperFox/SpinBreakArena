// Four-browser entry diagnostics. No gameplay hooks, no quality changes, no synthetic input.
import {appendFileSync} from 'node:fs';
import path from 'node:path';
export function observeEntryBrowser(){
 const seen=new Set(),timeline=[];window.__qaEntryTimeline=timeline;
 const report=(stage,s,extra={})=>{
  const room=s?.room,round=room?.round??null,key=[room?.code,round,stage].join(':');
  if(seen.has(key))return;seen.add(key);
  const row={stage,at:Date.now(),browserMs:performance.now(),room:room?.code??null,round,status:room?.status??null,own:s?.ownId??null,...extra};
  timeline.push(row);Promise.resolve(window.__qaEntryTrace?.(row)).catch(()=>{});
 };
 const rect=e=>{if(!e)return null;const r=e.getBoundingClientRect(),c=getComputedStyle(e);return {x:r.x,y:r.y,w:r.width,h:r.height,bottom:r.bottom,right:r.right,display:c.display,visibility:c.visibility,opacity:c.opacity,text:e.textContent?.trim().slice(0,300)};};
 const visible=r=>r&&r.w>0&&r.h>0&&r.display!=='none'&&r.visibility==='visible'&&Number(r.opacity)>0&&r.x>=-1&&r.y>=-1&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1&&!document.hidden;
 let lastRAFKey=null,completedKey=null;
 function sample(){
  const s=window.SPINBREAK_3D_BRIDGE?.getMeta?.();if(!s?.room)return;
  const r=s.room;
  if(r.status==='lobby'&&r.players?.length===4&&r.players.every(p=>p.connected!==false&&p.ready!==false))report('lobby-ready',s,{players:r.players.map(p=>({id:p.id,ready:p.ready,connected:p.connected})),bots:r.bots});
  if(r.status==='results'){report('results',s);return;}
  if(r.status!=='playing')return;
  const roundKey=r.code+':'+r.round;if(completedKey===roundKey)return;
  report('room-applied',s,{players:r.players?.map(p=>p.id),visibility:document.visibilityState});
  if(s.latest?.round===r.round&&s.latest?.fighters?.length===4)report('snapshot-applied',s,{seq:s.latest.seq,serverNow:s.latest.serverNow,time:s.latest.time,fighters:s.latest.fighters.map(f=>f.id)});
  const cards=[...document.querySelectorAll('#fightHud .hud-card')];
  if(cards.length===4)report('hud-dom',s,{count:cards.length,text:cards.map(e=>e.textContent)});
  const hud=rect(document.getElementById('fightHud')),stage=rect(document.getElementById('stageFrame')),banner=rect(document.getElementById('impactBanner'));
  const info={viewport:{w:innerWidth,h:innerHeight},hud,stage,banner,focus:document.activeElement?.id,visibility:document.visibilityState,cardRects:cards.map(rect),entry:window.SPINBREAK_ENTRY_DIAGNOSTICS?.()};
  const good=cards.length===4&&visible(hud)&&info.cardRects.every(visible)&&visible(stage)&&hud.bottom<=stage.y+1&&banner&&banner.bottom<=stage.y+1;
  if(good)report('hud-visible-layout',s,info);
  if(info.focus==='stageFrame')report('stage-focused',s,info);
  if(good&&info.focus==='stageFrame'&&document.body.classList.contains('round-playing')){
   report('entry-layout-ready',s,info);
   const key=r.code+':'+r.round;
   if(lastRAFKey!==key){lastRAFKey=key;requestAnimationFrame(()=>{
    const current=window.SPINBREAK_3D_BRIDGE?.getMeta?.();if(current?.room?.code===r.code&&current.room.round===r.round&&current.room.status==='playing')report('entry-raf',current,{note:'rAF callback, not compositor presentation proof',focus:document.activeElement?.id});
   });}
  }
  const d=window.SPINBREAK_RENDER_DIAGNOSTICS,p=window.SPINBREAK_PERF?.snapshot?.();
  if(d?.serverFighters===4&&d.models===4&&d.own?.present&&d.own?.model&&p?.scene?.room==='playing'&&p.renderCount>0)report('four-model-render-submitted',s,{seq:s.latest?.seq,models:d.models,own:d.own,activeModels:d.activeModels,missingModels:d.missingModels,scene:p.scene,renderCount:p.renderCount,method:'completed Three.js submission, not display refresh'});
  if(good&&info.focus==='stageFrame'&&seen.has([r.code,r.round,'four-model-render-submitted'].join(':'))&&seen.has([r.code,r.round,'snapshot-applied'].join(':')))completedKey=roundKey;
 }
 // Independent DOM sampling. No await or screenshots in this loop.
 let scheduled=false;
 const queue=()=>{if(scheduled)return;scheduled=true;setTimeout(()=>{scheduled=false;sample();},0);};
 const install=()=>{new MutationObserver(queue).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['class','hidden']});queue();};
 if(document.body)install();else document.addEventListener('DOMContentLoaded',install,{once:true});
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
  const milestone=k=>rows.find(x=>x.stage===k);
  const browser={roomApplied:milestone('room-applied'),snapshotApplied:milestone('snapshot-applied'),hudDOM:milestone('hud-dom'),hudVisible:milestone('hud-visible-layout'),stageFocused:milestone('stage-focused'),entryReady:milestone('entry-layout-ready'),entryRAF:milestone('entry-raf'),fourModels:milestone('four-model-render-submitted')};
  const ready=!!(room&&tick&&start&&browser.roomApplied&&browser.snapshotApplied&&browser.hudDOM&&browser.hudVisible&&browser.stageFocused&&browser.entryReady&&browser.fourModels&&browser.fourModels.missingModels?.length===0&&browser.fourModels.own?.meshCount>0&&(!browser.fourModels.own?.alive||browser.fourModels.own?.visible));
  return {client:c.client,startSent:sent.find(x=>x.stage==='start'),room,tick,start,browser,ready,missing:[...(!room?['wire-playing']:[]),...(!tick?['wire-first-tick']:[]),...(!start?['wire-start-event']:[]),...Object.entries(browser).filter(([k,v])=>!v&&k!=='entryRAF').map(([k])=>k)]};
 });
 return {room:code,round,clients,passed:clients.length===4&&clients.every(c=>c.ready)};
}
