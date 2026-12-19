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
const serveReceive={name:'长短发球判断',hints:['短发先上网，5 放网或 6 推后场','偷后场先退到球后，2 高远或 3 吊球'],startZ:3.35,
 origin:{x:.72,y:1.06,z:-3.25},feedType:'serve',targets:[[.34,2.26],[2.02,2.31],[.62,5.89],[1.85,5.96]]};
const recovery={name:'四角步伐与回位',hints:['先并步再跨步，稳住拍面后回位','后退到球后，转身击球再回中'],startZ:3.7,
 origin:{x:.72,y:2.65,z:-4.2},feedType:'clear',targets:[[1.5,5.8],[1.7,5.7],[1.65,1.55],[1.8,1.45]]};

const drills = { receive, net, pounce, attack, duel, defense, corners,serveReceive,recovery };
export const TRAINING_NAMES = Object.freeze({
  ...Object.fromEntries(Object.entries(drills).map(([id, drill]) => [id, drill.name])),
  mixed: '随机应变',
});
const mixedOrder = ['receive', 'net', 'attack', 'net', 'receive', 'attack', 'net', 'attack'];

export function defenseTrainingOptions(value={}){
 const pace=Number(value.pace);
 return {pace:Number.isFinite(pace)?Math.max(.7,Math.min(1.3,pace)):1,
  lane:['alternate','left','right'].includes(value.lane)?value.lane:'alternate',repeat:Boolean(value.repeat)};
}

export function trainingRep(mode, index, settings={}) {
 const defenseOptions=defenseTrainingOptions(settings);
 if(mode==='defense'&&defenseOptions.repeat)index=0;
  const kind = mode === 'mixed' ? mixedOrder[index % mixedOrder.length] : mode;
  const drill = drills[kind] || receive;
  const side = mode==='defense'&&defenseOptions.lane!=='alternate'?(defenseOptions.lane==='right'?-1:1):index % 2 ? -1 : 1;
  const [x,z] = drill.targets[Math.floor(index / 2) % drill.targets.length];
  const origin = { ...drill.origin, x: drill.origin.x * side };
  const target = { x: -x * side, z };
  const serveIndex=Math.floor(index/2)%4;
  const options = kind === 'pounce' ? { up: [5.1,5.45,5,5.25][Math.floor(index/2)%4] } : kind==='serveReceive'?{up:[3.65,3.65,6.5,9.7][serveIndex]}:drill.feedType === 'serve' ? { up: 5.4 } : kind === 'defense' ? { speed: (24 + index * 2)*defenseOptions.pace } : {};
  const feedType=kind==='recovery'&&index>=4?'drop':drill.feedType;
  const velocity = solveShot(origin, target, feedType, options);
  const goal = kind === 'corners' ? { x: 2.05 * side, z: index % 4 < 2 ? -1.25 : -5.75 } : null;
  const requiredStroke = kind === 'duel' ? (index % 4 < 2 ? 'net' : 'netcross') : null;
  const hint = requiredStroke === 'net' ? '用 5 搓直线，球落在对面网前'
    : requiredStroke === 'netcross' ? '用 7 勾对角，球落在对面网前'
    : goal ? drill.hints[Number(goal.z < -3)] :kind==='serveReceive'?drill.hints[Number(index>=4)]:kind==='recovery'?drill.hints[Number(index<4)]: drill.hints[Number(index > 2)];
  return {
    kind, name: drill.name, hint, origin, target, velocity, goal, requiredStroke,
    feedType, startZ: drill.startZ,
  };
}

export function gradeTrainingRep(kind, { shot, landing, outcome, missed, rep,recovered=false }) {
  if (!shot) return { success: false, reason: missed ? '挥空了 · 再靠近一步' : '漏接 · 试试提前按下击球键' };
  if (outcome === 'net') return { success: false, reason: '下网 · 提高击球点' };
  if (!landing || landing.z >= 0 || !landingCall(landing).inside) {
    return { success: false, reason: '落点出界 · 留一点边线余量' };
  }
  if(kind==='recovery'){
    const stable=(shot.quality??0)>=.65,moved=shot.contact&&Math.hypot(shot.contact.x,shot.contact.z-rep.startZ)>.8;
    return {success:Boolean(stable&&moved&&recovered),reason:!moved?'先移动到来球后方再击球':!stable?'已经接到 · 先制动再出拍，减少失衡':!recovered?'击球到位 · 出球后记得向准备位置回动':'到位击球并完成回位'};
  }
  if(kind==='serveReceive'){
    const deep=rep.target.z>4.5;
    const suitable=deep?['clear','drop','slicedrop','smash','slicesmash'].includes(shot.type):['net','netcross','push','lift','drive'].includes(shot.type);
    return {success:suitable,reason:suitable?(deep?'判断正确 · 后撤处理长发球':'判断正确 · 上网处理短发球'):(deep?'长发球先退到球后，试试高远或吊球':'短发球先上网，试试放网或推后场')};
  }
  if (kind === 'pounce') {
    const success = shot.type === 'netkill' && shot.launchY < 0;
    return { success, reason: success ? `抢扑进场 · ${shot.kmh} km/h` : '这拍没有下压 · 再早一步上网按 0' };
  }
  if (kind === 'defense' && !['net', 'netcross', 'lift', 'drive'].includes(shot.type)) {
    return { success: false, reason: '已回球 · 用搓球、勾对角、抽挡或挑球化解杀球' };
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
    reason: kind === 'attack' ? `下压进场 · ${shot.kmh} km/h` : kind === 'net' ? `网前落点 · 距网 ${Math.abs(landing.z).toFixed(1)} 米` : kind === 'defense' ? '防守回球进场' : '接发进场',
  };
}
