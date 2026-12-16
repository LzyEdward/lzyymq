import {COURT_JUMP} from './interaction.mjs';

// Stance feet stay fixed in world space. The lifted foot blends back into the
// stride, so changes of direction do not drag the planted sole over the floor.
export class FootPlant {
 constructor(){this.reset();}
 reset(){this.anchor=null;this.planted=false;this.lunging=false;this.last=null;this.exit=null;this.turn=null;}
 // Once the last step lands, brake over that foot before gathering it.
 // Keep its location in court space even if the player turns to watch the ball.
 place(ideal,phase,{dt,gait,speed,yaw,split,lunge,lead,free,ground,support=null,push=null}){
  const prev=this.last;
  const distance=prev?Math.hypot(ideal[0]-prev[0],ideal[2]-prev[2]):0;
  if(!dt||!prev||distance>1.55||free){
   this.reset();this.last=ideal;this.turn=yaw;
   return {point:ideal,yaw};
  }
  const running=speed>.45,wide=split>.05;
  const reaching=lunge>.28;
  // Keep the trail shoe behind. Free the lead shoe on the penultimate
  // step, then set it down when the final stride reaches full extension.
  const planting=reaching&&(lead?lunge>.72&&speed<1.6:lunge>.61&&speed<2.25);
  const extend=lead&&lunge>.46;
  const stance=support??(planting||(!wide&&!extend&&running&&phase<gait.stanceEnd));
  const next=ideal.slice();
  if(stance){
   if(!this.planted||planting&&!this.lunging)this.turn=yaw;
   // Plant where the shoe was, before the hips move. Pinning the new
   // target would teleport the support foot by half a stride on frame one.
   if(push&&push.age===0&&!planting&&prev[1]<ground+.06){
    this.anchor=prev.slice();
   }else this.pin(ideal,planting);
   next[0]=this.anchor[0];next[2]=this.anchor[2];
   // A trailing shoe rolls onto the toe while its forefoot supports weight.
   next[1]=ground+(planting&&!lead?.032:0);
   this.exit=null;
  }else if(this.planted){
   this.exit={from:prev,time:0};
  }
  if(this.exit){
   const exit=this.exit;
   exit.time+=dt;
   const u=unit(exit.time/(running?.047:.086));
   const blend=ease(u);
   for(const axis of [0,2])next[axis]=exit.from[axis]+(ideal[axis]-exit.from[axis])*blend;
   if(lead||!reaching)next[1]+=Math.sin(Math.PI*u)*Math.min(distance*.13,.044);
   else next[1]=ground+.031;
   if(u>=1)this.exit=null;
  }
  this.planted=stance;
  this.lunging=planting;
  // Limit the recovery step when a direction key is released or the body
  // changes direction halfway through the swing of a leg.
  const travel=Math.hypot(next[0]-prev[0],next[2]-prev[2]);
  const limit=dt*(running?Math.max(extend?8.8:6.4,speed*2.38):reaching?6.5:3.45);
  if(travel>limit){
   for(const axis of [0,2])next[axis]=prev[axis]+(next[axis]-prev[axis])*limit/travel;
   if(!planting&&(!running||extend)&&(lead||!reaching))next[1]=Math.max(next[1],ground+Math.min(.055,travel*.20));
  }
  if(!stance){
   const delta=yaw-this.turn;
   this.turn+=Math.atan2(Math.sin(delta),Math.cos(delta))*(1-Math.exp(-26*dt));
  }
  if(push&&!stance&&push.age<.047){
   // Carry the free shoe out of the old stance without first dragging it back.
   const dx=next[0]-prev[0],dz=next[2]-prev[2];
   const backwards=Math.min(0,dx*push.x+dz*push.z);
   next[0]-=backwards*push.x;
   next[2]-=backwards*push.z;
  }
  this.last=next;
  return {point:next,yaw:this.turn};
 }
 pin(ideal,lunge){
  if(!this.planted||lunge&&!this.lunging||!this.anchor||Math.hypot(...ideal.map((v,i)=>v-this.anchor[i]))>1.3)
   this.anchor=ideal.slice();
 }
 sample(idealWorld,phase,moving=true,lunge=false,stanceEnd=.5){
  const ideal=[...idealWorld];
  if(!moving){this.reset();return ideal;}
  if(phase<stanceEnd){
   this.pin(ideal,lunge);this.lunging=lunge;this.planted=true;
   return this.anchor.slice();
  }
  if(!this.anchor||Math.hypot(...ideal.map((v,i)=>v-this.anchor[i]))>1.3)this.anchor=ideal;
  this.planted=false;
  const u=Math.min(1,(phase-stanceEnd)/.16),blend=u*u*(3-2*u);
  return ideal.map((v,i)=>this.anchor[i]+(v-this.anchor[i])*blend);
 }
}

const unit=x=>Math.max(0,Math.min(1,x));
const ease=x=>{const u=unit(x);return u*u*(3-2*u);};

// Keep the legs exchanged through landing. A height-only network snapshot
// follows the same jump arc as a local jump, even between server ticks.
const jumpPeak=COURT_JUMP.takeoff**2/(2*COURT_JUMP.gravity);
export class ScissorStep {
 constructor(){this.reset();}
 reset(){this.height=0;this.falling=false;this.weight=0;this.age=0;this.exchange=0;}
 update(dt,height,phase,attacking){
  if(height>0){
   if(!this.height)this.reset();
   if(height<this.height)this.falling=true;
   const progress=phase??((this.falling?1:-1)*Math.sqrt(Math.max(0,1-height/jumpPeak)));
   if(phase!=null||attacking||this.weight>0){
    this.weight=unit(this.weight+dt*10);
    this.exchange=ease((progress+.58)/1.14);
   }
  }else if(this.weight>0){
   this.age=this.height?0:this.age+dt;
   this.exchange=1;
   if(this.age>=.26)this.reset();
  }
  this.height=height;
 }
 leg(racket,speed){
  const side=racket?-1:1,u=this.exchange;
  const first=racket?.064:0;
  const ground=!this.height,age=this.age;
  const delay=ground?1-ease(age/.068):1;
  const tuck=Math.sin(u*Math.PI)*(.117+side*.031);
  const stride=1+unit((speed-1)/4)*.9;
  const release=racket?Math.max(.112,.154/stride):Math.max(.075,.137/stride);
  const weight=this.weight*(1-ease((age-release)/.11));
  return {weight,x:side*.186,y:.064+tuck+first*u*delay,
   z:side*(.25-.55*u)-.029,toe:side*(racket?.09:.58),
   support:ground&&weight>.7&&age<release?age>=first:null};
 }
}

// Pick the free shoe from the direction of the push, independent of the
// stride phase where the previous run happened to stop. In a lateral cut
// the outside leg brakes and the inside leg immediately opens the new lane.
export class PushOff {
 constructor(){this.reset();}
 reset(){this.x=this.z=this.offset=this.impulse=this.turn=0;this.still=0;this.age=1;}
 update(dt,gait,speed,phase,free){
  if(!dt)return;
  this.age+=dt;
  if(!free||speed<.52){
   this.still+=dt;
   if(!free)this.age=1;
   return;
  }
  const {across:x,along:z}=gait;
  const dot=x*this.x+z*this.z;
  const cut=(dot<-.55||x*this.x<-.52)&&this.still<.09;
  if(this.still>.045||cut&&this.age>.052){
   // Left foot is phase 0, right is half a cycle later. Start the lead
   // foot in early swing. Derive the offset once, not on every frame.
   const left=Math.abs(x)>.34?x>0:z>0;
   const entry=.54+Math.min(.115,dt*gait.frequency/(Math.PI*2));
   this.offset=(1+entry+(left?0:.5)-phase%1)%1;
   this.age=0;
   this.turn=cut?1:0;
   this.impulse=left?1:-1;
  }
  this.still=0;this.x=x;this.z=z;
 }
 get pressure(){return (1-ease((this.age-.028)/.139))*ease((this.age+.019)/.05);}

}

// Body space: the racket arm is on -X and the toes point towards +Z.
// Shorten the steps for a chasse or a retreat. Keep a continuous phase when
// switching between gaits so a turn never swaps the two supporting feet.
export function splitStep(seconds,overhead=0){
 // Offload during the opponent's windup. Land just after impact and push
 // off the outside foot. The stance widens against an overhead attack.
 const lift=ease((seconds+.090)/.060)*(1-ease((seconds+.03)/.067));
 const land=ease((seconds+.039)/.075)*(1-ease((seconds-.053)/.087));
 const width=ease((seconds+.075)/.099)*(1-ease((seconds-.069)/.11));
 return {hop:.033*lift,load:land,width:width*(.11+unit(overhead)*.109)};
}

export function courtGait(speed,x,z,crossover=0){
 const magnitude=Math.hypot(x,z)||1;
 const across=x/magnitude,along=z/magnitude;
 const moving=ease(speed/.85);
 const cross=unit(crossover)*ease(Math.abs(x)-.2);
 const shuffle=ease((Math.abs(across)-.64)/.32)*(1-cross)*moving;
 const retreat=ease((-along-.36)/.54)*moving;
 const run=ease(speed/2.92);
 // At sprint speed the stance gets shorter and a flight phase opens.
 // Capping cadence avoids cycling through 12-15 footfalls per second.
 // Short adjustment steps keep their cadence as the player slows down.
 // Distance per step changes first. A rear shuffle turns out at the hip.
 const frequency=moving*Math.min(17.65+1.93*shuffle+1.07*ease((speed-4)/3),
   8.05+2.32*speed+2.28*shuffle+1.43*retreat);
 const strideLength=frequency>.001?Math.min(.35-.129*shuffle-.053*retreat,Math.PI*speed/(2*frequency)):0;
 const stanceEnd=speed>.01?Math.min(.5,strideLength*frequency/(Math.PI*speed)):.5;
 return {run,across,along,cross,shuffle,retreat,frequency,strideLength:strideLength*moving,stanceEnd};
}

export function courtStep(gait,side,phase,{ready=0,brake=0,split=0,hop=0,braced=0,coil=0,drive=0}={}){
 const {run,across,along,cross,shuffle,retreat,strideLength}=gait;
 const lead=across*side>0,passing=lead?0:cross;
 const stance=gait.stanceEnd;
 const airborne=phase>=stance,u=airborne?(phase-stance)/(1-stance):phase/stance;
 const swing=airborne?Math.sin(Math.PI*u):0;
 const travel=strideLength*(airborne?2*ease(u)-1:1-2*u);
 // Slide the trailing foot close to the leading shoe on a shuffle.
 // During crossover it travels in front of the shin, never through it.
 const base=.147+.082*ready+.026*brake;
 const width=base+shuffle*(.289-base)-.039*retreat+.126*split;
 const gather=shuffle*(lead?.035:-.061)*swing;
 const stepX=width+gather+side*across*travel-passing*.34;
 const x=side*Math.min(.56,Math.max(.054-passing*.35,stepX));
 const lift=swing*(.28*ease(Math.hypot(across,along)*strideLength/.15)+.72*run);
 const y=.064+hop+lift*(.122-shuffle*(lead?.056:.076)-.04*retreat+.043*passing);
 const z=along*travel+.01+side*(.032+braced*.104+ready*.043+coil*.15-drive*.094)
    +passing*(.125+.117*swing)+retreat*(side*.162-.052*swing);
 const toe=side*(.11+ready*.078+split*.10)-retreat*(side<0?.81:.29)
    +across*run*(.46-.27*shuffle+.14*passing)+braced*.12;
 const pitch=lift*((.48-.84*u)*(1-.42*shuffle)-.26*retreat);
 const roll=side*lift*(.05+.12*shuffle);
 return {x,y,z,toe,pitch,roll};
}

// Step out on the racket foot. Rotate the support foot outwards and trail
// the heel. A high tap uses a shorter, more upright step than a low pickup.
export function lungeStep(side,lane,high=0,defense=0){
 const right=side<0,angle=Math.max(-1.26,Math.min(1.26,lane));
 const length=right?.607-.178*high:-.454+.206*high;
 const leading=side*lane>0;
 const x=side*(right?.125:.185)+Math.sin(angle)*length;
 const z=length*Math.cos(angle);
 const toe=right?angle*.9-.07:.79+angle*.46;
 if(defense>0){
  // A fast block at the hip uses the near foot. There is no time to
  // sweep the racket leg all the way across a low backhand drive.
  return {x:x+(side*(leading?.645:.477)-x)*defense,
    z:z+((leading?.20:-.10)-z)*defense,
    toe:toe+(side*(leading?.92:.39)-toe)*defense,
    pitch:leading?0:.16*defense};
 }
 return {x,z,toe,
   pitch:right?0:.24-.11*high};
}
