import assert from 'node:assert/strict';
import {once} from 'node:events';
import {createServer} from 'node:http';
import test from 'node:test';
import {WebSocket} from 'ws';
import {OnlineMatch, courtView, readMovement, readStroke} from '../online-match.mjs';
import {attachOnlineRooms} from '../online-server.mjs';

test('either seat can serve to the correct box and keep the local view facing the net', () => {
  for (const seat of [0, 1]) {
    for (const high of [false, true]) {
      const match = new OnlineMatch(seat);
      assert.ok(courtView(match.ball.pos, seat).z > 0);
      match.swing(1 - seat, readStroke({}));
      assert.equal(match.phase, 'serve');
      match.swing(seat, readStroke({high}));
      for (let tick = 0; tick < 500 && match.phase === 'rally'; tick++) match.step();
      assert.equal(match.result.reason, '落地');
      assert.equal(match.score[seat], 1);
      assert.ok(courtView(match.result.landing, seat).z < -1.95);
    }
  }
});

test('the server receives a real rally and plays a complete 11-point game', () => {
  const match = new OnlineMatch();
  match.players[1].move = readMovement({assist: true});
  match.swing(0, readStroke({}));
  match.swing(1, readStroke({kind: 'lift'}));
  for (let tick = 0; tick < 150 && match.rally < 2; tick++) match.step();
  assert.equal(match.rally, 2);
  assert.equal(match.hitter, 1);
  for (let tick = 0; tick < 12_000 && match.phase !== 'finished'; tick++) {
    if (match.phase === 'serve') match.swing(match.server, readStroke({}));
    match.step();
  }
  assert.equal(match.phase, 'finished');
  assert.equal(Math.max(...match.score), 11);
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
});
