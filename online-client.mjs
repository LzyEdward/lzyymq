const SESSION_KEY = 'feather-court-online-v1';
const validCode = code => /^[A-Z2-9]{6}$/.test(code);

function storeSession(value) {
  try { sessionStorage.setItem(SESSION_KEY, JSON.stringify(value)); } catch {}
}

function storedSession() {
  try { return JSON.parse(sessionStorage.getItem(SESSION_KEY)); } catch { return null; }
}

function endpoint(value) {
  const address = new URL(value || '/online', location.origin);
  if (address.protocol === 'https:') address.protocol = 'wss:';
  if (address.protocol === 'http:') address.protocol = 'ws:';
  if (!['ws:', 'wss:'].includes(address.protocol) || address.username || address.password || address.hash) {
    throw new Error('请输入有效的联机服务器地址。');
  }
  if (location.protocol === 'https:' && address.protocol !== 'wss:') throw new Error('此网页需要使用 WSS 联机服务器。');
  if (address.pathname === '/') address.pathname = '/online';
  return address.href;
}

export function createOnlineLobby({onMatch, onStatus, onExit}) {
  const dialog = document.querySelector('#online-dialog');
  const find = name => dialog.querySelector('#online-' + name);
  const code = find('code'), server = find('server'), status = find('status'), ready = find('ready');
  const invite = find('invite'), leave = find('leave');
  const url = new URL(location.href);
  const inviteCode = url.searchParams.get('room')?.toUpperCase() || '';
  let socket, room, snapshot, session = storedSession(), reconnectUntil = 0, retry;
  let round = 0, connected = false;
  code.value = validCode(inviteCode) ? inviteCode : '';
  server.value = url.searchParams.get('online') || document.querySelector('meta[name="online-endpoint"]')?.content || '';

  function send(message) {
    if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
  }

  function update(message) {
    const other = room?.connected[1 - room.seat], waiting = room?.ready[room.seat];
    const finished = snapshot?.phase === 'finished';
    const inMatch = Boolean(room?.started && !finished);
    find('join-actions').hidden = find('connection-settings').hidden = Boolean(room);
    find('room').hidden = leave.hidden = !room;
    ready.hidden = !room || inMatch;
    ready.disabled = !connected || !other || waiting;
    ready.textContent = waiting ? '已准备，等待对手' : finished ? '准备重赛' : '准备开赛';
    if (room) {
      find('room-code').textContent = room.code;
      const link = new URL(location.pathname, location.origin);
      link.searchParams.set('room', room.code);
      if (session.endpoint !== endpoint('')) link.searchParams.set('online', session.endpoint);
      invite.value = link.href;
    }
    const mine = snapshot && room ? snapshot.score[room.seat] : 0;
    const theirs = snapshot && room ? snapshot.score[1 - room.seat] : 0;
    status.textContent = message || (!room ? '创建房间，或输入朋友的房间码。' : !connected ? '正在重新连接…' :
      !other ? (room.started ? '对手已断开，等待重连…' : '等待朋友加入') :
      finished ? `${mine > theirs ? '你赢了' : '对手获胜'} · ${mine} : ${theirs}` :
      inMatch ? '比赛进行中 · 打开菜单时比赛继续' : '双方准备后开始比赛');
    onStatus(connected && Boolean(other), status.textContent);
  }

  function open() {
    update();
    if (!dialog.open) dialog.showModal();
  }

  function clear(message) {
    clearTimeout(retry);
    const prior = socket, wasPlaying = Boolean(room?.started);
    socket = null;
    prior?.close();
    room = snapshot = session = null;
    connected = false;
    reconnectUntil = round = 0;
    storeSession(null);
    if (wasPlaying) onExit();
    update(message);
    if (message && !dialog.open) dialog.showModal();
  }

  function connect(request) {
    clearTimeout(retry);
    let address, peer;
    try {
      address = request.type === 'resume' ? session.endpoint : endpoint(server.value);
      peer = new WebSocket(address);
    }
    catch (error) { update(error.message); return; }
    const prior = socket;
    socket = peer;
    prior?.close();
    connected = false;
    update(request.type === 'resume' ? '正在重新连接…' : '正在连接联机服务器…');
    const deadline = setTimeout(() => peer.close(), 6500);
    peer.addEventListener('open', () => { if (socket === peer) send(request); });
    peer.addEventListener('message', event => {
      if (socket !== peer) return;
      let data;
      try { data = JSON.parse(event.data); } catch { return; }
      if (!data || typeof data !== 'object') return;
      if (data.type === 'error' || data.type === 'ended') {
        clearTimeout(deadline);
        clear(data.message);
      } else if (data.type === 'room') {
        clearTimeout(deadline);
        connected = true;
        reconnectUntil = 0;
        if (data.round !== room?.round) snapshot = null;
        room = data;
        session = {endpoint: address, code: data.code, token: data.token};
        storeSession(session);
        update();
      } else if (data.type === 'snapshot' && room && data.round === room.round) {
        const previous = snapshot;
        const newRound = data.round !== round;
        snapshot = data.match;
        round = data.round;
        onMatch(snapshot, room, newRound);
        if (newRound) dialog.close();
        if (previous?.phase !== snapshot.phase && snapshot.phase === 'finished') {
          update();
          document.exitPointerLock?.();
          if (!dialog.open) dialog.showModal();
        }
      }
    });
    peer.addEventListener('close', () => {
      clearTimeout(deadline);
      if (socket !== peer) return;
      socket = null;
      connected = false;
      if (!session) { update('联机服务器连接失败。请检查服务是否运行。'); return; }
      reconnectUntil ||= Date.now() + 30_000;
      if (Date.now() >= reconnectUntil) { clear('重连超时，请重新开房。'); return; }
      update('连接中断，正在重连…');
      retry = setTimeout(resume, 1000);
    });
  }

  function resume() {
    if (session) connect({type: 'resume', code: session.code, token: session.token});
  }

  find('create').onclick = () => connect({type: 'create'});
  find('join').onsubmit = event => {
    event.preventDefault();
    const joinCode = code.value.trim().toUpperCase();
    if (!validCode(joinCode)) { update('请输入 6 位房间码。'); return; }
    connect({type: 'join', code: joinCode});
  };
  find('close').onclick = () => dialog.close();
  ready.onclick = () => send({type: 'ready'});
  leave.onclick = () => { send({type: 'leave'}); clear('已离开联机房间。'); };
  find('copy').onclick = async () => {
    try { await navigator.clipboard.writeText(invite.value); status.textContent = '邀请链接已复制'; }
    catch { invite.focus(); invite.select(); status.textContent = '请复制选中的邀请链接'; }
  };
  document.querySelector('#online-open').onclick = open;
  if (code.value || session) open();
  if (session && (!code.value || code.value === session.code)) resume();
  else if (session) { session = null; storeSession(null); }
  return {dialog, open, move: input => send({type: 'move', round, ...input}),
    hit: input => send({type: 'hit', round, ...input}), jump: () => send({type: 'jump', round})};
}
