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
console.log('RC1140_CURSOR_PASS '+JSON.stringify({legacyPeak:peak(legacy),correctedPeak:peak(corrected),stallPeak:peak(stall)}));
