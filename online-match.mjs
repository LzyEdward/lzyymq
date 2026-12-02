import {advance, clamp, COURT, groundCrossing, landingCall, solveShot} from './physics.mjs';
import {matchFinished, singlesServiceSide} from './competition.mjs';
import {canContact, receiveIntercept, receivingTarget} from './controls.mjs';
import {SHOT_DEPTHS, smartStroke, strokeOutcome, techniqueTarget} from './gameplay.mjs';
import {moveVelocity} from './motion.mjs';

export const MATCH_STEP = 1 / 120;
export const ONLINE_PORT_ROUTE = '/online';
export const ROOM_CODE = /^[A-Z2-9]{6}$/;

export function courtView(point, seat) {
  const side = seat === 0 ? 1 : -1;
  return {x: point.x * side, y: point.y, z: point.z * side};
}

const still = () => ({x: 0, y: 0, z: 0});
const number = (value, min, max) => Number.isFinite(value) ? clamp(value, min, max) : 0;
export const quietInput = () => ({x: 0, z: 0, assist: false, sprint: false});

export function readMovement(data) {
  const x = number(data.x, -1, 1), z = number(data.z, -1, 1);
  const magnitude = Math.max(1, Math.hypot(x, z));
  return {x: x / magnitude, z: z / magnitude, assist: data.assist === true, sprint: data.sprint === true};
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
    this.players = [0, 1].map(() => ({pos: still(), vel: still(), jump: 0, jumpV: 0,
      swing: 0, kind: 'clear', contact: null, move: quietInput(), pending: null, assistTarget: null}));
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
    const lane = singlesServiceSide(this.server === 0 ? 'player' : 'opponent', this.score);
    for (const [seat, player] of this.players.entries()) {
      player.pos = {x: (seat === 0 ? lane : -lane) * .72, y: 0, z: seat === this.server ? 3.3 : 3.8};
      player.vel = still();
      player.jump = player.jumpV = player.swing = 0;
      player.contact = player.pending = player.assistTarget = null;
    }
    this.holdShuttle();
  }

  holdShuttle() {
    const feet = this.players[this.server].pos;
    this.ball.pos = courtView({x: feet.x, y: 1.16, z: feet.z - .65}, this.server);
    this.ball.vel = still();
  }

  jump(seat) {
    const player = this.players[seat];
    if (this.phase === 'rally' && player.jump === 0 && player.jumpV === 0) player.jumpV = 4.3;
  }

  swing(seat, stroke) {
    if (this.phase === 'serve' && seat === this.server) {
      this.serveTargetLane = -Math.sign(this.ball.pos.x);
      const target = {x: this.serveTargetLane * (1.12 + .5 * stroke.aim),
        z: (seat === 0 ? -1 : 1) * (stroke.high ? 5.72 : 2.37)};
      this.hit(seat, 'serve', target, {up: stroke.high ? 9.5 : 3.75});
      this.serveFlight = true;
      return;
    }
    const player = this.players[seat];
    if (this.phase !== 'rally' || seat === this.hitter || player.pending || player.swing > 0) return;
    player.pending = {...stroke, expires: this.tick + 70};
  }

  hit(seat, kind, target, options) {
    const player = this.players[seat];
    player.swing = .135;
    player.kind = kind;
    player.contact = {...this.ball.pos};
    player.pending = null;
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
      intercept: receiveIntercept(position, flight, receiver.pos, 1, 7.6, 1.8),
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
    const assisted = player.move.assist;
    if (!canContact({position, velocity, player: player.pos, jump: player.jump, assisted,
      active: true, lastHitter: 'opponent'})) return;
    // An early click waits for a reachable height instead of hitting a fast rising clear.
    if (velocity.y > 1.8 && position.y > 1.75) return;
    const speed = Math.hypot(player.vel.x, player.vel.z);
    const kind = pending.kind === 'auto' ? smartStroke({position, player: player.pos, speed,
      jump: player.jump, assisted, aimShort: pending.target?.z > -2.8}) : pending.kind;
    const target = techniqueTarget({position, aim: pending.aim, kind, manual: pending.target});
    const stroke = strokeOutcome({position, player: player.pos, kind, target, speed, jump: player.jump, assisted});
    this.hit(seat, kind, courtView(stroke.target, seat), {quality: stroke.quality,
      speed: stroke.speedMps, fault: stroke.fault});
  }

  movePlayer(player, seat) {
    const input = player.move;
    let x = input.x, z = input.z;
    let speed = input.sprint ? 8.3 : 5.65;
    if (!x && !z && input.assist && this.phase === 'rally') {
      const target = this.hitter !== seat && player.assistTarget ? player.assistTarget : {x: 0, z: 3.85};
      const dx = target.x - player.pos.x, dz = target.z - player.pos.z;
      const distance = Math.hypot(dx, dz);
      x = dx / Math.max(.6, distance);
      z = dz / Math.max(.6, distance);
      speed = this.hitter !== seat ? 7.6 : 2.6;
    }
    for (const axis of ['x', 'z']) player.vel[axis] = moveVelocity(player.vel[axis], (axis === 'x' ? x : z) * speed, MATCH_STEP);
    player.pos.x = clamp(player.pos.x + player.vel.x * MATCH_STEP, -3.4, 3.4);
    player.pos.z = clamp(player.pos.z + player.vel.z * MATCH_STEP, .65, 7.35);
    if (this.phase === 'serve') {
      const lane = (seat === 0 ? 1 : -1) * singlesServiceSide(this.server === 0 ? 'player' : 'opponent', this.score);
      player.pos.x = lane * clamp(player.pos.x * lane, .24, COURT.halfWidth - .12);
      player.pos.z = clamp(player.pos.z, 2.65, 6.5);
    }
    if (player.jumpV || player.jump) {
      player.jumpV -= 15 * MATCH_STEP;
      player.jump = Math.max(0, player.jump + player.jumpV * MATCH_STEP);
      if (player.jump === 0) player.jumpV = 0;
    }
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
    const landing = groundCrossing(previous, ball);
    if (!landing) return;
    this.ball.pos = landing;
    const receivingSide = this.hitter === 0 ? landing.z < 0 : landing.z > 0;
    const goodService = !this.serveFlight || (landing.x * this.serveTargetLane > 0 && Math.abs(landing.z) >= 1.95);
    const inside = landingCall(landing).inside && receivingSide && goodService;
    this.point(inside ? this.hitter : 1 - this.hitter, inside ? '落地' : this.serveFlight ? '发球出界' : '出界', landing);
  }

  snapshot() {
    return {
      score: this.score, server: this.server, phase: this.phase, hitter: this.hitter, rally: this.rally,
      stroke: this.stroke, tick: this.tick, remaining: this.remaining, ball: this.ball, result: this.result,
      players: this.players.map(({pos, vel, jump, swing, kind, contact}) => ({pos, vel, jump, swing, kind, contact})),
    };
  }
}
