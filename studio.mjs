// A separate set keeps the wardrobe and photo export independent of match
// lighting, projected shadows, arena LOD and the active in-game camera.
export function createStudio(T,gameScene,shuttle){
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
 const stand=scene.children.filter(mesh=>mesh.isMesh);
 // Real court distances in the footwork replay. The demonstration uses
 // the same sole anchors as a rally, so a planted shoe stays on a line.
 const mat=new T.Group();scene.add(mat);
 const surface=(w,h,x,y,z,color)=>{
  const panel=new T.Mesh(new T.BoxGeometry(w,h,.014),new T.MeshStandardMaterial({color,roughness:.84}));
  panel.rotation.x=-Math.PI/2;panel.position.set(x,y-.007,z);mat.add(panel);
 };
 surface(6.18,6.12,0,-.024,0,'#103f39');
 surface(6.15,6.09,0,-.012,0,'#fbc850');
 surface(6.12,6.06,0,0,0,'#257663');
 for(const x of [-2.59,2.59])surface(.033,6.06,x,.001,0,'#d9f4cc');
 surface(5.18,.034,0,.001,1.65,'#d9f4cc');
 surface(.03,4.68,0,.001,-.69,'#d9f4cc');
 const discMap=document.createElement('canvas');discMap.width=discMap.height=128;
 const ctx=discMap.getContext('2d'),gradient=ctx.createRadialGradient(64,64,3,64,64,64);
 gradient.addColorStop(0,'#1649409a');gradient.addColorStop(.64,'#1649405a');gradient.addColorStop(1,'#16494000');
 ctx.fillStyle=gradient;ctx.fillRect(0,0,128,128);
 const shadow=new T.Mesh(new T.PlaneGeometry(2.54,2.54),new T.MeshBasicMaterial({map:new T.CanvasTexture(discMap),transparent:true,depthWrite:false}));
 shadow.rotation.x=-Math.PI/2;shadow.position.y=-.096;scene.add(shadow);
 const feed=shuttle.clone(),down=new T.Vector3(0,-1,0),path=new T.Vector3();
 feed.scale.setScalar(1.46);scene.add(feed);
 function render(presentation,avatar,state,photo=false,ball=null){
  const w=innerWidth,h=innerHeight,narrow=w<=760,close=state.inspectDistance<2;
  const onCourt=state.inspectPose==='run';
  for(const m of stand)m.visible=!onCourt;
  mat.visible=onCourt;shadow.visible=!onCourt;
  feed.visible=Boolean(onCourt&&ball&&!close&&!photo);
  if(feed.visible){
   path.set(ball.vx,ball.vy,ball.vz).normalize();
   feed.quaternion.setFromUnitVectors(down,path);
   feed.position.set(ball.x,ball.y,ball.z).addScaledVector(path,-.029);
  }
  const moving=['smash','run','swing','lunge','pounce'].includes(state.inspectPose);
  const yaw=state.inspectYaw??.16,pitch=state.inspectPitch??.052;
  const shiftX=photo||narrow?0:Math.min(w*.315,398)*.36;
  const shiftY=photo?0:narrow?Math.min(128,h*.161):h*.045;
  const d=(state.inspectDistance||3.9)*(moving&&!close?(onCourt?1.31:1.17):1)*(narrow&&!photo?1.55:1);
  const focus=avatar.head.getWorldPosition(new T.Vector3());
  const mix=T.MathUtils.smoothstep(state.inspectDistance||3.9,1.2,3.45);
  focus.y+=.025;
  const base=avatar.root.position;
  focus.lerp(onCourt?new T.Vector3(base.x*(narrow?.92:.80),1.10+.42*base.y,base.z*.88):new T.Vector3(0,moving?1.21:.984,0),mix);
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
 if(pose==='run')return footworkPreview(time);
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

// Six linked feeds. Each return takes the athlete through base straight
// into the next split, without a reset or a pause between repetitions.
export const FOOTWORK_FEEDS=[
 // caption, displacement, hit time, length, local contact, stroke
 ['正手上网',-1.15,1.48,.60,1.32,[-.66,1.06,.96],'net'],
 ['侧向接杀',.96,.20,.40,.91,[1.03,.94,.44],'drive'],
 ['侧身后退',-.94,-1.44,.73,1.62,[-.29,2.18,.31],'smash'],
 ['反手上网',1.26,1.29,.61,1.34,[.68,1.04,.88],'netcross'],
 ['并步封网',-.73,1.34,.52,1.14,[-.43,1.96,.54],'netkill'],
 ['急停反抽',-1.19,-.18,.52,1.06,[-.96,1.28,.58],'drive'],
];
export const FOOTWORK_LOOP=FOOTWORK_FEEDS.reduce((n,row)=>n+row[4],0);
export function footworkPreview(time){
 let t=time%FOOTWORK_LOOP,index=0;
 while(index<FOOTWORK_FEEDS.length-1&&t>=FOOTWORK_FEEDS[index][4])t-=FOOTWORK_FEEDS[index++][4];
 const [caption,dx,dz,hit,span,contact,shot]=FOOTWORK_FEEDS[index];
 const block=shot==='drive',back=shot==='smash',kill=shot==='netkill';
 const ramp=(from,to)=>{
  const u=Math.min(1,Math.max(0,(t-from)/(to-from)));
  return {s:u*u*(3-2*u),rate:6*u*(1-u)/(to-from)};
 };
 // Short acceleration, longer travel at speed, then a distinct last plant.
 const traverse=(start,end,accel,stop)=>{
  const u=Math.max(0,Math.min(1,(t-start)/(end-start))),left=1-u;
  const vmax=1/(1-(accel+stop)*.5);
  if(u<accel)return {s:.5*u*u*vmax/accel,rate:u*vmax/accel/(end-start)};
  if(left<stop)return {s:1-.5*left*left*vmax/stop,rate:left*vmax/stop/(end-start)};
  return {s:vmax*(u-.5*accel),rate:vmax/(end-start)};
 };
 // A short step in the wrong direction forces a real braking plant on the last feed.
 const cut=index===5;
 const check=cut?ramp(.02,.145):{s:0,rate:0};
 const out=traverse(cut?.145:.10,hit+(back?.072:.024),.23,back?.61:.34);
 const home=traverse(hit+(back?.282:.092),span-.022,.24,.31);
 const s=out.s-home.s,rate=out.rate-home.rate;
 const age=t-hit;
 const jumpHeight=back?Math.max(0,.30-4.905*age*age):0;
 const wrongFoot=cut?.127:0;
 const lateral=dx*rate+wrongFoot*(check.rate-out.rate),forward=dz*rate;
 const arm=back?.15:block?.075:.091,finish=back?.33:block?.212:.229;
 const swing=age<=-arm||age>=finish?0:age<=0?.135*(1+age/arm):.135+.415*age/finish;
 const height=ramp(.139,hit-.24).s*(1-ramp(hit-.145,hit).s);
 const lunge=back?0:ramp(hit-(block?.21:.24),hit-.034).s*(1-ramp(hit+.064,hit+.248).s);
 const flight=age<0?(back?-7:block?-12:-5.5):(back?24:block?12:kill?14:5.2);
 const vertical=age<0?(back?-4.5:block?-2.7:-1.87):(back?-4.4:kill?-2.1:block?2.5:3.55);
 const sideways=age<0?dx*.88:shot==='netcross'?-3:-dx*1.34;
 const ball=Math.abs(age)<(age<0?.31:.23)?{
  x:dx+contact[0]+sideways*age,y:contact[1]+(back?.30:0)+vertical*age-4.905*age*age,
  z:dz+contact[2]+flight*age,vx:sideways,vy:vertical-9.81*age,vz:flight
 }:null;
 return {x:dx*s+wrongFoot*(check.s-out.s),z:dz*s,lateral,forward,speed:Math.hypot(lateral,forward),shot,
   approach:lunge?contact:null,contact:swing>0?contact:null,
   swing,lunge,defense:block?1:0,anticipation:.86,
   splitTime:t-.067,threat:block?1:.1,lookY:ball?.y??(back?3.2:1.6),lookX:dx*s,
   crossover:back?height:0,overheadReady:back?height:0,jumpHeight,
   landing:back?Math.sin(Math.PI*ramp(hit+.248,hit+.426).s):0,
   scissor:back?Math.min(1,Math.max(-1,age/.247)):null,caption,ball};
}
