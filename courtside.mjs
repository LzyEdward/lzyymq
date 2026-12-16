import {sculpt} from './sculpt.mjs';

// The inside face of each barrier is at ±6.85 m. Keep all moving equipment
// off the playing mat and clear of the two service lanes.
export function courtside(T,scene,judgeX,judgeZ){
 const group=new T.Group();group.name='Match officials and TV crew';scene.add(group);
 const props=sculpt(T,group,'Tripods, seats, flight cases and cables');
 const navy='#152039',slate='#32445a',steel='#8197a3',white='#efefe8',teal='#10736e',gold='#fcbf44';
 const black='#151c29',skin=['#cb9677','#a66a52','#e4b598','#bf795b'];
 // Reuse one contact-shadow texture even on the low-cost render path.
 const contact=[];
 function shade(x,z,w,d){contact.push({x,z,w,d});}
 const pivots=[],up=new T.Vector3(0,1,0);
 const seated=(x,z,yaw,k,chair=true)=>{
  shade(x,z+.15,1.06,1.16);
  const uniform=k===0?'#125c76':k%2?teal:'#124657',tone=skin[k%4];
  const body=sculpt(T,group,'Official '+k,[x,.49,z]);
  if(chair){
   body.box(navy,[0,-.04,0],[.465,.051,.44]);body.box(navy,[0,.167,-.216],[.465,.385,.04],[-.11,0,0]);
   for(const s of [-1,1])for(const t of [-1,1])body.rod(slate,[s*.2,-.04,t*.172],[s*.226,-.481,t*.202],.017);
  }
  body.ball(navy,[0,.09,0],[.179,.115,.147]);
  body.cone(uniform,[0,.295,.028],.184,.149,.366,[-.01,0,0]);
  body.ball(uniform,[0,.45,.048],[.215,.091,.135]);
  body.cone(white,[0,.519,.057],.084,.1,.038);
  body.cone(tone,[0,.55,.064],.056,.063,.102);
  body.box(white,[.092,.409,.193],[.059,.036,.009]);
  body.box(gold,[.084,.412,.2],[.028,.021,.006]);
  for(const s of [-1,1]){
   body.rod(navy,[s*.088,.084,.034],[s*.135,.029,.35],.096,.075);
   body.ball(navy,[s*.135,.029,.35],[.074,.076,.073]);
   body.rod(navy,[s*.135,.029,.35],[s*.156,-.39,.327],.069,.048);
   body.ball(black,[s*.156,-.423,.374],[.065,.053,.136]);
   body.ball(steel,[s*.156,-.464,.374],[.065,.015,.136]);
   body.rod(uniform,[s*.161,.462,.054],[s*.201,.306,.123],.073,.059);
   body.rod(white,[s*.199,.32,.118],[s*.201,.306,.123],.06);
   body.ball(uniform,[s*.161,.452,.059],[.076,.072,.075]);
   body.rod(tone,[s*.201,.306,.123],[s*.211,.222,.143],.048,.037);
   body.rod(tone,[s*.211,.222,.143],[s*.127,.136,.305],.041,.027);
   body.ball(tone,[s*.119,.132,.31],[.048,.031,.056]);
  }
  body.finish().rotation.y=yaw;
  const face=sculpt(T,group,'Official gaze '+k,[x+.064*Math.sin(yaw),1.041,z+.064*Math.cos(yaw)]);
  face.ball(tone,[0,.102,.025],[.088,.119,.094]);
  face.ball(black,[0,.167,.003],[.095,.075,.106]);
  face.ball(tone,[0,.094,.111],[.014,.022,.019]);
  face.ball('#7b4337',[0,.054,.108],[.021,.003,.004]);
  for(const s of [-1,1]){
   face.ball(tone,[s*.085,.099,.014],[.014,.025,.018]);
   face.ball(black,[s*.036,.119,.113],[.009,.005,.004]);
   face.rod(black,[s*.019,.139,.115],[s*.055,.138,.101],.003);
  }
  if(k===0){
   face.curve(black,[[-.095,.105,0],[-.074,.212,0],[0,.241,0],[.083,.207,0],[.096,.105,0]],.009);
   for(const s of [-1,1])face.ball(slate,[s*.095,.108,.01],[.019,.039,.038]);
   face.curve(black,[[.097,.095,.027],[.086,.054,.084],[.036,.048,.128]],.004);
  }
  const head=face.finish();head.rotation.y=yaw;pivots.push({object:head,yaw});
 };
 seated(judgeX,judgeZ,1.46,0,false);
 for(const s of [-1,1]){
  seated(s*3.06,-8.98,-s*.16,s===1?1:2);
  seated(s*6.02,-8.82,-s*.1,s===1?3:4);
  shade(s*6.0,-8.15,2.05,1.12);
  shade(s*5.8,-10.52,5.33,1.36);
  const x=s*5.94,z=s===1?1.84:2.71;
  shade(x,z,1.46,1.44);
  for(let j=0;j<3;j++){
   const a=j*Math.PI*2/3,foot=[x+.425*Math.cos(a),.028,z+.425*Math.sin(a)];
   shade(foot[0],foot[2],.29,.2);
   props.rod(steel,[x,1.29,z],foot,.026,.02);
   props.rod(black,[x,1.29,z],foot.map((v,i)=>(v+[x,1.29,z][i])*.5),.037);
   props.ball(black,foot,[.072,.032,.062]);
  }
  props.cone(black,[x,1.25,z],.124,.08,.176);
  const rig=sculpt(T,group,'Court tracking TV camera',[x,1.34,z]);
  rig.box(slate,[0,.11,0],[.29,.249,.416]);
  rig.box(black,[0,.13,-.216],[.26,.182,.028]);
  rig.box('#355878',[0,.13,-.235],[.233,.147,.018]);
  rig.box(black,[0,.276,0],[.037,.032,.30]);
  rig.box(black,[0,.24,-.102],[.034,.055,.029]);
  for(const [a,b,r,c] of [[.188,.31,.116,black],[.31,.43,.106,white],[.43,.46,.117,navy],[.46,.54,.128,black],[.54,.551,.103,'#264962']])
   rig.rod(c,[0,.11,a],[0,.11,b],r,r,18);
  rig.box('#ff4231',[0,.24,.19],[.089,.038,.036]);
  const camera=rig.finish(),yaw=-s*2.01;camera.rotation.y=yaw;
  pivots.push({object:camera,yaw});
  props.curve(black,[[x,1.33,z],[x+.13*s,.91,z],[x+.056*s,.04,z],[x+.46*s,.02,z+.38],[s*6.55,.02,z+1.08],[s*6.55,.02,z+1.95]],.011);
  for(let j=0;j<(s===1?1:2);j++){
   const cx=s*(6.18-.52*j),cz=(s===1?4.22:4.67)+.1*j;
   shade(cx,cz,1.13,1.2);
   props.box(slate,[cx,.248,cz],[.46,.423,.59]);
   for(const y of [.075,.39,.456])props.box(steel,[cx,y,cz],[.475,.018,.61]);
   props.box(black,[cx,.265,cz+.301],[.16,.059,.022]);
   props.box(gold,[cx-.12,.149,cz+.299],[.114,.039,.018]);
   for(const sx of [-1,1])for(const sz of [-1,1])props.ball(black,[cx+sx*.169,.042,cz+sz*.251],[.047,.043,.038],undefined,10);
   for(const l of [-1,1])props.box(steel,[cx+l*.219,.266,cz+.299],[.022,.397,.02]);
  }
  for(let j=0;j<3;j++){
   const bx=s*(5.5+.114*j);
   props.cone('#75cae2',[bx,.904,-8.23],.032,.039,.205);
   props.cone(white,[bx,.91,-8.23],.04,.04,.074);
   props.cone('#12659b',[bx,1.018,-8.23],.023,.023,.037);
  }
 }
 shade(4.8,-.15,1.66,1.72);
 if(typeof document!=='undefined'){
  const atlas=document.createElement('canvas');atlas.width=atlas.height=64;
  const ctx=atlas.getContext('2d'),g=ctx.createRadialGradient(32,32,4,32,32,32);
  g.addColorStop(0,'#020716db');g.addColorStop(.46,'#02071690');g.addColorStop(1,'#01061700');
  ctx.fillStyle=g;ctx.fillRect(0,0,64,64);
  const mesh=new T.InstancedMesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({
   map:new T.CanvasTexture(atlas),depthWrite:false,transparent:true,opacity:.74
  }),contact.length);
  const d=new T.Object3D();d.rotation.x=-Math.PI/2;
  contact.forEach(({x,z,w,d:depth},i)=>{
   d.scale.set(w,depth,1);d.position.set(x,.005,z);d.updateMatrix();mesh.setMatrixAt(i,d.matrix);
  });
  group.add(mesh);
 }
 const fixed=props.finish();fixed.castShadow=false;
 const target=new T.Vector3();
 return (ball,dt)=>{
  if(!ball)return;
  const ease=1-Math.exp(-dt*6);
  for(const {object,yaw} of pivots){
   target.copy(ball).sub(object.position).applyAxisAngle(up,-yaw);
   const turn=T.MathUtils.clamp(Math.atan2(target.x,target.z),-.71,.71);
   const tilt=T.MathUtils.clamp(-Math.atan2(target.y,Math.hypot(target.x,target.z)),-.41,.24);
   object.rotation.order='YXZ';
   object.rotation.y+=(yaw+turn-object.rotation.y)*ease;
   object.rotation.x+=(tilt-object.rotation.x)*ease;
  }
 };
}
