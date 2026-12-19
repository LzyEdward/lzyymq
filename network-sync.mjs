import {advance,clamp} from './physics.mjs';
import {movementResponse} from './player-movement.mjs';
import {footSpeed} from './rally-play.mjs';
import {pursuitSprint,receivingTarget} from './controls.mjs';
const point=(a,b,u)=>({x:a.x+(b.x-a.x)*u,y:(a.y||0)+((b.y||0)-(a.y||0))*u,z:a.z+(b.z-a.z)*u});
function surrounding(frames,tick){
 let a=frames[0],b=frames.at(-1);
 for(let i=1;i<frames.length;i++)if(frames[i].tick>=tick){a=frames[i-1];b=frames[i];break;}
 if(tick>b.tick)a=b;
 return {a,b,u:clamp((tick-a.tick)/Math.max(1,b.tick-a.tick),0,1)};
}
function sprintPower(input,player){
 const magnitude=Math.hypot(input.x,input.z),stance=player.intercept?receivingTarget({intercept:player.intercept},player.pos):null;
 const chase=input.sprintAssist?pursuitSprint({x:input.x/(magnitude||1),z:-input.z/(magnitude||1),magnitude},player.pos,stance):0;
 return player.energy>8?(input.sprint?1:chase)*(.5+.5*clamp((player.burst??100)/38,0,1)):0;
}

export class NetworkQuality {
 constructor(){this.reset();}
 reset(){this.rtt=null;this.jitter=0;this.interval=33;this.previous=null;this.samples=0;}
 pong(sent,now){
  const value=now-sent;if(!Number.isFinite(value)||value<0||value>10000)return;
  this.rtt=this.rtt===null?value:this.rtt*.75+value*.25;this.samples++;
 }
 arrival(now){
  if(this.previous!==null){const gap=now-this.previous;if(gap>=0&&gap<2000){this.jitter=this.jitter*.85+Math.abs(gap-this.interval)*.15;this.interval=this.interval*.9+gap*.1;}}
  this.previous=now;
 }
 get delay(){return clamp(this.interval+this.jitter*1.5,32,90);}
 get label(){return this.rtt===null?'测量延迟中':Math.round(this.rtt)+' ms · 抖动 '+Math.round(this.jitter)+' ms';}
 get poor(){return (this.rtt??0)>140||this.jitter>35;}
}

export class SnapshotBuffer {
 constructor(){this.reset();}
 reset(){this.frames=[];this.arrived=0;this.displayTick=null;this.sampledAt=null;}
 push(frame,now){
  if(!Number.isFinite(frame?.tick)||!Number.isFinite(now))return false;
  const last=this.frames.at(-1);
  if(last&&frame.tick<=last.tick)return false;
  this.frames.push(frame);this.arrived=now;
  if(this.frames.length>24)this.frames.shift();return true;
 }
 sample(now,delay=40){
  const frames=this.frames,last=frames.at(-1);if(!last)return null;
  const desired=last.tick+clamp((now-this.arrived)/1000,0,.1)*120-clamp(delay,0,100)/1000*120;
  if(this.displayTick===null)this.displayTick=desired;
  else{
   const dt=clamp((now-this.sampledAt)/1000,0,.1);
   const rate=clamp(1+(desired-this.displayTick)/24,.65,1.35);
   this.displayTick=Math.max(this.displayTick,Math.min(last.tick+6,this.displayTick+dt*120*rate));
  }
  this.sampledAt=now;
  const tick=this.displayTick;
  const samePhase=frames.filter(f=>f.phase===last.phase);
  const {a,b,u}=surrounding(samePhase,tick);
  const players=a.players.map((p,i)=>({...p,pos:point(p.pos,b.players[i].pos,u),vel:point(p.vel,b.players[i].vel,u),jump:p.jump+(b.players[i].jump-p.jump)*u}));
  // Never interpolate a shuttle across a racket collision or a serve reset.
  const flight=frames.filter(f=>f.stroke===last.stroke&&f.phase===last.phase);
  const {a:ballA,b:ballB,u:ballU}=surrounding(flight,tick);
  const ball={pos:point(ballA.ball.pos,ballB.ball.pos,ballU),vel:point(ballA.ball.vel,ballB.ball.vel,ballU)};
   if(ballA===ballB&&ballA===last&&last.phase==='rally'){
    let remaining=clamp((tick-last.tick)/120,0,.05);
    while(remaining>1e-8){const dt=Math.min(remaining,1/120);advance(ball.pos,ball.vel,dt);remaining-=dt;}
    ball.pos.y=Math.max(.03,ball.pos.y);
   }
  return {players,ball,tick,stroke:last.stroke,phase:last.phase};
 }
}

// Local movement begins on the input tick. Authority corrects it gradually
// within a small radius and snaps only when a point/serve or seat changes.
export class LocalMovementPrediction {
 constructor(){this.reset();}
 reset(){this.pos=null;this.vel={x:0,z:0};this.goal=null;this.age=0;}
 reconcile(player,input,{elapsed=0,latency=0,snap=false}={}){
  const horizon=clamp(elapsed+latency/2000,0,.11),target={...player.pos},v={...player.vel};
  if(input&&(!input.assist||Math.hypot(input.x,input.z)>.1)&&!player.jump&&!player.dash){
   let remaining=horizon;
   while(remaining>1e-8){const dt=Math.min(remaining,1/120);const top=footSpeed(input.stats,player.energy,'manual',sprintPower(input,player));
    v.x=movementResponse(v.x,input.x*top,dt,input.movement);v.z=movementResponse(v.z,input.z*top,dt,input.movement);
    target.x+=v.x*dt;target.z+=v.z*dt;remaining-=dt;
   }
  }else{target.x+=v.x*horizon;target.z+=v.z*horizon;}
  target.x=clamp(target.x,-3.4,3.4);target.z=clamp(target.z,.65,7.35);
  this.goal=target;this.age=0;
  if(!this.pos||snap||Math.hypot(target.x-this.pos.x,target.z-this.pos.z)>1.25){this.pos={...target};this.vel={...v};}
 }
 step(dt,input,player){
  if(!this.pos)return null;this.age+=Math.max(0,dt);
  const manual=input&&Math.hypot(input.x,input.z)>.1;
  if(input&&(!input.assist||manual)&&!player.jump&&!player.dash){
   const sprint=sprintPower(input,player);
   const top=footSpeed(input.stats,player.energy,'manual',sprint);
   this.vel.x=movementResponse(this.vel.x,input.x*top,dt,input.movement);
   this.vel.z=movementResponse(this.vel.z,input.z*top,dt,input.movement);
   this.pos.x+=this.vel.x*dt;this.pos.z+=this.vel.z*dt;
  }else if(this.goal){this.vel={...player.vel};}
  if(this.goal){
   const correction=1-Math.exp(-dt*(manual?12:35));
   const goalX=this.goal.x+player.vel.x*Math.min(this.age,.08),goalZ=this.goal.z+player.vel.z*Math.min(this.age,.08);
   this.pos.x+=(goalX-this.pos.x)*correction;this.pos.z+=(goalZ-this.pos.z)*correction;
  }
  this.pos.x=clamp(this.pos.x,-3.4,3.4);this.pos.z=clamp(this.pos.z,.65,7.35);
  return this.pos;
 }
}
