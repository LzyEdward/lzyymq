import {createHash, randomBytes, randomInt} from 'node:crypto';
import {readFileSync, renameSync, writeFileSync} from 'node:fs';

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const FRIEND_LIMIT = 24;
const INVITE_MS = 30_000;
const digest = token => createHash('sha256').update(token).digest('hex');
const isAvatar = value => value === '' || (typeof value === 'string' && value.length <= 8192
  && (/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(value)
    || (!value.startsWith('data:') && [...value].length <= 8 && !/[\p{Cc}]/u.test(value))));

export function onlineFriends(file, {send, isOpen, isBusy, pair, updateRoom}) {
  let profiles = {};
  if (file) {
    try { profiles = JSON.parse(readFileSync(file, 'utf8')); }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
  }
  const peers = new Map();
  const invites = new Map();

  function save(next) {
    if (file) {
      writeFileSync(file + '.tmp', JSON.stringify(next), {mode: 0o600});
      renameSync(file + '.tmp', file);
    }
    profiles = next;
  }

  function profile(id) {
    const value = profiles[id];
    return value ? {id, name: value.name, avatar: value.avatar} : null;
  }

  const online = id => [...(peers.get(id) ?? [])].filter(isOpen);
  const available = id => {
    const sockets = online(id);
    return sockets.length && sockets.every(socket => !isBusy(socket)) ? sockets : [];
  };

  function publish(id) {
    const value = profiles[id];
    if (!value) return;
    const message = {
      type: 'friends',
      me: profile(id),
      friends: value.friends.map(friend => ({...profile(friend),
        online: Boolean(online(friend).length), available: Boolean(available(friend).length)})),
      requests: value.requests.map(profile),
      invitations: [...invites.values()].filter(invite => invite.to === id)
        .map(invite => ({from: profile(invite.from)})),
    };
    for (const socket of online(id)) send(socket, message);
  }

  function changed(id) {
    publish(id);
    for (const friend of profiles[id]?.friends ?? []) publish(friend);
  }

  function connect(socket, data) {
    if (socket.friendId) return;
    let {id, token} = data;
    if (id || token) {
      if (!/^[A-Z2-9]{8}$/.test(id) || typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)
        || profiles[id]?.secret !== digest(token)) return send(socket, {type: 'friendsIdentityLost'});
    } else {
      if (Object.keys(profiles).length >= 512) throw new Error('此服务器的球员资料已满。');
      do {
        id = Array.from({length: 8}, () => ALPHABET[randomInt(ALPHABET.length)]).join('');
      } while (profiles[id]);
      token = randomBytes(32).toString('hex');
      save({...profiles, [id]: {name: '球友 ' + id.slice(-4), avatar: '', secret: digest(token),
        friends: [], requests: []}});
    }
    socket.friendId = id;
    if (!peers.has(id)) peers.set(id, new Set());
    peers.get(id).add(socket);
    send(socket, {type: 'friendsIdentity', id, token});
    changed(id);
  }

  function removeInvite(invite, message) {
    invites.delete(invite.from);
    publish(invite.to);
    if (message) for (const socket of online(invite.from)) send(socket, {type: 'friendsNotice', message});
  }

  function expire(now) {
    for (const invite of invites.values()) {
      if (now >= invite.expires) removeInvite(invite, '对战邀请已过期。');
    }
  }

  function receive(socket, data, now) {
    if (typeof data.type !== 'string' || !data.type.startsWith('friends')) return false;
    const message = text => send(socket, {type: 'friendsNotice', message: text});
    try {
      if (data.type === 'friendsConnect') {
        connect(socket, data);
        return true;
      }
      const id = socket.friendId;
      if (!id) return true;
      const me = profiles[id];
      const other = typeof data.id === 'string' && /^[A-Z2-9]{8}$/.test(data.id) ? data.id : '';
      const target = profiles[other];
      if (data.type === 'friendsProfile') {
        const name = typeof data.name === 'string' ? data.name.trim().replace(/[\p{Cc}\p{Cf}]/gu, '') : '';
        if (!name.trim() || [...name].length > 20 || !isAvatar(data.avatar)) {
          throw new Error('昵称需为 1–20 个字符，请选择有效的头像。');
        }
        save({...profiles, [id]: {...me, name, avatar: data.avatar}});
        changed(id);
        for (const [otherId, value] of Object.entries(profiles)) {
          if (value.requests.includes(id)) publish(otherId);
        }
        const invitation = invites.get(id);
        if (invitation) publish(invitation.to);
        updateRoom(socket);
        message('个人资料已保存。');
        return true;
      }
      if (!target || id === other) throw new Error('请输入有效的好友 ID。');
      if (data.type === 'friendsAdd') {
        if (me.friends.includes(other)) throw new Error('你们已经是好友。');
        if (me.requests.includes(other)) throw new Error('对方已发来好友申请，可以直接接受。');
        if (target.requests.includes(id)) throw new Error('已发过好友申请。');
        if (me.friends.length >= FRIEND_LIMIT || target.friends.length >= FRIEND_LIMIT
          || target.requests.length >= FRIEND_LIMIT) throw new Error('好友列表或申请列表已满。');
        save({...profiles, [other]: {...target, requests: [...target.requests, id]}});
        publish(other);
        message('好友申请已发送。');
      } else if (data.type === 'friendsAnswer') {
        if (!me.requests.includes(other)) throw new Error('该好友申请已处理。');
        const accept = data.accept === true;
        if (accept && (me.friends.length >= FRIEND_LIMIT || target.friends.length >= FRIEND_LIMIT)) {
          throw new Error('好友列表已满。');
        }
        save({...profiles,
          [id]: {...me, requests: me.requests.filter(from => from !== other),
            friends: accept ? [...me.friends, other] : me.friends},
          [other]: accept ? {...target, friends: [...target.friends, id]} : target,
        });
        publish(id);
        publish(other);
      } else if (data.type === 'friendsInvite') {
        expire(now);
        if (!me.friends.includes(other) || !available(id).includes(socket) || !available(other).length) {
          throw new Error('好友目前无法接受邀请。');
        }
        if (invites.has(id)) throw new Error('已有一条对战邀请等待回复。');
        invites.set(id, {from: id, to: other, socket, expires: now + INVITE_MS});
        publish(other);
        message('对战邀请已发送。');
      } else if (data.type === 'friendsInviteAnswer') {
        expire(now);
        const invitation = invites.get(other);
        if (invitation?.to !== id) throw new Error('该对战邀请已结束。');
        if (data.accept !== true) {
          removeInvite(invitation, '对方婉拒了这次对战。');
        } else if (!available(id).includes(socket) || !available(other).includes(invitation.socket)
          || !pair(invitation.socket, socket)) {
          removeInvite(invitation);
          throw new Error('暂时无法开始对战，请重新邀请。');
        } else {
          removeInvite(invitation);
        }
      }
    } catch (error) {
      if (error.code) console.error('Could not save online profile:', error.code);
      message(error.code ? '暂时无法保存好友资料，请稍后重试。' : error.message);
    }
    return true;
  }

  function disconnect(socket) {
    const id = socket.friendId;
    if (!id) return;
    const sockets = peers.get(id);
    sockets?.delete(socket);
    if (!sockets?.size) peers.delete(id);
    const invite = invites.get(id);
    if (invite?.socket === socket) removeInvite(invite);
    changed(id);
  }

  return {profile, receive, disconnect, changed, expire};
}
