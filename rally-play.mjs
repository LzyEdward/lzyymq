// Shared by the 120 Hz local simulation and both receiver-relative LAN seats.
// Coordinates always have the receiver at positive z, looking toward the net.
import {clamp, netHeightAt, solveShot} from './physics.mjs';
import {reachableContact, approachingKill, crossesStrings, receiveIntercept, receivingTarget, strokeTiming} from './controls.mjs';
import {smartStroke, strokeOutcome, racketPowerBoost, techniqueTarget} from './gameplay.mjs';
import {directionalTarget} from './tactics.mjs';

export function receivePlan(position,velocity,feet,stats,kind,rally,pace=1) {
  const pounce = ['auto','smash','netkill'].includes(kind);
  const high = (rally>1&&pounce) || kind==='netkill'|| ['smash','slicesmash','drop','slicedrop','clear'].includes(kind);
  return receiveIntercept(position,velocity,feet,pace,7.55*stats.speed*stats.defense,high?2.78:kind==='drive'?1.96:kind==='net'?1.52:1.78,pounce);
}

export function chooseReturn({position,velocity,player,playerVelocity,speed,jump,stamina,assisted,kind,aim,pace=1}) {
  const attack=kind==='netkill'||kind==='smash'||(kind==='auto'&&(!aim||aim.z>-3.4));
  if(attack&&approachingKill({position,velocity,player,playerVelocity,jump,assisted,pace}))return 'netkill';
  if(kind==='netkill'){
    // Stay armed on the way across. If the cork has already dropped, salvage
    // the rally with a brush or push rather than hitting down into the tape.
    if(position.z<.05||position.y>2.68+(jump||0)&&position.z<2.12)return 'netkill';
    if(position.z<=2.12&&position.y<1.56)return 'net';
    return position.y>2.35?'smash':'push';
  }
  if(kind!=='auto')return kind;
  if (aim) {
    // Mouse placement supplies tactical intent. Keep a short click short even
    // when a high contact would otherwise select a full smash.
    if(aim.z>-2.55)return position.y>1.65&&position.z>2.25?'drop':'net';
    if(aim.z<-4.85 && position.y<1.45)return 'lift';
    if(aim.z<-4.85 && position.y<2.4 && player.z<3.4)return 'push';
    if(aim.z<-4.85 && position.y>=2.4)return 'clear';
  }
  if(position.y>=1.45&&position.y<=2.30&&player.z<3.35)return 'push';
  if(position.y>=.85&&position.y<1.45&&position.z<2.3&&player.z-position.z>-.15)return 'net';
  return smartStroke({position,player,assisted,speed,jump,stamina,aimShort:aim?.z>-2.8});
}

export function naturalReturn({position,kind,aim=0,target,opponent,auto=false,mode='natural'}) {
  if(target)return {...target};
  const natural=techniqueTarget({position,kind,aim,opponent});
  // In neutral direction each stroke has its own tactical lane. With no
  // manual aim, use only the defender's visible stance at the wind-up.
  if (!auto && mode==='natural' && Math.abs(aim)<.05 && opponent) {
    const open=opponent.x>.12?-1:opponent.x<-.12?1:position.x>0?-1:1;
    const line=Math.abs(position.x)>.43?Math.sign(position.x):open;
    const cross=-line;
    switch(kind) {
      case 'drive': {
        // Project the line through the defender's racket hip, rather than
        // aiming for the floor at the defender's feet.
        const depth=clamp(-opponent.z+1.9,5.15,6.24);
        const fraction=clamp((position.z-opponent.z-.36)/(position.z+depth),.32,.94);
        const hip=opponent.x-.22;
        return {x:clamp(position.x+(hip-position.x)/fraction,-2.32,2.32),z:-depth};
      }
      case 'clear': return {x:open*2.08,z:-6.12};
      case 'drop': return {x:line*2.13,z:-1.52};
      case 'net': return {x:clamp(position.x*.93,-2.27,2.27),z:position.z<2.25&&position.y>1.06?-.72:-.99};
      case 'push': return {x:open*2.29,z:-5.91};
      case 'netcross': return {x:cross*2.29,z:-.94};
      case 'slicedrop': return {x:cross*2.17,z:-1.04};
      case 'slicesmash': return {x:cross*2.24,z:natural.z};
    }
  }
  return directionalTarget({position,kind,mode:auto&&mode==='natural'?'open':mode,natural,opponent});
}

// Compare the swept cork to the *planned* string plane, independent of the
// render camera or animation frame. A high reach narrows above the shoulder.
export function meetsRacket(position,velocity,planned,feet,jump,pace=1) {
  if(!planned||position.z<.38||position.y<.075||!reachableContact(position,feet,jump))return false;
  const local=t=>({x:position.x-planned.x+velocity.x*t,
    y:.51+position.y-planned.y+velocity.y*t,z:position.z-planned.z+velocity.z*t});
  return crossesStrings(local(-pace/120),local(pace/120));
}

// A small advantage for striking on the beat, with an early queue remaining
// playable. Footwork and contact height dominate the quality score.
export function playReturn({position,player,kind,target,speed,jump,stamina,assisted,stats,racketStyle,lead=1,pace=1}) {
  const timing=clamp(1-Math.abs(lead-.16)/.15,0,1);
  const touch=['drop','slicedrop','net','netcross','lift'].includes(kind);
  const shot=strokeOutcome({position,player,kind,target,speed,jump,assisted,
    stamina:stamina*(.72+.28*stats.stamina),attackBonus:Math.max(0,stats.attack-1),
    qualityBonus:(stats.control-1)*.30+(touch?(stats.net-1)*.25:0)+timing*.055});
  const attack=['smash','slicesmash','netkill'].includes(kind);
  // With the shuttle below net height a last-second reach cannot deliver
  // the same tight brush or flat drive as a balanced interception.
  const late=clamp((1.50-position.y)/.9,0,1)*clamp((speed-2.3)/4.6,0,1);
  const scramble=late*(1-.38*timing)*(1.25-stats.control*.25);
  if(!shot.fault&&scramble>0){
    if(['net','netcross','drop','slicedrop'].includes(kind)){
      shot.target.z-=Math.min(.86*scramble,Math.max(0,2.7+shot.target.z));
      shot.target.x*=1-.19*scramble;
    }else if(['push','drive','clear'].includes(kind)){
      shot.target.z+=Math.min(1.27*scramble,Math.max(0,-shot.target.z-3.7));
      shot.target.x*=1-.15*scramble;
    }
    shot.quality=Math.max(.25,shot.quality-.18*scramble);
    if(scramble>.48){shot.rating='scramble';shot.reason='低点救球';}
  }
  if(shot.speedMps!==null)shot.speedMps=clamp((shot.speedMps+racketPowerBoost(racketStyle,kind))*
    (.4+.6*stats.attack)*(.975+.105*timing),16,110);
  if(kind==='drive')shot.speedMps=clamp((15+19*clamp((position.y-1.12)/.84,0,1))*(.75+.25*shot.quality)*(.98+timing*.09),12,37);
  if(kind==='push')shot.speedMps=(12+15*clamp((position.y-1.23)/.85,0,1))*(.77+.23*shot.quality);
  if(kind==='slicesmash')shot.speedMps*=.92;
  if(kind==='netkill'&&!shot.fault){
    // Keep the requested lateral lane. A very short mouse target would make
    // the flight solver turn a kill into a slow lob to clear the net.
    const tape=netHeightAt(Math.max(Math.abs(position.x),Math.abs(shot.target.x)))+.075;
    const depth=position.z*tape/Math.max(.1,position.y-tape);
    shot.target.z=Math.min(shot.target.z,-clamp(depth+.15,1.15,6.36));
    // The solver takes horizontal speed. Project the intended racket pace
    // onto the floor so steep finishes don't gain extra launch speed.
    const run=Math.hypot(position.x-shot.target.x,position.z-shot.target.z);
    shot.speedMps*=run/Math.hypot(position.y,run);
  }
  // A clean high clear can be punched flatter. Under pressure the larger
  // vertical component buys time to recover behind the incoming reply.
  const punch=kind==='clear'&&position.y>=2.32&&shot.quality>.82&&timing>.52;
  const velocity=solveShot(position,shot.target,kind,{quality:shot.quality,speed:shot.speedMps,up:punch?10.7:undefined,
    touch:stats.net,late:touch?scramble:0,brush:touch?timing*shot.quality:0,step:pace/120});
  if(shot.fault==='net')velocity.y-=5.8;
  if(attack){
    const horizontal=Math.hypot(velocity.x,velocity.z);
    shot.heavy=shot.heavy&&horizontal>=(kind==='slicesmash'?28:35)&&velocity.y<0;
    shot.attackPressure*=clamp(horizontal/(kind==='slicesmash'?38:48),.15,1);
  }
  shot.punch=punch;
  shot.timed=timing>.52&&shot.quality>.78&&!shot.fault;
  const cost=(attack?(shot.heavy?7:4)+(racketStyle==='attack'?1.5:0):.5)*(1.25-.25*stats.stamina);
  return {shot,velocity,cost};
}

export function recoveryTarget(kind,target) {
  const short=['net','netcross','drop','slicedrop'].includes(kind)&&target?.z>-2.3;
  const attack=['smash','slicesmash','netkill'].includes(kind);
  // Cover the likely straight reply. Follow an attack, retreat deeper after
  // giving the opponent time to get underneath a long lift.
  return {x:clamp((target?.x||0)*(short?.31:attack?.24:.16),-.79,.79),
    z:short?2.62:attack?3.06:kind==='drive'?3.37:kind==='serve'?3.45:3.88};
}

// The first two steps get priority. Recovery has a separate speed limit
// so a short, soft return can be followed without sprinting past the net.
export function footSpeed(stats,energy,mode,sprint=0) {
  const fresh=.80+.20*clamp(energy/35,0,1);
  const base=mode==='recover'?5.42:mode==='chase'?(7.05+1.25*sprint)*stats.defense:6.12+2.18*sprint;
  return base*stats.speed*fresh;
}

export function approachVelocity(pos,vel,target,top,dt) {
  const dx=target.x-pos.x,dz=target.z-pos.z,d=Math.hypot(dx,dz);
  // Brake along the incoming direction and push towards the next corner
  // independently. A diagonal cut must not wait for the old stride to stop.
  const nx=dx/Math.max(.001,d),nz=dz/Math.max(.001,d);
  const along=vel.x*nx+vel.z*nz;
  const offX=vel.x-nx*along,offZ=vel.z-nz*along;
  const sideSpeed=Math.hypot(offX,offZ);
  const step=Math.max(0,dt);
  const desired=Math.min(top,Math.sqrt(Math.max(0,d-.004)*137),d*32);
  const push=along<0?143:along>desired?100:82;
  const advance=clamp(desired-along,-push*step,push*step);
  const brake=Math.min(1,step*128/Math.max(.001,sideSpeed));
  vel.x+=nx*advance-offX*brake;
  vel.z+=nz*advance-offZ*brake;
}

export function dashDirection(move,feet,vel,intercept) {
  if(move.active)return {x:move.x,z:-move.z,distance:Infinity};
  if(intercept){
    const stance=receivingTarget({intercept},feet);
    const x=stance.x-feet.x,z=stance.z-feet.z;
    return {x,z,distance:Math.hypot(x,z)};
  }
  return Math.hypot(vel.x,vel.z)>.5?{x:vel.x,z:vel.z,distance:Infinity}:{x:0,z:-1,distance:Infinity};
}

// Retain a little of the approach on takeoff. The player cannot accelerate
// across the court or reverse direction by steering in mid-air.
export function takeoffVelocity(vel) {
  const factor=Math.min(.68,2.2/Math.max(.01,Math.hypot(vel.x,vel.z)));
  vel.x*=factor;vel.z*=factor;
}

export const contactTicks=(kind,serve)=>Math.ceil(strokeTiming(kind,serve).contact*120);
