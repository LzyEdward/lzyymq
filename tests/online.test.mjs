import assert from 'node:assert/strict';
import {once} from 'node:events';
import {createServer} from 'node:http';
import test from 'node:test';
import {WebSocket} from 'ws';
import {OnlineMatch, courtView, readMovement, readStroke} from '../online-match.mjs';
import {attachOnlineRooms} from '../online-server.mjs';

test('both seats start diagonally and both views agree on odd/even serve direction and landing', () => {
  for (const seat of [0, 1]) {
    for (const score of [0, 1]) {
      for (const high of [false, true]) {
        for (const aim of [-1, 0, 1]) {
          const match = new OnlineMatch(seat);
          match.score[seat] = score;
          match.score[1 - seat] = 1 - score;
          match.prepareServe();
          const lane = score === 0 ? 1 : -1;
          const server = match.players[seat], receiver = match.players[1 - seat];
          assert.deepEqual(match.snapshot().service, {lane, ready: true});
          assert.equal(Math.sign(server.pos.x), lane);
          assert.equal(Math.sign(receiver.pos.x), lane);
          assert.ok(courtView(receiver.pos, 1).x * lane < 0);
          assert.ok(courtView(match.ball.pos, seat).z > 0);
          const stances = match.players.map(p => ({...p.pos}));
          match.swing(1 - seat, readStroke({}));
          assert.equal(match.phase, 'serve');
          match.swing(seat, readStroke({high, aim}));
          assert.equal(match.phase, 'rally');
          assert.deepEqual(match.players.map(p => p.pos), stances);
          const contact = courtView(server.contact, seat);
          const launch = courtView(match.ball.vel, seat);
          assert.ok(contact.x * lane > 0 && contact.z > 1.98);
          assert.ok(launch.x * lane < 0 && launch.z < 0);
          for (let tick = 0; tick < 500 && match.phase === 'rally'; tick++) match.step();
          assert.equal(match.result.reason, '落地');
          assert.equal(match.score[seat], score + 1);
          const landing = courtView(match.result.landing, seat);
          const received = courtView(match.result.landing, 1 - seat);
          assert.ok(landing.z < -1.98 && landing.x * lane < 0);
          assert.ok(received.z > 1.98 && Math.sign(received.x) === Math.sign(receiver.pos.x));
          assert.ok(high ? received.z > 5 : received.z < 3);
        }
      }
    }
  }
});

test('both players can move freely before a serve and an illegal serve never teleports either player', () => {
  for (const seat of [0, 1]) {
    const match = new OnlineMatch(seat);
    for (const player of match.players) player.move = readMovement({x: -1, z: -1});
    for (let tick = 0; tick < 95; tick++) match.step();
    assert.ok(match.players.every(p => p.pos.x < -1 && p.pos.z < 2));
    assert.deepEqual(match.snapshot().service, {lane: 1, ready: false});
    const displaced = match.players.map(p => ({...p.pos}));
    match.swing(seat, readStroke({}));
    assert.equal(match.phase, 'serve');
    assert.deepEqual(match.players.map(p => p.pos), displaced);

    const server = match.players[seat];
    for (const pos of [{x: 1, z: 1.7}, {x: 3.2, z: 3.1}, {x: 1, z: 7.1}, {x: 0, z: 3.1}]) {
      server.pos = {...pos, y: 0};
      match.swing(seat, readStroke({}));
      assert.equal(match.phase, 'serve');
      assert.deepEqual(server.pos, {...pos, y: 0});
    }

    server.move = readMovement({x: 1, z: 1});
    for (let tick = 0; tick < 240 && !match.serviceReady(); tick++) match.step();
    assert.ok(match.snapshot().service.ready);
    const from = {...server.pos};
    match.swing(seat, readStroke({}));
    assert.equal(match.phase, 'rally');
    assert.deepEqual(server.pos, from);
  }
});

test('the server receives a real rally and plays a complete 11-point game', () => {
  for (const seat of [0, 1]) {
    for (const score of [0, 1]) {
      for (const high of [false, true]) {
        const match = new OnlineMatch(seat);
        match.score[seat] = score;
        match.prepareServe();
        const receiver = 1 - seat;
        match.players[receiver].move = readMovement({assist: true});
        match.swing(seat, readStroke({high}));
        match.swing(receiver, readStroke({kind: 'lift'}));
        for (let tick = 0; tick < 480 && match.phase === 'rally' && match.rally === 1; tick++) match.step();
        assert.equal(match.rally, 2);
        assert.equal(match.hitter, receiver);
        assert.ok(courtView(match.ball.vel, receiver).z < 0);
      }
    }
  }

  const match = new OnlineMatch();
  for (let tick = 0; tick < 12_000 && match.phase !== 'finished'; tick++) {
    if (match.phase === 'serve') match.swing(match.server, readStroke({}));
    match.step();
  }
  assert.equal(match.phase, 'finished');
  assert.deepEqual(match.score, [11, 0]);
});

test('both seats use the same player-relative movement and jump trajectory', () => {
  const match = new OnlineMatch();
  match.phase = 'rally'; match.hitter = 0;
  for (const player of match.players) {
    player.pos = {x: 0, y: 0, z: 4};
    player.move = readMovement({x: 0, z: -1});
  }
  for (let tick = 0; tick < 5; tick++) match.step();
  assert.ok(match.players[0].pos.z < 4 && match.players[1].pos.z < 4);
  assert.ok(Math.abs(match.players[0].pos.z - match.players[1].pos.z) < .001);
  for (const player of match.players) { player.jumpMotion.reset(); player.jump = 0; }
  match.jump(0); match.jump(1); match.step();
  assert.ok(match.players[0].jump > 0);
  assert.equal(match.players[0].jump, match.players[1].jump);
});

test('two WebSocket clients share room, serve, score, and resume their original seats', async t => {
  const server = createServer();
  const close = attachOnlineRooms(server);
  t.after(() => { close(); server.close(); });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = `ws://127.0.0.1:${server.address().port}/online`;
  const peer = async () => {
    const socket = new WebSocket(address);
    await once(socket, 'open');
    return socket;
  };
  function read(socket, predicate) {
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        socket.off('message', check);
        reject(new Error('Timed out waiting for room event'));
      }, 5000);
      function check(raw) {
        const data = JSON.parse(raw.toString());
        if (!predicate(data)) return;
        clearTimeout(timeout);
        socket.off('message', check);
        resolve(data);
      }
      socket.on('message', check);
    });
  }
  const send = (socket, message) => socket.send(JSON.stringify(message));
  const a = await peer(), b = await peer();
  const pong = read(a, m => m.type === 'pong');
  send(a, {type: 'ping', sent: 123.456});
  assert.equal((await pong).sent, 123.456);
  const created = read(a, m => m.type === 'room');
  send(a, {type: 'create'});
  const {code} = await created;
  const joined = read(b, m => m.type === 'room');
  send(b, {type: 'join', code});
  const member = await joined;
  assert.equal(member.seat, 1);
  const start = read(a, m => m.type === 'snapshot');
  send(a, {type: 'ready'});
  send(b, {type: 'ready'});
  const {round} = await start;
  const acknowledged = read(b, m => m.match?.players[1].inputSeq === 90 && m.match.players[1].vel.x > 0);
  send(b, {type: 'move', round, seq: 90, x: .25});
  send(b, {type: 'move', round, seq: 89, x: -1});
  await acknowledged;
  send(b, {type: 'move', round, seq: 91});
  const pointA = read(a, m => m.match?.phase === 'point');
  const pointB = read(b, m => m.match?.phase === 'point');
  send(a, {type: 'hit', round, kind: 'auto'});
  const points = await Promise.all([pointA, pointB]);
  assert.deepEqual(points.map(m => m.match.score), [[1, 0], [1, 0]]);
  const disconnected = read(a, m => m.type === 'room' && !m.connected[1]);
  b.close();
  await disconnected;
  const replacement = await peer();
  const resumed = read(replacement, m => m.type === 'room');
  send(replacement, {type: 'resume', code, token: member.token});
  assert.equal((await resumed).seat, 1);
  const restored = await read(replacement, m => m.type === 'snapshot');
  assert.deepEqual(restored.match.score, [1, 0]);
  const freshInput = read(replacement, m => m.match?.players[1].inputSeq === 1 && m.match.players[1].vel.x > 0);
  send(replacement, {type: 'move', round, seq: 1, x: 1});
  await freshInput;
});
