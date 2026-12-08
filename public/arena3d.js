import * as THREE from 'three';
import {batchRigidMeshes,batchBattleRotor} from './rigid-batch.mjs?v=11.0-rc1.10';
const perf=window.SPINBREAK_PERF,legacy=!!perf?.config.legacy,measure=(k,t)=>perf?.mark(k,performance.now()-t);
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {createMaterials,createEnvironment,buildArena,buildAlternateArena,addBattleBowl,STAGES} from './forge/art.mjs';
import {CombatVisuals} from './forge/combat-visuals.mjs';
import {createAccretionMaterial} from './forge/accretion.mjs';
import {makeMechanicalTop,disposeMechanicalTop} from './mechanical-top.mjs';
import {fitDistance, projectPoint, visibleTopHeight} from './framing.mjs';
const boot=window.SPINBREAK_BOOT;
boot?.update({renderer:'loading'});
// Let the authoritative lobby receive and render its first catalog before expensive PBR setup.
if(boot&&boot.state.catalog!=='ready')await new Promise(resolve=>{let t=setInterval(()=>{if(boot.state.catalog==='ready'||boot.state.catalog==='failed'){clearInterval(t);clearTimeout(end);resolve();}},50);let end=setTimeout(()=>{clearInterval(t);resolve();},4500);});
// Actual WebGL 3D: dynamic rigid-body poses are broadcast from the authoritative Rapier server.
const stage=document.getElementById('stage');
const wrapper=document.getElementById('stageFrame');
const surface=document.createElement('canvas');
surface.id='stage3d';surface.setAttribute('aria-label','Three-dimensional spinning top arena');
wrapper.prepend(surface);
let renderer;
try { renderer=new THREE.WebGLRenderer({canvas:surface,alpha:false,antialias:!matchMedia('(max-width: 720px)').matches,powerPreference:'high-performance'}); }
catch(e){perf?.setDevice?.({kind:'unavailable'});console.warn('[SpinBreak 3D] WebGL unsupported, displaying fallback renderer',e);surface.remove();throw e;}
const gl=renderer.getContext();
const safeParameter=k=>{try{return k==null?null:gl.getParameter(k);}catch{return null;}};
let debugGL=null;try{debugGL=gl.getExtension('WEBGL_debug_renderer_info');}catch{}
const rendererName=safeParameter(debugGL?.UNMASKED_RENDERER_WEBGL),vendorName=safeParameter(debugGL?.UNMASKED_VENDOR_WEBGL);
const identity=typeof rendererName==='string'?rendererName:'';
const gpuInfo={renderer:rendererName||null,vendor:vendorName||null,kind:/swiftshader|llvmpipe|softpipe|software|warp|basic render driver/i.test(identity)?'software':/NVIDIA|GeForce|Radeon|AMD|Intel.*(HD|UHD|Iris|Arc)|Apple GPU|Apple M[1-9]|Adreno|Mali|PowerVR/i.test(identity)?'hardware':'unknown',webgl:safeParameter(gl.VERSION),samples:safeParameter(gl.SAMPLES)};
perf?.setDevice?.(gpuInfo);
// Optional local QA-only asynchronous GPU completion check. Never gl.finish/readPixels or wait on GPU.
const fences=[];const fenceQA=!!perf?.config.gpuFences&&typeof gl.fenceSync==='function';
function pollFences(){if(!fenceQA)return;while(fences.length){const first=fences[0],v=gl.clientWaitSync(first.fence,0,0);if(v===gl.TIMEOUT_EXPIRED)break;fences.shift();gl.deleteSync(first.fence);if(v!==gl.WAIT_FAILED)perf?.mark('gpuCompletionLag',performance.now()-first.time);}}
renderer.info.autoReset=false;
// V10.3: client-side graphics profiles. Never change authoritative server physics or network time.
const mobile=(navigator.maxTouchPoints>0||matchMedia('(any-pointer: coarse)').matches||matchMedia('(max-width: 720px)').matches||matchMedia('(max-width: 950px) and (max-height: 520px)').matches);
const qualitySelect=document.getElementById('graphicsQuality'),fpsLabel=document.getElementById('graphicsFps');
const allowedQualities=new Set(['auto','low','medium','high']);
let qualityChoice='auto',autoTier=null,slowWindows=0,fastWindows=0;
let pillarTrim=null,pillarQuiet=null,stageBatch=null,lastBattleFrame=null,windowStart=performance.now(),windowFrames=0,lastProfile='';
// Adopt only after repeated same-pose timings and visual parity are reviewed.
const GUARD_SINGLE_PASS=false;
let cadencePaused=false;
try {const saved=localStorage.getItem('spinbreak-graphics-quality');if(allowedQualities.has(saved))qualityChoice=saved;}catch{}
if(qualitySelect)qualitySelect.value=qualityChoice;
const graphics={level:'medium',ratio:1.2,initialRatio:1.2,fxScale:1,trail:18,shadows:false,frames:0,elapsed:0,averageFps:60};
let envTarget=null,envTexture=null,forgeEnv=null;
const scene=new THREE.Scene();scene.background=new THREE.Color('#070e1e');scene.fog=new THREE.FogExp2('#070e1e',.025);
renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=.98;
renderer.shadowMap.type=THREE.PCFSoftShadowMap;
const deviceRatio=Math.min(devicePixelRatio||1,2.5);
function graphicsTier(){return qualityChoice==='auto'?(autoTier||(mobile?'medium':'high')):qualityChoice;}
function applyGraphicsProfile(){
 const tier=graphicsTier();graphics.level=tier;
 const cap=tier==='low'?(mobile?1.05:1.1):tier==='medium'?(mobile?1.3:1.5):(mobile?1.55:1.85);
 graphics.initialRatio=Math.min(deviceRatio,cap);if(!legacy&&tier==='low')graphics.initialRatio=Math.min(graphics.initialRatio,mobile?.85:.70);graphics.ratio=graphics.initialRatio;
 graphics.trail=tier==='low'?9:tier==='medium'?17:28;
 graphics.fxScale=tier==='low'?.58:tier==='medium'?.80:1;
 graphics.shadows=tier==='high'&&!mobile;
 renderer.setPixelRatio(graphics.ratio);renderer.shadowMap.enabled=graphics.shadows;
 renderer.toneMappingExposure=.98;if(legacy||tier==='high')composer.setPixelRatio(graphics.ratio);
 ensureEnvironment();
 if(typeof garageKey!=='undefined')garageKey='';
}
qualitySelect?.addEventListener('change',()=>{
 qualityChoice=allowedQualities.has(qualitySelect.value)?qualitySelect.value:'auto';autoTier=null;slowWindows=fastWindows=0;
 try{localStorage.setItem('spinbreak-graphics-quality',qualityChoice);}catch{}
 applyGraphicsProfile();
});
// Small procedural soft-box studio environment. PMREM provides real PBR reflections without CDN/HDR downloads.
function ensureEnvironment(){
 if(!envTarget){
  const c=document.createElement('canvas');c.width=512;c.height=256;
  const ctx=c.getContext('2d');
  if(!ctx)return;
  const grad=ctx.createLinearGradient(0,0,0,256);grad.addColorStop(0,'#d4e5f6');grad.addColorStop(.40,'#24344c');grad.addColorStop(.65,'#0b1426');grad.addColorStop(1,'#161a29');
  ctx.fillStyle=grad;ctx.fillRect(0,0,512,256);
  // Large reflection panels: broad strips reveal metal curvature and blade contour.
  for(const [x,w,power] of [[22,41,.86],[157,67,.70],[315,22,.95],[423,48,.72]]){
   const g=ctx.createLinearGradient(x,0,x+w,0);g.addColorStop(0,'rgba(220,242,255,0)');g.addColorStop(.35,`rgba(228,243,255,${power})`);g.addColorStop(.75,`rgba(246,249,255,${power})`);g.addColorStop(1,'rgba(220,242,255,0)');
   ctx.fillStyle=g;ctx.fillRect(x,30,w,103);
  }
  ctx.fillStyle='rgba(255,177,120,.42)';ctx.fillRect(265,95,33,34);
  envTexture=new THREE.CanvasTexture(c);envTexture.mapping=THREE.EquirectangularReflectionMapping;envTexture.colorSpace=THREE.SRGBColorSpace;
  const pmrem=new THREE.PMREMGenerator(renderer);envTarget=pmrem.fromEquirectangular(envTexture);pmrem.dispose();
 }
 if(!forgeEnv)forgeEnv=createEnvironment(renderer);scene.environment=forgeEnv.texture;scene.environmentIntensity=.73;
 if(typeof garageScene!=='undefined'){garageScene.environment=envTexture;garageScene.environmentIntensity=1.1;}
}
const cam=new THREE.PerspectiveCamera(mobile?58:47,1,.05,110);
cam.position.set(0,9.5,13.5);cam.lookAt(0,.3,0);
scene.add(new THREE.HemisphereLight('#c4d5e7','#282119',1.0));
const sun=new THREE.DirectionalLight('#ffe3bf',2.25);sun.position.set(-4,9,5);sun.castShadow=!mobile;sun.shadow.mapSize.set(1024,1024);sun.shadow.camera.left=-9;sun.shadow.camera.right=9;sun.shadow.camera.top=9;sun.shadow.camera.bottom=-9;sun.shadow.bias=-.0002;scene.add(sun);const duelEdgeLight=new THREE.DirectionalLight('#dce9e7',.65);duelEdgeLight.position.set(5,5,-6);duelEdgeLight.visible=false;scene.add(duelEdgeLight);
const rimA=new THREE.PointLight('#9cdfff',35,25,2);rimA.position.set(7,3,-4);scene.add(rimA);
const rimB=new THREE.PointLight('#ffd5ab',26,22,2);rimB.position.set(-7,3,5);scene.add(rimB);
const composer=new EffectComposer(renderer);composer.addPass(new RenderPass(scene,cam));const bloom=new UnrealBloomPass(new THREE.Vector2(1,1),.31,.29,1.38);composer.addPass(bloom);composer.addPass(new OutputPass());const forgeFx=new CombatVisuals(scene,Array.from({length:4},()=>({accent:0xe5a456})),mobile,()=>.025);const forgeMaterials=createMaterials(!mobile);
const mat=(color,metalness=.4,roughness=.35,emissive=null,emissiveIntensity=0)=>new THREE.MeshStandardMaterial({color,metalness,roughness,emissive:emissive||color,emissiveIntensity});
function mesh(geometry,material,parent=scene){const m=new THREE.Mesh(geometry,material);parent.add(m);return m;}
const palette={colosseum:['#142943','#ff9955','#54e9fa'],vortex:['#101d49','#6395ff','#ca9dff'],tempest:['#0b2c44','#6ef4ff','#e4eaaa'],volcano:['#452134','#ff6b3b','#ffdd83'],eclipse:['#241b45','#d785ff','#90baff']};
const battleground=new THREE.Group();scene.add(battleground);
// V10.5: five distinct *visual* arenas. The floor is a decal; stage scenery stays
// outside the collision radius and can never imply a new physical obstacle.
const floorTextureCache=new Map();
const stageMood={
 colosseum:{sky:'#18111d',fog:'#281724',floor:'#8a6249',acc:'#ffbd70',accent:'#e75342'},
 vortex:{sky:'#090b26',fog:'#161140',floor:'#342564',acc:'#b88bff',accent:'#4fd5f8'},
 tempest:{sky:'#061e32',fog:'#102a45',floor:'#124d64',acc:'#8fefff',accent:'#d8fcff'},
 volcano:{sky:'#240b0b',fog:'#381013',floor:'#4b1a16',acc:'#ff742b',accent:'#ffcb50'},
 eclipse:{sky:'#11121f',fog:'#171828',floor:'#353444',acc:'#ffdf91',accent:'#9caaff'}
};
function makeStageFloor(name){
 if(floorTextureCache.has(name))return floorTextureCache.get(name);
 const canvas=document.createElement('canvas');canvas.width=canvas.height=512;
 const ctx=canvas.getContext('2d');if(!ctx)return null;
 const spec=stageMood[name]||stageMood.colosseum,c=256,tau=Math.PI*2;
 const base=ctx.createRadialGradient(c,c,0,c,c,256);
 base.addColorStop(0,name==='volcano'?'#261b22':name==='eclipse'?'#3c3549':spec.floor);
 base.addColorStop(.74,spec.floor);base.addColorStop(1,'#090e17');ctx.fillStyle=base;ctx.fillRect(0,0,512,512);
 ctx.save();ctx.translate(c,c);ctx.lineCap='round';
 const circle=(r,color,w=2)=>{ctx.beginPath();ctx.arc(0,0,r,0,tau);ctx.strokeStyle=color;ctx.lineWidth=w;ctx.stroke();};
 const segment=(a,r1,r2,color,w=2)=>{ctx.beginPath();ctx.moveTo(Math.cos(a)*r1,Math.sin(a)*r1);ctx.lineTo(Math.cos(a)*r2,Math.sin(a)*r2);ctx.strokeStyle=color;ctx.lineWidth=w;ctx.stroke();};
 const rand=(()=>{let n={colosseum:15,vortex:271,tempest:917,volcano:334,eclipse:121}[name]||13;return()=>{n=(1664525*n+1013904223)>>>0;return n/4294967296}})();
 if(name==='colosseum'){
   // Bronze gladiatorial arena: tiled concentric stone slabs, Roman-like radial medallion.
   for(const r of [46,94,145,188,223])circle(r,'#e5c08a',r===223?6:3);
   for(let i=0;i<40;i++){const ang=i*tau/40;segment(ang,102,244,i%5===0?'#f6d8a2':'#4f372f',i%5===0?4:2);}
   for(let i=0;i<8;i++){const a=i*tau/8;segment(a,15,88,'#f6dcb5',7);segment(a+.07,25,80,'#512e2e',3);}
   circle(31,'#f8d8a6',10);circle(67,'#794738',7);
 }else if(name==='vortex'){
   // Spiral labyrinth that can be seen distinctly even from a distant camera.
   for(let arm=0;arm<5;arm++){ctx.beginPath();for(let j=0;j<140;j++){const r=12+j*1.6,an=arm*tau/5+j*.052;const x=r*Math.cos(an),y=r*Math.sin(an);j?ctx.lineTo(x,y):ctx.moveTo(x,y);}ctx.strokeStyle=arm%2?'#69ddff':'#c6a5ff';ctx.lineWidth=arm%2?8:13;ctx.globalAlpha=.8;ctx.stroke();}
   ctx.globalAlpha=1;circle(42,'#a997ff',8);circle(235,'#5ce4fb',8);
 }else if(name==='tempest'){
   // Triangular electric circuit grid and giant opposing lightning runes.
   for(let i=-320;i<340;i+=44){ctx.strokeStyle='#56dff066';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(i,-260);ctx.lineTo(i+270,260);ctx.moveTo(i+270,-260);ctx.lineTo(i,260);ctx.stroke();}
   const bolt=(cx,cy,k)=>{ctx.beginPath();ctx.moveTo(cx-26*k,cy-70*k);ctx.lineTo(cx+20*k,cy-25*k);ctx.lineTo(cx-5*k,cy+4*k);ctx.lineTo(cx+32*k,cy+6*k);ctx.lineTo(cx-25*k,cy+75*k);ctx.lineTo(cx-7*k,cy+20*k);ctx.lineTo(cx-37*k,cy+19*k);ctx.closePath();ctx.fillStyle='#c4faff';ctx.shadowColor='#45eaff';ctx.shadowBlur=10;ctx.fill();ctx.shadowBlur=0;};
   bolt(-98,0,.75);bolt(96,0,-.75);circle(215,'#89e8ff',6);circle(64,'#e3ffff',4);
 }else if(name==='volcano'){
   // Wide branching lava cracks; no drawn rubble that suggests an actual collider.
   for(let i=0;i<23;i++){const a=i*tau/23,r0=48+rand()*48;let x=Math.cos(a)*r0,y=Math.sin(a)*r0;ctx.beginPath();ctx.moveTo(x,y);for(let j=0;j<8;j++){const rad=r0+22*(j+1);const theta=a+(rand()-.5)*.24;x=Math.cos(theta)*rad;y=Math.sin(theta)*rad;ctx.lineTo(x,y);}ctx.strokeStyle='#ff7420';ctx.lineWidth=3+rand()*5;ctx.shadowColor='#ff4814';ctx.shadowBlur=13;ctx.stroke();ctx.shadowBlur=0;}
   circle(220,'#d84a24',9);circle(42,'#ffbb51',6);
 }else if(name==='eclipse'){
   // Strong monochrome solar eclipse, golden orbit ticks and an offset shadow disk.
   circle(230,'#e6bd72',11);circle(198,'#8e819f',2);
   for(let i=0;i<48;i++){const a=i*tau/48;segment(a,i%4===0?191:209,238,i%4===0?'#ffe4a1':'#a3a6d3',i%4===0?5:2);}
   ctx.beginPath();ctx.arc(0,0,87,0,tau);ctx.fillStyle='#ead6b6';ctx.fill();
   ctx.beginPath();ctx.arc(28,-16,91,0,tau);ctx.fillStyle='#17182e';ctx.fill();
   circle(110,'#f1dba0',5);circle(148,'#807baf',3);
 }
 // Surface microtexture adds believable roughness, but does not hide the theme art.
 for(let i=0;i<180;i++){const a=rand()*tau,r=rand()*247;ctx.fillStyle=i%2?'#ffffff0b':'#00000018';ctx.fillRect(Math.cos(a)*r,Math.sin(a)*r,1+rand()*3,1+rand()*3);}
 ctx.restore();const tex=new THREE.CanvasTexture(canvas);tex.colorSpace=THREE.SRGBColorSpace;
 tex.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());floorTextureCache.set(name,tex);return tex;
}
function stageScenery(name,hot,cyan){
 const add=(geometry,material,x,y,z)=>{const o=mesh(geometry,material,battleground);o.position.set(x,y,z);return o;};
 const M=(color,glow=.05)=>mat(color,.62,.32,color,glow);
 const pole=(angle,radius,height,material,rad=.22)=>{const x=Math.cos(angle)*radius,z=Math.sin(angle)*radius;return add(new THREE.CylinderGeometry(rad*.72,rad,height,9),material,x,height*.5-.32,z)};
 // All of this architecture lives beyond the ring and the return lanes (r >= 8).
 if(name==='colosseum'){
  const bronze=M('#b78d62'),ivory=M('#e2c6a1'),red=M('#9c293c');
  for(let i=0;i<12;i++){const a=(i+.5)*Math.PI/6,r=8.9;
   pole(a,r,3.1,ivory,.31);add(new THREE.CylinderGeometry(.42,.42,.16,10),bronze,Math.cos(a)*r,2.80,Math.sin(a)*r);
   if(i%2===0){const banner=add(new THREE.BoxGeometry(.82,1.25,.07),red,Math.cos(a)*8.38,1.85,Math.sin(a)*8.38);banner.rotation.y=-a;}}
  add(new THREE.TorusGeometry(8.9,.12,6,96),bronze,0,2.9,0).rotation.x=Math.PI/2;
 }else if(name==='vortex'){
  const crystal=M('#aa8cff',.9),deep=M('#3b236b',.23);
  for(let i=0;i<9;i++){const a=i*Math.PI*2/9,r=8.6+(i%2)*.5;
   const o=add(new THREE.OctahedronGeometry(.40+i%3*.08,0),i%2?crystal:deep,Math.cos(a)*r,1.4+i%3*.35,Math.sin(a)*r);o.rotation.set(.35,a,.15);}
  for(const [r,y] of [[7.55,.45],[8.25,1.55],[8.9,2.9]]){
    const ring=add(new THREE.TorusGeometry(r,.05,7,92),M('#a77cff',.56),0,y,0);ring.rotation.x=Math.PI/2;}
 }else if(name==='tempest'){
   const steel=M('#607f9d'),electric=M('#5cf3ff',1.2);
   for(let i=0;i<8;i++){const a=i*Math.PI/4,r=8.35;
    pole(a,r,3.5,steel,.17);
    const p=add(new THREE.OctahedronGeometry(.21,0),electric,Math.cos(a)*r,3.37,Math.sin(a)*r);p.scale.y=1.65;
   }
   for(let i=0;i<8;i++){const a=i*Math.PI/4+.22;
    const arc=add(new THREE.TorusGeometry(8.0,.06,5,84,Math.PI/4),electric,0,.28,0);
    arc.rotation.x=Math.PI/2;arc.rotation.z=a;}
 }else if(name==='volcano'){
   const rock=M('#1c1b21'),lava=M('#ff6425',.9);
   for(let i=0;i<14;i++){const a=i*Math.PI*2/14,r=8.15+(i%3)*.30,h=1.2+(i%5)*.48;
    const o=add(new THREE.ConeGeometry(.48+(i%3)*.12,h,5),rock,Math.cos(a)*r,h*.5-.4,Math.sin(a)*r);o.rotation.y=a;
    if(i%2===0){const ember=add(new THREE.ConeGeometry(.11,.23,5),lava,Math.cos(a)*r,h-.32,Math.sin(a)*r);ember.rotation.y=a;}}
   for(let i=0;i<7;i++){const a=i*Math.PI*2/7+.12;
    const stream=add(new THREE.BoxGeometry(.22,.025,1.65),lava,Math.cos(a)*7.45,-.16,Math.sin(a)*7.45);stream.rotation.y=-a;}
 }else if(name==='eclipse'){
   const obsidian=M('#282a42'),gold=M('#ffda8a',.82);
   for(let i=0;i<8;i++){const a=i*Math.PI/4,r=8.45,h=1.9+(i%2)*.85;
    const p=add(new THREE.ConeGeometry(.37,h,4),obsidian,Math.cos(a)*r,h*.5-.35,Math.sin(a)*r);p.rotation.y=Math.PI/4;
    add(new THREE.OctahedronGeometry(.12,0),gold,Math.cos(a)*r,h-.24,Math.sin(a)*r);}
   const halo=add(new THREE.TorusGeometry(8.2,.065,7,108),gold,0,2.05,0);halo.rotation.x=Math.PI/2;
 }
}
function stageLighting(name){
 const mode=stageMood[name]||stageMood.colosseum;
 scene.background.set(mode.sky);scene.fog.color.set(mode.fog);
 const shared=STAGES[({colosseum:'forge',vortex:'void',tempest:'storm'})[name]];if(shared){scene.background.set(shared.bg);scene.fog.color.set(shared.bg);sun.color.set(shared.key);rimA.color.set(shared.rim);rimB.color.set(shared.key)}else{sun.color.set(mode.acc);rimA.color.set(mode.accent);rimB.color.set(mode.acc);}
}
let stageName='',stageBankZ=-2.35,stageSouthwestX=-2.8,stageQuietDuel=false,crossingFloor=null;
// Opaque floor plates remain flush with the real floor. Extruded shoulders
// outside the gate are decorative only; the transparent guard colliders stay aligned.
function addColosseumReadability(){
 const layout=window.SPINBREAK_COLOSSEUM_LAYOUT;if(!layout)return;
 const group=new THREE.Group();group.name='Colosseum visual floor architecture';battleground.add(group);
 const materials=new Map(),heights={returnBed:.096,returnShoulder:.125,returnEdge:.135,returnBevel:.119,guardSeam:.207,flowEtch:.116,guardBase:.16,guardEdge:.183,guardRim:.19,guardBolt:.205,exitDark:.085,exitShoulder:.10,hazardDark:.098,hazardLight:.104,laneRim:.085,laneDark:.092,laneEdge:.105,laneGroove:.10,laneChevron:.11};
 for(const shape of layout.shapes){
  let m=materials.get(shape.material);
  if(!m){const name=shape.material,metal=!/Dark|hazard/.test(name);m=new THREE.MeshStandardMaterial({color:stageQuietDuel&&name==='laneChevron'?'#4f686c':stageQuietDuel&&name==='laneEdge'?'#769194':layout.colors[name],metalness:metal?.73:.18,roughness:metal?.48:.78,side:THREE.DoubleSide});materials.set(name,m);}
  const geometry=new THREE.ShapeGeometry(new THREE.Shape(shape.points.map(([x,z])=>new THREE.Vector2(x,-z))));
  const o=mesh(geometry,m,group);o.rotation.x=-Math.PI/2;o.position.y=heights[shape.material]||.28;o.receiveShadow=true;
 }
 // Shallow raised metal side housings sit outside the usable return mouth.
 for(const sign of [-1,1])for(const side of [-1,1]){
  const m=materials.get('returnShoulder'),edge=materials.get('returnEdge');if(!m||!edge)continue;
  const o=mesh(new THREE.BoxGeometry(.64,.17,.17),m,group);o.position.set(sign*5.8,.17,side*1.28);o.rotation.y=-sign*side*.48;
  const cap=mesh(new THREE.BoxGeometry(.64,.035,.19),edge,group);cap.position.copy(o.position);cap.position.y=.27;cap.rotation.y=o.rotation.y;
 }
 // Vertical metal shoulders are only on the outside of the real gate gap.
 const shoulder=materials.get('exitShoulder'),edge=materials.get('guardEdge');
 for(const sign of [-1,1])for(const side of [-1,1]){
  const o=mesh(new THREE.BoxGeometry(.25,.29,.95),shoulder,group);o.position.set(side*1.52,.26,sign*6.0);o.rotation.y=-side*sign*.22;
  const cap=mesh(new THREE.BoxGeometry(.27,.055,.97),edge,group);cap.position.copy(o.position);cap.position.y=.43;cap.rotation.y=o.rotation.y;
 }
}
function addCrossingFloor(){const layout=window.SPINBREAK_COLOSSEUM_LAYOUT;crossingFloor=new THREE.Group();crossingFloor.name='Static machined crossing seams';crossingFloor.visible=false;battleground.add(crossingFloor);for(const l of layout.crossingLines){const dx=l.b[0]-l.a[0],dz=l.b[1]-l.a[1],len=Math.hypot(dx,dz);for(const [width,y,color] of [[.145,.108,layout.crossingColors.groove],[.060,.110,layout.crossingColors.edge]]){const material=new THREE.MeshStandardMaterial({color,metalness:.32,roughness:.78,emissive:0x000000,side:THREE.DoubleSide});const o=mesh(new THREE.PlaneGeometry(len,width),material,crossingFloor);o.rotation.order='YXZ';o.rotation.x=-Math.PI/2;o.rotation.y=-Math.atan2(dz,dx);o.position.set(l.center[0],y,l.center[1]);o.receiveShadow=true;}}}
function ringTube(radius,start,end,y,color,tube=.06,parent=battleground){const pts=[];for(let i=0;i<=Math.max(4,Math.round((end-start)*radius*3));i++){const a=start+(end-start)*i/Math.max(4,Math.round((end-start)*radius*3));pts.push(new THREE.Vector3(Math.cos(a)*radius,y,Math.sin(a)*radius));}const path=new THREE.CatmullRomCurve3(pts);return mesh(new THREE.TubeGeometry(path,pts.length*2,tube,6,false),mat(color,.75,.24,color,.2),parent);}
function createStage(name,bankZ=-2.35,southwestX=-2.8,quietDuel=false){
 stageQuietDuel=quietDuel;
 stageBankZ=bankZ;stageSouthwestX=southwestX;
 // Previous stages need GPU cleanup to avoid accumulating buffers on repeated room selection.
 battleground.traverse(o=>{if(o.isMesh||o.isLine){o.geometry?.dispose();const mats=Array.isArray(o.material)?o.material:[o.material];for(const m of mats)if(m&&!Object.values(forgeMaterials).includes(m))m.dispose();}});
 battleground.clear();crossingFloor=null;pillarTrim=null;pillarQuiet=null;stageName=name;stageLighting(name);
 const [base,hot,cyan]=palette[name]||palette.colosseum;
 // Shared FORGE ZERO architecture. The authoritative Rapier floor is flat, so use
 // the same floor surface shader/texture and markings with a flat height profile.
 const theme=({colosseum:'forge',vortex:'void',tempest:'storm',volcano:'forge',eclipse:'void'})[name]||'forge';
 const shell=theme==='forge'?(name==='colosseum'?buildArena(forgeMaterials,{openColosseum:true}):buildArena(forgeMaterials)):buildAlternateArena(forgeMaterials,theme,{bankBumpers:name==='vortex'});
 battleground.add(shell);addBattleBowl(shell,forgeMaterials,theme,()=>.032,{rail:false,quietCenter:name==='colosseum'});
 // Preserve exact return-lane and obstacle geometry; noninteractive architecture remains decorative.
 for(const side of [-1,1]){let deck=mesh(new THREE.BoxGeometry(2.55,.14,4.15),mat('#3c4448',.72,.42),battleground);deck.position.set(side*6.55,-.09,0);deck.receiveShadow=true;}
 if(name==='volcano'||name==='eclipse'){
 const floor=mesh(new THREE.CircleGeometry(5.57,128),new THREE.MeshStandardMaterial({map:makeStageFloor(name),metalness:.55,roughness:.46,side:THREE.DoubleSide}),battleground);floor.rotation.x=-Math.PI/2;floor.position.y=.039;floor.receiveShadow=true;}
 // Physical guard segments match fixed Rapier collider positions / dangerous gates.
 const guardMat=new THREE.MeshStandardMaterial({color:'#82d7e5',metalness:.56,roughness:.22,transparent:true,opacity:.12,depthWrite:false,side:THREE.DoubleSide,forceSinglePass:GUARD_SINGLE_PASS});
 const guardGeo=new THREE.CylinderGeometry(.225,.225,3.36,9);
 const wall=new THREE.InstancedMesh(guardGeo,guardMat,104);let count=0;
 const dummy=new THREE.Object3D();
 for(let i=0;i<104;i++){
  const a=(i+.5)*Math.PI*2/104;
  const danger=Math.abs(Math.cos(a))<Math.sin(.185);
  const portal=Math.abs(Math.sin(a))<.19;
  if(danger||portal)continue;
  dummy.position.set(Math.cos(a)*5.75,1.50,Math.sin(a)*5.75);dummy.updateMatrix();wall.setMatrixAt(count++,dummy.matrix);
 }
 wall.count=count;wall.instanceMatrix.needsUpdate=true;wall.userData.qaTransparentGuard=true;battleground.add(wall);
 // Upper guard trim makes the true 3D wall height visible to players.
 ringTube(5.75,.22,Math.PI/2-.185,3.19,cyan,.018);ringTube(5.75,Math.PI/2+.185,Math.PI-.22,3.19,cyan,.018);
 ringTube(5.75,Math.PI+.22,Math.PI*1.5-.185,3.19,cyan,.018);ringTube(5.75,Math.PI*1.5+.185,Math.PI*2-.22,3.19,cyan,.018);
 const laneMat=new THREE.MeshStandardMaterial({color:'#3cb9d9',metalness:.60,roughness:.28,transparent:true,opacity:.15,depthWrite:false,side:THREE.DoubleSide,forceSinglePass:GUARD_SINGLE_PASS});
 const laneGeo=new THREE.CylinderGeometry(.245,.245,2.80,8);
 const laneWall=new THREE.InstancedMesh(laneGeo,laneMat,44);let laneCount=0;
 for(const side of [-1,1]){
   ringTube(6.84,(side===1?0:Math.PI)-.45,(side===1?0:Math.PI)+.45,2.67,'#a8c4c7',.022);
   for(let i=0;i<22;i++){const a=(side===1?0:Math.PI)+(i-10.5)*.043;
     dummy.position.set(6.84*Math.cos(a),1.27,6.84*Math.sin(a));dummy.updateMatrix();laneWall.setMatrixAt(laneCount++,dummy.matrix);
   }
 }
 laneWall.count=laneCount;laneWall.instanceMatrix.needsUpdate=true;laneWall.userData.qaTransparentGuard=true;battleground.add(laneWall);
 if(name==='colosseum'||name==='vortex')addColosseumReadability();
 else for(const sign of [-1,1]){const danger=mesh(new THREE.BoxGeometry(1.95,.07,.14),mat('#f35f44',.35,.25,'#ff4f25',1.3),battleground);danger.position.set(0,.12,sign*5.78);}
 if(name==='colosseum')pillarTrim=mat(hot,.73,.45,hot,.65);
 const placements={colosseum:[[0,-3.2,.42],[0,3.2,.42]],vortex:[[-2.8,-2.35,.42],[2.8,2.35,.42],[southwestX,2.35,.38],[2.8,bankZ,.38]],tempest:[[0,-3.35,.46],[0,3.35,.46]],volcano:[[-2.9,-2.65,.50],[2.9,2.65,.50]],eclipse:[[-2.5,0,.44],[2.5,0,.44]]};
 for(const [x,z,r] of (placements[name]||placements.colosseum)){
   const core=mesh(new THREE.CylinderGeometry(r,r,.7,32),mat(name==='vortex'?'#56646a':'#293c53',.74,.43),battleground);core.position.set(x,.35,z);core.castShadow=!mobile;
   if(name==='vortex'){
     // Cylindrical face, machined cap and warm wear band, all INSIDE
     // the unchanged radius; no decorative collision projection.
     const cap=mesh(new THREE.CylinderGeometry(r*.86,r,.065,32),mat('#8a9394',.78,.48),battleground);cap.position.set(x,.6675,z);
     const band=mesh(new THREE.CylinderGeometry(r*.996,r*.996,.12,32),mat('#a28c67',.76,.47),battleground);band.position.set(x,.43,z);
     const hub=mesh(new THREE.CylinderGeometry(r*.25,r*.25,.012,20),mat('#283337',.68,.54),battleground);hub.position.set(x,.706,z);
     for(let j=0;j<3;j++){const t=j*Math.PI*2/3+.38,bolt=mesh(new THREE.CylinderGeometry(.036,.036,.015,6),mat('#303c40',.72,.41),battleground);bolt.position.set(x+Math.cos(t)*r*.58,.708,z+Math.sin(t)*r*.58);}
   }else{const trim=mesh(new THREE.TorusGeometry(r,.052,7,36),(pillarTrim||mat(hot,.73,.29,hot,.65)),battleground);trim.rotation.x=Math.PI/2;trim.position.set(x,.7,z);}
 }
 const studMaterial=mat('#24435e',.72,.3,cyan,.15);for(let i=0;i<48;i++){const a=i*Math.PI*2/48;const stud=mesh(new THREE.BoxGeometry(.22,.08,.5),legacy?mat('#24435e',.72,.3,cyan,.15):studMaterial,battleground);stud.position.set(Math.cos(a)*6.22,-.19,Math.sin(a)*6.22);stud.rotation.y=-a;}
 const middle=mesh(new THREE.CylinderGeometry(1.16,1.16,.015,40),new THREE.MeshBasicMaterial({color:hot,transparent:true,opacity:.06}),battleground);middle.position.y=.029;
 if(name==='volcano'||name==='eclipse')stageScenery(name,hot,cyan);
 stageBatch=legacy?null:batchRigidMeshes(battleground);if(name==='colosseum')addCrossingFloor();
}
const models=new Map(),effects=[];
// Roster badges are independent of spinning/tilting models, so every competitor
// remains identifiable even when several tops overlap visually.
function createFighterBadge(p,order,color,isMine=false){
 const canvas=document.createElement('canvas');canvas.width=384;canvas.height=96;
 const ctx=canvas.getContext('2d');if(!ctx)return null;
 ctx.clearRect(0,0,384,96);ctx.fillStyle='rgba(14,20,22,.8)';ctx.fillRect(24,23,336,50);
 ctx.fillStyle=color||'#8bdfff';ctx.fillRect(24,23,8,50);
 ctx.font='bold 37px system-ui, sans-serif';ctx.fillStyle='#f8fbff';ctx.textAlign='center';ctx.textBaseline='middle';
 const name=String(p.name||p.id).slice(0,12);ctx.fillText(isMine?`★ 你 · ${name}`:`${order+1} · ${name}`,192,46,350);
 const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;
 const material=new THREE.SpriteMaterial({map:texture,transparent:true,depthTest:false,depthWrite:false});
 const badge=new THREE.Sprite(material);badge.scale.set(1.55,.36,1);badge.renderOrder=200;scene.add(badge);
 return badge;
}
function releaseFighter(obj){
 releaseMotionLayer(obj.motion);
 scene.remove(obj.group);disposeMechanicalTop(obj.group);
 if(obj.badge){scene.remove(obj.badge);obj.badge.material.map?.dispose();obj.badge.material.dispose();}
}

// V9.3 visual-only redesign: game-scale layered mechanical spinning tops.
// Keep every mesh inside the original ~0.5 m collision footprint; Rapier remains authoritative.
function buildTop(top,parts={},battle=false){const t=makeMechanicalTop(THREE,top,parts,{high:graphics.level==='high',shadows:!mobile,colosseumIdentity:stageName==='colosseum'});if(!legacy){t.userData.batch=batchRigidMeshes(t);if(battle)t.userData.battleBatch=batchBattleRotor(t,{retainOriginal:!!perf?.config.rotorBatchAB});}return t;}
// Lobby display only: the two real game meshes are presented inside the arena,
// not as authoritative competitors. Removed before the first playable snapshot.
const lobbyDisplay=new THREE.Group();scene.add(lobbyDisplay);let lobbyDisplayKey='';
function updateLobbyDisplay(state){
 const show=!state.latest?.fighters?.length&&(!state.room||state.room.status==='lobby');lobbyDisplay.visible=show;
 if(!show)return;
 const top=state.tops?.find(t=>t.id===state.selected),rival=state.tops?.find(t=>t.id!==(top?.id||'')&&t.id==='raptor')||state.tops?.find(t=>t.id!==top?.id);if(!top||!rival)return;
 const key=[top.id,rival.id,state.build?.ratchet,state.build?.bit,state.build?.core,state.build?.paint,graphics.level].join('|');
 if(key!==lobbyDisplayKey){for(const o of [...lobbyDisplay.children]){lobbyDisplay.remove(o);disposeMechanicalTop(o);}lobbyDisplayKey=key;
  for(const [i,t,b] of [[0,top,state.build||{}],[1,rival,{ratchet:'wide7',bit:'taper',core:'alloy'}]]){const group=buildTop(t,b);group.position.set(i?1.85:-1.85,.4,i?-.55:1.0);group.rotation.y=i?1.1:.35;lobbyDisplay.add(group);}
 }
}
// Garage preview uses the same procedural artwork as battle; Rapier colliders remain simplified for performance.
const garageCanvas=document.getElementById('garage3d');
let garageRenderer=null,garagePreview=null,garageKey='',garageExplode=0,garageAim=0,garageYaw=.65,garagePitch=.52,garageDrag=null,garagePrev=performance.now(),garageW=0,garageH=0;const garageScene=new THREE.Scene();
garageScene.background=new THREE.Color('#091321');
const garageCamera=new THREE.PerspectiveCamera(35,1,.1,30);garageCamera.position.set(1.76,1.40,2.46);garageCamera.lookAt(0,0,0);
garageScene.add(new THREE.HemisphereLight('#d8f3ff','#1b263a',1.8));
const assemblyButton=document.getElementById('garageExplode');assemblyButton?.addEventListener('click',()=>{garageAim=1-garageAim;assemblyButton.textContent=garageAim?'組裝':'拆解'});garageCanvas?.addEventListener('pointerdown',e=>{garageDrag={x:e.clientX,y:e.clientY};garageCanvas.setPointerCapture(e.pointerId)});garageCanvas?.addEventListener('pointermove',e=>{if(!garageDrag)return;garageYaw-=(e.clientX-garageDrag.x)*.012;garagePitch=THREE.MathUtils.clamp(garagePitch+(e.clientY-garageDrag.y)*.009,.12,1.38);garageDrag={x:e.clientX,y:e.clientY}});for(const ev of ['pointerup','pointercancel'])garageCanvas?.addEventListener(ev,()=>garageDrag=null);
applyGraphicsProfile();
const glight=new THREE.DirectionalLight('#ffcc9c',5);glight.position.set(-2,5,4);garageScene.add(glight);
function updateGarage(state){
 const top=state.tops?.find(t=>t.id===state.selected);
 if(!top||!garageCanvas)return;
 const key=[top.id,state.build?.ratchet,state.build?.bit,state.build?.core,state.build?.paint].join('|');
 if(key!==garageKey){
  if(garagePreview){garageScene.remove(garagePreview);disposeMechanicalTop(garagePreview);}
  garagePreview=buildTop(top,state.build||{});garageScene.add(garagePreview);garageKey=key;
  garagePreview.userData.setExplode(garageExplode);
 }
 if(!garageRenderer){try{garageRenderer=new THREE.WebGLRenderer({canvas:garageCanvas,antialias:!mobile,powerPreference:'low-power'});garageRenderer.setPixelRatio(Math.min(devicePixelRatio||1,mobile?1.0:1.25));garageRenderer.outputColorSpace=THREE.SRGBColorSpace;garageRenderer.toneMapping=THREE.ACESFilmicToneMapping;garageRenderer.toneMappingExposure=1.0;}catch(e){console.warn('Garage preview unavailable',e);return;}}
 const rc=garageCanvas.getBoundingClientRect(),w=Math.max(2,Math.round(rc.width)),h=Math.max(2,Math.round(rc.height));
 if(garageW!==w||garageH!==h){garageW=w;garageH=h;garageRenderer.setSize(w,h,false);garageCamera.aspect=w/h;garageCamera.updateProjectionMatrix();}
 const gd=Math.min(.1,(performance.now()-garagePrev)/1000);garagePrev=performance.now();garageExplode+=(garageAim-garageExplode)*Math.min(1,gd*7);garagePreview.userData.setExplode(garageExplode);let d=2.45+garageExplode*.65;garageCamera.position.set(Math.cos(garageYaw)*Math.cos(garagePitch)*d,Math.sin(garagePitch)*d,Math.sin(garageYaw)*Math.cos(garagePitch)*d);garageCamera.lookAt(0,.04,0);garageRenderer.render(garageScene,garageCamera);perf?.garageSubmitted?.(state.room?.status==='playing');
}
// GPU-friendly soft spark sprites: one Points draw call per impact, not dozens of meshes.
const glowCanvas=document.createElement('canvas');glowCanvas.width=glowCanvas.height=64;
const glowContext=glowCanvas.getContext('2d');
if(glowContext){const gradient=glowContext.createRadialGradient(32,32,0,32,32,32);
 gradient.addColorStop(0,'rgba(255,255,255,1)');gradient.addColorStop(.22,'rgba(255,255,255,.96)');
 gradient.addColorStop(.49,'rgba(255,255,255,.35)');gradient.addColorStop(1,'rgba(255,255,255,0)');
 glowContext.fillStyle=gradient;glowContext.fillRect(0,0,64,64);}
const glowTexture=new THREE.CanvasTexture(glowCanvas);glowTexture.colorSpace=THREE.SRGBColorSpace;
const fxRingGeometry=new THREE.TorusGeometry(1,.026,5,mobile?36:54);
function eventRandom(seed){let n=(seed>>>0)||1;return ()=>{n^=n<<13;n^=n>>>17;n^=n<<5;return (n>>>0)/4294967296;};}
function effectSeed(ev){let n=(((ev.frame||0)*2654435761)^(Math.round(ev.amount||0)*1013904223))>>>0;
 for(const ch of String(ev.id||'')+String(ev.kind||''))n=Math.imul(n^ch.charCodeAt(0),16777619)>>>0;return n;}
function addRing(x,y,z,color,radius,life=0.52,thickness=1){
 const material=new THREE.MeshBasicMaterial({color,transparent:true,opacity:.90,depthWrite:false,
  blending:THREE.AdditiveBlending,side:THREE.DoubleSide});
 const m=new THREE.Mesh(fxRingGeometry,material);m.position.set(x,y,z);m.rotation.x=Math.PI/2;
 m.scale.set(radius,radius,thickness);scene.add(m);
 effects.push({m,type:'pulse',life,max:life,base:radius,expand:2.1});
}
function addFlash(x,y,z,color,size=1.2,life=.25){
 const m=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTexture,color,transparent:true,
  opacity:.96,blending:THREE.AdditiveBlending,depthWrite:false}));
 m.position.set(x,y,z);m.scale.set(size,size,1);scene.add(m);
 effects.push({m,type:'flash',life,max:life,base:size});
}
function spawnFx(x,y,z,color,power,ev={}){
 // Upper bounds are intentional: 4-person impacts on iPhones must not allocate per-spark materials.
 if(effects.length>(graphics.level==='low'?28:mobile?45:85))return;
 const rand=eventRandom(effectSeed(ev));const n=Math.min(Math.round((mobile?24:46)*graphics.fxScale),Math.max(7,Math.round(power/(mobile?9:6)*graphics.fxScale)));
 const positions=new Float32Array(n*3),colors=new Float32Array(n*3),velocities=new Float32Array(n*3);
 const warm=new THREE.Color(color),white=new THREE.Color('#fff7dc');
 for(let i=0;i<n;i++){
  const a=rand()*Math.PI*2,speed=(1.8+rand()*5.6)*(Math.min(2.0,power/135));
  const j=i*3;positions[j]=(rand()-.5)*.18;positions[j+1]=(rand()-.5)*.16;positions[j+2]=(rand()-.5)*.18;
  velocities[j]=Math.cos(a)*speed;velocities[j+1]=1.1+rand()*4.2;velocities[j+2]=Math.sin(a)*speed;
  const mixed=warm.clone().lerp(white,.35+rand()*.6);colors[j]=mixed.r;colors[j+1]=mixed.g;colors[j+2]=mixed.b;
 }
 const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.BufferAttribute(positions,3));
 geometry.setAttribute('color',new THREE.BufferAttribute(colors,3));
 const material=new THREE.PointsMaterial({size:mobile?.17:.14,map:glowTexture,alphaTest:.025,vertexColors:true,
  transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,sizeAttenuation:true});
 const m=new THREE.Points(geometry,material);m.position.set(x,y,z);m.frustumCulled=false;scene.add(m);
 const life=.38+rand()*.23;
 effects.push({m,type:'sparks',life,max:life,positions,velocities});
 addFlash(x,y,z,color,Math.min(2.1,.60+power/135),.23);
 addRing(x,.16,z,color,.24+Math.min(.26,power/650),.45);
 if(power>155)addRing(x,.18,z,'#dffaff',.20,.39);
}
let cameraYaw=.1,camPitch=.8,zoom=15,shake=0,freeze=0,oldFrame=performance.now(),lastGarageFrame=0,lastArena='',time=0,baseline=null,battleCameraKey=null;
// Conservative outline of the actual Colosseum shell and both return lanes.
// Camera-only bounds, not colliders or simulated competitors.
const colosseumFramePoints=Array.from({length:24},(_,i)=>{const t=i*Math.PI/12;return {x:7.35*Math.cos(t),y:.10,z:6.85*Math.sin(t)};});
let cachedArenaFit={key:'',distance:15};
function arenaDistance(yaw,pitch,fov,aspect,base){
 const key=[yaw,pitch,fov,aspect,base].join(':');if(cachedArenaFit.key===key)return cachedArenaFit.distance;
 let dist=base;while(dist<36&&colosseumFramePoints.some(p=>!projectPoint(p,{yaw,pitch,fov,aspect,dist}).visible))dist+=.4;
 cachedArenaFit={key,distance:Math.min(36,dist)};return cachedArenaFit.distance;
}
const source=()=>window.SPINBREAK_3D_BRIDGE?.getState?.()||{};
const metadata=()=>window.SPINBREAK_3D_BRIDGE?.getMeta?.()||{};
window.addEventListener('spinbreak-impact',e=>{
 const ev=e.detail;if(!ev)return;
 if(ev.kind==='start')forgeFx.reset();
 if(['hit','wall','charge','skill','ko','counter','counter_success','counter_ready','rail','return'].includes(ev.kind)){
  const st=legacy?source():metadata(),fighter=st.latest?.fighters?.find(p=>p.id===ev.id);
  // Colosseum contact/exit uses the same tightly prioritized projected event layer as 2D.
  // Keep charge, skills, wall rebound, guard and all other stages' original FX.
  if(['colosseum','vortex'].includes(st.room?.arena))return; // Shared contact layer owns collision and gate effects.
  const x=Number.isFinite(ev.x)?ev.x/40:(fighter?.x||0)/40;
  const z=Number.isFinite(ev.y)?ev.y/40:(fighter?.y||0)/40;
  const top=st.tops?.find(t=>t.id===fighter?.top);
  const palette={wall:'#8de7ff',charge:'#d2fcff',counter:'#8fffe0',ko:'#ffcc82'};
  const contact=ev.kind==='hit'||ev.kind==='wall';
  const strength=contact?(Number.isFinite(ev.amount)?ev.amount:0):ev.kind==='ko'?250:ev.kind==='charge'?185:ev.kind==='skill'?200:ev.kind==='counter'?215:86;
  const power=contact?(ev.impactTier==='heavy'?Math.max(.98,Math.min(1.8,strength/160)):ev.impactTier==='medium'?.60:.25):Math.min(1.8,Math.max(.16,strength/135));
  const kind=ev.kind==='counter_ready'?'guard':ev.kind==='counter_success'?'counter':['rail','return'].includes(ev.kind)?'charge':ev.kind;
  const velocity=Math.hypot(fighter?.vx||0,fighter?.vy||0);forgeFx.event(kind,{x,z,power,color:palette[ev.kind]||top?.accent||'#ffd392',dx:Number.isFinite(ev.dx)?(ev.contact?.alignment<.45&&ev.kind==='hit'?-ev.dz:ev.dx):velocity?(fighter.vx||0)/velocity:1,dz:Number.isFinite(ev.dz)?(ev.contact?.alignment<.45&&ev.kind==='hit'?ev.dx:ev.dz):velocity?(fighter.vy||0)/velocity:0});
  if(['hit','wall','ko','counter','skill'].includes(kind)&&(!contact||ev.impactTier==='heavy'))spawnFx(x,.48,z,palette[ev.kind]||top?.accent||'#ffd392',strength*.72,ev);
  if(!contact)shake=Math.max(shake,Math.min(mobile?.14:.32,strength/1000));
  // Render pause is cosmetic only, and must never alter the server-synchronized physics clock.
  // Keep contact camera stable: real rebound and directional metal sparks carry impact weight.
 }
});
document.getElementById('cameraMode')?.addEventListener('change',e=>{let v=e.target.value;camPitch=v==='top'?1.25:v==='low'?.48:.8;zoom=v==='top'?15.8:v==='low'?13.5:15;});
const projector=new THREE.Raycaster(),mouse=new THREE.Vector2();let pointerStart=null;
surface.addEventListener('pointerdown',e=>{pointerStart={x:e.clientX,y:e.clientY,yaw:cameraYaw,pitch:camPitch};surface.setPointerCapture(e.pointerId);});
surface.addEventListener('pointermove',e=>{if(!pointerStart)return;const dx=e.clientX-pointerStart.x,dy=e.clientY-pointerStart.y;if(Math.abs(dx)+Math.abs(dy)<8)return;cameraYaw=pointerStart.yaw-dx*.005;camPitch=THREE.MathUtils.clamp(pointerStart.pitch+dy*.004,.46,1.25);});
surface.addEventListener('pointerup',e=>{if(!pointerStart)return;const moved=Math.hypot(e.clientX-pointerStart.x,e.clientY-pointerStart.y);pointerStart=null;if(moved>13)return;
 const rect=surface.getBoundingClientRect();mouse.x=((e.clientX-rect.left)/rect.width)*2-1;mouse.y=-((e.clientY-rect.top)/rect.height)*2+1;
 projector.setFromCamera(mouse,cam);const meshes=[];for(const [id,obj] of models)if(id!==source().ownId)obj.group.traverse(m=>{if(m.isMesh)meshes.push(m)});
 const first=projector.intersectObjects(meshes,false)[0];if(!first)return;let obj=first.object;while(obj&&!obj.userData.fighterId)obj=obj.parent;
 if(obj?.userData.fighterId)window.SPINBREAK_3D_BRIDGE?.setTarget(obj.userData.fighterId);
});
// V10 synchronized anomaly displays; all physics comes from authoritative snapshots.
const anomalyOverlay=new THREE.Group();scene.add(anomalyOverlay);
let anomalyKind='',anomalyPhase='';
const debrisMeshes=new Map();
function anomalyMesh(g,m,x=0,y=.08,z=0){const o=new THREE.Mesh(g,m);o.position.set(x,y,z);anomalyOverlay.add(o);return o;}
function rebuildAnomaly(a){
 for(const o of [...anomalyOverlay.children]){anomalyOverlay.remove(o);o.geometry?.dispose();o.material?.dispose();}
 anomalyKind=a?.kind||'';anomalyPhase=a?.phase||'';
 if(!anomalyKind||anomalyPhase==='idle')return;
 const warn=a.phase==='warning';
 const c={blackhole:0xbd72ff,meteor:0xff6644,cyclone:0x5cf4df,magnet:0x62aaff,shockwave:0xffce73}[a.kind]||0xffffff;
 const m=new THREE.MeshBasicMaterial({color:c,transparent:true,opacity:warn?.35:.68,
  depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending});
 const ring=anomalyMesh(new THREE.TorusGeometry(a.kind==='blackhole'?1.62:2.1,.055,6,mobile?44:76),m.clone(),a.x,.12,a.z);
 ring.rotation.x=Math.PI/2;ring.userData.main=true;
 if(a.kind==='blackhole'){
  const disk=anomalyMesh(new THREE.PlaneGeometry(5.4,5.4),createAccretionMaterial(),a.x,.10,a.z);disk.rotation.x=-Math.PI/2;disk.userData.accretion=true;disk.material.uniforms.strength.value=warn?.22:1;
  const core=anomalyMesh(new THREE.SphereGeometry(.31,16,12),new THREE.MeshBasicMaterial({color:'#080318'}),a.x,.36,a.z);core.userData.core=true;
  for(let i=0;i<3;i++){
   const disk=anomalyMesh(new THREE.TorusGeometry(.52+i*.34,.055-i*.009,5,64),m.clone(),a.x,.36+i*.035,a.z);
   disk.rotation.x=Math.PI/2+(i-1)*.20;disk.userData.orbit=i+1;
  }
 }else if(a.kind==='cyclone'){
   for(let i=0;i<3;i++){
    const points=[];
    for(let j=0;j<=65;j++){const u=j/65,theta=u*Math.PI*5+i*2.094;
      const radius=.55+u*1.75;points.push(new THREE.Vector3(Math.cos(theta)*radius,.12+u*2.3,Math.sin(theta)*radius));}
    const spiral=new THREE.Line(new THREE.BufferGeometry().setFromPoints(points),new THREE.LineBasicMaterial({color:c,transparent:true,opacity:warn?.28:.62,depthWrite:false,blending:THREE.AdditiveBlending}));
    spiral.userData.cyclone=true;spiral.position.set(a.x,0,a.z);anomalyOverlay.add(spiral);
   }
 }else if(a.kind==='magnet'){
   for(let i=0;i<2;i++){
    const orb=anomalyMesh(new THREE.SphereGeometry(.19,12,10),m.clone(),a.x+(i?1.35:-1.35),.35,a.z);orb.userData.orb=true;
    const field=anomalyMesh(new THREE.TorusGeometry(1.3+i*.33,.035,5,48),m.clone(),a.x,.18+i*.14,a.z);
    field.rotation.x=Math.PI/2+i*.22;field.userData.orbit=i+1;
   }
 }else if(a.kind==='shockwave'){
   ring.userData.wave=true;
   const halo=anomalyMesh(new THREE.TorusGeometry(.8,.035,5,48),m.clone(),a.x,.15,a.z);
   halo.rotation.x=Math.PI/2;halo.userData.wave=true;
 }
}
function updateAnomaly3D(s,dt){
 const a=s?.anomaly||{};
 if((a.kind||'')!==anomalyKind||(a.phase||'')!==anomalyPhase)rebuildAnomaly(a);
 const tick=s?.time||0;
 for(const o of anomalyOverlay.children){
   if(o.userData.accretion){o.material.uniforms.time.value=tick;o.material.uniforms.strength.value=a.phase==='warning'?.22:1;}
   if(o.userData.main)o.scale.setScalar(1+Math.sin(tick*5)*.085);
   if(o.userData.wave&&a.phase==='active'){const progress=THREE.MathUtils.clamp(1-Math.max(0,a.until-tick)/3.6,0,1);o.scale.setScalar(.35+progress*1.75);o.material.opacity=Math.max(.08,.80*(1-progress));}
   if(o.userData.orbit)o.rotation.y+=dt*(1+o.userData.orbit*.9);
   if(o.userData.cyclone)o.rotation.y+=dt*1.9;
   if(o.userData.telegraph){o.material.opacity=.4+Math.abs(Math.sin(tick*8))*.58;o.scale.setScalar(1+Math.sin(tick*6)*.10);}
 }
 const hazards=new Set();
 for(const h of s?.hazards||[]){hazards.add(h.id);let mesh=debrisMeshes.get(h.id);
   if(!mesh){mesh=new THREE.Mesh(new THREE.DodecahedronGeometry(h.r,1),new THREE.MeshStandardMaterial({color:0xf69b57,metalness:.65,roughness:.45,emissive:0x59210d,emissiveIntensity:.42}));scene.add(mesh);debrisMeshes.set(h.id,mesh);}
   mesh.visible=true;mesh.position.set(h.x,h.y,h.z);mesh.rotation.set(tick*2.5,h.id+tick*2,tick*1.2);
 }
 for(const [id,m] of debrisMeshes)if(!hazards.has(id)){scene.remove(m);m.geometry.dispose();m.material.dispose();debrisMeshes.delete(id);}
 // Dangerous impact zones are marked before meteorite spawn.
 if(a.kind==='meteor'&&a.phase==='warning'&&Array.isArray(a.spawns)){
   if(anomalyOverlay.children.filter(o=>o.userData.telegraph).length===0){
     for(const pos of a.spawns){const ring=anomalyMesh(new THREE.RingGeometry(.19,.30,24),new THREE.MeshBasicMaterial({color:0xff6447,transparent:true,opacity:.78,side:THREE.DoubleSide,depthWrite:false}),pos.x,.085,pos.z);ring.rotation.x=-Math.PI/2;ring.userData.telegraph=true;}
   }
 }
}
// Motion FX are purely presentational: no force/velocity is applied by the Three.js client.
const groundShadowCanvas=document.createElement('canvas');groundShadowCanvas.width=groundShadowCanvas.height=64;
const shadowContext=groundShadowCanvas.getContext('2d');
if(shadowContext){const g=shadowContext.createRadialGradient(32,32,3,32,32,32);g.addColorStop(0,'rgba(0,0,0,.8)');g.addColorStop(.45,'rgba(0,0,0,.48)');g.addColorStop(1,'rgba(0,0,0,0)');shadowContext.fillStyle=g;shadowContext.fillRect(0,0,64,64);}
const groundShadowMap=new THREE.CanvasTexture(groundShadowCanvas);
const groundShadowGeometry=new THREE.PlaneGeometry(1.5,1.5);
function makeMotionLayer(color){
 const geom=new THREE.BufferGeometry(),verts=30*2,positions=new Float32Array(verts*3),colors=new Float32Array(verts*3),indices=[];
 const c=new THREE.Color(color);
 for(let i=0;i<verts;i++){const brightness=.10+.90*(i/2/29)**1.8;colors[i*3]=c.r*brightness;colors[i*3+1]=c.g*brightness;colors[i*3+2]=c.b*brightness;}
 for(let i=0;i<29;i++){const j=i*2;indices.push(j,j+1,j+2,j+1,j+3,j+2);}
 geom.setAttribute('position',new THREE.BufferAttribute(positions,3).setUsage(THREE.DynamicDrawUsage));
 geom.setAttribute('color',new THREE.BufferAttribute(colors,3));geom.setIndex(indices);geom.setDrawRange(0,0);
 const trail=new THREE.Mesh(geom,new THREE.MeshBasicMaterial({side:THREE.DoubleSide,vertexColors:true,transparent:true,opacity:.76,depthWrite:false,blending:THREE.AdditiveBlending}));
 trail.frustumCulled=false;scene.add(trail);
 const shadow=new THREE.Mesh(groundShadowGeometry,new THREE.MeshBasicMaterial({map:groundShadowMap,transparent:true,opacity:.48,depthWrite:false,depthTest:true}));
 shadow.rotation.x=-Math.PI/2;shadow.position.y=.065;scene.add(shadow);
 return {trail,shadow,points:[],lastSample:-Infinity};
}
function updateMotionLayer(obj,p,serverTime){
 const layer=obj.motion;if(!layer)return;const pos=obj.group.position;
 layer.shadow.position.set(pos.x,.064,pos.z);const height=Math.max(0,pos.y-.35);
 layer.shadow.material.opacity=p.alive?.42/(1+height*.55):0;
 layer.shadow.scale.setScalar(1+Math.min(1.8,height*.45));
 if(!p.alive||p.posture==='fallen'){layer.points.length=0;layer.trail.geometry.setDrawRange(0,0);return;}
 if(serverTime<layer.lastSample){layer.points.length=0;layer.lastSample=-Infinity;}if(serverTime-layer.lastSample>.035){
  const prev=layer.points.at(-1);const dist=prev?Math.hypot(pos.x-prev.x,pos.z-prev.z):0;
  if(dist>2.8)layer.points.length=0; // Never draw a trail across a network teleport.
  if(!prev||dist>.045){layer.points.push({x:pos.x,z:pos.z,t:serverTime});if(layer.points.length>graphics.trail)layer.points.shift();}
  layer.lastSample=serverTime;
 }
 while(layer.points.length&&serverTime-layer.points[0].t>.28)layer.points.shift();const pts=layer.points,n=Math.min(pts.length,graphics.trail);if(n<2){layer.trail.geometry.setDrawRange(0,0);return;}
 const arr=layer.trail.geometry.attributes.position.array;
 for(let i=0;i<n;i++){
  const pt=pts[pts.length-n+i],prev=pts[Math.max(0,pts.length-n+i-1)],next=pts[Math.min(pts.length-1,pts.length-n+i+1)];
  const dx=next.x-prev.x,dz=next.z-prev.z,len=Math.max(.001,Math.hypot(dx,dz)),width=(.012+.059*(i/Math.max(1,n-1)))*(stageName==='colosseum'?.65:p.charging?1.65:1);
  const px=-dz/len*width,pz=dx/len*width,idx=i*6;
  arr[idx]=pt.x+px;arr[idx+1]=.095;arr[idx+2]=pt.z+pz;
  arr[idx+3]=pt.x-px;arr[idx+4]=.095;arr[idx+5]=pt.z-pz;
 }
 layer.trail.geometry.attributes.position.needsUpdate=true;layer.trail.geometry.setDrawRange(0,(n-1)*6);
 layer.trail.visible=!!p.alive;layer.trail.material.opacity=stageName==='colosseum'?.26:.76;
}
function releaseMotionLayer(layer){
 scene.remove(layer.trail,layer.shadow);layer.trail.geometry.dispose();layer.trail.material.dispose();layer.shadow.material.dispose();
}
let impactFocus=null;
// Visible through translucent guards so the player never loses their own top in a crowded arena.
const myMarker=new THREE.Group();scene.add(myMarker);
const myHalo=new THREE.Mesh(new THREE.RingGeometry(.53,.59,48),new THREE.MeshBasicMaterial({color:'#7bf8ff',side:THREE.DoubleSide,transparent:true,opacity:.72,depthTest:false,depthWrite:false}));
myHalo.rotation.x=-Math.PI/2;myHalo.renderOrder=180;myMarker.add(myHalo);
const myArrow=new THREE.Mesh(new THREE.ConeGeometry(.16,.27,5),new THREE.MeshBasicMaterial({color:'#ffffff',depthTest:false,depthWrite:false}));
myArrow.position.y=.95;myArrow.rotation.z=Math.PI;myArrow.renderOrder=181;myMarker.add(myArrow);
myMarker.visible=false;
// Name and locator may remain visible even when the top is depth-occluded.
// A local-player-only contour remains legible through the stadium geometry;
// it never participates in the authoritative rigid-body simulation.
const myTopSilhouette=new THREE.Group();scene.add(myTopSilhouette);
function silhouetteMesh(geometry,color,opacity,y){
 const m=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({color,transparent:true,opacity,side:THREE.DoubleSide,
   depthTest:false,depthWrite:false,fog:false,toneMapped:false}));
 m.position.y=y;m.renderOrder=210;myTopSilhouette.add(m);return m;
}
silhouetteMesh(new THREE.CylinderGeometry(.39,.37,.13,36),'#52eaff',.24,.045);
silhouetteMesh(new THREE.CylinderGeometry(.15,.16,.16,24),'#ffffff',.36,.15);
const silhouetteRim=silhouetteMesh(new THREE.TorusGeometry(.395,.027,8,48),'#7dfaff',.66,.12);
silhouetteRim.rotation.x=Math.PI/2;
myTopSilhouette.visible=false;
const targetIndicator=new THREE.Group();scene.add(targetIndicator);
const circle=mesh(new THREE.TorusGeometry(.66,.018,6,42),new THREE.MeshBasicMaterial({color:'#ffdf86',transparent:true,opacity:.9,depthTest:false}),targetIndicator);circle.rotation.x=Math.PI/2;
const marker=mesh(new THREE.ConeGeometry(.12,.25,4),new THREE.MeshBasicMaterial({color:'#ffe8a7',depthTest:false}),targetIndicator);marker.position.y=.65;marker.rotation.z=Math.PI;
let lastLobbyDraw=0;
// Local QA only: compare the same real battle pose/camera with one variable changed.
// Server clock and inputs continue; no physics injection, no recording, no production override.
let probeRequest=null,probeRunning=false,lastRaf=null,rotorABRequest=null,guardABRequest=null;
if(perf?.config.guardAB&&typeof gl.fenceSync==='function')window.SPINBREAK_GUARD_AB={sample(){if(probeRunning||guardABRequest||rotorABRequest||probeRequest||cadencePaused)return Promise.reject(Error('Probe busy'));return new Promise((resolve,reject)=>{guardABRequest={resolve,reject};});}};
if(perf?.config.rotorBatchAB&&typeof gl.fenceSync==='function')window.SPINBREAK_ROTOR_BATCH_AB={sample(){if(probeRunning||rotorABRequest||probeRequest)return Promise.reject(Error('Probe busy'));return new Promise((resolve,reject)=>{rotorABRequest={resolve,reject};});}};
if(perf?.config.isolate&&typeof gl.fenceSync==='function')window.SPINBREAK_RENDER_PROBE={sample(){if(probeRequest||probeRunning)return Promise.reject(Error('Probe busy'));return new Promise((resolve,reject)=>{probeRequest={resolve,reject};});}};
async function compareRenderPose(state,w,h){
 const request=probeRequest;probeRequest=null;probeRunning=true;
 const oldRatio=renderer.getPixelRatio(),oldShadow=renderer.shadowMap.enabled;
 const fxObjects=[...forgeFx.pool.map(p=>p.o),...forgeFx.flashes.map(p=>p.o),...forgeFx.auras,...forgeFx.shields,...effects.map(p=>p.m)];
 const visibleFX=fxObjects.filter(o=>o.visible&&o.material?.transparent);
 const snapshot={round:state.room?.round,time:state.latest?.time,seq:state.latest?.seq,alive:state.latest?.fighters?.filter(f=>f.alive).map(f=>f.id),visibleFX:visibleFX.length,fx:forgeFx.diagnostics,camera:cam.position.toArray(),quality:graphics.level,ratio:oldRatio,gpu:gpuInfo,viewport:[w,h],models:models.size};
 const results=[];
 const waitGPU=()=>new Promise((resolve,reject)=>{const t=performance.now(),sync=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);if(!sync){reject(Error('fence unavailable'));return;}gl.flush();let polls=0;function check(){const status=gl.clientWaitSync(sync,0,0);polls++;if(status===gl.TIMEOUT_EXPIRED&&performance.now()-t<15000){setTimeout(check,4);return;}gl.deleteSync(sync);if(status===gl.WAIT_FAILED||status===gl.TIMEOUT_EXPIRED)reject(Error('GPU completion timeout'));else resolve({ms:performance.now()-t,polls});}check();});
 async function draw(mode,measureIt){const ratio=mode==='resolution'?Math.max(.35,oldRatio*.70):oldRatio;const post=mode==='postprocess';const transparent=mode!=='transparent-off';for(const o of visibleFX)o.visible=transparent;const setup=performance.now();if(renderer.getPixelRatio()!==ratio){renderer.setPixelRatio(ratio);renderer.setSize(w,h,false);}if(post){composer.setPixelRatio(ratio);composer.setSize(w,h);}const setupMs=performance.now()-setup;renderer.info.reset();const t=performance.now();if(post)composer.render(0);else renderer.render(scene,cam);const submitMs=performance.now()-t;const info={calls:renderer.info.render.calls,triangles:renderer.info.render.triangles};const gpu=await waitGPU();if(measureIt)results.push({mode,ratio,post,transparent,setupMs,submitMs,completionWaitMs:gpu.ms,endToEndMs:performance.now()-t,polls:gpu.polls,...info});}
 try{if(document.hidden||state.room?.status!=='playing'||!snapshot.alive?.length)throw Error('No foreground live match pose');await waitGPU();renderer.shadowMap.enabled=false;
 // Warm each variant separately to avoid counting first shader compile; repeat direct baseline at end to expose drift.
 for(const mode of ['baseline','postprocess','transparent-off','resolution','baseline-repeat']){await draw(mode,false);await draw(mode,true);}
 request.resolve({snapshot,results,method:'paired same live pose; one measured draw after warmup and queue drain; fence wait includes timer polling; regular presentation briefly paused locally'});
 }catch(e){request.reject(e);}finally{for(const o of visibleFX)o.visible=true;renderer.shadowMap.enabled=oldShadow;renderer.setPixelRatio(oldRatio);renderer.setSize(w,h,false);if(graphics.level==='high'){composer.setPixelRatio(oldRatio);composer.setSize(w,h);}baseline=null;probeRunning=false;lastRaf=null;oldFrame=performance.now();windowStart=performance.now();windowFrames=0;}
}
// Local-only A/B: same camera, pose, FX, material, resolution and exact geometry.
async function compareRotorBatchPose(state,w,h){
 const req=rotorABRequest;rotorABRequest=null;probeRunning=true;
 const batches=[...models.values()].map(o=>o.group.userData.battleBatch);
 const snapshot={room:state.room?.code,round:state.room?.round,arena:state.room?.arena,seq:state.latest?.seq,time:state.latest?.time,alive:state.latest?.fighters?.filter(f=>f.alive).map(f=>f.id),camera:cam.matrixWorld.toArray(),projection:cam.projectionMatrix.toArray(),quality:graphics.level,ratio:renderer.getPixelRatio(),viewport:[w,h],gpu:gpuInfo,batches:batches.map(b=>({before:b?.before,after:b?.after,merged:b?.merged})),effects:forgeFx.diagnostics};
 const set=baseline=>batches.forEach(b=>b.setBaseline(baseline));
 const waitGPU=()=>new Promise((resolve,reject)=>{const t=performance.now(),sync=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);if(!sync){reject(Error('GPU fence unavailable'));return;}gl.flush();function poll(){const x=gl.clientWaitSync(sync,0,0);if(x===gl.TIMEOUT_EXPIRED&&performance.now()-t<12000){setTimeout(poll,4);return;}gl.deleteSync(sync);if(x===gl.WAIT_FAILED||x===gl.TIMEOUT_EXPIRED)reject(Error('GPU fence timeout'));else resolve(performance.now()-t);}poll();});
 const results=[],images={};
 const draw=async(mode,measured,capture=false)=>{
  set(mode==='baseline');renderer.info.reset();const t=performance.now();
  if(graphics.level==='high')composer.render(0);else renderer.render(scene,cam);
  const submitMs=performance.now()-t,info={...renderer.info.render};
  // Snapshot outside timing pass, before WebGL discards its default drawing buffer.
  if(capture)images[mode]=surface.toDataURL('image/png');
  const waitMs=await waitGPU();if(measured)results.push({mode,submitMs,completionWaitMs:waitMs,endToEndMs:performance.now()-t,calls:info.calls,triangles:info.triangles});
 };
 try{
  if(document.hidden||!document.hasFocus()||state.room?.status!=='playing'||snapshot.alive?.length!==4||batches.length!==4||batches.some(b=>!b?.setBaseline))throw Error('Need four live foreground models and reversible batches');
  await waitGPU();await draw('baseline',false);await draw('optimized',false);
  for(const mode of ['baseline','optimized','optimized','baseline'])await draw(mode,true);
  await draw('baseline',false,true);await draw('optimized',false,true);
  req.resolve({snapshot,results,images,method:'ABBA same frozen authoritative four-live pose; warmed modes; GPU fence completion includes polling; no physics changes'});
 }catch(e){req.reject(e);}finally{for(const b of batches)b?.setBaseline?.(false);probeRunning=false;lastRaf=null;oldFrame=performance.now();windowStart=performance.now();windowFrames=0;}
}

// Only the transparent double-sided guard material's draw-pass policy changes.
// All instances, geometry, visible faces, colors, alpha, rail trim and effects remain.
async function compareGuardPasses(state,w,h){
 const req=guardABRequest;guardABRequest=null;probeRunning=true;
 const guards=[];battleground.traverseVisible(o=>{if(o.userData.qaTransparentGuard)guards.push(o);});
 const original=guards.map(o=>o.material.forceSinglePass);
 const snapshot={room:state.room?.code,round:state.room?.round,arena:state.room?.arena,seq:state.latest?.seq,time:state.latest?.time,alive:state.latest?.fighters?.filter(f=>f.alive).map(f=>f.id),camera:cam.matrixWorld.toArray(),projection:cam.projectionMatrix.toArray(),quality:graphics.level,ratio:renderer.getPixelRatio(),viewport:[w,h],canvas:[surface.width,surface.height],gpu:gpuInfo,shadows:renderer.shadowMap.enabled,postprocess:graphics.level==='high',guards:guards.map(o=>({count:o.count,visible:o.visible,side:o.material.side,opacity:o.material.opacity,forceSinglePass:o.material.forceSinglePass})),effects:forgeFx.diagnostics};
 const results=[],images={};
 const waitGPU=()=>new Promise((resolve,reject)=>{const t=performance.now(),sync=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);if(!sync){reject(Error('GPU fence unavailable'));return;}gl.flush();function poll(){const v=gl.clientWaitSync(sync,0,0);if(v===gl.TIMEOUT_EXPIRED&&performance.now()-t<12000){setTimeout(poll,4);return;}gl.deleteSync(sync);if(v===gl.WAIT_FAILED||v===gl.TIMEOUT_EXPIRED)reject(Error('GPU fence timeout'));else resolve(performance.now()-t);}poll();});
 async function draw(mode,cycle,measureIt,capture=false){
  guards.forEach(o=>{o.material.forceSinglePass=mode==='single-pass';});
  renderer.info.reset();const start=performance.now();renderer.render(scene,cam);
  const submitMs=performance.now()-start,info={...renderer.info.render};
  if(capture)images[mode]=surface.toDataURL('image/png');
  const completionWaitMs=await waitGPU();if(measureIt)results.push({mode,cycle,submitMs,completionWaitMs,endToEndMs:performance.now()-start,calls:info.calls,triangles:info.triangles});
 }
 try{
  if(document.hidden||!document.hasFocus()||snapshot.alive?.length!==4||snapshot.quality!=='low'||snapshot.shadows||snapshot.postprocess||guards.length!==2||guards.some(o=>!o.visible||o.material.side!==THREE.DoubleSide||!o.material.transparent))throw Error('Need four foreground live rotors and both unchanged transparent double-sided guard groups');
  await waitGPU();for(const mode of ['baseline','single-pass'])await draw(mode,0,false);
  for(let cycle=1;cycle<=3;cycle++)for(const mode of ['baseline','single-pass','single-pass','baseline']){if(document.hidden||!document.hasFocus())throw Error('Foreground lost during ABBA');await draw(mode,cycle,true);}
  for(const mode of ['baseline','single-pass'])await draw(mode,0,false,true);
  req.resolve({snapshot,results,images,method:'three ABBA cycles, one frozen four-live authoritative pose, original double-sided two-pass vs same material forceSinglePass, GPU fence completion and separate PNG captures'});
 }catch(e){req.reject(e);}finally{guards.forEach((o,i)=>{o.material.forceSinglePass=original[i];});probeRunning=false;lastRaf=null;oldFrame=performance.now();windowStart=performance.now();windowFrames=0;}
}
// User-initiated, bounded by the diagnostics UI. In an active match, no scene pause
// is permitted. Both arena and garage are bypassed before any draw/update work.
window.SPINBREAK_CADENCE_CONTROL={
 setPaused(on){
  const status=metadata().room?.status;
  if(on&&(!window.SPIN3D_READY||document.hidden||!document.hasFocus()||status==='playing'||probeRunning||guardABRequest||rotorABRequest||probeRequest))return false;
  cadencePaused=!!on;
  if(!on){lastRaf=null;oldFrame=performance.now();windowStart=oldFrame;windowFrames=0;}
  return true;
 },
 get paused(){return cadencePaused;},
 get config(){return {arena:stageName,room:metadata().room?.code||null,status:metadata().room?.status||'idle',quality:qualityChoice,tier:graphics.level,ratio:graphics.ratio,canvas:[surface.width,surface.height],camera:cam.matrixWorld.toArray(),viewport:[innerWidth,innerHeight]};}
};
function loop(t){requestAnimationFrame(loop);if(probeRunning)return;perf?.raf?.(t);if(lastRaf!==null)perf?.mark('rafInterval',t-lastRaf);lastRaf=t;if(!window.SPIN3D_READY||document.hidden||window.SPINBREAK_PREVIEW_2D){lastBattleFrame=null;windowStart=performance.now();windowFrames=0;return;}
 if(cadencePaused){if(metadata().room?.status==='playing'){window.SPINBREAK_CADENCE_CONTROL.setPaused(false);}else return;}
 const frameBegin=performance.now();pollFences();
 // The lobby must never monopolize a software GPU before the other clients join.
 const idleRoom=(legacy?source():metadata()).room?.status!=='playing';if(idleRoom&&t-lastLobbyDraw<66)return;if(idleRoom)lastLobbyDraw=t;
 const elapsed=Math.max(.001,(t-oldFrame)/1000),dt=Math.min(.05,elapsed);oldFrame=t;time+=dt;
 const stateStart=performance.now();const state=source(),s=state.latest;measure('timelineSampleAndEvents',stateStart);const name=state.room?.arena||'colosseum';const duelBank=name==='vortex'&&!state.room?.practice&&state.room?.players?.length===1&&state.room?.bots===1,bankZ=name==='vortex'?(s?.geometry?.pillars?.find(p=>p.x===112&&p.y<0)?.y??(duelBank?-86:-94))/40:-2.35;const southwestX=name==='vortex'?(s?.geometry?.pillars?.find(p=>p.x<0&&p.y===94)?.x??(duelBank?-144:-112))/40:-2.8;const quietDuel=name==='colosseum'&&!state.room?.practice&&state.room?.players?.length===1&&state.room?.bots===1;if(name!==stageName||bankZ!==stageBankZ||southwestX!==stageSouthwestX||quietDuel!==stageQuietDuel)createStage(name,bankZ,southwestX,quietDuel);if(pillarTrim){const quiet=['playing','results'].includes(state.room?.status);if(quiet!==pillarQuiet){pillarQuiet=quiet;pillarTrim.color.set(quiet?'#77766a':palette.colosseum[1]);pillarTrim.emissiveIntensity=quiet?0:.65;pillarTrim.roughness=quiet?.53:.29;}}
 if(crossingFloor)crossingFloor.visible=window.SPINBREAK_COLOSSEUM_LAYOUT.crossingVisible(state.room);
 duelEdgeLight.visible=stageQuietDuel;
 const rect=wrapper.getBoundingClientRect(),w=Math.max(2,Math.floor(rect.width)),h=Math.max(2,Math.floor(rect.height)),layoutChanged=w!==baseline?.w||h!==baseline?.h;if(layoutChanged){renderer.setSize(w,h,false);if(legacy||graphics.level==='high')composer.setSize(w,h);cam.aspect=w/h;cam.updateProjectionMatrix();baseline={w,h};}
 const sceneStart=performance.now();updateAnomaly3D(s,dt);
 const active=new Set(),spinDrawn=[];const fighters=(s?.fighters||[]).filter(p=>!p.launchPending);updateLobbyDisplay(state);
 for(const [index,p] of fighters.entries()){active.add(p.id);let obj=models.get(p.id);
   // Never silently lose a competitor merely because a top definition arrives late.
   const top=state.tops?.find(t=>t.id===p.top)||state.tops?.[0]||{id:p.top,color:'#72d9ed',accent:'#ffffff',blade:{lobes:5,shape:'wave'}};
   if(!obj){let group;
     try{group=buildTop(top,p.build||{},true);}
     catch(error){
       console.error('[SpinBreak 3D] top model failed; restoring a visible fallback',p.id,error);
       group=new THREE.Group();mesh(new THREE.CylinderGeometry(.40,.40,.19,40),new THREE.MeshStandardMaterial({color:top.color||'#72d9ed',metalness:.8,roughness:.28}),group);
       mesh(new THREE.CylinderGeometry(.14,.14,.065,24),new THREE.MeshStandardMaterial({color:'#f4f8ff',metalness:.72,roughness:.24}),group).position.y=.15;
     }
     group.userData.fighterId=p.id;scene.add(group);
     obj={group,targetP:new THREE.Vector3(),targetQ:new THREE.Quaternion(),motion:makeMotionLayer(top.color||'#6fefff'),
       badge:createFighterBadge(p,index,p.id===state.ownId?'#6af6ff':top.accent||top.color,p.id===state.ownId),lastX:0,lastZ:0};models.set(p.id,obj);}
   obj.group.visible=!!p.alive||p.posture==='stopped'||(stageName==='colosseum'&&p.reason==='停止轉動'); // A stopped rotor remains visibly at its last authoritative pose.
   obj.targetP.set((p.x||0)/40,visibleTopHeight(p),(p.y||0)/40);
   if(p.posture==='fallen'||p.posture==='stopped'||p.bodyGrounded)obj.targetP.y=Math.max(.06,(p.h||0)/40);
   if(Array.isArray(p.q)){
      const q=new THREE.Quaternion(...p.q).normalize();
      const axis=Array.isArray(p.axis)?new THREE.Vector3(...p.axis).normalize():new THREE.Vector3(0,1,0).applyQuaternion(q).normalize();
      if(Number.isFinite(p.spinPhase)){
        const tilt=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),axis);
        const spin=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),p.spinPhase);
        obj.targetQ.copy(tilt).multiply(spin);
      }else obj.targetQ.copy(q);
   }
   const tell=window.SPINBREAK_COMBAT_READABILITY.windupPose(p,s?.time);
   if(tell){const axis=new THREE.Vector3(tell.dz,0,-tell.dx).normalize(),tilt=new THREE.Quaternion().setFromAxisAngle(axis,tell.angle),spin=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),p.spinPhase||0);obj.targetQ.copy(tilt).multiply(spin);obj.targetP.y=Math.max(.065,obj.targetP.y-tell.lower);}
   if(!obj.group.userData.init){obj.group.position.copy(obj.targetP);obj.group.quaternion.copy(obj.targetQ);obj.group.userData.init=true;}
   else{obj.group.position.copy(obj.targetP);obj.group.quaternion.copy(obj.targetQ);}
   const witness=window.SPINBREAK_SYNC.spinWitness(p,s?.time,obj.spinWitness);obj.spinWitness=witness;obj.group.userData.setExposure?.(p.alive?(p.rpm||0):0,dt,time,witness);if(stageName==='colosseum'&&obj.group.visible)spinDrawn.push({id:p.id,top:p.top,posture:p.posture,alive:p.alive,...witness,windupVisible:tell});
   if(obj.badge){obj.badge.visible=!!p.alive&&state.combatText===true&&(p.id===state.ownId||p.id===state.targetId);obj.badge.position.set(obj.group.position.x,obj.group.position.y+1.15,obj.group.position.z);}
   updateMotionLayer(obj,p,Number.isFinite(s?.time)?s.time:time);
   const tail=obj.group.userData.tail;if(!tail){const line=mesh(new THREE.TorusGeometry(.53,.020,6,30),mat(top?.color||'#5be2ef',.1,.7,top?.color||'#5be2ef',.8),obj.group);line.position.y=-.02;line.rotation.x=Math.PI/2;obj.group.userData.tail=line;line.visible=stageName!=='colosseum'&&(!!p.charging||!!p.boost||!!p.countering);}else tail.visible=stageName!=='colosseum'&&(!!p.charging||!!p.boost||!!p.countering);
 }
 for(const [id,obj] of models)if(!active.has(id)){releaseFighter(obj);models.delete(id);}
 const myActor=fighters.find(p=>p.id===state.ownId),myModel=models.get(state.ownId);
 myMarker.visible=!!(myActor?.alive&&myModel?.group.visible);
 if(myMarker.visible){myMarker.position.set(myModel.group.position.x,.16,myModel.group.position.z);myMarker.rotation.y=stageName==='colosseum'?0:time*.4;}
// The owner-only rotor silhouette follows the same coordinate as the physical top.
myHalo.visible=stageName!=='colosseum';myArrow.visible=stageName!=='colosseum';myTopSilhouette.visible=myMarker.visible&&stageName!=='colosseum';myTopSilhouette.children.forEach(o=>{if(o.material)o.material.opacity=o===silhouetteRim?(stageName==='colosseum'?.18:.36):stageName==='colosseum'?.025:.07});
if(myTopSilhouette.visible){myTopSilhouette.position.copy(myModel.group.position);myTopSilhouette.rotation.set(0,Number.isFinite(myActor?.spinPhase)?myActor.spinPhase:time*16,0);}
 forgeFx.update(dt,fighters.map(p=>({x:p.x/40,z:p.y/40,alive:p.alive,charge:stageName==='colosseum'?0:p.charging?1:0,boost:stageName==='colosseum'?0:p.boost?1:0,guard:p.countering?(stageName==='colosseum'?.12:1):0,color:state.tops?.find(t=>t.id===p.top)?.accent||0xe5a456})));
 window.SPINBREAK_SPIN_DIAGNOSTICS={renderer:'3d',time:s?.time,round:state.room?.round,actors:spinDrawn};
 window.SPINBREAK_RENDER_DIAGNOSTICS={visualPipeline:'FORGE_SHARED_V11',theme:stageName,postprocessing:graphics.level==='high',effects:forgeFx.diagnostics,accretion:anomalyOverlay.children.some(o=>o.userData.accretion),serverFighters:fighters.length,models:models.size,
  activeModels:[...models.entries()].filter(([id,o])=>o.group.visible&&active.has(id)).map(([id])=>id),
  missingModels:fighters.filter(p=>p.alive&&!models.has(p.id)).map(p=>p.id),
  eliminated:fighters.filter(p=>!p.alive).map(p=>({id:p.id,reason:p.reason})),
  own:{id:state.ownId||null,present:!!myActor,alive:!!myActor?.alive,
       model:!!myModel,visible:!!myModel?.group.visible,
       reason:myActor?.reason||'',x:myActor?.x,z:myActor?.y,
       rawHeight:myActor?.h,displayHeight:myActor?visibleTopHeight(myActor):null,
       silhouette:myTopSilhouette.visible,
       meshCount:(()=>{let n=0;myModel?.group.traverse(o=>{if(o.isMesh&&o.geometry?.attributes?.position?.count>0)n++;});return n;})()}};
 const activeTarget=models.get(state.targetId);targetIndicator.visible=stageName!=='colosseum'&&!!(activeTarget&&s?.fighters?.find(x=>x.id===state.targetId)?.alive);
 if(activeTarget){targetIndicator.position.set(activeTarget.group.position.x,.4,activeTarget.group.position.z);marker.rotation.y+=dt*4;}
 const center=new THREE.Vector3(0,.5,0); // visualization only; authoritative positions stay unchanged
 let push=0;if(impactFocus){impactFocus.life-=dt;if(impactFocus.life<=0)impactFocus=null;
  else{push=Math.pow(impactFocus.life/impactFocus.max,1.2);center.x=impactFocus.x*.20*push;center.z=impactFocus.z*.20*push;}}
 const pitch=camPitch,combatants=fighters.filter(x=>x.alive).length;
 const framing=combatants===2?Math.min(zoom,13.8):zoom;
 // Keep *every living fighter*, including the local player, inside the camera.
 // High-speed rail returns at the rim otherwise disappear from the narrow phone view.
 const baseDist=(mobile?framing*1.05:framing)-push*(mobile?.15:.35);
 const competitive=stageName==='colosseum'&&document.getElementById('cameraMode')?.value==='arena';
 const floorDist=competitive?arenaDistance(cameraYaw,pitch,cam.fov,cam.aspect,stageQuietDuel?Math.min(baseDist,10.8):baseDist):baseDist;
 const dist=fitDistance(fighters,{yaw:cameraYaw,pitch,fov:cam.fov,aspect:cam.aspect,baseDistance:floorDist,maxDistance:36});
 const desired=new THREE.Vector3(Math.sin(cameraYaw)*Math.cos(pitch)*dist,Math.sin(pitch)*dist,Math.cos(cameraYaw)*Math.cos(pitch)*dist).add(center);
 if(shake>.001){desired.x+=(Math.random()-.5)*shake;desired.y+=(Math.random()-.5)*shake;shake*=Math.pow(.03,dt);}else shake=0;
 // Fast zoom-out for a fighter approaching the edge; a slower zoom-in avoids jitter.
 const requiredRadius=desired.distanceTo(center),currentRadius=cam.position.distanceTo(center);
 const roundKey=state.room?.status==='playing'?state.room.code+':'+state.room.round+':'+(fighters.length?'live':'entry'):null;
 const firstBattleFrame=!!roundKey&&roundKey!==battleCameraKey;battleCameraKey=roundKey;
 if(firstBattleFrame||roundKey&&layoutChanged||competitive&&requiredRadius>currentRadius)cam.position.copy(desired);else cam.position.lerp(desired,Math.min(1,dt*(requiredRadius>currentRadius?13:3.5)));cam.lookAt(center);
 if(myActor?.alive&&myModel){
   const projection=projectPoint({x:myActor.x/40,y:visibleTopHeight(myActor),z:myActor.y/40},
       {yaw:cameraYaw,pitch,dist:cam.position.distanceTo(center),fov:cam.fov,aspect:cam.aspect,center});
   window.SPINBREAK_RENDER_DIAGNOSTICS.own.withinFrame=projection.visible;
 }
 cam.updateMatrixWorld(true);
 if(competitive){const bounds=colosseumFramePoints.map(p=>new THREE.Vector3(p.x,p.y,p.z).project(cam));window.SPINBREAK_RENDER_DIAGNOSTICS.arenaFrame={allInside:bounds.every(p=>p.z>=-1&&p.z<=1&&Math.abs(p.x)<=.985&&Math.abs(p.y)<=.985),maxX:Math.max(...bounds.map(p=>Math.abs(p.x))),maxY:Math.max(...bounds.map(p=>Math.abs(p.y))),firstBattleFrame};}
 window.SPINBREAK_RENDER_DIAGNOSTICS.crossingFloor={visible:!!crossingFloor?.visible,marks:crossingFloor?.children.length||0,projected:crossingFloor?.visible?window.SPINBREAK_COLOSSEUM_LAYOUT.crossingLines.map(l=>({id:l.id,ends:[l.a,l.b].map(([x,z])=>{const v=new THREE.Vector3(x,.11,z).project(cam);return {x:(v.x+1)*w/2,y:(1-v.y)*h/2};})})):[]};
 window.SPINBREAK_RENDER_DIAGNOSTICS.framedIds=fighters.filter(p=>p.alive&&models.get(p.id)?.group.visible).filter(p=>{const v=models.get(p.id).group.position.clone().project(cam);return v.z>=-1&&v.z<=1&&Math.abs(v.x)<=.94&&Math.abs(v.y)<=.94;}).map(p=>p.id);
 battleground.rotation.y=0;
 for(let i=effects.length-1;i>=0;i--){const p=effects[i];p.life-=dt;
  if(p.life<=0){scene.remove(p.m);if(p.type==='sparks')p.m.geometry.dispose();p.m.material.dispose();effects.splice(i,1);continue;}
  const progress=1-p.life/p.max,fade=Math.pow(p.life/p.max,1.35);
  if(p.type==='sparks'){
    for(let j=0;j<p.positions.length;j+=3){p.velocities[j+1]-=10*dt;
      p.positions[j]+=p.velocities[j]*dt;p.positions[j+1]+=p.velocities[j+1]*dt;p.positions[j+2]+=p.velocities[j+2]*dt;}
    p.m.geometry.attributes.position.needsUpdate=true;
  }else if(p.type==='pulse')p.m.scale.set(p.base+p.expand*progress,p.base+p.expand*progress,1);
  else if(p.type==='flash')p.m.scale.setScalar(p.base*(1+progress*.6));
  p.m.material.opacity=fade;
 }
 if(freeze>0)freeze-=dt;
 measure('sceneUpdate',sceneStart);
 const garageRect=garageCanvas?.getBoundingClientRect();
 const garageVisible=garageRect&&garageRect.bottom>0&&garageRect.top<innerHeight&&garageRect.width>0&&garageRect.height>0;
 if(t-lastGarageFrame>95&&state.room?.status!=='playing'&&garageVisible&&!perf?.config.stopGarage){
  const key=[state.selected,state.build?.ratchet,state.build?.bit,state.build?.core,state.build?.paint,garageYaw,garagePitch,garageRect.width,garageRect.height].join('|');
  if(legacy||key!==lastProfile||Math.abs(garageAim-garageExplode)>.002||!garageRenderer){const g=performance.now();lastGarageFrame=t;lastProfile=key;updateGarage(state);measure('garageRender',g);}
 }
 // Count successful arena draw submissions only; the garage is never included.
 if(guardABRequest&&state.room?.status==='playing'&&fighters.length===4&&fighters.every(f=>f.alive)&&models.size===4){void compareGuardPasses(state,w,h);return;}
 if(rotorABRequest&&state.room?.status==='playing'&&fighters.length===4&&fighters.every(f=>f.alive)&&models.size===4){void compareRotorBatchPose(state,w,h);return;}
 if(probeRequest&&state.room?.status==='playing'&&fighters.length===4&&models.size===4){void compareRenderPose(state,w,h);return;}
 renderer.info.reset();const drawStart=performance.now();if(graphics.level==='high')composer.render(dt);else renderer.render(scene,cam);
 const drawEnd=performance.now(),info=renderer.info.render;window.SPINBREAK_CUES?.draw(state,p=>{const v=new THREE.Vector3(p.x/40,.12,p.y/40).project(cam);return v.z>=-1&&v.z<=1?{x:(v.x+1)*w/2,y:(1-v.y)*h/2}:null;},w,h);if(fenceQA&&fences.length<8){const fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);if(fence)fences.push({fence,time:drawEnd});}
 perf?.frame(drawEnd-drawStart,{room:state.room?.status||'lobby',quality:qualityChoice,tier:graphics.level,ratio:graphics.ratio,canvas:[surface.width,surface.height],css:[w,h],drawCalls:info.calls,triangles:info.triangles,stageBatch,rotorBatches:[...models.values()].map(o=>o.group.userData.batch||null),battleBatches:[...models.values()].map(o=>o.group.userData.battleBatch||null),activeModels:[...models.values()].filter(o=>o.group.visible).length,shadows:renderer.shadowMap.enabled,postprocess:graphics.level==='high',guardSinglePass:GUARD_SINGLE_PASS,gpu:gpuInfo,pendingGpuFences:fences.length,gpuFenceMeasurement:fenceQA});
 measure('arenaFrameCPU',frameBegin);
 windowFrames++;
 if(drawEnd-windowStart>=2000){
   const fps=windowFrames*1000/(drawEnd-windowStart);graphics.averageFps=Math.round(fps);
   if(fpsLabel){fpsLabel.textContent=fps.toFixed(fps<10?1:0)+' FPS';perf?.hud?.(fpsLabel.textContent);fpsLabel.title='戰場成功送出渲染次數／前景秒數；非螢幕刷新率。'+(state.room?.status==='playing'?' 對戰車庫停渲染。':' 大廳可能限幀。');}
   if(qualityChoice==='auto'){
     if(legacy){const floor=mobile?.73:.90;let next=graphics.ratio;if(fps<(mobile?39:46))next=Math.max(floor,graphics.ratio-.12);else if(fps>57)next=Math.min(graphics.initialRatio,graphics.ratio+.06);if(Math.abs(next-graphics.ratio)>.03){graphics.ratio=next;renderer.setPixelRatio(next);renderer.setSize(w,h,false);composer.setPixelRatio(next);composer.setSize(w,h);}}
     else if(!idleRoom){
       slowWindows=fps<28?slowWindows+1:0;fastWindows=fps>54?fastWindows+1:0;
       if(slowWindows>=1&&graphics.level!=='low'){autoTier=graphics.level==='high'?'medium':'low';applyGraphicsProfile();baseline=null;slowWindows=fastWindows=0;}
       else if(slowWindows>=2&&graphics.level==='low'&&graphics.ratio>(mobile?.65:.48)){graphics.ratio=Math.max(mobile?.65:.48,graphics.ratio-.08);renderer.setPixelRatio(graphics.ratio);renderer.setSize(w,h,false);slowWindows=0;}
       else if(fastWindows>=5){if(graphics.level==='low'&&graphics.ratio<graphics.initialRatio-.01){graphics.ratio=Math.min(graphics.initialRatio,graphics.ratio+.08);renderer.setPixelRatio(graphics.ratio);renderer.setSize(w,h,false);}else if(graphics.level!=='high'){autoTier=graphics.level==='low'?'medium':'high';applyGraphicsProfile();baseline=null;}fastWindows=0;}
     }
   }
   windowFrames=0;windowStart=drawEnd;
 }

}
// Preserve the existing 2D renderer as a fallback only if WebGL setup fails.
stage.style.visibility=window.SPINBREAK_PREVIEW_2D?'visible':'hidden';surface.style.visibility=window.SPINBREAK_PREVIEW_2D?'hidden':'visible';window.SPIN3D_READY=true;
boot?.update({renderer:'ready'});
// Context loss is reported separately; do not reload a live room.
document.addEventListener('visibilitychange',()=>{if(document.hidden&&cadencePaused)window.SPINBREAK_CADENCE_CONTROL.setPaused(false);lastRaf=null;windowStart=performance.now();windowFrames=0;oldFrame=performance.now();if(document.hidden&&fpsLabel){fpsLabel.textContent='暫停';fpsLabel.title='背景分頁停止戰場渲染';}});
surface.addEventListener('webglcontextlost',e=>{e.preventDefault();if(cadencePaused)window.SPINBREAK_CADENCE_CONTROL.setPaused(false);perf?.setDevice?.({kind:'unavailable'});window.SPIN3D_READY=false;stage.style.visibility='visible';surface.style.visibility='hidden';boot?.update({renderer:'failed',detail:'WebGL 畫面中斷，已切換 2D 備援；連線及房間保留。'});});
surface.addEventListener('webglcontextrestored',()=>{perf?.setDevice?.(gpuInfo);stage.style.visibility=window.SPINBREAK_PREVIEW_2D?'visible':'hidden';surface.style.visibility=window.SPINBREAK_PREVIEW_2D?'hidden':'visible';window.SPIN3D_READY=true;boot?.update({renderer:'ready',detail:''});});
requestAnimationFrame(loop);
console.info('[SpinBreak] Three.js WebGL3D renderer enabled, authoritative Rapier snapshots');
