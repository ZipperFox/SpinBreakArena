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
