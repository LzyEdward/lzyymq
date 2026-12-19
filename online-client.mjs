import {NetworkQuality} from './network-sync.mjs';
const SESSION_KEY = 'feather-court-online-v1';
const validCode = code => /^[A-Z2-9]{6}$/.test(code);
const validFriendId = id => /^[A-Z2-9]{8}$/.test(id);

function readSaved(storage, key) {
  try { return JSON.parse(window[storage].getItem(key)); } catch { return null; }
}

function save(storage, key, value) {
  try { window[storage].setItem(key, JSON.stringify(value)); } catch {}
}

function endpoint(value) {
  const address = new URL(value.trim() || '/online', location.origin);
  if (address.protocol === 'https:') address.protocol = 'wss:';
  if (address.protocol === 'http:') address.protocol = 'ws:';
  if (!['ws:', 'wss:'].includes(address.protocol) || address.username || address.password || address.hash) {
    throw new Error('请输入有效的联机服务器地址。');
  }
  if (location.protocol === 'https:' && address.protocol !== 'wss:') throw new Error('此网页需要使用 WSS 联机服务器。');
  if (address.pathname === '/') address.pathname = '/online';
  return address.href;
}

export function setProfileAvatar(element, avatar) {
  element.replaceChildren();
  if (avatar?.startsWith('data:image/jpeg;base64,/9j/')) {
    const image = document.createElement('img');
    image.src = avatar;
    image.alt = '';
    element.append(image);
  } else element.textContent = avatar || '🏸';
}

async function prepareAvatar(file) {
  if (file.size > 10 * 1024 * 1024) throw new Error('请选择小于 10 MB 的图片。');
  const bitmap = await createImageBitmap(file);
  try {
    const side = Math.min(bitmap.width, bitmap.height);
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    for (const size of [96, 64, 48]) {
      canvas.width = canvas.height = size;
      ctx.fillStyle = '#e4f1db';
      ctx.fillRect(0, 0, size, size);
      ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, size, size);
      const avatar = canvas.toDataURL('image/jpeg', .8);
      if (avatar.length <= 8192) return avatar;
    }
    throw new Error('无法缩小头像，请换一张图片。');
  } finally { bitmap.close(); }
}

export function createOnlineLobby({onMatch, onStatus, onExit,onNetwork=()=>{}}) {
  const network=new NetworkQuality();let heartbeat=null,inputSequence=0;
  const dialog = document.querySelector('#online-dialog');
  const find = name => dialog.querySelector('#online-' + name);
  const code = find('code'), server = find('server'), status = find('status'), ready = find('ready');
  const invite = find('invite'), leave = find('leave'), name = find('name'), avatar = find('avatar');
  const avatarFile = find('avatar-file'), preview = find('avatar-preview'), friendId = find('friend-id');
  const clearAvatar = find('avatar-clear');
  const friendCode = find('friend-code'), friendList = find('friend-list');
  const url = new URL(location.href);
  const inviteCode = url.searchParams.get('room')?.toUpperCase() || '';
  const defaultServer = url.searchParams.get('online') || document.querySelector('meta[name="online-endpoint"]')?.content || '';
  let socket, address, room, snapshot, session = readSaved('sessionStorage', SESSION_KEY);
  let pending, retry, reconnectUntil = 0, round = 0, connected = false;
  let identity, savedProfile, imageAvatar = '', profileEdited = false, avatarLoading = false;
  code.value = validCode(inviteCode) ? inviteCode : '';
  server.value = defaultServer;
  find('join-actions').open = Boolean(code.value);

  function send(message) {
    if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
  }

  function update(message) {
    const other = room?.connected[1 - room.seat], waiting = room?.ready[room.seat];
    const finished = snapshot?.phase === 'finished';
    const inMatch = Boolean(room?.started && !finished);
    find('join-actions').hidden = find('connection-settings').hidden = Boolean(room);
    find('profile').hidden = find('friends').hidden = Boolean(room);
    find('room').hidden = leave.hidden = !room;
    find('room-share').hidden = Boolean(room?.privateInvite);
    ready.hidden = !room || inMatch;
    ready.disabled = !connected || !other || waiting;
    ready.textContent = waiting ? '已准备，等待对手' : finished ? '准备重赛' : '准备开赛';
    find('profile-save').disabled = !identity || avatarLoading;
    find('friend-add').disabled = find('copy-id').disabled = !identity;
    if (room && !room.privateInvite) {
      find('room-code').textContent = room.code;
      const link = new URL(location.pathname, location.origin);
      link.searchParams.set('room', room.code);
      if (address !== endpoint('')) link.searchParams.set('online', address);
      invite.value = link.href;
    }
    const mine = snapshot && room ? snapshot.score[room.seat] : 0;
    const theirs = snapshot && room ? snapshot.score[1 - room.seat] : 0;
    status.textContent = message || (!room ? (identity ? '邀请在线好友，或使用房间码。' : '正在连接联机服务器…') :
      !connected ? '正在重新连接…' : !other ? (room.started ? '对手已断开，等待重连…' : '等待朋友加入') :
      finished ? (mine > theirs ? '你赢了' : '对手获胜') + ' · ' + mine + ' : ' + theirs :
      inMatch ? '比赛进行中 · 打开菜单时比赛继续' : '双方准备后开始比赛');
    onStatus(connected && Boolean(other), status.textContent);
  }

  function renderFriends(data) {
    if (!identity || data.me.id !== identity.id) return;
    const profileChanged = !savedProfile || data.me.name !== savedProfile.name || data.me.avatar !== savedProfile.avatar;
    if (profileChanged && !profileEdited) {
      name.value = data.me.name;
      imageAvatar = data.me.avatar.startsWith('data:') ? data.me.avatar : '';
      avatar.value = imageAvatar ? '' : data.me.avatar;
      renderAvatar();
    }
    savedProfile = data.me;
    friendId.value = data.me.id;
    friendList.replaceChildren();
    if (!data.friends.length) {
      const empty = document.createElement('li');
      empty.textContent = '添加好友后，可以直接发起对战。';
      friendList.append(empty);
    }
    for (const friend of data.friends) {
      const action = friend.available ? '邀请对战' : friend.online ? '对战中' : '离线';
      friendList.append(friendRow('li', friend, [[action, {type: 'friendsInvite', id: friend.id}, !friend.available]]));
    }
    const incoming = find('friend-requests'), invitations = find('friend-invitations');
    renderRequests(incoming, '好友申请', data.requests, 'friendsAnswer');
    renderRequests(invitations, '对战邀请', data.invitations.map(invitation => invitation.from), 'friendsInviteAnswer');
    if (!room && data.invitations.length && !dialog.open) {
      document.exitPointerLock?.();
      dialog.showModal();
    }
  }

  function friendRow(tag, profile, actions) {
    const row = document.createElement(tag);
    row.className = 'online-friend-row';
    const person = document.createElement('div'), badge = document.createElement('span');
    const label = document.createElement('span'), buttons = document.createElement('div');
    badge.className = 'friend-avatar';
    label.textContent = profile.name;
    label.title = profile.name;
    person.append(badge, label);
    setProfileAvatar(badge, profile.avatar);
    for (const [caption, message, disabled] of actions) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = caption;
      button.disabled = Boolean(disabled);
      button.onclick = () => send(message);
      buttons.append(button);
    }
    row.append(person, buttons);
    return row;
  }

  function renderRequests(container, title, people, type) {
    container.replaceChildren();
    if (!people.length) return;
    const heading = document.createElement('h4');
    heading.textContent = title;
    container.append(heading);
    for (const profile of people) {
      const actions = [true, false].map(accept => [accept ? '接受' : '拒绝', {type, id: profile.id, accept}]);
      container.append(friendRow('div', profile, actions));
    }
  }

  function clearRoom(message) {
    const wasPlaying = Boolean(room?.started);
    room = snapshot = session = null;
    reconnectUntil = round = 0;
    save('sessionStorage', SESSION_KEY, null);
    if (wasPlaying) onExit();
    update(message);
    if (message && !dialog.open) dialog.showModal();
  }

  function connect(request = null, preferredAddress = null) {
    let target;
    try { target = preferredAddress || endpoint(server.value); }
    catch (error) { update(error.message); return; }
    if (address === target && socket?.readyState === WebSocket.OPEN) {
      if (request) send(request);
      return;
    }
    if (address === target && socket?.readyState === WebSocket.CONNECTING) {
      if (request) pending = request;
      return;
    }
    clearTimeout(retry);
    const prior = socket;
    const peer = new WebSocket(target);
    socket = peer;
    pending = request;
    if (address !== target) {
      savedProfile = null;
      profileEdited = false;
      friendId.value = '';
      for (const element of [friendList, find('friend-requests'), find('friend-invitations')]) element.replaceChildren();
    }
    address = target;
    prior?.close();
    identity = null;
    connected = false;
    update(request?.type === 'resume' ? '正在重新连接…' : '正在连接联机服务器…');
    const key = 'feather-court-friends-v1:' + address;
    const deadline = setTimeout(() => peer.close(), 6500);
    peer.addEventListener('open', () => {
      if (socket !== peer) return;
      clearTimeout(deadline);
      clearInterval(heartbeat);network.reset();
      const ping=()=>{if(socket===peer)send({type:'ping',sent:performance.now()});};
      ping();heartbeat=setInterval(ping,2000);
      send({type: 'friendsConnect', ...readSaved('localStorage', key)});
      if (pending) { send(pending); pending = null; }
    });
    peer.addEventListener('message', event => {
      if (socket !== peer) return;
      let data;
      try { data = JSON.parse(event.data); } catch { return; }
      if (!data || typeof data !== 'object') return;
      if(data.type==='pong'){
        network.pong(data.sent,performance.now());onNetwork(network);return;
      }
      if (data.type === 'friendsIdentity') {
        identity = {id: data.id, token: data.token};
        save('localStorage', key, identity);
        update();
      } else if (data.type === 'friendsIdentityLost') {
        save('localStorage', key, null);
        send({type: 'friendsConnect'});
      } else if (data.type === 'friends') renderFriends(data);
      else if (data.type === 'friendsNotice') status.textContent = data.message;
      else if (data.type === 'error' || data.type === 'ended') clearRoom(data.message);
      else if (data.type === 'room') {
        connected = true;
        reconnectUntil = 0;
        if (data.round !== room?.round) snapshot = null;
        room = data;
        session = {endpoint: address, code: data.code, token: data.token};
        save('sessionStorage', SESSION_KEY, session);
        update();
      } else if (data.type === 'snapshot' && room && data.round === room.round) {
        network.arrival(performance.now());onNetwork(network);
        const previous = snapshot;
        const newRound = data.round !== round;
        snapshot = data.match;
        round = data.round;
        onMatch(snapshot, room, newRound);
        if (newRound && dialog.open) dialog.close();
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
      clearInterval(heartbeat);heartbeat=null;
      const wasOnline = Boolean(identity);
      socket = null;
      connected = false;
      identity = null;
      if (session) {
        reconnectUntil ||= Date.now() + 30_000;
        if (Date.now() < reconnectUntil) {
          update('连接中断，正在重连…');
          retry = setTimeout(resume, 1000);
          return;
        }
        clearRoom('重连超时，请重新开房。');
      } else {
        update('联机服务器已断开。');
        if (wasOnline || dialog.open) retry = setTimeout(() => connect(), 2500);
      }
    });
  }

  function resume() {
    if (session) connect({type: 'resume', code: session.code, token: session.token}, session.endpoint);
  }

  function open() {
    if (!dialog.open) dialog.showModal();
    if (!socket && !session) connect();
    else update();
  }

  async function copy(input, message) {
    try { await navigator.clipboard.writeText(input.value); status.textContent = message; }
    catch { input.focus(); input.select(); status.textContent = '请复制选中的内容。'; }
  }

  function renderAvatar() {
    setProfileAvatar(preview, imageAvatar || avatar.value);
    clearAvatar.hidden = !imageAvatar;
  }

  name.oninput = () => { profileEdited = true; };
  avatar.oninput = () => {
    profileEdited = true;
    imageAvatar = '';
    avatarFile.value = '';
    renderAvatar();
  };
  clearAvatar.onclick = () => { avatar.value = ''; avatar.oninput(); };
  avatarFile.onchange = async () => {
    const file = avatarFile.files[0];
    if (!file) return;
    avatarLoading = profileEdited = true;
    find('profile-save').disabled = true;
    try {
      imageAvatar = await prepareAvatar(file);
      avatar.value = '';
      renderAvatar();
    } catch (error) {
      status.textContent = error.message || '无法读取这张图片。';
    } finally {
      avatarLoading = false;
      find('profile-save').disabled = !identity;
      avatarFile.value = '';
    }
  };
  find('profile-save').onclick = () => {
    profileEdited = false;
    send({type: 'friendsProfile', name: name.value, avatar: imageAvatar || avatar.value.trim()});
  };
  find('copy-id').onclick = () => copy(friendId, '好友 ID 已复制。');
  find('friend-form').onsubmit = event => {
    event.preventDefault();
    const id = friendCode.value.trim().toUpperCase();
    if (!validFriendId(id)) { update('请输入 8 位好友 ID。'); return; }
    send({type: 'friendsAdd', id});
  };
  find('connect').onclick = () => connect();
  find('create').onclick = () => connect({type: 'create'});
  find('join').onsubmit = event => {
    event.preventDefault();
    const joinCode = code.value.trim().toUpperCase();
    if (!validCode(joinCode)) { update('请输入 6 位房间码。'); return; }
    connect({type: 'join', code: joinCode});
  };
  find('close').onclick = () => dialog.close();
  ready.onclick = () => send({type: 'ready'});
  leave.onclick = () => send({type: 'leave'});
  find('copy').onclick = () => copy(invite, '邀请链接已复制。');
  document.querySelector('#online-open').onclick = open;
  update();
  if (session && (!code.value || code.value === session.code)) {
    server.value = session.endpoint === endpoint('') ? '' : session.endpoint;
    dialog.showModal();
    resume();
  } else {
    session = null;
    save('sessionStorage', SESSION_KEY, null);
    if (code.value) open();
  }
  return {dialog, open, move: input => send({type: 'move', round, ...input,seq:++inputSequence}),
    hit: input => send({type: 'hit', round, ...input}), jump: () => send({type: 'jump', round}), dash: () => send({type: 'dash', round})};
}
