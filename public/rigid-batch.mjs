import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
// Only opaque, rigid siblings with identical material and render state are merged.
// No simplification, texture replacement, or movement across assembly boundaries.
export function batchRigidMeshes(root){
 const refs=new Map();root.traverse(o=>{if(o.geometry)refs.set(o.geometry,(refs.get(o.geometry)||0)+1)});
 const parents=[];root.traverse(o=>{if(o.children.length)parents.push(o)});
 let before=0,after=0,merged=0;root.traverse(o=>{if(o.isMesh)before++});
 for(const parent of parents){
  const buckets=new Map();
  for(const o of parent.children){
   const g=o.geometry,m=o.material;
   if(!o.isMesh||o.isInstancedMesh||o.isSkinnedMesh||o.name||o.children.length||!g||!m||Array.isArray(m)||m.transparent||m.isShaderMaterial||g.morphAttributes&&Object.keys(g.morphAttributes).length||o.matrixAutoUpdate===false||!o.visible||g.drawRange.start!==0||g.drawRange.count!==Infinity)continue;
   const attrs=Object.entries(g.attributes).sort(([a],[b])=>a.localeCompare(b));
   if(attrs.some(([,v])=>v.isInterleavedBufferAttribute))continue;
   const key=JSON.stringify([m.uuid,o.castShadow,o.receiveShadow,o.renderOrder,o.layers.mask,o.frustumCulled,attrs.map(([k,v])=>[k,v.itemSize,v.normalized,v.array.constructor.name])]);
   if(!buckets.has(key))buckets.set(key,[]);buckets.get(key).push(o);
  }
  for(const batch of buckets.values()){
   if(batch.length<2)continue;
   const geometries=[];
   try{
    for(const o of batch){
     o.updateMatrix();const g=o.geometry.clone();g.applyMatrix4(o.matrix);
     if(!g.index){const n=g.attributes.position.count;const idx=n>65535?new Uint32Array(n):new Uint16Array(n);for(let i=0;i<n;i++)idx[i]=i;g.setIndex(new THREE.BufferAttribute(idx,1));}
     geometries.push(g);
    }
    const geometry=mergeGeometries(geometries,false);if(!geometry)continue;
    geometry.computeBoundingBox();geometry.computeBoundingSphere();
    const base=batch[0],mesh=new THREE.Mesh(geometry,base.material);mesh.castShadow=base.castShadow;mesh.receiveShadow=base.receiveShadow;mesh.renderOrder=base.renderOrder;mesh.layers.mask=base.layers.mask;mesh.frustumCulled=base.frustumCulled;
    for(const o of batch){parent.remove(o);const count=refs.get(o.geometry)-1;refs.set(o.geometry,count);if(!count)o.geometry.dispose();}
    parent.add(mesh);merged+=batch.length-1;
   }finally{for(const g of geometries)g.dispose();}
  }
 }
 root.traverse(o=>{if(o.isMesh)after++});return {before,after,merged};
}

// Battle-only: the four assemblies rotate together and never explode.
// Merge their opaque, static meshes into rotor-local material batches. Named
// witnesses, transparent exposure, custom shaders and independently animated
// objects stay intact. No vertex/triangle reduction or material substitutions.
// Local QA can retain original meshes for a same-pose reversible comparison.
export function batchBattleRotor(root,{retainOriginal=false}={}){
 const rotor=root.userData.rotor,assemblies=Object.values(root.userData.assemblies||{});
 if(!rotor||assemblies.length!==4)return {before:0,after:0,merged:0};
 const count=()=>{let n=0;root.traverse(o=>{if(o.isMesh&&o.visible)n++});return n;};
 const before=count(),groups=new Map(),replaced=[],batches=[];
 root.updateMatrixWorld(true);
 const inv=rotor.matrixWorld.clone().invert(),refs=new Map();
 root.traverse(o=>{if(o.geometry)refs.set(o.geometry,(refs.get(o.geometry)||0)+1);});
 for(const parent of assemblies){
  if(parent.parent!==rotor||!parent.visible||parent.position.lengthSq()>1e-12)continue;
  for(const o of parent.children){
   const g=o.geometry,m=o.material;
   if(!o.isMesh||o.isInstancedMesh||o.isSkinnedMesh||o.name||o.children.length||!g||!m||Array.isArray(m)||m.transparent||m.isShaderMaterial||!o.visible||!o.matrixAutoUpdate||g.drawRange.start!==0||g.drawRange.count!==Infinity||Object.keys(g.morphAttributes||{}).length)continue;
   const matrix=inv.clone().multiply(o.matrixWorld);if(matrix.determinant()<=0)continue;
   const attrs=Object.entries(g.attributes).sort(([a],[b])=>a.localeCompare(b));
   if(attrs.some(([,v])=>v.isInterleavedBufferAttribute))continue;
   const key=JSON.stringify([m.uuid,o.castShadow,o.receiveShadow,o.renderOrder,o.layers.mask,o.frustumCulled,attrs.map(([k,v])=>[k,v.itemSize,v.normalized,v.array.constructor.name])]);
   if(!groups.has(key))groups.set(key,[]);groups.get(key).push({o,matrix});
  }
 }
 for(const batch of groups.values()){
  if(batch.length<2||new Set(batch.map(x=>x.o.parent)).size<2)continue;
  const geometries=[];
  try{
   for(const {o,matrix} of batch){const g=o.geometry.clone();g.applyMatrix4(matrix);if(!g.index){const n=g.attributes.position.count,idx=n>65535?new Uint32Array(n):new Uint16Array(n);for(let i=0;i<n;i++)idx[i]=i;g.setIndex(new THREE.BufferAttribute(idx,1));}geometries.push(g);}
   const geometry=mergeGeometries(geometries,false);if(!geometry)continue;
   geometry.computeBoundingBox();geometry.computeBoundingSphere();
   const base=batch[0].o,mesh=new THREE.Mesh(geometry,base.material);mesh.castShadow=base.castShadow;mesh.receiveShadow=base.receiveShadow;mesh.renderOrder=base.renderOrder;mesh.layers.mask=base.layers.mask;mesh.frustumCulled=base.frustumCulled;
   rotor.add(mesh);batches.push(mesh);
   for(const {o} of batch){replaced.push(o);if(retainOriginal)o.visible=false;else{o.parent.remove(o);const n=refs.get(o.geometry)-1;refs.set(o.geometry,n);if(!n)o.geometry.dispose();}}
  }finally{for(const g of geometries)g.dispose();}
 }
 const result={before,after:count(),merged:replaced.length-batches.length};
 if(retainOriginal){Object.defineProperty(result,'setBaseline',{enumerable:false,value:baseline=>{for(const o of replaced)o.visible=baseline;for(const o of batches)o.visible=!baseline;}});}
 return result;
}
