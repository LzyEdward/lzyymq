import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createMickeyModel} from '../mickey-model.mjs';

test('Mickey opponent is a complete 3D character attached to the animated athlete rig',()=>{
 const body=new THREE.Group();
 const names=['head','upperarm01.L','lowerarm01.L','wrist.L','upperarm01.R','lowerarm01.R','wrist.R','upperleg01.L','lowerleg01.L','foot.L','upperleg01.R','lowerleg01.R','foot.R'];
 const bones=Object.fromEntries(names.map(name=>[name,new THREE.Bone()]));
 for(const bone of Object.values(bones))body.add(bone);
 const bind={
  head:[0,1.64,.05],
  'upperarm01.L':[-.20,1.48,0],'lowerarm01.L':[-.42,1.32,.02],'wrist.L':[-.52,1.18,.05],
  'upperarm01.R':[.20,1.48,0],'lowerarm01.R':[.42,1.32,.02],'wrist.R':[.52,1.18,.05],
  'upperleg01.L':[-.14,.95,0],'lowerleg01.L':[-.16,.50,0],'foot.L':[-.18,.08,.03],
  'upperleg01.R':[.14,.95,0],'lowerleg01.R':[.16,.50,0],'foot.R':[.18,.08,.03],
 };
 const humanMesh=new THREE.Mesh(new THREE.BoxGeometry(),new THREE.MeshBasicMaterial());
 for(const name of names)bones[name].position.fromArray(bind[name]);
 const humanShoe=new THREE.Group();
 const athlete={body,bones,bind,meshes:[humanMesh],shoes:[humanShoe]};
 const model=createMickeyModel(THREE,athlete);
 assert.equal(humanMesh.visible,false);
 assert.equal(humanShoe.visible,false);
 assert.equal(model.name,'神秘米老鼠 · 全身3D骨骼模型');
 assert.ok(model.children.some(mesh=>mesh.name==='Mickey black torso'));
 assert.ok(model.children.some(mesh=>mesh.name==='Mickey red shorts'));
 assert.ok(bones.head.children.some(group=>group.name==='Mickey 3D head and face'));
 assert.ok(bones['foot.L'].children.some(mesh=>mesh.name==='Mickey yellow shoe L'));
 assert.ok(bones['upperarm01.L'].children.some(mesh=>mesh.name.includes('3D segment')));
 bones.head.rotation.y=.3;
 body.updateMatrixWorld(true);
 const head=bones.head.children.find(group=>group.name==='Mickey 3D head and face');
 assert.ok(head.matrixWorld.elements.every(Number.isFinite));
 assert.ok(head.getWorldPosition(new THREE.Vector3()).y>1.6);
});
