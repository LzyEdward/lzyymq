import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {createAthlete} from '../athlete-real.mjs';
import {createPlayerCosmetics,playerCosmeticStatus} from '../player-cosmetics.mjs';
import {festivalKits} from '../festival-kits.mjs';
import {createArenaBowl} from '../arena-bowl.mjs';
import {posePreview} from '../studio.mjs';
import {courtside} from '../courtside.mjs';

function withPlayer(check){
 const doc=globalThis.document;
 globalThis.document={createElement:()=>({getContext:()=>({fillRect(){}})})};
 try{
  const original=new T.Texture(),second=new T.Texture();
  const actor=createAthlete(T,()=>new T.Group(),{portraitMap:original,uniformMap:new T.Texture()});
  const wardrobe=createPlayerCosmetics(T,actor);
  actor.body.userData.outfitMotion=wardrobe.update;
  check(actor,wardrobe,original,second);
 }finally{globalThis.document=doc;}
}
test('eleven full kits change the clothing, preserve the chosen portrait and restore the skinned school uniform',()=>{
 withPlayer((actor,wardrobe,original,second)=>{
  actor.setKit('linNan');
  const surface=actor.head.getObjectByName('Portrait surface'),collar=actor.body.getObjectByName('深圳校服 · 立体翻领和纽扣');
  const blue=actor.torso.material,pants=actor.meshes[2].geometry,base=surface.geometry;
  const torso=actor.torso,skin=actor.meshes[1].geometry,skinCount=skin.index.count;
  assert.ok(collar.isSkinnedMesh&&collar.visible);
  assert.equal(festivalKits.length,11);
  actor.setFace(second);
  assert.notEqual(surface.geometry,base);
  const colors=new Set();
  for(const kit of festivalKits){
   assert.ok(playerCosmeticStatus({wins:0},{titles:0},kit.id).unlocked);
   actor.setKit(kit.id);wardrobe.select(kit.accessory);
   assert.notEqual(torso.material,blue);assert.ok(!collar.visible);
   assert.notEqual(actor.meshes[2].geometry,pants);assert.ok(skin.index.count>skinCount);
   colors.add(torso.material.color.getHexString());
   assert.equal(surface.material.map,second);
   assert.equal(wardrobe.root.children.filter(group=>group.visible).length,1);
   const parts=[];
   actor.body.traverseVisible(obj=>{if(obj.name.startsWith('Kit · '))parts.push(obj)});
   assert.ok(parts.length&&parts.every(obj=>obj.name.includes(kit.id)));
   actor.update({time:1.1,speed:4,forward:2.3,shot:'smash',swing:.135});
   actor.root.traverseVisible(o=>{
    assert.ok(o.matrixWorld.elements.every(Number.isFinite),o.name);
    if(o.isMesh&&o.name.startsWith(kit.id)){
     assert.ok(o.geometry.index.count>0,o.name);
     assert.ok(o.geometry.attributes.position.array.every(Number.isFinite));
    }
   });
  }
  assert.equal(colors.size,11);
  actor.setKit('linNan');wardrobe.select('none');actor.setFace();
  assert.equal(surface.material.map,original);assert.equal(surface.geometry,base);
  assert.equal(torso.material,blue);assert.equal(actor.meshes[2].geometry,pants);
  assert.ok(collar.visible);assert.equal(skin.index.count,skinCount);
  const weights=collar.geometry.attributes.skinWeight;
  for(let i=0;i<weights.count;i++)assert.ok(Math.abs(new T.Vector4().fromBufferAttribute(weights,i).dot(new T.Vector4(1,1,1,1))-1)<1e-5);
 });
});
test('head, waist and animated accessories follow the rig through the preview poses',()=>{
 withPlayer((actor,wardrobe)=>{
  actor.setKit('redPanda');wardrobe.select('redPanda');
  const tail=actor.bones.root.getObjectByName('redPanda · tail');
  const start=tail.quaternion.clone();
  for(const pose of ['run','lunge','pounce','smash','cheer','swing','idle'])for(let i=0;i<=26;i++){
   const time=i/10,frame=posePreview(pose,time);
   actor.root.position.y=frame.jumpHeight||0;
   actor.update({time,dt:.033,...frame});
   assert.ok(actor.skeleton.boneMatrices.every(Number.isFinite));
   assert.ok(tail.matrixWorld.elements.every(Number.isFinite));
   if(pose==='run'&&i===5)assert.ok(start.angleTo(tail.quaternion)>.05);
  }
  wardrobe.select('none');assert.ok(!tail.parent.visible);
 });
});
test('a rotated athlete with non-uniform scale keeps the stance on the floor',()=>{
 withPlayer(actor=>{
  actor.root.position.set(2,0,-3);actor.root.rotation.y=.78;
  for(const scale of [[1,1,1],[.95,.96,.98],[1.025,1.075,1.035]]){
   actor.root.scale.fromArray(scale);
   actor.update({dt:0});
   for(const side of ['L','R']){
    const foot=actor.bones['foot.'+side].getWorldPosition(new T.Vector3());
    assert.ok(Math.abs(foot.y-.064*scale[1])<.002);
   }
  }
 });
});
test('active crowd and court cameras track the play within bounded instance ranges',()=>{
 const arena=createArenaBowl(T,mergeGeometries);
 const heads=arena.getObjectByName('Spectator heads'),old=heads.instanceMatrix.array.slice();
 for(const name of ['Supporters · baseball caps','Supporters · inflatable cheering sticks'])assert.ok(arena.getObjectByName(name).count>150);
 const stage=new T.Scene(),update=courtside(T,stage,-5.3,-.93);
 const camera=stage.getObjectByName('Court tracking TV camera'),yaw=camera.rotation.y;
 const target=new T.Vector3(-1,3.5,-5);
 arena.userData.updateCrowd(3,.9,.89,1,1,target);update(target,.1);
 assert.notEqual(yaw,camera.rotation.y);assert.notDeepEqual(old,heads.instanceMatrix.array);
 for(const m of arena.children.filter(m=>m.isInstancedMesh)){
  assert.ok(m.instanceMatrix.array.every(Number.isFinite));
  for(const range of m.instanceMatrix.updateRanges)assert.ok(range.start+range.count<=m.count*16);
 }
});
