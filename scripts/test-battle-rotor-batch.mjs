import * as T from 'three';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
import {batchRigidMeshes,batchBattleRotor} from '../public/rigid-batch.mjs';
import {makeMechanicalTop,disposeMechanicalTop} from '../public/mechanical-top.mjs';
const {TOPS}=createRequire(import.meta.url)('../server.js');
const counts=[];
function inspect(root){root.updateMatrixWorld(true);const byMaterial={},bounds=new T.Box3();root.traverseVisible(o=>{if(!o.isMesh)return;const g=o.geometry;byMaterial[o.material.uuid]=(byMaterial[o.material.uuid]||0)+(g.index?.count||g.attributes.position.count)/3;const p=g.attributes.position,v=new T.Vector3();for(let i=0;i<p.count;i++)bounds.expandByPoint(v.fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld));});return {byMaterial,bounds};}
for(const top of TOPS)for(const high of [false,true])for(const retainOriginal of [false,true]){
 const g=makeMechanicalTop(T,top,{ratchet:'wide7',bit:'taper',core:'alloy'},{high});batchRigidMeshes(g);g.rotation.set(.11,.5,-.08);g.position.set(1,.4,-2);g.userData.setExposure(3300,1/60,0);
 const original=inspect(g),witness=g.getObjectByName('rotation witness'),blur=g.userData.blur;
 const b=batchBattleRotor(g,{retainOriginal}),optimized=inspect(g);assert(b.merged>0,top.id);assert(b.after<b.before);assert.deepEqual(optimized.byMaterial,original.byMaterial);
 for(const k of ['min','max'])assert(original.bounds[k].distanceTo(optimized.bounds[k])<1e-5);
 assert.equal(g.getObjectByName('rotation witness'),witness);assert.equal(g.userData.blur,blur);assert(blur.visible);
 if(retainOriginal){b.setBaseline(true);assert.deepEqual(inspect(g).byMaterial,original.byMaterial);b.setBaseline(false);assert.deepEqual(inspect(g).byMaterial,optimized.byMaterial);}
 counts.push({top:top.id,high,retainOriginal,...b});disposeMechanicalTop(g);
}
console.log('BATTLE_ROTOR_BATCH_PASS',JSON.stringify(counts));