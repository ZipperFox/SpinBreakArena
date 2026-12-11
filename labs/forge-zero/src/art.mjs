import * as T from 'three';import {makeMechanicalTop} from './mechanical-top.mjs';import {surfaceHeight} from './rotor-physics.mjs';
const TAU=Math.PI*2;
const rng=seed=>()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
export const mesh=(parent,geometry,material,x=0,y=0,z=0)=>{const m=new T.Mesh(geometry,material);m.position.set(x,y,z);parent.add(m);return m};
export function metalTexture(){const c=document.createElement('canvas');c.width=512;c.height=256;const ctx=c.getContext('2d'),r=rng(2913),img=ctx.createImageData(512,256);let rows=Array.from({length:256},()=>r());for(let y=0;y<256;y++)for(let x=0;x<512;x++){let n=(rows[y]-.5)*35+(r()-.5)*11;let i=(y*512+x)*4;img.data[i]=img.data[i+1]=img.data[i+2]=Math.max(0,Math.min(255,175+n));img.data[i+3]=255}ctx.putImageData(img,0,0);for(let i=0;i<90;i++){let x=r()*512,y=r()*256;ctx.strokeStyle=`rgba(25,25,25,${.03+r()*.15})`;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+10+r()*65,y+(r()-.5)*1.2);ctx.stroke()}const tex=new T.CanvasTexture(c);tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.colorSpace=T.SRGBColorSpace;return tex}
export function createMaterials(high){const map=metalTexture();const common={metalness:.91,roughness:.34,envMapIntensity:.93};const steel=new T.MeshPhysicalMaterial({color:0xc0cbd2,...common,map,anisotropy:high?.55:0,anisotropyRotation:.3});const dark=new T.MeshStandardMaterial({color:0x263039,metalness:.78,roughness:.42,map,envMapIntensity:1});const black=new T.MeshStandardMaterial({color:0x101519,metalness:.26,roughness:.72});const rubber=new T.MeshStandardMaterial({color:0x111214,metalness:0,roughness:.94});const brass=new T.MeshPhysicalMaterial({color:0xb78b51,metalness:.88,roughness:.32,map,anisotropy:high?.35:0});const ground=new T.MeshStandardMaterial({color:0x343a3e,metalness:.72,roughness:.46,map,envMapIntensity:.55});const light=new T.MeshBasicMaterial({color:0xffbd67,toneMapped:false});const dimLight=new T.MeshBasicMaterial({color:0x437481});return {map,steel,dark,black,rubber,brass,ground,light,dimLight}}
export function createEnvironment(renderer){const studio=new T.Scene();studio.background=new T.Color(0x212a35);const white=new T.MeshBasicMaterial({color:new T.Color(5,5,5),toneMapped:false,side:T.DoubleSide}),warm=new T.MeshBasicMaterial({color:new T.Color(3.8,2.5,1.4),toneMapped:false,side:T.DoubleSide}),cool=new T.MeshBasicMaterial({color:new T.Color(1.4,2.4,3.5),toneMapped:false,side:T.DoubleSide});for(const [x,y,z,w,h,mat] of [[-5,5,0,3,7,white],[4,3,-4,2,6,cool],[0,7,2,9,2,white],[0,3,6,5,2,warm]]){let p=mesh(studio,new T.PlaneGeometry(w,h),mat,x,y,z);p.lookAt(0,0,0)}const pmrem=new T.PMREMGenerator(renderer);const target=pmrem.fromScene(studio,.07,.1,60);studio.traverse(o=>{if(o.geometry)o.geometry.dispose()});white.dispose();warm.dispose();cool.dispose();pmrem.dispose();return target}
function arcShape(inner,outer,start,end,segments=18){const s=new T.Shape();for(let i=0;i<=segments;i++){let a=start+(end-start)*i/segments;const x=Math.cos(a)*outer,y=Math.sin(a)*outer;i?s.lineTo(x,y):s.moveTo(x,y)}for(let i=segments;i>=0;i--){let a=start+(end-start)*i/segments;s.lineTo(Math.cos(a)*inner,Math.sin(a)*inner)}s.closePath();return s}
function arcMesh(parent,inner,outer,start,end,y,depth,material,bevel=.025){const g=new T.ExtrudeGeometry(arcShape(inner,outer,start,end),{depth,steps:1,bevelEnabled:bevel>0,bevelThickness:bevel,bevelSize:bevel,bevelSegments:2,curveSegments:12});const m=mesh(parent,g,material,0,y,0);m.rotation.x=-Math.PI/2;return m}
function lathe(parent,points,mat,y=0,segs=64){return mesh(parent,new T.LatheGeometry(points.map(([x,y])=>new T.Vector2(x,y)),segs),mat,0,y,0)}
function torus(parent,r,thick,mat,y=0,segments=72){const m=mesh(parent,new T.TorusGeometry(r,thick,8,segments),mat,0,y,0);m.rotation.x=Math.PI/2;return m}
function radialBox(parent,r,a,y,w,h,d,mat){const m=mesh(parent,new T.BoxGeometry(w,h,d),mat,r*Math.cos(a),y,r*Math.sin(a));m.rotation.y=-a;return m}
function batchRadial(parent,count,geometry,mat,pose){const obj=new T.InstancedMesh(geometry,mat,count),o=new T.Object3D();for(let i=0;i<count;i++){const p=pose(i);o.position.set(...p.position);o.rotation.set(...(p.rotation||[0,0,0]));o.scale.set(...(p.scale||[1,1,1]));o.updateMatrix();obj.setMatrixAt(i,o.matrix)}obj.instanceMatrix.needsUpdate=true;obj.castShadow=true;obj.receiveShadow=true;parent.add(obj);return obj}
function labelTexture(text){const c=document.createElement('canvas');c.width=512;c.height=128;const x=c.getContext('2d');x.fillStyle='#d4d6d2';x.font='bold 84px sans-serif';x.textAlign='center';x.textBaseline='middle';x.fillText(text,256,64);const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;return t}
export function buildArena(m,options={}){const g=new T.Group();const base=lathe(g,[[0,-.75],[6.8,-.75],[6.98,-.55],[6.98,-.25],[6.63,-.14],[6.45,.07],[5.75,.07],[5.7,-.08],[0,-.08]],m.dark,0,112);base.receiveShadow=true;const floor=mesh(g,new T.CylinderGeometry(5.6,5.6,.17,112),m.ground,0,-.105,0);floor.receiveShadow=true;mesh(g,new T.CylinderGeometry(2.08,2.08,.014,72),m.dark,0,-.011,0).receiveShadow=true;
// Segmented, recessed plate joints; no wall in front of the camera. The demo is a visual experiment.
for(let i=0;i<12;i++){let a=i*TAU/12;let ring=arcMesh(g,2.15,5.52,a+.014,a+TAU/12-.014,-.026,.026,i%3===0?m.dark:m.ground,.007);ring.receiveShadow=true;
 // The live colosseum has four real openings. Keep metal shell only within
 // guard quadrants; never bridge a gate with the demonstration model's lip.
 const start=a+.025,end=a+TAU/12-.025,segments=[];
 if(options.openColosseum){for(let q=0;q<4;q++){const lo=Math.max(start,q*TAU/4+.22),hi=Math.min(end,(q+1)*TAU/4-.22);if(hi-lo>.025)segments.push([lo,hi]);}}else segments.push([start,end]);
 for(const [lo,hi] of segments){arcMesh(g,5.68,6.05,lo,hi,.015,.12,m.steel,.012);arcMesh(g,6.12,6.46,lo,hi,.035,.24,m.black,.012);if(hi-lo>.06)arcMesh(g,6.09,6.15,lo+.02,hi-.02,.11,.035,m.light,.006);}}
for(let i=0;i<4;i++){let a=i*TAU/4;arcMesh(g,4.98,5.06,a+.10,a+TAU/4-.10,.002,.006,m.brass,0);arcMesh(g,2.14,2.18,a+.08,a+TAU/4-.08,.008,.006,m.brass,0)}torus(g,5.57,.022,m.steel,.015);torus(g,2.10,.019,m.brass,.014);if(!options.openColosseum)torus(g,6.55,.048,m.dark,.20);
batchRadial(g,48,new T.CylinderGeometry(.048,.048,.037,6),m.steel,i=>{let a=i*TAU/48;return {position:[Math.cos(a)*5.85,.16,Math.sin(a)*5.85],rotation:[0,a,0]}});
batchRadial(g,24,new T.BoxGeometry(.18,.07,.29),m.brass,i=>{let a=i*TAU/24;return {position:[Math.cos(a)*6.68,-.12,Math.sin(a)*6.68],rotation:[0,-a,0]}});
// Arena serial typography and directional marker decals.
const serial=mesh(g,new T.PlaneGeometry(2.1,.525),new T.MeshBasicMaterial({map:labelTexture('FZ—01'),transparent:true,depthWrite:false,opacity:.78}),0,.016,3.65);serial.rotation.x=-Math.PI/2;
for(let i=0;i<4;i++){let a=i*TAU/4+.78;for(let j=0;j<3;j++)radialBox(g,4.55+j*.16,a,.008,.105,.009,.34,m.brass)}
// Exit gates are marked on the actual 5.24 m gameplay boundary, without fake walls.
if(!options.openColosseum)for(const center of [Math.PI/2,3*Math.PI/2]){arcMesh(g,5.03,5.29,center-.255,center+.255,.012,.014,m.brass,.004);for(let j=-2;j<=2;j++){let ang=center+j*.085;radialBox(g,5.16,ang,.034,.17,.013,.09,m.black)}}
for(let i=0;i<3;i++)torus(g,2.48+i*.68,.008,m.dark,.013,100);
// Low protective lip leaves the whole battle floor visible; outer service deck is distinct.
for(let i=0;i<8;i++){let a=i*TAU/8;const lo=a+(options.openColosseum&&i%2===0?.22:.12),hi=a+TAU/8-(options.openColosseum&&i%2===1?.22:.12);arcMesh(g,6.2,6.42,lo,hi,.24,.20,m.dark,.02);if(hi-lo>.06)arcMesh(g,6.24,6.39,lo+.03,hi-.03,.46,.027,m.steel,.009)}
const deck=mesh(g,new T.CylinderGeometry(13,13,.28,100),m.black,0,-1.0,0);deck.receiveShadow=true;for(let i=0;i<8;i++){let a=i*TAU/8+.393;radialBox(g,8.1,a,-.74,1.6,.25,.75,m.dark);radialBox(g,8.1,a,-.59,1.12,.018,.09,m.brass)}
// Rear industrial architecture only: a restrained silhouette, not a bright wall behind the tops.
for(let i=0;i<5;i++){let a=Math.PI+(i+.5)*Math.PI/5,r=9.25,x=r*Math.cos(a),z=r*Math.sin(a);let p=mesh(g,new T.BoxGeometry(.72,3.8,.72),m.dark,x,1,z);p.rotation.y=-a;p.castShadow=true;let base=mesh(g,new T.BoxGeometry(1.3,.4,1.3),m.black,x,-.55,z);base.rotation.y=-a;let bar=mesh(g,new T.BoxGeometry(.10,2.25,.055),m.light,x,1.0,z);bar.position.z+=.39;bar.rotation.y=0;radialBox(g,r,a,2.95,1.15,.24,.88,m.steel)}
for(let i=0;i<4;i++){let a=Math.PI+i*Math.PI/5,b=a+Math.PI/5;arcMesh(g,9.1,9.48,a+.02,b-.02,3.02,.22,m.dark,.035)}
// Recessed industrial service panels outside the playable disk.
for(let i=0;i<12;i++){let angle=Math.PI+(i+.5)*Math.PI/12;arcMesh(g,9.75,10.1,angle-.108,angle+.108,-.45,2.45,m.black,.035);arcMesh(g,9.68,9.74,angle-.097,angle+.097,1.85,.04,m.brass,.009);for(let j=0;j<3;j++)radialBox(g,9.56,angle,.18+j*.46,.13,.18,.64,m.dark);}
for(let i=0;i<8;i++){let angle=i*TAU/8+.393;arcMesh(g,7.35,7.48,angle-.20,angle+.20,-.68,.025,m.steel,.004);radialBox(g,7.62,angle,-.72,.19,.04,.76,m.dimLight);}
return g}
export function buildTop(type,m,high=true,build={}){return makeMechanicalTop(T,type,build,{high,shadows:high})}

// Independent arena architectures with identical simulation boundaries and floor height.
export const STAGES={forge:{name:'FORGE ZERO',serial:'FZ–01',color:0xffbd67,bg:0x0c1015,key:0xffd5ab,rim:0x9cdfff},void:{name:'VOID CIRCUIT',serial:'VC–02',color:0x99a7ff,bg:0x0b0e1e,key:0xb0bcff,rim:0x8a8cff},storm:{name:'STORM PIT',serial:'SP–03',color:0x8ce8e3,bg:0x0c1719,key:0xc1e1d9,rim:0x58cfc6}};
export function buildAlternateArena(m,id,options={}){const g=new T.Group(),isVoid=id==='void',data=STAGES[id],glow=new T.MeshBasicMaterial({color:options.bankBumpers?0x485362:data.color,toneMapped:false}),accent=new T.MeshStandardMaterial({color:isVoid?0x3a3f66:0x3b5b59,metalness:.68,roughness:.45,map:m.map}),floorMat=new T.MeshStandardMaterial({color:isVoid?0x20273e:0x414b48,metalness:isVoid?.52:.34,roughness:.56,map:m.map});
 const base=mesh(g,new T.CylinderGeometry(6.55,6.98,.62,isVoid?12:48),m.dark,0,-.40,0);base.receiveShadow=true;let floor=mesh(g,new T.CylinderGeometry(5.6,5.6,.17,112),floorMat,0,-.095,0);floor.receiveShadow=true;
 if(isVoid){
 // Recessed radial circuit board pattern, hexagonal hub, six massive exterior docking arms.
 const hub=mesh(g,new T.CylinderGeometry(1.36,1.36,.018,6),accent,0,.004,0);hub.receiveShadow=true;
 for(let i=0;i<6;i++){let ang=TAU*i/6;arcMesh(g,1.46,5.47,ang+.028,ang+TAU/6-.028,-.01,.016,i%2?accent:floorMat,.003);for(let j=0;j<3;j++){let t=ang+.13+j*.27;radialBox(g,3.6,t,.012,3.2,.008,.035,glow)}if(!options.bankBumpers){arcMesh(g,5.67,6.19,ang+.12,ang+TAU/6-.12,.015,.14,m.dark,.03);arcMesh(g,5.78,5.86,ang+.17,ang+TAU/6-.17,.16,.025,glow,.006);}radialBox(g,7.3,ang+.52,-.34,2.6,.55,1.05,m.dark);radialBox(g,7.9,ang+.52,-.02,1.5,.09,.68,accent);}
 for(let r of [1.55,2.6,4.55,5.32]){torus(g,r,.012,glow,.017,96);}
 for(let i=0;i<5;i++){let ang=Math.PI+.31+i*.62;let x=Math.cos(ang)*9.2,z=Math.sin(ang)*9.2;let p=mesh(g,new T.CylinderGeometry(.37,.77,2.55,6),m.dark,x,.45,z);p.castShadow=true;mesh(g,new T.OctahedronGeometry(.43),accent,x,1.95,z);mesh(g,new T.OctahedronGeometry(.22),glow,x,1.95,z);arcMesh(g,9.05,9.36,ang-.23,ang+.23,2.15,.08,glow,.01)}
 }else{
 // Heavy circular concrete-like deck, broad ribbed tread lanes and turbine columns.
 for(let i=0;i<10;i++){let ang=TAU*i/10;let panel=arcMesh(g,1.78,5.49,ang+.02,ang+TAU/10-.02,-.018,.02,i%2?floorMat:accent,.007);panel.receiveShadow=true;for(let j=0;j<5;j++)radialBox(g,3.4+j*.40,ang+.29,.01,.035,.008,.48,m.dark);arcMesh(g,5.68,6.11,ang+.04,ang+TAU/10-.04,.013,.19,m.steel,.028);arcMesh(g,6.2,6.43,ang+.09,ang+TAU/10-.09,.05,.23,m.dark,.035);}
 const hub=mesh(g,new T.CylinderGeometry(1.67,1.67,.015,32),m.dark,0,.001,0);hub.receiveShadow=true;
 for(let i=0;i<8;i++){let ang=i*TAU/8;arcMesh(g,4.65,4.72,ang+.11,ang+.63,.015,.009,glow,0);radialBox(g,7.35,ang,-.34,1.2,.38,.85,accent);}
 for(let i=0;i<4;i++){let ang=Math.PI+.32+i*.83,x=Math.cos(ang)*9,z=Math.sin(ang)*9;mesh(g,new T.CylinderGeometry(.7,.92,2.9,12),m.dark,x,.55,z);mesh(g,new T.CylinderGeometry(.78,.78,.12,24),m.steel,x,2.05,z);mesh(g,new T.CylinderGeometry(.62,.62,.16,24),glow,x,2.15,z);for(let j=0;j<4;j++){let ang2=j*TAU/4;let b=mesh(g,new T.BoxGeometry(.16,1.6,.16),m.steel,x+.72*Math.cos(ang2),.65,z+.72*Math.sin(ang2));b.castShadow=true;}}
 }
 for(let ang of [Math.PI/2,3*Math.PI/2]){arcMesh(g,5.03,5.29,ang-.255,ang+.255,.012,.014,m.brass,.004);for(let j=-2;j<=2;j++)radialBox(g,5.16,ang+j*.085,.034,.17,.013,.09,m.black)}
 const serial=mesh(g,new T.PlaneGeometry(2.1,.525),new T.MeshBasicMaterial({map:labelTexture(data.serial),transparent:true,depthWrite:false,opacity:.85}),0,.036,3.65);serial.rotation.x=-Math.PI/2;
 const deck=mesh(g,new T.CylinderGeometry(13,13,.28,isVoid?12:64),m.black,0,-1,0);deck.receiveShadow=true;return g;
}

export function addBattleBowl(g,m,id,profile=surfaceHeight,options={}){
 let cv=document.createElement('canvas');cv.width=cv.height=1024;let x=cv.getContext('2d'),r=rng(8751),accent=id==='forge'?'#b58b4f':id==='void'?'#8798f7':'#73c9b8';x.fillStyle=id==='forge'?(options.quietCenter?'#30383c':'#363c40'):id==='void'?'#292f49':'#394944';x.fillRect(0,0,1024,1024);
 const scale=512/5.6;for(let i=0;i<6500;i++){let u=r()*1024,v=r()*1024;x.strokeStyle='rgba(210,225,235,'+(.02+r()*.06)+')';x.beginPath();x.moveTo(u,v);x.lineTo(u+8+r()*45,v+(r()-.5)*2);x.stroke()}
 for(let r of [1.35,2.55,3.8,4.78,5.35]){x.strokeStyle=r===4.78?accent:options.quietCenter?'#293237':'#11171e';x.lineWidth=r===4.78?5:2;x.beginPath();x.arc(512,512,r*scale,0,TAU);x.stroke()}
 let n=id==='void'?6:id==='storm'?10:12;for(let i=0;i<n;i++){let t=i*TAU/n;x.strokeStyle='#13181d';x.lineWidth=3;x.beginPath();x.moveTo(512+Math.cos(t)*1.4*scale,512+Math.sin(t)*1.4*scale);x.lineTo(512+Math.cos(t)*5.5*scale,512+Math.sin(t)*5.5*scale);x.stroke();x.save();x.translate(512+Math.cos(t+.14)*4.4*scale,512+Math.sin(t+.14)*4.4*scale);x.rotate(t+Math.PI/2);x.fillStyle=accent;for(let j=0;j<3;j++)x.fillRect(j*13-17,-5,7,10);x.restore()}
 x.fillStyle=options.quietCenter?'#50585a':accent;x.textAlign='center';x.font='600 32px sans-serif';x.fillText(id==='forge'?'FZ / 01':id==='void'?'VC / 02':'SP / 03',512,512);x.font='15px sans-serif';x.fillText('ACCELERATION CIRCUIT',512,537);
 let tex=new T.CanvasTexture(cv);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
 const pos=[],uv=[],idx=[],seg=128,rings=40;for(let j=0;j<=rings;j++){let r=5.6*j/rings;for(let i=0;i<=seg;i++){let t=i*TAU/seg,px=r*Math.cos(t),pz=r*Math.sin(t);pos.push(px,profile(r),pz);uv.push(.5+px/11.2,.5-pz/11.2);if(j<rings&&i<seg){let k=j*(seg+1)+i;idx.push(k,k+1,k+seg+1,k+1,k+seg+2,k+seg+1)}}}
 let geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(idx);geo.computeVertexNormals();let bowl=mesh(g,geo,new T.MeshStandardMaterial({map:tex,metalness:.55,roughness:.46,side:T.DoubleSide,envMapIntensity:.7}));bowl.receiveShadow=true;
 if(options.rail!==false){const angles=[];for(let i=0;i<144;i++){let t=i*TAU/144;if(Math.abs(Math.sin(t))<.94)angles.push(t)}batchRadial(g,angles.length,new T.BoxGeometry(.13,.075,.15),m.steel,i=>{let t=angles[i];return {position:[5.45*Math.cos(t),profile(5.45)+.043,5.45*Math.sin(t)],rotation:[0,-t,0]}});
 for(let t of [0,Math.PI])arcMesh(g,5.50,5.58,t-1.18,t+1.18,profile(5.5)+.025,.055,m.brass,.005);
 }return bowl;
}
