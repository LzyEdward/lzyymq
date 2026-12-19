import {playerServe,serveSettings} from './serve-play.mjs';
import {BurstEnergy,MovementBalance,movementSettings} from './player-movement.mjs';
import {advance, clamp, netCollision, COURT, CORK_RADIUS, LINE_HALF_WIDTH, groundCrossing, landingCall, solveShot} from './physics.mjs';
import {matchFinished, singlesServiceLane} from './competition.mjs';
import {splitDelay,receivePlan,chooseReturn,naturalReturn,meetsRacket,playReturn,recoveryTarget,footSpeed,approachVelocity,dashDirection,takeoffVelocity,contactTicks} from './rally-play.mjs';
import {pursuitSprint, receivingTarget, strokeTiming, swingWindow} from './controls.mjs';
import {Dash, SHOT_DEPTHS} from './gameplay.mjs';
import {moveVelocity} from './motion.mjs';
import {COURT_JUMP,JumpMotion,MovementOwnership} from './interaction.mjs';
import {movementEnergyRate,readOpening} from './tactics.mjs';

export const MATCH_STEP = 1 / 120;
export const ONLINE_PORT_ROUTE = '/online';
export const ROOM_CODE = /^[A-Z2-9]{6}$/;

export function courtView(point, seat) {
  const side = seat === 0 ? 1 : -1;
  return {x: point.x * side, y: point.y, z: point.z * side};
}

const still = () => ({x: 0, y: 0, z: 0});
const number = (value, min, max) => Number.isFinite(value) ? clamp(value, min, max) : 0;
export const quietInput = () => ({
  x: 0, z: 0, assist: false, sprint: false, sprintAssist: false,
  stats: {attack: 1, speed: 1, defense: 1, net: 1, control: 1, stamina: 1},
  racketStyle: 'control',movement:movementSettings(),
});

export function readMovement(data) {
  const x = number(data.x, -1, 1), z = number(data.z, -1, 1);
  const magnitude = Math.max(1, Math.hypot(x, z));
  const supplied = data.stats && typeof data.stats === 'object' ? data.stats : {};
  const stats = {};
  for (const key of ['attack', 'speed', 'defense', 'net', 'control', 'stamina']) {
    stats[key] = Number.isFinite(supplied[key]) ? number(supplied[key], .4, 1.6) : 1;
  }
  return {
    x: x / magnitude, z: z / magnitude,movement:movementSettings(data.movement),
    assist: data.assist === true, sprint: data.sprint === true,
    sprintAssist: data.sprintAssist === true, stats,
    racketStyle: ['control', 'attack', 'aero'].includes(data.racketStyle) ? data.racketStyle : 'control',
  };
}

export function readStroke(data) {
  const kind = Object.hasOwn(SHOT_DEPTHS, data.kind) ? data.kind : 'auto';
  const target = Number.isFinite(data.target?.x) && Number.isFinite(data.target?.z)
    ? {x: number(data.target.x, -2.45, 2.45), z: number(data.target.z, -6.45, -.65)} : null;
  return {kind, target,...serveSettings({style:data.style??(data.high?'high':'low'),placement:data.placement}), high: data.high === true, aim: number(data.aim, -1, 1)};
}

export class OnlineMatch {
  constructor(firstServer = 0) {
    this.score = [0, 0];
    this.server = firstServer;
    this.players = [0, 1].map(() => ({pos: still(), vel: still(), jump: 0, energy: 100, jumpMotion: new JumpMotion(COURT_JUMP),
      burst:new BurstEnergy(),balance:new MovementBalance(),dash:new Dash(), ownership:new MovementOwnership(), lastMove:-100, intercept:null,
      swing: 0, kind: 'clear', contact: null, move: quietInput(), pending: null,
      swinging: null, assistTarget: null, lastKind: null, lastTarget: null}));
    this.ball = {pos: still(), vel: still()};
    this.stroke = 0;
    this.tick = 0;
    this.prepareServe();
  }

  prepareServe() {
    this.phase = 'serve';
    this.rally = 0;
    this.hitter = null;
    this.serveFlight = false;
    this.result = null;
    this.remaining = 20;
    const lane = this.serviceLane();
    for (const [seat, player] of this.players.entries()) {
      // Each player faces the net. Their matching local lanes are diagonal in world space.
      player.pos = {x: lane * (seat === this.server ? .72 : 1.12), y: 0, z: seat === this.server ? 3.3 : 3.8};
      player.vel = still();
      player.jumpMotion.reset();
      player.dash.reset();player.balance.reset();player.dashSpeed=0;player.readUntil=0;player.ownership.reset();player.lastMove=-100;player.intercept=null;
      player.jump = player.swing = 0;player.quality=null;player.reason='';player.contactTime=0;player.timed=player.punch=false;
      player.contact = player.pending = player.swinging = player.assistTarget = null;
      player.lastKind = player.lastTarget = null;
    }
    this.holdShuttle();
  }

  serviceLane() {
    return singlesServiceLane(this.score[this.server]);
  }

  serviceReady() {
    const {x, z} = this.players[this.server].pos;
    const lateral = x * this.serviceLane();
    return lateral >= .12 && lateral <= COURT.halfWidth - .12
      && z >= COURT.shortServiceLine + .12 && z <= COURT.halfLength - .12;
  }

  holdShuttle() {
    const feet = this.players[this.server].pos;
    this.ball.pos = courtView({x: feet.x, y: 1.06, z: feet.z - .65}, this.server);
    this.ball.vel = still();
  }

  jump(seat) {
    if (this.phase === 'rally'&&!this.players[seat].dash.remaining) this.players[seat].jumpMotion.request();
  }

  dash(seat) {
    const p=this.players[seat],m=p.move;
    if(this.phase!=='rally'||p.jump>0)return;
    const move={x:m.x,z:-m.z,active:Math.hypot(m.x,m.z)>.1};
    const aim=dashDirection(move,p.pos,p.vel,this.hitter!==seat&&p.intercept);
    if(aim.distance<.24||!p.dash.start(aim.x,aim.z,p.energy,aim.distance))return;
    p.lastMove=this.tick+11;p.energy-=8;p.burst.spend(26);
  }

  planReceive(seat,kind) {
    const p=this.players[seat];
    p.intercept=receivePlan(courtView(this.ball.pos,seat),courtView(this.ball.vel,seat),p.pos,p.move.stats,kind,this.rally);
    p.assistTarget=receivingTarget({intercept:p.intercept},p.pos);
  }

  swing(seat, stroke) {
    if (this.phase === 'serve' && seat === this.server) {
      if (!this.serviceReady()) return;
      const lane = this.serviceLane();
      this.holdShuttle();
      const plan=playerServe({lane,style:stroke.style??(stroke.high?'high':'low'),placement:stroke.placement,aim:stroke.aim});
      const target=courtView({...plan.target,y:0},seat);
      this.hit(seat, 'serve', target, {up:plan.up});
      this.serveFlight = true;
      return;
    }
    const player = this.players[seat];
    if (this.phase !== 'rally' || seat === this.hitter || player.swinging) return;
    if(stroke.kind!=='auto'||player.pending)this.planReceive(seat,stroke.kind);
    player.pending = {...stroke, created: this.tick, expires: this.tick + 540};
  }

  hit(seat, kind, target, options) {
    const player = this.players[seat];
    if(kind==='serve')player.contactTime=.2;
    player.swing = player.contactTime;
    player.kind = kind;
    player.contact = {...this.ball.pos};
    player.pending = null;
    player.swinging = null;
    player.lastKind = kind;
    player.lastTarget = courtView(target, seat);
    const velocity = options.velocity||solveShot(this.ball.pos, target, kind, options);
    player.quality=options.quality??null;
    player.reason=options.reason??'';
    player.timed=options.timed===true;
    player.punch=options.punch===true;
    const defender=this.players[1-seat];
    this.opening=kind==='serve'?null:readOpening({type:kind,contact:courtView(this.ball.pos,seat),target:player.lastTarget,
      defender:courtView(defender.pos,1),velocity:courtView(defender.vel,1),quality:options.quality,speed:Math.hypot(velocity.x,velocity.y,velocity.z)});
    this.launchSpeed=Math.round(Math.hypot(velocity.x,velocity.y,velocity.z)*3.6);
    if (options.fault === 'net') velocity.y = Math.min(-2.5, velocity.y);
    this.ball.vel = velocity;
    this.serveFlight = false;
    this.phase = 'rally';
    this.hitter = seat;
    this.rally++;
    this.stroke++;
    defender.readUntil=this.tick+Math.ceil(splitDelay(kind,Math.hypot(velocity.x,velocity.z),defender.move.stats.defense)/MATCH_STEP);
    this.planReceive(1-seat,'auto');
  }

  receive(seat) {
    const player = this.players[seat], pending = player.pending;
    if (!pending||player.swing>0) return;
    if (pending.expires < this.tick) {
      player.pending = null;
      return;
    }
    const position = courtView(this.ball.pos, seat);
    const velocity = courtView(this.ball.vel, seat);
    const input = player.move, assisted = input.assist;
    const speed = Math.hypot(player.vel.x, player.vel.z);
    const kind=chooseReturn({position,velocity,player:player.pos,playerVelocity:player.vel,speed,jump:player.jump,stamina:player.energy,
      assisted,kind:pending.kind,rally:this.rally,aim:pending.target,opponent:courtView(this.players[1-seat].pos,1)});
    const ticks=contactTicks(kind,this.rally===1);
    const delay=ticks*MATCH_STEP;
    const age = (this.tick - pending.created) * MATCH_STEP;
    const contact = swingWindow({
      position, velocity, player: player.pos, playerVelocity: player.vel,
      kind, jump: player.jump, assisted, age, lookAhead: delay, active: true,
      lastHitter: 'opponent',
      reachBonus: (input.stats.defense - 1) * .55,
    });
    if (!contact) return;
    const target=naturalReturn({position:contact,aim:pending.aim,kind,target:pending.target,
      opponent:courtView(this.players[1-seat].pos,1),auto:pending.kind==='auto'});
    player.pending = null;
    player.contactTime=delay;
    player.swing = .001;
    player.kind=kind;player.contact=courtView(contact,seat);
    player.swinging = {kind,target,contact,created:pending.created,due:this.tick+ticks-1};
  }

  finishSwing(seat) {
    const player = this.players[seat], swing = player.swinging;
    if (!swing || this.tick < swing.due) return;
    const position = courtView(this.ball.pos, seat), input = player.move;
    const velocity = courtView(this.ball.vel, seat);
    if(!meetsRacket(position,velocity,swing.contact,player.pos,player.jump,1,swing.kind)) {
      // Match the local simulation's short contact window while retaining
      // the same physical string intersection on every tick.
      if(this.tick>=swing.due+2){player.swinging=null;player.swing=0;}
      return;
    }
    player.swinging = null;
    const {shot,velocity:launch,cost}=playReturn({position,player:player.pos,kind:swing.kind,target:swing.target,incomingSpeed:Math.hypot(velocity.x,velocity.z),
      speed:player.dashSpeed||Math.hypot(player.vel.x,player.vel.z),jump:player.jump,stamina:player.energy,stats:input.stats,
      racketStyle:input.racketStyle,assisted:input.assist,bodyLoad:player.balance.load,lead:(this.tick+1-swing.created)*MATCH_STEP});
    player.energy=Math.max(0,player.energy-cost);
    if(['smash','slicesmash','netkill'].includes(swing.kind))player.burst.spend(shot.heavy?10:5);
    this.hit(seat,swing.kind,courtView(shot.target,seat),{velocity:courtView(launch,seat),timed:shot.timed,punch:shot.punch,quality:shot.quality,reason:shot.reason});
  }

  movePlayer(player, seat) {
    const input = player.move;
    let x = input.x, z = input.z;
    const incoming = this.phase === 'rally' && this.hitter !== seat;
    const magnitude=Math.hypot(x,z), manual=magnitude>.1;
    const owned=player.ownership.step({active:manual,rally:this.rally,phase:this.phase,lastHitter:incoming?'opponent':'player',assist:input.assist,dt:MATCH_STEP});
    const chase=input.sprintAssist&&incoming?pursuitSprint({x:x/(magnitude||1),z:-z/(magnitude||1),magnitude},player.pos,player.assistTarget):0;
    const sprint=player.energy>8?(input.sprint?1:chase)*player.burst.power:0;
    let burstEffort=sprint;
    if(player.jump>0){
      // Preserve takeoff momentum until the feet are on the mat.
    }else if(player.dash.remaining>0) {
      player.vel=still();
    }else if(!manual&&!owned&&input.assist&&this.phase==='rally'&&player.jump===0&&this.tick-player.lastMove>3) {
      const target=incoming?(this.tick<player.readUntil?player.pos:player.assistTarget):recoveryTarget(player.lastKind,player.lastTarget,player.quality);
      burstEffort=incoming&&player.energy>8?Number(input.sprintAssist)*player.burst.power:0;
      const top=footSpeed(input.stats,player.energy,incoming?'chase':'recover',burstEffort);
      approachVelocity(player.pos,player.vel,target,top,MATCH_STEP,input.movement);
    }else{
      const top=footSpeed(input.stats,player.energy,'manual',sprint);
      player.vel.x=moveVelocity(player.vel.x,x*top,MATCH_STEP,input.movement);
      player.vel.z=moveVelocity(player.vel.z,z*top,MATCH_STEP,input.movement);
      if(manual)player.lastMove=this.tick;
    }
    const speed=Math.hypot(player.vel.x,player.vel.z),dash=player.dash.step(MATCH_STEP,x,z);
    player.dashSpeed=Math.hypot(dash.x,dash.z)/MATCH_STEP;
    player.pos.x=clamp(player.pos.x+player.vel.x*MATCH_STEP+dash.x,-3.4,3.4);
    player.pos.z=clamp(player.pos.z+player.vel.z*MATCH_STEP+dash.z,.65,7.35);
    const jump = player.jumpMotion.step(MATCH_STEP, player.energy);
    if(jump.launched){takeoffVelocity(player.vel);player.burst.spend(15);}
    player.jump = jump.height;
    player.balance.step(MATCH_STEP,player.vel,{airborne:player.jump>0,dashing:player.dash.remaining>0});
    player.burst.step(MATCH_STEP,{sprint:burstEffort,speed,turn:player.balance.turn,resting:this.phase!=='rally',skill:input.stats.stamina});
    player.energy = clamp(player.energy - jump.cost
      + movementEnergyRate({speed,
        sprinting: Boolean(manual && sprint>.55), staminaSkill: input.stats.stamina,
        resting: this.phase !== 'rally'}) * MATCH_STEP, 0, 100);
    if (player.swing) {
      player.swing += MATCH_STEP;
      if (player.swing >= strokeTiming(player.kind).recovery) player.swing = 0;
    }
  }

  point(winner, reason, landing = null) {
    this.score[winner]++;
    this.server = winner;
    this.result = {winner, reason, landing, opening:winner===this.hitter?this.opening:null};
    this.phase = matchFinished(this.score, 11) ? 'finished' : 'point';
    this.remaining = 1.05;
    this.ball.vel = still();
    for (const player of this.players) player.pending = null;
  }

  step() {
    this.tick++;
    if (this.phase === 'finished') return;
    this.remaining -= MATCH_STEP;
    if (this.phase === 'point') {
      for (const [seat, player] of this.players.entries()) this.movePlayer(player, seat);
      if (this.remaining <= 0) this.prepareServe();
      return;
    }
    for (const [seat, player] of this.players.entries()) this.movePlayer(player, seat);
    if (this.phase === 'serve') {
      this.holdShuttle();
      if (this.remaining <= 0) this.point(1 - this.server, '发球超时');
      return;
    }
    this.receive(1 - this.hitter);
    const previous = {...this.ball.pos};
    const ball = advance(this.ball.pos, this.ball.vel, MATCH_STEP);
    const blocked=netCollision(previous,ball);
    if(blocked){
      this.ball.pos=blocked;
      this.point(1-this.hitter,'触网',blocked);
      return;
    }
    const previousStroke = this.stroke;
    this.finishSwing(1 - this.hitter);
    if (this.stroke !== previousStroke || this.phase !== 'rally') return;
    const landing = groundCrossing(previous, ball);
    if (!landing) return;
    this.ball.pos = landing;
    const receivingSide = this.hitter === 0 ? landing.z < 0 : landing.z > 0;
    const serviceLineMargin = LINE_HALF_WIDTH + CORK_RADIUS;
    const localLanding = this.serveFlight ? courtView(landing, this.server) : null;
    const goodService = !localLanding || (localLanding.x * this.serviceLane() <= serviceLineMargin
      && localLanding.z <= -COURT.shortServiceLine + serviceLineMargin);
    const inside = landingCall(landing).inside && receivingSide && goodService;
    this.point(inside ? this.hitter : 1 - this.hitter, inside ? '落地' : this.serveFlight ? '发球出界' : '出界', landing);
  }

  snapshot() {
    return {
      score: this.score, server: this.server, phase: this.phase, hitter: this.hitter, rally: this.rally,
      stroke: this.stroke, launchSpeed:this.launchSpeed, tick: this.tick, remaining: this.remaining, ball: this.ball, result: this.result,
      service: this.phase === 'serve' ? {lane: this.serviceLane(), ready: this.serviceReady()} : null,
      players: this.players.map(({pos, vel, jump, energy, swing, kind, contact,contactTime,pending,swinging,intercept,timed,punch,quality,reason,ownership,dash,burst,inputSeq}) =>
        ({pos, vel, jump, energy, swing, kind, contact,contactTime,queued:Boolean(pending||swinging),intercept,timed,punch,quality,reason,
          inputSeq:inputSeq??0,burst:burst.value,manual:ownership.manual,dash:dash.remaining>0?{x:dash.x,z:dash.z}:null})),
    };
  }
}
