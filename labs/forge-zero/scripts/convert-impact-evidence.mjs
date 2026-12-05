import fs from 'node:fs/promises';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
const dir=path.resolve('captures-nextgen'),raw=path.join(dir,'actual-game-with-audio.webm'),output=path.join(dir,'media-report.json');
await fs.mkdir(dir,{recursive:true});
const report={source:path.basename(raw),sourcePreserved:true,tools:{},clips:{},errors:[]};
const command=(bin,args)=>execFileSync(bin,args,{encoding:'utf8',timeout:90000,maxBuffer:32*1024*1024,stdio:['ignore','pipe','pipe']});
const reason=e=>String(e.stderr||e.message||e).slice(-2400);
try{
 const evidence=JSON.parse(await fs.readFile(path.join(dir,'results.json'),'utf8'));
 report.captureErrors=evidence.errors;report.rawRecording=evidence.rawRecording;report.sourceBytes=(await fs.stat(raw)).size;
 for(const tool of ['ffmpeg','ffprobe']){try{report.tools[tool]=command(tool,['-version']).split('\n')[0];}catch(e){report.errors.push(tool+': '+reason(e));}}
 if(!report.tools.ffprobe)throw Error('ffprobe missing: raw file and sample manifest retained');
 const media=JSON.parse(command('ffprobe',['-v','error','-show_streams','-of','json',raw]));report.streams=media.streams.map(s=>({type:s.codec_type,codec:s.codec_name,width:s.width,height:s.height}));
 const times=command('ffprobe',['-v','error','-select_streams','v:0','-show_entries','packet=pts_time','-of','csv=p=0',raw]).trim().split(/\r?\n/).map(v=>Number(v.split(',')[0])).filter(Number.isFinite).sort((a,b)=>a-b);
 function cadence(t){const span=t.length>1?t.at(-1)-t[0]:0;return {frames:t.length,spanSeconds:span,fps:span>0?(t.length-1)/span:0,maxGapSeconds:t.length>1?Math.max(...t.slice(1).map((v,i)=>v-t[i])):null};}
 report.sourceCadence=cadence(times);
 const hasAudio=media.streams.some(s=>s.codec_type==='audio');
 for(const [label,sample] of Object.entries(evidence.clips||{})){
   const c=report.clips[label]={...sample};
   if(!sample.event||sample.offsetSeconds===null||!Number.isFinite(sample.offsetSeconds)){c.status=sample.event?'NO CAPTURE TIMESTAMP':'NOT OBSERVED';continue;}
   const from=Math.max(0,sample.offsetSeconds-1.2),until=from+3.8;
   c.sourceCadence=cadence(times.filter(t=>t>=from&&t<=until));c.hasAudio=hasAudio;
   c.cadenceAccepted=hasAudio&&c.sourceCadence.frames>=24&&c.sourceCadence.fps>=10&&c.sourceCadence.maxGapSeconds<=.4&&c.sourceCadence.spanSeconds>=2;
   if(!report.tools.ffmpeg){c.status='CONVERSION FAILED';c.error='ffmpeg missing';continue;}
   try{
     const file=path.join(dir,label+'.mp4');
     command('ffmpeg',['-hide_banner','-loglevel','error','-y','-ss',from.toFixed(3),'-i',raw,'-t','3.8','-map','0:v:0','-map','0:a:0','-vf','pad=ceil(iw/2)*2:ceil(ih/2)*2','-c:v','libx264','-preset','fast','-pix_fmt','yuv420p','-fps_mode','vfr','-c:a','aac','-b:a','128k',file]);
     const decoded=JSON.parse(command('ffprobe',['-v','error','-show_entries','stream=codec_type,codec_name','-of','json',file]));if(!decoded.streams.some(s=>s.codec_type==='audio'))throw Error('Converted file has no audio stream');
     c.file=path.basename(file);c.status=c.cadenceAccepted?'CAPTURED; perceptual review required':'CONVERTED BUT UNUSABLE SOURCE CADENCE';
   }catch(e){c.status='CONVERSION FAILED';c.error=reason(e);report.errors.push(label+': '+c.error);}
 }
}catch(e){report.errors.push(reason(e));}
await fs.writeFile(output,JSON.stringify(report,null,2));
console.log('RC1.3 MEDIA',JSON.stringify({sourceBytes:report.sourceBytes,sourceCadence:report.sourceCadence,clips:Object.fromEntries(Object.entries(report.clips).map(([k,v])=>[k,{status:v.status,cadence:v.sourceCadence,error:v.error}])),errors:report.errors}));
if(report.errors.length||!Object.keys(report.clips).length||Object.values(report.clips).some(c=>c.status!=='CAPTURED; perceptual review required'))process.exitCode=1;
