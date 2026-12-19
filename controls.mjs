import {advance,netHeightAt} from './physics.mjs';
// Contact and full recovery are separate. A block can be chained into a
// second interception sooner than a full shoulder rotation.
const STROKE_TIMING={
 drive:[.033,.245],clear:[.064,.345],drop:[.058,.315],smash:[.070,.40],
 net:[.041,.255],push:[.048,.28],netcross:[.050,.286],netkill:[.033,.26],
 slicesmash:[.066,.373],slicedrop:[.064,.332],lift:[.045,.29],serve:[.070,.46]
};
// Small wrist actions recover sooner than a full overhead stroke.
export function strokeTiming(kind='clear',serveReceive=false){
 const [contact,recovery]=STROKE_TIMING[kind]||STROKE_TIMING.clear;
 return {contact:serveReceive?Math.min(.04,contact):contact,recovery};
}
// One press buffers one stroke. Releasing early keeps that stroke queued.
export class HitIntent {
  constructor() { this.clear(); }
  clear() { this.sources = new Set(); this.consume(); this.lastPressAt = -Infinity; }
  press(now, kind = null, source = null) {
    if (source && this.sources.has(source)) return false;
    if (source) this.sources.add(source);
    this.pendingUntil = now + 4.5;
    this.lastPressAt = now;
    this.kind = kind;
    return true;
  }
  release(source) { this.sources.delete(source); }
  armed(now) { return now <= this.pendingUntil; }
  consume() { this.pendingUntil = -Infinity; this.kind = null; }
}

// Leave room for a descending line over the tape and down inside the baseline.
// Closer to the tape a smaller pop-up is enough to finish the point.
export function netAttackZone(ball,jump=0){
  return ball.z>=.38&&ball.z<=2.12&&ball.y<=2.68+jump&&
    ball.y>=Math.max(1.77,netHeightAt(ball.x)+.08+.25*ball.z);
}

export function netKillOpportunity(ball,feet,jump=0){
  const front=feet.z-ball.z;
  const high=Math.max(0,(ball.y-jump-2.28)/.4);
  const reach=1.17-.72*high;
  return netAttackZone(ball,jump)&&front>=-.06&&front<=1.16&&
    Math.hypot(ball.x-feet.x-.11,front-.19)<=reach&&reachableContact(ball,feet,jump);
}

function approachFeet(player,velocity,assisted,delay){
 const drift=delay*(assisted?.60:.86);
 return {x:player.x+velocity.x*drift,z:player.z+velocity.z*drift};
}

// The full swing starts earlier than the wrist stroke. Reserve those few
// frames for a reachable kill instead of spending the queued press too soon.
export function approachingKill({position,velocity,player,playerVelocity={x:0,z:0},jump=0,assisted=true,pace=1}){
 if(position.z>2.12||position.z+Math.max(0,velocity.z)*pace*.075<.38)return false;
 const p={...position},v={...velocity};
 const start=Math.ceil(STROKE_TIMING.netkill[0]*120),end=Math.ceil(STROKE_TIMING.smash[0]*120);
 for(let i=1;i<=end;i++){
  advance(p,v,pace/120);
  if(i>=start&&netKillOpportunity(p,approachFeet(player,playerVelocity,assisted,i/120),jump))return true;
 }
 return false;
}

export function canContact({ position, velocity, player, active, lastHitter, assisted, jump = 0, yaw = 0, preparing = false, reachBonus = 0 }) {
  if (!active || lastHitter !== 'opponent' || position.z < .38) return false;
  const dx = position.x - player.x, dz = position.z - player.z;
  const reach = (assisted ? (preparing ? 3.05 : 2.55) : (preparing ? 2.15 : 1.85))+Math.max(-.6,Math.min(.6,reachBonus));
  const front = -dx * Math.sin(yaw) - dz * Math.cos(yaw);
  return Math.hypot(dx, dz) <= reach && position.y >= .075 &&
    // A clean standing overhead reaches above 2.95 m. Assistance widens the
    // horizontal catch window, not the player's physical racket height.
    position.y <= 3.15 + jump &&
    front >= (assisted ? -1.05 : -.55) &&
    // Let descending balls come down into the visible hitting zone.
    (!assisted || velocity.y < 1.8 || position.y < 1.75 || netKillOpportunity(position,player,jump));
}

// A low defensive racket can reach only as far as the shoulder, arm and shaft
// together. Getting an input into the preparation window does not make contact.
export function defensiveReach(ball, feet, jump=0, side=1, extension=0) {
  const height=ball.y-jump;
  const dx=ball.x-feet.x-.16*side, front=(feet.z-ball.z)*side;
  const crouch=Math.max(0,Math.min(.46,(1.32-height)*.52));
  return front>=-.35 && Math.hypot(dx,front-.16,height-(1.42-crouch))<=1.21+Math.max(0,Math.min(.10,extension));
}

export function defensiveExtension(kind,velocity){
  const compact=['net','netcross','lift','drive'].includes(kind);
  const pace=Math.hypot(velocity?.x||0,velocity?.z||0);
  return compact?Math.max(0,Math.min(.10,(pace-12)*.0125)):0;
}

export function reachableContact(ball,feet,jump=0,extension=0) {
  const y=ball.y-jump;
  if(y<2.30)return defensiveReach(ball,feet,jump,1,extension);
  const front=feet.z-ball.z, across=ball.x-feet.x-.12;
  const reach=1.36-.53*Math.min((y-2.3)/.85,1);
  return y<=3.15&&front>=-.34&&Math.hypot(across,front-.18)<=reach;
}

// Intersect the cork's swept segment with a string bed in racket-local metres.
// Expanding by the cork radius catches a legitimate graze between fixed ticks.
export function crossesStrings(a,b,centerY=.51){
  let lo=0,hi=1;
  const dz=b.z-a.z, thickness=.025;
  if(Math.abs(dz)<1e-8){if(Math.abs(a.z)>thickness)return false;}
  else{
    const s=(-thickness-a.z)/dz,t=(thickness-a.z)/dz;
    lo=Math.max(lo,Math.min(s,t));hi=Math.min(hi,Math.max(s,t));
    if(lo>hi)return false;
  }
  const x=a.x/.111,y=(a.y-centerY)/.151,dx=(b.x-a.x)/.111,dy=(b.y-a.y)/.151;
  const u=Math.max(lo,Math.min(hi,-(x*dx+y*dy)/(dx*dx+dy*dy||1)));
  return (x+u*dx)**2+(y+u*dy)**2<=1;
}

export function receivingTarget(prediction, current, preferLanding = false) {
  const p = (preferLanding && prediction?.landing) || prediction?.intercept || prediction?.landing;
  if (!p) return { x: current.x * .3, z: 3.9 };
  const behind = p.y>2.3 ? .52 : p.z < 2.4 ? .42 : .78;
  return { x: Math.max(-2.7, Math.min(2.7, p.x - .1)), z: Math.max(.85, Math.min(6.75, p.z + behind)) };
}

// During fast flat rallies the first intercept can be at the net, several
// metres before the shuttle reaches the receiver. Pick a reachable stance
// along this flight and allow a little time to plant before swinging.
export function receiveIntercept(position, velocity, player, pace, speed, height=1.75,attackNet=false){
 const p={...position},v={...velocity},step=1/120;
 let best=null,bestCost=Infinity;
 for(let i=1;i<=600;i++){
  advance(p,v,step*pace);
  if(p.y<.20)break;
  if(p.z<.38||p.z>7)continue;
  const attack=attackNet&&netAttackZone(p);
  if(!attack&&(i%3||p.z<.55))continue;
  const stance=receivingTarget({intercept:p},player);
  const distance=Math.hypot(stance.x-player.x,stance.z-player.z);
  const time=i*step,travel=time-.09-distance/Math.max(speed,1);
  if(attack){
   // A final lunge can meet the shuttle before both feet settle on the marker.
   const progress=Math.min(1,Math.max(0,time-.09)*speed/Math.max(.01,distance));
   const feet={x:player.x+(stance.x-player.x)*progress,z:player.z+(stance.z-player.z)*progress};
   if(netKillOpportunity(p,feet))return {...p,time};
  }
  if(p.y>height+.20||v.y>1.4)continue;
  const cost=Math.max(0,-travel)*8+Math.abs(p.y-height)*.42+distance*.14+time*.10;
  if(cost<bestCost){bestCost=cost;best={...p,time};}
 }
 return best;
}

// Boost only an intentional, full movement input towards a distant return.
export function pursuitSprint(movement,player,stance){
 if(!stance||movement.magnitude<.76)return 0;
 const dx=stance.x-player.x,dz=stance.z-player.z,distance=Math.hypot(dx,dz);
 if(distance<.55)return 0;
 const alignment=(movement.x*dx-movement.z*dz)/distance;
 return Math.max(0,Math.min(1,(alignment-.38)/.44))*Math.min(1,(distance-.55)/1.15);
}

// Queue a tap until the ball can actually meet the racket after its wind-up.
export function swingWindow({position,velocity,player,playerVelocity={x:0,z:0},kind='clear',jump=0,assisted=true,age=1,pace=1,lookAhead=.075,...contact}){
 const anticipated={...position},v={...velocity};
 const ticks=Math.max(1,Math.round(120*lookAhead));
 for(let i=0;i<ticks;i++)advance(anticipated,v,lookAhead*pace/ticks);
 // Feet decelerate on the last step. Reserve a fraction of the predicted
 // travel before committing at the edge of reach, particularly on drives.
 const futurePlayer=approachFeet(player,playerVelocity,assisted,lookAhead);
 if(!canContact({...contact,position:anticipated,velocity:v,player:futurePlayer,jump,assisted}))return null;
 if(kind==='netkill')return netKillOpportunity(anticipated,futurePlayer,jump)?anticipated:null;
 if(!reachableContact(anticipated,futurePlayer,jump,defensiveExtension(kind,v)))return null;
 const desiredHeight=({clear:2.48,drive:1.9,drop:2.55,slicedrop:2.65,smash:2.98,slicesmash:2.98,lift:1.25,net:1.5,netcross:1.5,push:1.82})[kind]??2.1;
 if(age>.22){
  // A fast flat exchange can pass the shoulder before it falls to the
  // ideal height. Take the last comfortable contact while still in front.
  const passing=v.z>3&&futurePlayer.z-anticipated.z<.46;
  if(anticipated.y>desiredHeight+jump&&v.y<2&&!passing)return null;
 const shortBall=anticipated.z<2.6||kind==='drop'||kind==='lift';
 const stretchLimit=shortBall?2.35:1.9;
 if(assisted&&Math.hypot(anticipated.x-futurePlayer.x,anticipated.z-futurePlayer.z)>stretchLimit&&anticipated.y>1.2)return null;
 }
 return anticipated;
}
