'use strict';
const assert=require('node:assert/strict'),{Timeline}=require('./public/sync.js');
const epoch=1000000;
function run(interval,private2D,stall=false){
 const tl=new Timeline(160);tl.setLowLatency(true);const rows=[];let seq=0,last=-Infinity;
 for(let wall=0;wall<=6000;wall+=5){
  if(wall%35===0){const s={seq:seq++,round:1,time:wall/1000,serverNow:epoch+wall,fighters:[],hazards:[]};tl.receive(s,epoch+wall);}
  if(wall%interval!==0||stall&&wall>2200&&wall<3000)continue;
  const f=tl.sample(epoch+wall,private2D);assert(f);assert(f.time>=last-1e-8&&f.time<=tl.latest.time+1e-8);last=f.time;
  rows.push({wall,lag:1000*(tl.latest.time-f.time),target:tl.targetDelay});
 }
 return rows;
}
const legacy=run(190,false),corrected=run(190,true),stall=run(190,true,true);
const peak=rows=>Math.max(...rows.filter(r=>r.wall>1000).map(r=>r.lag));
assert(peak(legacy)>1000);assert(peak(corrected)<=180);assert(peak(stall)<=180);
assert.deepEqual(run(20,false),run(20,true),'fast cadence identical');
console.log('RC1141_CURSOR_PASS '+JSON.stringify({legacyPeak:peak(legacy),correctedPeak:peak(corrected),stallPeak:peak(stall)}));

// Exercise the unchanged production event drain across a skipped paint,
// repeated sampling at the same timestamp, and a normal round reset.
const fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('public/client.js','utf8');
const i=source.indexOf('function showSyncedEvents(){'),j=source.indexOf('\nconst storageKey',i);
assert(i>=0&&j>i);
const timeline=new Timeline(160);timeline.setLowLatency(true);
let clock=epoch,delivered=[];
const ctx={timeline,pendingEvents:[],Date:{now:()=>clock},handleEvent:e=>delivered.push({seq:e.seq,kind:e.kind,round:e.round,at:e.at,visual:timeline.visualTime})};
vm.createContext(ctx);vm.runInContext(source.slice(i,j),ctx);
function receive(round,seq,ms){clock=epoch+ms;timeline.receive({round,seq,time:ms/1000,serverNow:clock,fighters:[],hazards:[]},clock);}
function paint(){timeline.sample(clock,true);ctx.showSyncedEvents();ctx.showSyncedEvents();}
receive(1,0,0);paint();
for(const [seq,kind,at] of [['a','skill',.2],['b','hit',.4],['c','ko',.6]])ctx.pendingEvents.push({seq,kind,round:1,at,receivedAt:epoch});
for(let n=1;n<=30;n++)receive(1,n,n*35);
paint();assert.deepEqual(delivered.map(x=>x.seq),['a','b','c']);assert(delivered.every(x=>x.visual+.005>=x.at));
paint();assert.equal(delivered.length,3);assert.equal(ctx.pendingEvents.length,0);
timeline.reset();ctx.pendingEvents.length=0;receive(2,0,0);paint();assert.equal(timeline.visualTime,0);assert.equal(delivered.length,3);
console.log('RC1141_EVENT_DRAIN_PASS '+JSON.stringify(delivered));
