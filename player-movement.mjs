const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export const MOVEMENT_DEFAULTS=Object.freeze({acceleration:.85,braking:1,turn:.9,assistance:.9});
export const MOVEMENT_PRESETS=Object.freeze({
 balanced:{...MOVEMENT_DEFAULTS},
 measured:{acceleration:.6,braking:.88,turn:.65,assistance:.72},
 quick:{acceleration:1.15,braking:1.15,turn:1.16,assistance:1},
});
export function movementSettings(value={}){
 const result={};
 for(const key of Object.keys(MOVEMENT_DEFAULTS))result[key]=Number.isFinite(value?.[key])?clamp(value[key],.4,1.6):MOVEMENT_DEFAULTS[key];
 return result;
}

// Settings change response times independently of the player's top speed.
export function movementResponse(current,desired,dt,settings=MOVEMENT_DEFAULTS){
 const reversal=current*desired<0;
 const tuning=movementSettings(settings);
 const rate=desired===0?69*tuning.braking:reversal?78*tuning.turn:49*tuning.acceleration;
 return current+(desired-current)*(-Math.expm1(-rate*Math.max(0,dt)));
}

// Short bursts recover during normal movement. The reserve only scales the
// extra sprint power, leaving ordinary movement and racket reach available.
export class BurstEnergy {
 constructor(){this.reset();}
 reset(value=100){this.value=clamp(value,0,100);this.delay=0;}
 spend(amount){this.value=clamp(this.value-Math.max(0,amount),0,100);this.delay=Math.max(this.delay,.42);}
 step(dt,{sprint=0,speed=0,turn=0,resting=false,skill=1}={}){
  const step=Math.max(0,dt),effort=clamp(sprint,0,1)*clamp((speed-4.3)/2,0,1);
  if(!resting&&(effort>.15||turn>.55)){
   this.value=Math.max(0,this.value-(effort*24+clamp(turn,0,1)*7)/clamp(skill,.6,1.4)*step);
   this.delay=Math.max(this.delay,.22);
  }else{
   const recovery=Math.max(0,step-this.delay);
   this.delay=Math.max(0,this.delay-step);
   this.value=Math.min(100,this.value+recovery*(resting?48:24)*(.8+.2*clamp(skill,.4,1.6)));
  }
  return this.value;
 }
 get power(){return .5+.5*clamp(this.value/38,0,1);}
}

// A fast stable run is distinct from a sudden reversal. Load decays as the
// outside foot plants, so a player who brakes before striking earns control.
export class MovementBalance {
 constructor(){this.reset();}
 reset(){this.x=0;this.z=0;this.load=0;this.turn=0;}
 step(dt,velocity,{airborne=false,dashing=false}={}){
  if(!(dt>0))return this.load;
  const speed=Math.hypot(velocity.x,velocity.z),old=Math.hypot(this.x,this.z);
  const dot=old*speed>.3?(this.x*velocity.x+this.z*velocity.z)/(old*speed):1;
  this.turn=clamp((.65-dot)/1.5,0,1)*clamp(Math.min(speed,old)/3,0,1);
  const acceleration=Math.hypot(velocity.x-this.x,velocity.z-this.z)/dt;
  const force=clamp((acceleration-22)/100,0,1)*.38+this.turn*.7+(dashing?.44:0)+(airborne?.12:0);
  this.load=clamp(Math.max(force,this.load*Math.exp(-dt*10)),0,1);
  this.x=velocity.x;this.z=velocity.z;
  return this.load;
 }
}
