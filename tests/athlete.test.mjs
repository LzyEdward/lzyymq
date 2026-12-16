import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {footworkPreview,FOOTWORK_FEEDS} from '../studio.mjs';
import {courtGait} from '../footwork.mjs';
import {createAthlete} from '../athlete.mjs';

test('school uniform reaches both ankles and the player grip follows the forearm through recovery',()=>{
 const previous=globalThis.document;
 globalThis.document={createElement:()=>({getContext:()=>({fillRect(){}})})};
 try{
  const model=createAthlete(THREE,()=>new THREE.Group(),{portraitMap:new THREE.Texture(),uniformMap:new THREE.Texture()});
  const trousers=model.meshes[2].geometry,position=trousers.attributes.position;
  for(const side of [-1,1]){
   const hem=Array.from(trousers.index.array).filter(i=>position.getY(i)<.112&&side*position.getX(i)>0);
   assert.ok(hem.length>30);
   assert.ok(hem.every(i=>trousers.attributes.skinWeight.getY(i)>.99));
  }
  for(const swing of [0,.135,.25]){
   model.update({swing,shot:'smash'});model.root.updateMatrixWorld(true);
   const wrist=model.bones['wrist.R'].getWorldPosition(new THREE.Vector3());
   const elbow=model.bones['lowerarm01.R'].getWorldPosition(new THREE.Vector3());
   const knuckle=model.racket.localToWorld(new THREE.Vector3(.028,.090,-.014));
   assert.ok(knuckle.sub(wrist).angleTo(wrist.sub(elbow))<Math.PI*.42,'the wrist must not fold back towards the elbow');
  }
 }finally{globalThis.document=previous;}
});

test('photo face and headset follow the player head during a swing, with a skinned neckline',()=>{
 const previous=globalThis.document;
 globalThis.document={createElement:()=>({getContext:()=>({fillRect(){}})})};
 try{
  const portraitMap=new THREE.Texture();
  const model=createAthlete(THREE,()=>new THREE.Group(),{portraitMap});
  const portrait=model.head.children.find(group=>group.children.some(part=>part.material?.map===portraitMap));
  assert.ok(portrait);
  assert.equal(model.head.getObjectByName('Surface eyebrow'),undefined);
  const neck=model.meshes.find(mesh=>mesh.isSkinnedMesh&&mesh.geometry!==model.torso.geometry&&!mesh.geometry.attributes.uv);
  assert.ok(neck?.geometry.index.count>0);
  const pad=portrait.children[1],local=pad.matrix.clone();
  model.update({lookX:1,lookY:2.8,swing:.18,shot:'smash'});model.root.updateMatrixWorld(true);
  assert.ok(pad.matrix.equals(local));
  assert.ok(pad.matrixWorld.elements.every(Number.isFinite));
  for(const n of neck.geometry.attributes.normal.array)assert.ok(Number.isFinite(n));
 }finally{globalThis.document=previous;}
});

test('player avatar can jump, reset planted feet and hold a serve without lifting its floor shadow',()=>{
 const previous=globalThis.document;
 globalThis.document={createElement:()=>({width:0,height:0,getContext:()=>({fillRect(){}})})};
 try{
  const avatar=createAthlete(THREE,()=>new THREE.Group());
  avatar.root.position.set(2,0,5);avatar.root.rotation.y=Math.PI;avatar.resetFeet();avatar.update({dt:1/60});avatar.root.updateMatrixWorld(true);
  const grounded=avatar.bones['foot.R'].getWorldPosition(new THREE.Vector3()).y;
  avatar.root.position.y=.8;avatar.update({dt:1/60,jumpHeight:.8,supportContact:[.2,1.1,.7]});avatar.root.updateMatrixWorld(true);
  const airborne=avatar.bones['foot.R'].getWorldPosition(new THREE.Vector3()).y;
  assert.ok(airborne-grounded>.65&&airborne-grounded<.95);
  for(const shadow of avatar.root.children.filter(o=>o.isMesh)){
   assert.ok(Math.abs(shadow.getWorldPosition(new THREE.Vector3()).y-.01)<.003);
  }
  avatar.root.position.set(-2,0,1);avatar.resetFeet();avatar.update({dt:1/60});avatar.root.updateMatrixWorld(true);
  assert.ok(Math.abs(avatar.bones['foot.R'].getWorldPosition(new THREE.Vector3()).x+2)<.6);
  avatar.setKit('linDan08');assert.equal(avatar.root.userData.kit,'linDan08');
  assert.ok(avatar.skeleton.boneMatrices.every(Number.isFinite));
 }finally{globalThis.document=previous;}
});

test('supporting feet stay planted through a running net lunge and direction change',()=>{
 const previous=globalThis.document;
 globalThis.document={createElement:()=>({width:0,height:0,getContext:()=>({createRadialGradient:()=>({addColorStop(){}}),fillRect(){}})})};
 try{
  const model=createAthlete(THREE,()=>new THREE.Group()),dt=1/60,speed=3.7,support=[[],[]];model.root.rotation.y=Math.PI;let stride=0;
  for(let i=0;i<240;i++){
   const time=i*dt,burst=time%1,lunge=burst<.35?.45*Math.sin(Math.PI*burst/.35):0,lateral=time<1.25?-.6:time<2.5?.55:-.2,forward=time<1.7?-.88:.45;
   const travelSpeed=Math.hypot(lateral*speed,forward*speed);const gait=courtGait(travelSpeed,-lateral*speed,-forward*speed);
   stride+=dt*gait.frequency;model.root.position.x+=lateral*speed*dt;model.root.position.z+=forward*speed*dt;
   model.update({dt,time,speed:travelSpeed,lateral:speed*lateral,forward:speed*forward,shot:lunge>.03?'net':'clear',swing:lunge>.03?burst:0,lunge,netVariant:'正手搓'});
   model.root.updateMatrixWorld(true);
   for(let leg=0;leg<2;leg++){
    const cycle=((stride/(Math.PI*2)+leg*.5)%1+1)%1;
    if(cycle<gait.stanceEnd){const foot=model.bones['foot.'+(leg?'R':'L')].getWorldPosition(new THREE.Vector3());support[leg].push({time,x:foot.x,z:foot.z});}
   }
  }
  const maxStanceDrift=support.map(samples=>{
   let group=[],maximum=0;
   const finish=()=>{if(group.length)maximum=Math.max(maximum,...group.map(p=>Math.hypot(p.x-group[0].x,p.z-group[0].z)));group=[];};
   for(const point of samples){if(group.length&&point.time-group.at(-1).time>.021)finish();group.push(point);}
   finish();return maximum;
  });
  assert.ok(maxStanceDrift.every(distance=>distance<.34),JSON.stringify(maxStanceDrift));
 }finally{globalThis.document=previous;}
});

test('articulated athlete has human proportions, finite surfaces and independently moving knees/elbows',()=>{
  const previous=globalThis.document;
  globalThis.document={createElement:()=>({width:0,height:0,getContext:()=>({fillRect(){}})})};
  try {
    const model=createAthlete(THREE,()=>new THREE.Group());
    const bounds=new THREE.Box3().setFromObject(model.root),size=bounds.getSize(new THREE.Vector3());
    assert.ok(size.y>1.7&&size.y<1.95,`height ${size.y}`);assert.equal(model.knees.length,2);assert.equal(model.elbows.length,2);
    let meshes=0;
    model.root.traverse(o=>{if(o.isMesh){meshes++;for(const n of o.geometry.attributes.position.array)assert.ok(Number.isFinite(n));}});
    assert.equal(model.skeleton.bones.length,48);
    assert.equal(model.meshes.length,5);
    const cloth=model.torso.geometry,coincident=new Map();
    assert.equal(cloth.attributes.necklineDistance.count,cloth.attributes.position.count);
    for(const id of new Set(cloth.index.array)){
      const p=new THREE.Vector3().fromBufferAttribute(cloth.attributes.position,id),n=new THREE.Vector3().fromBufferAttribute(cloth.attributes.normal,id),key=p.toArray().map(x=>x.toFixed(5)).join(',');
      if(coincident.has(key))assert.ok(n.distanceTo(coincident.get(key))<1e-6,'a UV seam must not split cloth normals');else coincident.set(key,n);
    }
    assert.ok(model.meshes[1].geometry.index.count>45000);
    for(const mesh of model.meshes){
      const weights=mesh.geometry.attributes.skinWeight,indices=mesh.geometry.attributes.skinIndex;
      for(let i=0;i<weights.count;i++){
        const sum=weights.getX(i)+weights.getY(i)+weights.getZ(i)+weights.getW(i);assert.ok(Math.abs(sum-1)<1e-5);
        assert.ok(indices.getX(i)<48&&indices.getY(i)<48&&indices.getZ(i)<48&&indices.getW(i)<48);
      }
    }
    const before=model.wrists[1].getWorldPosition(new THREE.Vector3());
    model.update({speed:4,time:1,dt:.1,swing:.22,lateral:2});
    assert.notEqual(model.knees[0].rotation.x,model.knees[1].rotation.x);
    model.root.updateMatrixWorld(true);
    const after=model.wrists[1].getWorldPosition(new THREE.Vector3());assert.ok(after.distanceTo(before)>.12);
    assert.ok(model.bones['foot.R'].getWorldPosition(new THREE.Vector3()).y<.20);
    assert.ok(model.root.matrixWorld.elements.every(Number.isFinite));
  } finally {globalThis.document=previous;}
});

test('net choices use separate forehand/backhand contacts and crossover steps',()=>{
  const previous=globalThis.document;
  globalThis.document={createElement:()=>({width:0,height:0,getContext:()=>({fillRect(){}})})};
  try{
    const model=createAthlete(THREE,()=>new THREE.Group());
    const wrist=variant=>{
      model.update({swing:.2,shot:'net',lunge:.8,netVariant:variant});
      model.root.updateWorldMatrix(true,true);
      return model.wrists[1].getWorldPosition(new THREE.Vector3());
    };
    const forehand=wrist('正手放网'),backhand=wrist('反手 · 勾对角'),push=wrist('推追身');
    assert.ok(forehand.distanceTo(backhand)>.04);
    assert.ok(forehand.distanceTo(push)>.04);
    const foot=crossover=>{
      model.update({speed:4,time:.2,dt:.02,lateral:2,forward:-1,crossover});
      model.root.updateWorldMatrix(true,true);
      return model.bones['foot.R'].getWorldPosition(new THREE.Vector3());
    };
    const sideStep=foot(false),crossStep=foot(true);
    assert.ok(sideStep.distanceTo(crossStep)>.2);
  }finally{globalThis.document=previous;}
});

test('net drops, brushes, pushes and net kills use distinct torso and racket poses',()=>{
 const previous=globalThis.document;
 globalThis.document={createElement:()=>({width:0,height:0,getContext:()=>({fillRect(){}})})};
 try{
  const model=createAthlete(THREE,()=>new THREE.Group());
  const pose=variant=>{
   model.update({swing:.19,shot:variant.includes('扑')?'netkill':'net',lunge:.82,netVariant:variant});
   model.root.updateWorldMatrix(true,true);
   return {torso:model.bones.spine03.rotation.y,racket:model.racket.getWorldQuaternion(new THREE.Quaternion())};
  };
  const straight=pose('正手放网'),hook=pose('勾对角'),brush=pose('搓网'),push=pose('推追身'),kill=pose('扑球'),backhand=pose('反手封网');
  assert.ok(Math.abs(straight.torso-hook.torso)>.08);
  for(const [name,next] of [['勾对角',hook],['搓网',brush],['推追身',push],['扑球',kill],['反手封网',backhand]])assert.ok(straight.racket.angleTo(next.racket)>.035,`Net pose too similar for ${name}: ${straight.racket.angleTo(next.racket)}`);
  assert.ok(Math.abs(brush.racket.angleTo(push.racket))>.04);
  assert.ok(model.root.matrixWorld.elements.every(Number.isFinite));
 }finally{globalThis.document=previous;}
});

test('overhead avatar loads behind the head, releases through contact and follows through',()=>{
 const previous=globalThis.document;
 globalThis.document={createElement:()=>({width:0,height:0,getContext:()=>({fillRect(){}})})};
 try{
  const model=createAthlete(THREE,()=>new THREE.Group());
  const samples=[.105,.135,.20].map(swing=>{
   model.update({swing,shot:'smash'});
   model.root.updateWorldMatrix(true,true);
   return {chest:model.bones.spine01.rotation.y,hand:model.wrists[1].getWorldPosition(new THREE.Vector3()).toArray()};
  });
  assert.ok(samples[0].chest<samples[1].chest,'shoulder rotation must transfer into the strike');
  assert.ok(samples[2].chest<samples[1].chest,'the strike should continue into recovery');
  for(const pose of samples)assert.ok(pose.hand.every(Number.isFinite));
 }finally{globalThis.document=previous;}
});

test('racket foot follows the contact lane, reaches high finishes and resets after the rally',()=>{
 const previous=globalThis.document;
 globalThis.document={createElement:()=>({getContext:()=>({fillRect(){}})})};
 try{
  const actor=createAthlete(THREE,()=>new THREE.Group());
  const position=part=>part.getWorldPosition(new THREE.Vector3());
  const neutral=position(actor.bones['foot.R']);
  const strike=(x,y,shot)=>{
   actor.resetFeet();
   const contact=[x,y,.45],setup={anticipation:1,shot,lunge:.89,approach:contact};
   for(let frame=0;frame<12;frame++)actor.update({...setup,dt:1/60});
   actor.update({...setup,contact,swing:.135});
   const center=actor.racket.localToWorld(new THREE.Vector3(0,.51,0));
   if(shot==='netkill')assert.ok(center.distanceTo(new THREE.Vector3(...contact))<.10);
   return {foot:position(actor.bones['foot.R']),head:position(actor.head)};
  };
  const right=strike(-.35,2.21,'netkill'),left=strike(.35,2.21,'netkill');
  const low=strike(-.35,.92,'net'),high=strike(-.35,2.56,'netkill');
  assert.ok(left.foot.x-right.foot.x>.33);
  assert.ok(right.head.y-low.head.y>.18&&high.head.y-right.head.y>.10);
  actor.resetFeet();actor.update({dt:0});
  assert.ok(position(actor.bones['foot.R']).distanceTo(neutral)<.01);
 }finally{globalThis.document=previous;}
});

test('moving forecourt, defensive and scissor sequences keep their plants at 30 and 60 fps',()=>{
 const previous=globalThis.document;
 globalThis.document={createElement:()=>({getContext:()=>({fillRect(){}})})};
 try{
  const actor=createAthlete(THREE,()=>new THREE.Group());
  for(const fps of [30,60]){
   actor.resetFeet();
   const location=part=>part.getWorldPosition(new THREE.Vector3());
   let start=0;
   for(const [index,[,,,hit,spanSeconds]] of FOOTWORK_FEEDS.entries()){
    let planted,peak=0,rearTurn=0,span=0,rearLanding;
    for(let i=0;i<spanSeconds*fps;i++){
     const t=i/fps,time=t+start,frame=footworkPreview(time);
     actor.root.position.set(frame.x,frame.jumpHeight,frame.z);
     actor.update({time,dt:1/fps,...frame});actor.root.updateMatrixWorld(true);
     const right=location(actor.bones['foot.R']),left=location(actor.bones['foot.L']);
     if(index===2)rearTurn=Math.min(rearTurn,actor.bones.root.rotation.y);
     peak=Math.max(peak,Math.hypot(frame.x,frame.z));
     if(Math.abs(t-hit)<=.5/fps){
      const tip=actor.racket.localToWorld(new THREE.Vector3(0,.51,0));
      const contact=new THREE.Vector3(...frame.contact).add(actor.root.position);
      if(index!==2&&index!==4){
       const hand=location(actor.bones['wrist.R']),shoulder=location(actor.bones['upperarm01.R']);
       assert.ok(hand.z>shoulder.z+.12,frame.caption+' keep grip in front of chest');
      }
      assert.ok(tip.distanceTo(contact)<.075,frame.caption);
      span=right.distanceTo(left);
      if(index===2)assert.ok(Math.min(right.y,left.y)>.29);
      else{
       assert.ok(Math.min(right.y,left.y)<.075&&Math.max(right.y,left.y)<.12,frame.caption);
       if(index===1)assert.ok(left.x>right.x+1);
       else if(index===5)assert.ok(left.x>right.x+1&&right.z>left.z+.16);
       else if(index===4)assert.ok(right.z>left.z+.48);
       else assert.ok(right.z>left.z+.7);
       planted=index===1?left:right;
      }
     }
     if(index===2&&t>hit&&frame.jumpHeight===0&&t-hit<.36){
      if(!rearLanding){
       assert.ok(left.y<.075&&right.y>left.y+.035,'non-racket shoe lands first');
       rearLanding=left;
      }
      assert.ok(right.z-left.z>.43,'keep the racket leg forward through landing');
      assert.ok(rearLanding.distanceTo(left)<.05,'rear foot supports the first push');
      if(t-hit>.33)assert.ok(right.y<.08,'front shoe takes the load');
     }
     if(planted&&t-hit<.11)assert.ok(planted.distanceTo(index===1?left:right)<.09);
    }
    assert.ok(peak>.9&&Math.hypot(actor.root.position.x,actor.root.position.z)<.01);
    if(index===2)assert.ok(rearLanding&&rearTurn<-.47);
    else if(index===4)assert.ok(span>.60);
    else assert.ok(span>.90);
    start+=spanSeconds;
   }
  }
 }finally{globalThis.document=previous;}
});
