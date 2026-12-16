import { landingCall, solveShot } from './physics.mjs';

export const TRAINING_REPS = 8;

const receive = {
  name: '接发球',
  hints: ['用左键稳稳接过网', '先移动到来球后方，再左键接球'],
  startZ: 4.4,
  origin: { x: .55, y: 1.12, z: -3.1 },
  feedType: 'serve',
  targets: [[.45,3.8],[1.05,3.25],[.65,4.7],[1.65,3.9]],
};
const net = {
  name: '网前手感',
  hints: ['向球侧跨一步，5 搓球或 7 勾对角', '向前跨一步，用 5 搓球或 7 勾对角'],
  startZ: 2.46,
  origin: { x: 1.35, y: 1.42, z: -1.2 },
  feedType: 'net',
  targets: [[.45,1.65],[1.1,1.5],[.65,1.38],[1.88,1.46]],
};
const pounce = {
  name: '网前扑杀',
  hints: ['提前按 0，向前抢扑冒高球', '向来球一侧跨步，按 0 或右键下压'],
  startZ: 2.55,
  origin: { x: .55, y: 1.24, z: -1.45 },
  feedType: 'lift',
  targets: [[.55,2.05],[1.25,2.24],[1.7,1.86],[2.12,2.25]],
};
const attack = {
  name: '后场进攻',
  hints: ['退到球后，右键杀球', '空格加右键跳杀，8 劈杀斜线'],
  startZ: 5.25,
  origin: { x: .65, y: 2.2, z: -4.15 },
  feedType: 'lift',
  targets: [[.45,5.1],[1.05,5.15],[.65,5.85],[1.75,5.85]],
};

const duel = { ...net, name: '网前斗法' };
const defense = {
  name: '连续防杀',
  hints: ['用 U 挑后场，或用 5 / 7 挡网', '来球更快 · 先到球后，再用 U / 5 / 7 回球'],
  startZ: 4.05,
  origin: { x: .75, y: 2.95, z: -4.0 },
  feedType: 'smash',
  targets: [[.6, 4.1], [1.15, 4.35], [.8, 4.6], [1.55, 4.65]],
};
const corners = { ...receive, name: '四角狙击', hints: ['瞄准发光区域，短球用吊球', '瞄准发光区域，深球用高远球'] };

const drills = { receive, net, pounce, attack, duel, defense, corners };
export const TRAINING_NAMES = Object.freeze({
  ...Object.fromEntries(Object.entries(drills).map(([id, drill]) => [id, drill.name])),
  mixed: '随机应变',
});
const mixedOrder = ['receive', 'net', 'attack', 'net', 'receive', 'attack', 'net', 'attack'];

export function trainingRep(mode, index) {
  const kind = mode === 'mixed' ? mixedOrder[index % mixedOrder.length] : mode;
  const drill = drills[kind] || receive;
  const side = index % 2 ? -1 : 1;
  const [x,z] = drill.targets[Math.floor(index / 2) % drill.targets.length];
  const origin = { ...drill.origin, x: drill.origin.x * side };
  const target = { x: -x * side, z };
  const options = kind === 'pounce' ? { up: [5.1,5.45,5,5.25][Math.floor(index/2)%4] } : drill.feedType === 'serve' ? { up: 5.4 } : kind === 'defense' ? { speed: 24 + index * 2 } : {};
  const velocity = solveShot(origin, target, drill.feedType, options);
  const goal = kind === 'corners' ? { x: 2.05 * side, z: index % 4 < 2 ? -1.25 : -5.75 } : null;
  const requiredStroke = kind === 'duel' ? (index % 4 < 2 ? 'net' : 'netcross') : null;
  const hint = requiredStroke === 'net' ? '用 5 搓直线，球落在对面网前'
    : requiredStroke === 'netcross' ? '用 7 勾对角，球落在对面网前'
    : goal ? drill.hints[Number(goal.z < -3)] : drill.hints[Number(index > 2)];
  return {
    kind, name: drill.name, hint, origin, target, velocity, goal, requiredStroke,
    feedType: drill.feedType, startZ: drill.startZ,
  };
}

export function gradeTrainingRep(kind, { shot, landing, outcome, missed, rep }) {
  if (!shot) return { success: false, reason: missed ? '挥空了 · 再靠近一步' : '漏接 · 试试提前按下击球键' };
  if (outcome === 'net') return { success: false, reason: '下网 · 提高击球点' };
  if (!landing || landing.z >= 0 || !landingCall(landing).inside) {
    return { success: false, reason: '落点出界 · 留一点边线余量' };
  }
  if (kind === 'pounce') {
    const success = shot.type === 'netkill' && shot.launchY < 0;
    return { success, reason: success ? `抢扑进场 · ${shot.kmh} km/h` : '这拍没有下压 · 再早一步上网按 0' };
  }
  if (kind === 'defense' && !['net', 'netcross', 'lift'].includes(shot.type)) {
    return { success: false, reason: '已回球 · 用搓球、勾对角或挑球化解杀球' };
  }
  if (kind === 'duel') {
    const straight = rep.requiredStroke === 'net' && landing.x * rep.target.x > 0;
    const cross = rep.requiredStroke === 'netcross' && landing.x * rep.target.x < 0;
    const success = shot.type === rep.requiredStroke && landing.z >= -2.3 && (straight || cross);
    return { success, reason: success ? '球路达标 · 落在网前' : '按指定球路，把球放在对面网前' };
  }
  if (kind === 'corners') {
    const distance = Math.hypot(landing.x - rep.goal.x, landing.z - rep.goal.z);
    return { success: distance <= .88, reason: `距靶心 ${distance.toFixed(2)} 米` };
  }
  if (kind === 'net' && !(['net','netcross','drop','slicedrop'].includes(shot.type) && landing.z >= -2.3)) {
    return { success: false, reason: '球回过去了 · 试试用 5 或 7 放到网前' };
  }
  if (kind === 'attack' && !(['smash','slicesmash'].includes(shot.type) && shot.kmh >= 125 && shot.launchY < 0)) {
    return { success: false, reason: '球回过去了 · 站到球后，抢高点下压' };
  }
  return {
    success: true,
    reason: kind === 'attack' ? `下压进场 · ${shot.kmh} km/h` : kind === 'net' ? `网前落点 · 距网 ${Math.abs(landing.z).toFixed(1)} 米` : '接发进场',
  };
}
