import {strokeTiming} from './controls.mjs';
import {movementResponse} from './player-movement.mjs';
// Seconds and camera-local metres. Motion never slows the simulation.
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const smooth=t=>t*t*(3-2*t);
// C1 keyframe curves carry momentum through contact. Smoothstep on every
// segment made the racket stop at the very instant it should strike fastest.
function keyCurve(keys,index,elapsed,property,gain){
 const a=keys[index-1],b=keys[index],duration=b[0]-a[0],u=clamp((elapsed-a[0])/duration,0,1),u2=u*u,u3=u2*u;
 const tangent=i=>{
  if(i===0||i===keys.length-1)return [0,0,0];
  const before=keys[i-1],after=keys[i+1],here=keys[i],slope=after[1][property].map((x,k)=>(x-before[1][property][k])/(after[0]-before[0]));
  // Bound tangents by adjacent segment speeds; a rescue contact must not
  // fling a Hermite overshoot toward the near plane or away from the arm.
  const speed=p=>Math.hypot(...p[1][property].map((x,k)=>x-here[1][property][k]))/Math.abs(p[0]-here[0]);
  const cap=Math.min(speed(before),speed(after))*1.5,length=Math.hypot(...slope),scale=Math.min(gain,cap/Math.max(length,1e-9));
  return slope.map(x=>x*scale);
 };
 const ma=tangent(index-1),mb=tangent(index);
 return a[1][property].map((x,k)=>(2*u3-3*u2+1)*x+(u3-2*u2+u)*duration*ma[k]+(-2*u3+3*u2)*b[1][property][k]+(u3-u2)*duration*mb[k]);
}
// Left hand pinches the feather skirt before the toss, then withdraws without
// following the airborne shuttle. Returns camera-local offset from the cork.
export function serveSupportPose({phase='serve',elapsed=0,swing=0}={}){
 const serving=phase==='serve'||phase==='serving',after=phase==='rally'&&swing>=.2&&swing<.37;
 if(!serving&&!after)return null;
 const release=phase==='serving'?clamp((elapsed-.025)/.15,0,1):after?1:0;
 const withdraw=smooth(release),rotation=[-.10-withdraw*.12,-.26,-.20-withdraw*.20];
 return {offset:[-.018-withdraw*.15,.042-withdraw*.18,.012+withdraw*.045],rotation,release,relaxation:withdraw};
}
// The non-racket hand balances the body instead of vanishing after the serve.
// Kept below/left of the shuttle lane; this never rotates the player's camera.
export function readySupportPose({elapsed=0,kind='clear',speed=0,time=0,lateral=0}={}){
 const stroke=elapsed>0?Math.sin(Math.PI*clamp(elapsed/.46,0,1))**2:0;
 const overhead=['clear','smash','drop','slicesmash','slicedrop'].includes(kind),net=['net','netcross','push','netkill'].includes(kind);
 const move=clamp(speed/5.25,0,1),beat=Math.sin(time*6)*move;
 return {position:[-.24-stroke*(overhead?.09:.04)-clamp(lateral,-5,5)*.002,-.67+stroke*(overhead?.24:net?.10:.08)+beat*.006,-.58-stroke*(overhead?.08:.04)],rotation:[-.12-stroke*.12,.12+stroke*.14,.24+stroke*(overhead?.31:.14)],relaxation:1};
}
// Resolve the feather pinch to an absolute camera-local hand origin and blend
// continuously into the balancing hand before the serve animation expires.
export function supportHandPose({phase='rally',elapsed=0,swing=0,kind='clear',cork=null,speed=0,time=0,lateral=0}={}){
 const ready=readySupportPose({elapsed:swing,kind,speed,time,lateral});
 const hold=serveSupportPose({phase,elapsed,swing:kind==='serve'?swing:0});
 if(!hold||!cork)return ready;
 const [rx,ry,rz]=hold.rotation;
 // XYZ Euler rotation applies Z, Y, X to the mirrored left-hand pinch point.
 let x=.023*Math.cos(rz)-.137*Math.sin(rz),y=.023*Math.sin(rz)+.137*Math.cos(rz),z=.018;
 const xx=x*Math.cos(ry)+z*Math.sin(ry),zz=-x*Math.sin(ry)+z*Math.cos(ry);x=xx;z=zz;
 const yy=y*Math.cos(rx)-z*Math.sin(rx);z=y*Math.sin(rx)+z*Math.cos(rx);y=yy;
 const position=cork.map((n,i)=>n+hold.offset[i]-[x,y,z][i]);
 const age=phase==='rally'?swing:phase==='serving'?elapsed:0;
 const blend=smooth(clamp((age-.175)/.185,0,1));
 return {position:position.map((n,i)=>n+(ready.position[i]-n)*blend),rotation:hold.rotation.map((n,i)=>n+(ready.rotation[i]-n)*blend),relaxation:hold.relaxation};
}
export function swingPose({elapsed=0,kind='clear',contact=null,contactTime=.095,armed=false,time=0,speed=0,power=0}={}){
 const idle={position:[.32,-.42,-.86],rotation:[.12,-.10,-.10]};
 if(elapsed<=0){idle.position[1]+=armed?.035:0;idle.position[0]+=Math.sin(time*6)*Math.min(speed,5)*.0012;idle.position[1]+=Math.cos(time*12)*Math.min(speed,5)*.001;return idle;}
 const slice=kind==='slicesmash'||kind==='slicedrop';
 const overhead=kind==='clear'||kind==='smash'||kind==='drop'||slice,serve=kind==='serve',under=kind==='lift'||serve,drive=kind==='drive',netPlay=kind==='net'||kind==='netcross'||kind==='push'||kind==='netkill';
 const backhand=contact&&contact[0]<-.15;
 const rotation=backhand?[.20,.12,.32]:kind==='net'?[.04,-.28,-.72]:kind==='netcross'?[.10,-.34,-.58]:kind==='push'?[.16,-.30,-.34]:kind==='netkill'?[.42,-.10,-.66]:kind==='drop'?[.18,-.13,-.34]:overhead?[.30,-.08,-.42]:under?[-.48,-.12,.12]:drive?[.05,-.2,-.18]:[.10,-.08,-.12];
 if(backhand&&netPlay){
  const face={net:[.02,.27,.57],netcross:[.06,-.18,.63],push:[.18,.09,.36],netkill:[.47,.05,.48]};
  rotation.splice(0,3,...face[kind]);
 }
 if(slice){rotation[1]+=.48;rotation[2]+=.25;}
 // Rotate the sweet-spot offset using XYZ Euler, without a Three.js dependency.
 const head=[0,.4896,0],rx=rotation[0],ry=rotation[1],rz=rotation[2];
 let x=-head[1]*Math.sin(rz),y=head[1]*Math.cos(rz),z=0;
 const xx=x*Math.cos(ry)+z*Math.sin(ry),zz=-x*Math.sin(ry)+z*Math.cos(ry);x=xx;z=zz;
 const yy=y*Math.cos(rx)-z*Math.sin(rx);z=y*Math.sin(rx)+z*Math.cos(rx);y=yy;
 const at=contact||[.28,overhead?.05:-.12,-1.12];
 const hit={position:[at[0]-x,at[1]-y,at[2]-z],rotation};
 const prep={position:serve?[.36,-.62,-.70]:kind==='net'?[.48,-.24,-.68]:kind==='netcross'?[.52,-.20,-.7]:kind==='push'?[.56,-.30,-.74]:kind==='netkill'?[.42,-.08,-.70]:kind==='drop'?[.44,-.14,-.68]:drive?[.54,-.34,-.76]:overhead?[.45,-.17,-.70]:under?[.39,-.60,-.77]:[.45,-.39,-.72],rotation:serve?[-.22,.22,.78]:kind==='net'?[.24,.18,-.82]:kind==='netcross'?[.20,.30,-.68]:kind==='push'?[.12,.32,-.46]:kind==='netkill'?[-.28,.18,-.9]:kind==='drop'?[-.72,.14,-.68]:drive?[-.04,.36,.1]:overhead?[-.8,.22,-.85]:under?[-.35,.12,.48]:[.05,.28,.3]};
 const follow={position:kind==='net'?[.16,-.35,-.98]:kind==='netcross'?[.12,-.38,-.98]:kind==='push'?[.10,-.42,-1.00]:kind==='netkill'?[.02,-.45,-.96]:kind==='drop'?[.08,-.40,-.91]:drive?[.08,-.38,-.97]:overhead?[-.07,-.47,-.93]:under?[.06,-.27,-1.04]:[-.02,-.42,-1.02],rotation:kind==='net'?[.58,-.08,-1.02]:kind==='netcross'?[.66,.20,-.86]:kind==='push'?[.35,-.22,-.66]:kind==='netkill'?[.82,-.15,-1.12]:kind==='drop'?[.62,-.08,-.88]:drive?[.22,-.3,-.48]:overhead?[1.05,-.20,-1.32]:under?[.25,-.4,-.6]:[.5,-.3,-.9]};
 if(backhand){prep.position=[-.2,-.26,-.77];prep.rotation=[-.1,-.15,.65];follow.position=[.34,-.49,-1.02];follow.rotation=[.65,.25,.5];}
 // Drops disguise the same overhead preparation, then decelerate; slices
 // brush across the cork with an open face and a lateral follow-through.
 if(kind==='drop'||kind==='slicedrop'){prep.rotation=[-.84,.18,-.78];prep.position=[.44,-.10,-.69];follow.rotation=[.46,.03,-.60];}
 if(slice){prep.rotation[1]+=.22;follow.position=[-.23,kind==='slicesmash'?-.48:-.33,-.92];follow.rotation=[kind==='slicesmash'?.95:.48,-.48,-.74];}
 if(kind==='net'||kind==='netcross'){
  const lane=backhand?-1:1,hook=kind==='netcross';
  // Both touches show an open face, then the hook turns across the incoming cork.
  prep.position=[at[0]-x+lane*.055,at[1]-y-.045,at[2]-z+.13];
  prep.rotation=[.12,lane*.29,-lane*.63];
  follow.position=[at[0]-x-lane*(hook?.145:.035),at[1]-y+(hook?.03:.065),at[2]-z-(hook?.06:.035)];
  follow.rotation=hook?[.21,-lane*.49,-lane*.42]:[.31,lane*.12,-lane*.84];
 }
 if(kind==='push'){
  const lane=backhand?-1:1;
  prep.position=[lane*.28,-.28,-.78];prep.rotation=[.04,lane*.19,-lane*.24];
  follow.position=[at[0]-x+lane*.025,at[1]-y+.025,at[2]-z-.15];
  follow.rotation=[.22,-lane*.14,-lane*.38];
 }
 // The tape-facing contact stays fixed. Change only the load and release.
 const side=backhand?-1:1;
 if(kind==='clear'){
  prep.position=[side*.38,-.09,-.68];prep.rotation=[-.96,side*.31,-side*.64];
  follow.position=[side*.09,-.21,-1.02];follow.rotation=[.64,-side*.11,-side*.94];
 }else if(kind==='smash'){
  prep.position=[side*.50,-.13,-.64];prep.rotation=[-1.06,side*.26,-side*.94];
  follow.position=[-side*.17,-.57,-.89];follow.rotation=[1.2,-side*.27,-side*1.43];
 }else if(kind==='drive'){
  prep.position=[side*.47,-.27,-.79];prep.rotation=[-.05,side*.64,-side*.18];
  follow.position=[-side*.04,-.27,-1.02];follow.rotation=[.16,-side*.56,-side*.37];
 }else if(kind==='slicedrop'||kind==='slicesmash'){
  prep.position=[side*.34,-.16,-.70];prep.rotation=[-.77,side*.51,-side*.77];
  follow.position[0]=side*(kind==='slicedrop'?-.29:-.24);follow.rotation[1]=-side*.69;follow.rotation[2]*=side;
 }else if(kind==='drop'){
  prep.position[0]*=side;prep.rotation[2]*=side;
  follow.position=[side*.23,-.23,-.98];follow.rotation=[.36,side*.13,-side*.34];
 }
 if(power>.8){follow.position[1]-=.055;follow.rotation[0]+=.14;}
 const prepTime=contactTime<.07?Math.max(.012,contactTime*.48):.048;
 const hitTime=Math.max(prepTime+.01,contactTime);
 const recovery=strokeTiming(kind).recovery;
 const followTime=Math.max(hitTime+.065,recovery*.56-power*.012),recoverTime=Math.max(followTime+.085,recovery);
 const keys=[[0,idle],[prepTime,prep],[hitTime,hit],[followTime,follow],[recoverTime,idle]];
 const momentum=kind==='smash'||kind==='slicesmash'||kind==='netkill'?.9:kind==='drop'||kind==='slicedrop'?.48:netPlay?.56:.72;
 for(let i=1;i<keys.length;i++)if(elapsed<=keys[i][0])return {position:keyCurve(keys,i,elapsed,'position',momentum),rotation:keyCurve(keys,i,elapsed,'rotation',momentum)};
 return idle;
}

export function moveVelocity(current,desired,dt,settings){
 // Respond to a tap within the first simulation tick. Brake faster than
 // the initial push so releasing one arrow during a cut sheds the old axis.
 return movementResponse(current,desired,dt,settings??{acceleration:1,braking:1,turn:1,assistance:1});
}

// Small vestibular motion with a trace of body weight. The camera itself is
// damped by the game loop; this offset supplies the stride and lean cues.
export function groundedCameraOffset({speed=0,lateral=0,forward=0,phase=0,intensity=1}={}){
 const weight=Math.min(1,Math.max(0,speed/5.25))*Math.max(0,Math.min(1,intensity));
 return {
  x:(lateral===0?0:-lateral*.026*intensity)+Math.sin(phase)*weight*.006,
  y:Math.sin(phase*2)*weight*.012,
  z:forward===0?0:-forward*.026*intensity,
  roll:lateral===0?0:clamp(-lateral*.0022,-.018,.018)*intensity,
 };
}
