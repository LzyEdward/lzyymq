// One action map is shared by keyboard input and the playable control checks.
export function keyCommand(code){
 if(code==='Space'||code==='KeyQ')return {action:'jump'};
 if(code==='Digit0'||code==='Numpad0')return {action:'hit',kind:'netkill'};
 if(code==='KeyI')return {action:'hit',kind:'drive'};
 if(code==='KeyJ')return {action:'hit',kind:'auto'};
 if(code==='KeyK')return {action:'hit',kind:'clear'};
 if(code==='KeyE')return {action:'hit',kind:'drop'};
 if(code==='KeyL')return {action:'hit',kind:'smash'};
 if(code==='KeyU')return {action:'hit',kind:'lift'};
 const number=/^(?:Digit|Numpad)([1-9])$/.exec(code);
 return number?{action:'hit',kind:NUMBER_STROKES[Number(number[1])-1]}:null;
}
export const NUMBER_STROKES=Object.freeze(['drive','clear','drop','smash','net','push','netcross','slicesmash','slicedrop']);

export function pointerCommand(button){
 return button===0?{action:'hit',kind:'auto'}:button===2?{action:'hit',kind:'smash'}:null;
}

export const COURT_JUMP={takeoff:3.28,gravity:9.81};
export class JumpMotion {
 constructor({takeoff=5.6,gravity=16.5}={}){this.takeoff=takeoff;this.gravity=gravity;this.reset();}
 reset(){this.height=0;this.velocity=0;this.buffer=0;this.cooldown=0;this.landing=0;this.count=0;}
 request(){this.buffer=.16;}
 step(dt,stamina=100){
  dt=Math.max(0,dt);let launched=false,landed=false,cost=0;
  this.cooldown=Math.max(0,this.cooldown-dt);this.landing*=Math.exp(-20*dt);
  if(this.buffer>0&&this.height===0&&this.velocity===0&&this.cooldown===0&&stamina>=10){
   this.velocity=this.takeoff;this.buffer=0;this.count++;launched=true;cost=10;
  }
  this.buffer=Math.max(0,this.buffer-dt);
  if(this.height>0||this.velocity>0){
   this.height+=this.velocity*dt-.5*this.gravity*dt*dt;this.velocity-=this.gravity*dt;
   if(this.height<=0){this.height=0;this.velocity=0;this.cooldown=.045;this.landing=1;landed=true;}
  }
  return {height:this.height,velocity:this.velocity,launched,landed,cost};
 }
 cancelBuffer(){this.buffer=0;}
}

// A small dead time lets the user roll from A to W without steering back to
// centre between keys. Full manual mode never reclaims a chosen stance.
export class MovementOwnership {
 constructor(){this.reset();}
 reset(){this.manual=false;this.lastIncoming=null;this.release=0;}
 step({active=false,rally=0,lastHitter='player',phase='serve',assist=false,dt=1/120}={}){
  if(phase==='serve'||phase==='opponentServe')this.reset();
  const incoming=phase==='rally'&&lastHitter==='opponent';
  if(incoming&&this.lastIncoming!==rally){this.manual=false;this.lastIncoming=rally;}
  if(active){this.manual=true;this.release=.067;}
  else if(assist){
   this.release=Math.max(0,this.release-dt);
   this.manual=this.manual&&this.release>0;
  }
  return this.manual;
 }
}
