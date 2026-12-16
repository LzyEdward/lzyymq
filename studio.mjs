// A separate set keeps the wardrobe and photo export independent of match
// lighting, projected shadows, arena LOD and the active in-game camera.
export function createStudio(T,gameScene){
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(37,1,.035,30);
 const canvas=document.createElement('canvas');canvas.width=canvas.height=768;
 const c=canvas.getContext('2d'),bg=c.createRadialGradient(328,236,18,340,295,560);
 bg.addColorStop(0,'#fffdf2');bg.addColorStop(.56,'#e5f0e8');bg.addColorStop(1,'#b6d8ce');
 c.fillStyle=bg;c.fillRect(0,0,768,768);
 scene.background=new T.CanvasTexture(canvas);scene.background.colorSpace=T.SRGBColorSpace;
 scene.environment=gameScene.environment;scene.environmentIntensity=.41;
 scene.add(new T.HemisphereLight('#fffdf3','#ffdfc4',1.16));
 for(const [tint,power,x,y,z] of [['#fff4e0',1.84,-3,5,4],['#c1ecff',1.2,4,2,2],['#edfff8',2.45,1,4,-4]]){
  const light=new T.DirectionalLight(tint,power);light.position.set(x,y,z);scene.add(light);
 }
 function disk(r,y,tint,height){
  const m=new T.Mesh(new T.CylinderGeometry(r,r,height,112),new T.MeshStandardMaterial({color:tint,roughness:.74}));
  m.position.y=y-height/2;scene.add(m);
 }
 disk(.968,-.041,'#255954',.047);disk(.976,-.03,'#f3c65f',.015);disk(.98,0,'#f3fbeb',.034);
 const lines=new T.MeshBasicMaterial({color:'#91c3af'});
 for(const [radius,width] of [[.885,.004],[.904,.009]]){
  const ring=new T.Mesh(new T.RingGeometry(radius,radius+width,112),lines);
  ring.rotation.x=-Math.PI/2;ring.position.y=.001;scene.add(ring);
 }
 const discMap=document.createElement('canvas');discMap.width=discMap.height=128;
 const ctx=discMap.getContext('2d'),gradient=ctx.createRadialGradient(64,64,3,64,64,64);
 gradient.addColorStop(0,'#1649409a');gradient.addColorStop(.64,'#1649405a');gradient.addColorStop(1,'#16494000');
 ctx.fillStyle=gradient;ctx.fillRect(0,0,128,128);
 const shadow=new T.Mesh(new T.PlaneGeometry(2.54,2.54),new T.MeshBasicMaterial({map:new T.CanvasTexture(discMap),transparent:true,depthWrite:false}));
 shadow.rotation.x=-Math.PI/2;shadow.position.y=-.096;scene.add(shadow);
 function render(presentation,avatar,state,photo=false){
  const w=innerWidth,h=innerHeight,narrow=w<=760,close=state.inspectDistance<2;
  const moving=['smash','run','swing','lunge','pounce'].includes(state.inspectPose);
  const yaw=state.inspectYaw??.16,pitch=state.inspectPitch??.052;
  const shiftX=photo||narrow?0:Math.min(w*.315,398)*.36;
  const shiftY=photo?0:narrow?Math.min(128,h*.161):h*.045;
  const d=(state.inspectDistance||3.9)*(moving&&!close?1.17:1)*(narrow&&!photo?1.55:1);
  const focus=avatar.head.getWorldPosition(new T.Vector3());
  const mix=T.MathUtils.smoothstep(state.inspectDistance||3.9,1.2,3.45);
  focus.y+=.025;
  focus.lerp(new T.Vector3(0,moving?1.21:.984,0),mix);
  camera.position.set(focus.x+Math.sin(yaw)*d,focus.y+pitch*d,focus.z+Math.cos(yaw)*d);
  camera.lookAt(focus);camera.setViewOffset(w,h,shiftX,shiftY,w,h);camera.updateProjectionMatrix();
  const racket=avatar.racket;racket.visible=!close;
  scene.add(avatar.root);
  try{presentation.render(scene,camera)}finally{racket.visible=true;gameScene.add(avatar.root)}
 }
 return {render};
}

export function posePreview(pose,time){
 const cycle=time%2.6,window=(start,end)=>Math.max(0,Math.min(1,(cycle-start)/(end-start)));
 if(pose==='smash'){
  const progress=window(.55,1.27),jump=1.76*progress*(1-progress);
  return {shot:'smash',swing:.55*window(.71,1.52),jumpHeight:jump,scissor:progress*2-1,
   overheadReady:window(0,.41)*(1-window(.61,.82)),lookY:1.6+1.3*window(0,.55)*(1-window(.91,1.24)),landing:Math.sin(window(1.27,1.76)*Math.PI)};
 }
 if(pose==='lunge')return {shot:'netcross',netVariant:'正手勾对角',lunge:Math.sin(Math.PI*window(.28,1.89)),swing:.55*window(.83,1.66),lookY:.9};
 const side=Math.floor(time/2.6)%2?1:-1;
 if(pose==='run'){
  const shuffle=Math.sin(Math.PI*window(.13,.94)),chase=Math.sin(Math.PI*window(.81,1.54));
  const recover=Math.sin(Math.PI*window(1.57,2.50));
  const lateral=side*(4.26*shuffle+1.45*chase-4.51*recover),forward=4.65*chase-3.30*recover;
  return {speed:Math.hypot(lateral,forward),forward,lateral,split:1-window(0,.32),crossover:recover,
   lunge:.73*Math.sin(Math.PI*window(1.14,1.89)),approach:[side*.5,1.16,.78],anticipation:.70,lookX:side*shuffle,inPlace:true};
 }
 if(pose==='pounce'){
  const chase=Math.sin(Math.PI*window(.2,.97)),recover=Math.sin(Math.PI*window(1.43,2.30));
  const contact=[side*.38,2.02,.60];
  return {shot:'netkill',netVariant:'扑球',speed:3.8*chase+3.1*recover,forward:3.8*chase-3.1*recover,
   split:1-window(0,.34),approach:contact,contact,swing:.55*window(.85,1.64),
   lunge:.95*Math.sin(Math.PI*window(.56,1.62)),anticipation:.75,lookY:2.13,lookX:side*.7,inPlace:true};
 }
 if(pose==='swing')return {shot:['drive','clear','slicedrop'][Math.floor(time/1.4)%3],swing:Math.min(.55,(time%1.4)*.73)};
 if(pose==='cheer')return {celebration:Math.sin(Math.PI*window(0,2.28)),fist:.35*Math.sin(Math.PI*window(0,.53))};
 return {lookY:1.64,lookX:.16};
}
