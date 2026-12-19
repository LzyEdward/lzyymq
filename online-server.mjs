import {randomBytes, randomInt} from 'node:crypto';
import {performance} from 'node:perf_hooks';
import {WebSocket, WebSocketServer} from 'ws';
import {onlineFriends} from './online-friends.mjs';
import {MATCH_STEP, ONLINE_PORT_ROUTE, OnlineMatch, ROOM_CODE, quietInput, readMovement, readStroke} from './online-match.mjs';

const RECONNECT_MS = 30_000;
const ROOM_IDLE_MS = 20 * 60_000;
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function attachOnlineRooms(server, {allowedOrigins = [], reconnectMs = RECONNECT_MS, friendsFile = null} = {}) {
  const rooms = new Map();
  const websocket = new WebSocketServer({noServer: true, maxPayload: 10_240, perMessageDeflate: false});
  const send = (socket, message) => {
    if (socket?.readyState === WebSocket.OPEN && socket.bufferedAmount < 128_000) socket.send(JSON.stringify(message));
  };
  const active = room => room.seats.every(seat => seat?.socket?.readyState === WebSocket.OPEN);
  const syncRoom = room => {
    room.seats.forEach((seat, index) => send(seat?.socket, {
      type: 'room', code: room.code, seat: index, token: seat?.token, round: room.round,
      connected: room.seats.map(other => other?.socket?.readyState === WebSocket.OPEN),
      ready: room.ready, started: Boolean(room.match),
      privateInvite: room.privateInvite === true,
      profile: seat?.friendId ? friends.profile(seat.friendId) : null,
      opponent: room.seats[1 - index]?.friendId ? friends.profile(room.seats[1 - index].friendId) : null,
    }));
  };

  const removeRoom = (room, message = '房间已关闭') => {
    rooms.delete(room.code);
    for (const seat of room.seats) {
      send(seat?.socket, {type: 'ended', message});
      if (seat?.socket?.friendId) {
        seat.socket.releaseRoom();
        friends.changed(seat.friendId);
      } else seat?.socket?.close(1000);
    }
  };

  function newRoom(privateInvite = false) {
    if (rooms.size >= 100) return null;
    let code;
    do code = Array.from({length: 6}, () => ALPHABET[randomInt(ALPHABET.length)]).join('');
    while (rooms.has(code));
    const room = {code, seats: [null, null], ready: [false, false], match: null, round: 0,
      activity: performance.now(), privateInvite};
    rooms.set(code, room);
    return room;
  }

  function startMatch(room) {
    room.match = new OnlineMatch(room.round % 2);
    room.round++;
    room.ready = [false, false];
  }

  function createFriendRoom(first, second) {
    const room = newRoom(true);
    if (!room) return false;
    startMatch(room);
    first.assignRoom(room, 0);
    second.assignRoom(room, 1);
    return true;
  }

  const upgrade = (request, socket, head) => {
    if (request.url?.split('?')[0] !== ONLINE_PORT_ROUTE || websocket.clients.size >= 256) {
      socket.destroy();
      return;
    }
    const origin = request.headers.origin;
    const host = request.headers.host;
    if (origin && !allowedOrigins.includes(origin) && origin !== `https://${host}` && origin !== `http://${host}`) {
      socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
      return;
    }
    websocket.handleUpgrade(request, socket, head, peer => websocket.emit('connection', peer));
  };
  server.on('upgrade', upgrade);

  websocket.on('connection', socket => {
    let room = null, seatIndex = -1, rate = 0, rateSince = performance.now();
    const opened = rateSince;
    socket.isAlive = true;
    socket.on('pong', () => { socket.isAlive = true; });
    socket.on('error', () => {});
    const fail = message => send(socket, {type: 'error', message});

    socket.assignRoom = (target, index, member = {token: randomBytes(24).toString('hex'), friendId: socket.friendId}) => {
      room = target;
      socket.room = target;
      if(room.match)room.match.players[index].inputSeq=-1;
      seatIndex = index;
      member.socket = socket;
      member.expires = null;
      member.lastInput = 0;
      if (room.match) {
        room.match.players[index].move = quietInput();
        room.match.players[index].pending = null;
      }
      room.seats[index] = member;
      syncRoom(room);
      if (member.friendId) friends.changed(member.friendId);
    };
    socket.releaseRoom = () => { socket.room = room = null; seatIndex = -1; };

    socket.on('message', (raw, binary) => {
      const now = performance.now();
      if (now - rateSince > 1000) { rateSince = now; rate = 0; }
      if (++rate > 100) { socket.close(1008); return; }
      let data;
      try { data = binary ? null : JSON.parse(raw.toString()); } catch { return; }
      if (!data || typeof data !== 'object') return;
      if(data.type==='ping'&&Number.isFinite(data.sent)){
        send(socket,{type:'pong',sent:data.sent});return;
      }

      if (friends.receive(socket, data, now)) return;

      if (!room) {
        if (!socket.friendId && now - opened > RECONNECT_MS) { socket.close(1008); return; }
        if (data.type === 'create') {
          const created = newRoom();
          if (!created) { fail('房间已满，请稍后再试。'); return; }
          socket.assignRoom(created, 0);
          return;
        }
        if (data.type !== 'join' && data.type !== 'resume') return;
        if (typeof data.code !== 'string' || !ROOM_CODE.test(data.code)) { fail('请输入 6 位房间码。'); return; }
        const target = rooms.get(data.code);
        if (!target) { fail('房间不存在或已关闭。'); return; }
        if (data.type === 'resume') {
          const index = target.seats.findIndex(seat => seat && seat.token === data.token
            && (!seat.friendId || seat.friendId === socket.friendId));
          if (index < 0 || (target.seats[index].expires !== null && target.seats[index].expires <= now)) {
            fail('重连时限已过。'); return;
          }
          const member = target.seats[index];
          member.socket?.close(1000);
          socket.assignRoom(target, index, member);
          return;
        }
        if (target.privateInvite || target.seats[1]) { fail('这间房无法通过房间码加入。'); return; }
        socket.assignRoom(target, 1);
        target.activity = now;
        return;
      }

      if (!rooms.has(room.code) || room.seats[seatIndex].socket !== socket) return;
      if (data.type === 'leave') { removeRoom(room, '球员已离开房间。'); return; }
      if (data.type === 'ready' && (!room.match || room.match.phase === 'finished')) {
        room.ready[seatIndex] = true;
        room.activity = now;
        if (active(room) && room.ready.every(Boolean)) {
          startMatch(room);
        }
        syncRoom(room);
        return;
      }

      const match = room.match;
      if (!match || !active(room) || data.round !== room.round || match.phase === 'finished') return;
      if (data.type === 'move') {
        const player=match.players[seatIndex];
        if(Number.isSafeInteger(data.seq)&&data.seq>=0){
          if(data.seq<=(player.inputSeq??-1))return;
          player.inputSeq=data.seq;
        }
        match.players[seatIndex].move = readMovement(data);
        room.seats[seatIndex].lastInput = now;
      } else if (data.type === 'jump') {
        match.jump(seatIndex);
      } else if (data.type === 'dash') {
        match.dash(seatIndex);
      } else if (data.type === 'hit') {
        match.swing(seatIndex, readStroke(data));
      }
    });
    socket.on('close', () => {
      friends.disconnect(socket);
      const member = room?.seats[seatIndex];
      if (!member || member.socket !== socket || !rooms.has(room.code)) return;
      member.socket = null;
      member.expires = performance.now() + reconnectMs;
      if (room.match) {
        room.match.players[seatIndex].move = quietInput();
        room.match.players[seatIndex].pending = null;
      }
      syncRoom(room);
    });
  });

  let last = performance.now(), accumulator = 0, broadcastAt = last;
  const simulation = setInterval(() => {
    const now = performance.now();
    accumulator += Math.min(.1, (now - last) / 1000);
    last = now;
    const steps = Math.floor(accumulator / MATCH_STEP);
    accumulator -= steps * MATCH_STEP;
    const broadcast = now - broadcastAt >= 31;
    if (broadcast) broadcastAt = now;
    for (const room of rooms.values()) {
      if (room.seats.some(seat => seat?.expires && seat.expires <= now)
        || ((!room.match || room.match.phase === 'finished') && now - room.activity > ROOM_IDLE_MS)) {
        removeRoom(room, '房间已结束或重连超时。');
        continue;
      }
      if (!active(room) || !room.match) continue;
      const match = room.match;
      for (const [index, member] of room.seats.entries()) {
        if (now - member.lastInput > 500) match.players[index].move = quietInput();
      }
      if (match.phase !== 'finished') {
        for (let step = 0; step < steps; step++) match.step();
        room.activity = now;
      }
      if (broadcast) {
        const message = {type: 'snapshot', round: room.round, match: match.snapshot()};
        room.seats.forEach(member => send(member.socket, message));
      }
    }
  }, 8);
  const heartbeat = setInterval(() => {
    friends.expire(performance.now());
    for (const socket of websocket.clients) {
      if (!socket.isAlive || (!socket.room && !socket.friendId)) { socket.terminate(); continue; }
      socket.isAlive = false;
      socket.ping();
    }
  }, 10_000);
  simulation.unref();
  heartbeat.unref();

  function close() {
    clearInterval(simulation);
    clearInterval(heartbeat);
    server.off('upgrade', upgrade);
    for (const socket of websocket.clients) socket.terminate();
    websocket.close();
  }
  const friends = onlineFriends(friendsFile, {
    send, isOpen: socket => socket?.readyState === WebSocket.OPEN,
    isBusy: socket => Boolean(socket?.room),
    pair: (first, second) => createFriendRoom(first, second),
    updateRoom: socket => socket.room && syncRoom(socket.room),
  });
  server.once('close', close);
  return close;
}
