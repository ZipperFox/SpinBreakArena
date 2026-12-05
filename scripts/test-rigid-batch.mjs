import * as T from 'three';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
import {batchRigidMeshes} from '../public/rigid-batch.mjs';import {makeMechanicalTop,disposeMechanicalTop} from '../public/mechanical-top.mjs';
const {TOPS}=createRequire(import.meta.url)('../server.js');const counts=[];
function inspect(root){const byMaterial={};root.traverse(o=>{if(!o.isMesh)return;const m=o.material.uuid,g=o.geometry;byMaterial[m]=(byMaterial[m]||0)+(g.index?.count||g.attributes.position.count)/3;});return {byMaterial,box:new T.Box3().setFromObject(root,true)};}
function sameBounds(a,b){assert(a.min.distanceTo(b.min)<1e-5);assert(a.max.distanceTo(b.max)<1e-5);}
for(const top of TOPS){
 for(const high of [false,true]){
 const g=makeMechanicalTop(T,top,{ratchet:'wide7',bit:'taper',core:'alloy'},{high});const a=inspect(g);g.userData.setExplode(1);const exploded=inspect(g);g.userData.setExplode(0);
 const reduction=batchRigidMeshes(g);const b=inspect(g);assert.deepEqual(b.byMaterial,a.byMaterial);sameBounds(a.box,b.box);assert(reduction.after<reduction.before);
 g.userData.setExplode(1);sameBounds(exploded.box,inspect(g).box);g.userData.setExposure(3300,1/60,0);assert(g.userData.blur.visible);assert(g.getObjectByName('rotation witness'));
 counts.push({top:top.id,high,...reduction});disposeMechanicalTop(g);
 }}
console.log('RC1.3 BATCH PASS',JSON.stringify(counts));
