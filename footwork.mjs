// Stance feet stay fixed in world space. The lifted foot blends back into the
// stride, so changes of direction do not drag the planted sole over the floor.
export class FootPlant {
 constructor(){this.reset();}
 reset(){this.anchor=null;this.planted=false;this.lunging=false;}
 sample(idealWorld,phase,moving=true,lunge=false,stanceEnd=.5){
  const ideal=[...idealWorld];
  if(!moving){this.reset();return ideal;}
  if(lunge&&!this.lunging)this.anchor=ideal;
  this.lunging=lunge;
  const stance=phase<stanceEnd;
  if(!this.anchor||Math.hypot(...ideal.map((v,i)=>v-this.anchor[i]))>1.3)this.anchor=ideal;
  if(stance){if(!this.planted)this.anchor=ideal;this.planted=true;return [...this.anchor];}
  this.planted=false;
  const u=Math.min(1,(phase-stanceEnd)/.16),blend=u*u*(3-2*u);
  return ideal.map((v,i)=>this.anchor[i]+(v-this.anchor[i])*blend);
 }
}

const unit=x=>Math.max(0,Math.min(1,x));
const ease=x=>{const u=unit(x);return u*u*(3-2*u);};

// Body space: the racket arm is on -X and the toes point towards +Z.
// Shorten the steps for a chasse or a retreat. Keep a continuous phase when
// switching between gaits so a turn never swaps the two supporting feet.
export function courtGait(speed,x,z,crossover=0){
 const magnitude=Math.hypot(x,z)||1;
 const across=x/magnitude,along=z/magnitude;
 const moving=ease(speed/.85);
 const cross=unit(crossover)*ease(Math.abs(x)-.2);
 const shuffle=ease((Math.abs(across)-.64)/.32)*(1-cross)*moving;
 const retreat=ease((-along-.36)/.54)*moving;
 const run=ease(speed/3.6);
 // At sprint speed the stance gets shorter and a flight phase opens.
 // Capping cadence avoids cycling through 12-15 footfalls per second.
 const frequency=Math.min(16.5+2.4*shuffle+1.7*ease((speed-4)/3),
   4.1*speed*(1+.46*shuffle+.18*retreat)+(1-ease((speed-1.35)/1.75))*ease(speed/.85)*5);
 const strideLength=frequency>.001?Math.min(.38-.12*shuffle-.05*retreat,Math.PI*speed/(2*frequency)):0;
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
 const base=.16+.091*ready+.064*split+.042*brake;
 const width=base+shuffle*(.29-base)+.035*retreat;
 const gather=shuffle*(lead?.035:-.061)*swing;
 const stepX=width+gather+side*across*travel-passing*.34;
 const x=side*Math.min(.56,Math.max(.054-passing*.35,stepX));
 const lift=swing*run;
 const y=.064+hop+lift*(.15-shuffle*(lead?.059:.088)-.034*retreat+.061*passing);
 const z=along*travel+.01+side*(.036+braced*.104+ready*.076+coil*.18-drive*.11)
    +passing*(.125+.117*swing)-retreat*.074*swing;
 const toe=side*(.11+ready*.068+split*.05+retreat*.117)
    +across*run*(.42-.25*shuffle+.14*passing)+braced*.12;
 const pitch=lift*((.48-.84*u)*(1-.42*shuffle)-.26*retreat);
 const roll=side*lift*(.05+.12*shuffle);
 return {x,y,z,toe,pitch,roll};
}

// Step out on the racket foot. Rotate the support foot outwards and trail
// the heel. A high tap uses a shorter, more upright step than a low pickup.
export function lungeStep(side,lane,high=0){
 const right=side<0,angle=Math.max(-1.06,Math.min(1.06,lane));
 const length=right?.57-.13*high:-.31+.05*high;
 return {x:side*(right?.137:.185)+Math.sin(angle)*length,
   z:length*Math.cos(angle),toe:right?angle*.91-.08:.69+angle*.36,
   pitch:right?0:.24-.11*high};
}
