import {advance, clamp, COURT, CORK_RADIUS, LINE_HALF_WIDTH, groundCrossing, landingCall, solveShot} from './physics.mjs';
import {matchFinished, singlesServiceLane} from './competition.mjs';
import {defensiveReach, receiveIntercept, receivingTarget, strokeTiming, swingWindow} from './controls.mjs';
import {racketPowerBoost, SHOT_DEPTHS, smartStroke, strokeOutcome, techniqueTarget} from './gameplay.mjs';
import {moveVelocity} from './motion.mjs';
import {JumpMotion} from './interaction.mjs';
import {movementEnergyRate} from './tactics.mjs';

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
  racketStyle: 'control',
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
    x: x / magnitude, z: z / magnitude,
    assist: data.assist === true, sprint: data.sprint === true,
    sprintAssist: data.sprintAssist === true, stats,
    racketStyle: ['control', 'attack', 'aero'].includes(data.racketStyle) ? data.racketStyle : 'control',
  };
}

export function readStroke(data) {
  const kind = Object.hasOwn(SHOT_DEPTHS, data.kind) ? data.kind : 'auto';
  const target = Number.isFinite(data.target?.x) && Number.isFinite(data.target?.z)
    ? {x: number(data.target.x, -2.45, 2.45), z: number(data.target.z, -6.45, -.65)} : null;
  return {kind, target, high: data.high === true, aim: number(data.aim, -1, 1)};
}

export class OnlineMatch {
  constructor(firstServer = 0) {
    this.score = [0, 0];
    this.server = firstServer;
    this.players = [0, 1].map(() => ({pos: still(), vel: still(), jump: 0, energy: 100, jumpMotion: new JumpMotion(),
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
      player.jump = player.swing = 0;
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
    this.ball.pos = courtView({x: feet.x, y: 1.16, z: feet.z - .65}, this.server);
    this.ball.vel = still();
  }

  jump(seat) {
    if (this.phase === 'rally') this.players[seat].jumpMotion.request();
  }

  swing(seat, stroke) {
    if (this.phase === 'serve' && seat === this.server) {
      if (!this.serviceReady()) return;
      const lane = this.serviceLane();
      this.holdShuttle();
      const target = courtView({x: -lane * 1.12 + .5 * stroke.aim, y: 0,
        z: stroke.high ? -5.72 : -(COURT.shortServiceLine + .39)}, seat);
      this.hit(seat, 'serve', target, {up: stroke.high ? 9.5 : 3.75});
      this.serveFlight = true;
      return;
    }
    const player = this.players[seat];
    if (this.phase !== 'rally' || seat === this.hitter || player.pending || player.swing > 0) return;
    player.pending = {...stroke, created: this.tick, expires: this.tick + 540};
  }

  hit(seat, kind, target, options) {
    const player = this.players[seat];
    player.swing = .135;
    player.kind = kind;
    player.contact = {...this.ball.pos};
    player.pending = null;
    player.swinging = null;
    player.lastKind = kind;
    player.lastTarget = courtView(target, seat);
    const velocity = solveShot(this.ball.pos, target, kind, options);
    if (options.fault === 'net') velocity.y = Math.min(-2.5, velocity.y);
    this.ball.vel = velocity;
    this.serveFlight = false;
    this.phase = 'rally';
    this.hitter = seat;
    this.rally++;
    this.stroke++;
    const receiver = this.players[1 - seat];
    const position = courtView(this.ball.pos, 1 - seat);
    const flight = courtView(velocity, 1 - seat);
    receiver.assistTarget = receivingTarget({
      intercept: receiveIntercept(position, flight, receiver.pos, 1, 6.6 * receiver.move.stats.defense
        * receiver.move.stats.speed, 1.8),
    }, receiver.pos);
  }

  receive(seat) {
    const player = this.players[seat], pending = player.pending;
    if (!pending) return;
    if (pending.expires < this.tick) {
      player.pending = null;
      return;
    }
    const position = courtView(this.ball.pos, seat);
    const velocity = courtView(this.ball.vel, seat);
    const input = player.move, assisted = input.assist;
    const speed = Math.hypot(player.vel.x, player.vel.z);
    const kind = pending.kind === 'auto' ? smartStroke({position, player: player.pos, speed,
      jump: player.jump, stamina: player.energy, assisted, aimShort: pending.target?.z > -2.8}) : pending.kind;
    const delay = strokeTiming(kind, this.players[this.hitter].lastKind === 'serve' && this.rally === 1).contact;
    const age = (this.tick - pending.created) * MATCH_STEP;
    const contact = swingWindow({
      position, velocity, player: player.pos, playerVelocity: player.vel,
      kind, jump: player.jump, assisted, age, lookAhead: delay, active: true,
      lastHitter: 'opponent', preparing: true,
      reachBonus: (input.stats.defense - 1) * .55,
    });
    if (!contact) return;
    const target = techniqueTarget({position: contact, aim: pending.aim, kind, manual: pending.target});
    player.pending = null;
    player.swing = .001;
    player.swinging = {kind, target, contact, due: this.tick + Math.max(1, Math.round(delay / MATCH_STEP))};
  }

  finishSwing(seat) {
    const player = this.players[seat], swing = player.swinging;
    if (!swing || this.tick < swing.due) return;
    const position = courtView(this.ball.pos, seat), input = player.move;
    player.swinging = null;
    const velocity = courtView(this.ball.vel, seat);
    if (Math.hypot(position.x - swing.contact.x, position.y - swing.contact.y,
      position.z - swing.contact.z) > .58
      || (position.y - player.jump < 2.30 && !defensiveReach(position, player.pos, player.jump))
      || (position.y - player.jump >= 2.30 && !swingWindow({
        position, velocity, player: player.pos, playerVelocity: player.vel,
        kind: swing.kind, jump: player.jump, assisted: input.assist, age: .24,
        lookAhead: .001, active: true, lastHitter: 'opponent', preparing: true,
        reachBonus: (input.stats.defense - 1) * .55,
      }))) {
      player.swing = 0;
      return;
    }
    const speed = Math.hypot(player.vel.x, player.vel.z);
    const boost = (input.stats.control - 1) * .30
      + (['drop', 'slicedrop', 'net', 'netcross', 'lift'].includes(swing.kind)
        ? (input.stats.net - 1) * .25 : 0);
    const stroke = strokeOutcome({
      position, player: player.pos, kind: swing.kind, target: swing.target,
      speed, jump: player.jump,
      stamina: player.energy * (.72 + .28 * input.stats.stamina),
      assisted: input.assist, qualityBonus: boost,
      attackBonus: Math.max(0, input.stats.attack - 1),
    });
    if (stroke.speedMps !== null) {
      stroke.speedMps = clamp((stroke.speedMps + racketPowerBoost(input.racketStyle, swing.kind))
        * (.4 + .6 * input.stats.attack), 16, 110);
    }
    const options = {
      quality: stroke.quality, speed: stroke.speedMps,
      touch: input.stats.net, fault: stroke.fault,
    };
    this.hit(seat, swing.kind, courtView(stroke.target, seat), options);
  }

  movePlayer(player, seat) {
    const input = player.move;
    let x = input.x, z = input.z;
    const incoming = this.phase === 'rally' && this.hitter !== seat;
    const energyFactor = .80 + .20 * clamp(player.energy / 35, 0, 1);
    const sprint = Number(input.sprint || (input.sprintAssist && incoming));
    let speed = (5.65 + 2.65 * sprint) * input.stats.speed * energyFactor;
    const manual = Math.hypot(x, z) > .1;
    if (!manual && input.assist && this.phase === 'rally' && player.jump === 0) {
      const softDrop = this.hitter === seat && player.lastTarget?.z > -2.2
        && ['drop', 'slicedrop', 'net', 'netcross'].includes(player.lastKind);
      const target = incoming && player.assistTarget ? player.assistTarget
        : softDrop ? {x: player.lastTarget.x * .32, z: 2.68}
          : {x: player.pos.x * .3, z: 4};
      const dx = target.x - player.pos.x, dz = target.z - player.pos.z;
      const distance = Math.hypot(dx, dz);
      speed = (incoming ? (input.sprintAssist ? 8 : 6.6) * input.stats.defense * input.stats.speed
        : 2.6 * input.stats.speed) * energyFactor;
      const desired = Math.min(speed, distance * 7);
      const velocityScale = 1 - Math.exp(-12 * MATCH_STEP);
      player.vel.x += ((distance > .025 ? dx / distance * desired : 0) - player.vel.x) * velocityScale;
      player.vel.z += ((distance > .025 ? dz / distance * desired : 0) - player.vel.z) * velocityScale;
      speed = Math.hypot(player.vel.x, player.vel.z);
    } else {
      player.vel.x = moveVelocity(player.vel.x, x * speed, MATCH_STEP);
      player.vel.z = moveVelocity(player.vel.z, z * speed, MATCH_STEP);
      speed = Math.hypot(player.vel.x, player.vel.z);
    }
    player.pos.x = clamp(player.pos.x + player.vel.x * MATCH_STEP, -3.4, 3.4);
    player.pos.z = clamp(player.pos.z + player.vel.z * MATCH_STEP, .65, 7.35);
    const jump = player.jumpMotion.step(MATCH_STEP, player.energy);
    player.jump = jump.height;
    player.energy = clamp(player.energy - jump.cost
      + movementEnergyRate({speed,
        sprinting: Boolean(manual && input.sprint), staminaSkill: input.stats.stamina,
        resting: this.phase !== 'rally'}) * MATCH_STEP, 0, 100);
    if (player.swing) {
      player.swing += MATCH_STEP;
      if (player.swing >= .55) player.swing = 0;
    }
  }

  point(winner, reason, landing = null) {
    this.score[winner]++;
    this.server = winner;
    this.result = {winner, reason, landing};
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
    if (previous.z * ball.z <= 0 && previous.z !== ball.z) {
      const t = previous.z / (previous.z - ball.z);
      const netY = previous.y + t * (ball.y - previous.y);
      const netX = previous.x + t * (ball.x - previous.x);
      if (netY < COURT.netHeight + .035 && Math.abs(netX) <= 3.13) {
        this.ball.pos = {x: netX, y: netY, z: 0};
        this.point(1 - this.hitter, '触网', {x: netX, y: netY, z: 0});
        return;
      }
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
      stroke: this.stroke, tick: this.tick, remaining: this.remaining, ball: this.ball, result: this.result,
      service: this.phase === 'serve' ? {lane: this.serviceLane(), ready: this.serviceReady()} : null,
      players: this.players.map(({pos, vel, jump, energy, swing, kind, contact}) => ({pos, vel, jump, energy, swing, kind, contact})),
    };
  }
}
