import {festivalKits,festivalKit} from './festival-kits.mjs';
import {makeFestivalOutfit} from './festival-models.mjs';

function trainingUnlock(key, name) {
  return (career, tour, progress) => {
    const best = progress[key] || 0;
    return { unlocked: best >= 6, progress: `${name} ${Math.min(best, 6)} / 6 球` };
  };
}

const requirements = Object.freeze({
  free: career => ({ unlocked: true, progress: '已解锁' }),
  threeWins: career => ({ unlocked: career.wins >= 3, progress: `${Math.min(career.wins, 3)} / 3 场胜利` }),
  sixWins: career => ({ unlocked: career.wins >= 6, progress: `${Math.min(career.wins, 6)} / 6 场胜利` }),
  duel: trainingUnlock('duel', '网前斗法'),
  defense: trainingUnlock('defense', '连续防杀'),
  corners: trainingUnlock('corners', '四角狙击'),
  sliced: (career, tour, progress) => {
    const count = progress.mastery?.slicesmash?.landed || 0;
    return { unlocked: count >= 12, progress: `劈杀界内 ${Math.min(count, 12)} / 12 球` };
  },
  champion: (career, tourCareer) => ({ unlocked: tourCareer.titles > 0, progress: tourCareer.titles > 0 ? '已解锁' : '赢得一座赛事冠军' }),
});

export const PLAYER_COSMETICS = Object.freeze([
  Object.freeze({ id: 'linNan', name: '深圳校服', emoji: '🏸', description: '蓝白翻领夏装，配双侧白条运动长裤。', kit: 'linNan', requirement: 'free', accessory: 'none' }),
  ...festivalKits,
  Object.freeze({ id: 'duckCaptain', name: '鸭鸭队长', emoji: '🦆', description: '头顶小黄鸭，球场存在感 +100。', kit: 'duckCaptain', requirement: 'free', accessory: 'duck' }),
  Object.freeze({ id: 'wideLens', name: '超宽墨镜', emoji: '🕶️', description: '今天的战术是：先帅再说。', kit: 'wideLens', requirement: 'free', accessory: 'glasses' }),
  Object.freeze({ id: 'bunny', name: '兔兔冲刺员', emoji: '🐰', description: '三场胜利解锁，耳朵跟着步法晃。', kit: 'bunny', requirement: 'threeWins', accessory: 'bunny' }),
  Object.freeze({ id: 'rooster', name: '鸡王出场', emoji: '🐓', description: '六场胜利解锁，冠羽比球速更抢眼。', kit: 'rooster', requirement: 'sixWins', accessory: 'rooster' }),
  Object.freeze({ id: 'catScout', name: '球场巡逻猫', emoji: '🐱', description: '奶油猫耳，开局就能戴。', kit: 'catScout', requirement: 'free', accessory: 'cat' }),
  Object.freeze({ id: 'frogKeeper', name: '网前蛙王', emoji: '🐸', description: '青蛙帽从球网上方冒出两只眼睛。', kit: 'frogKeeper', requirement: 'duel', accessory: 'frog' }),
  Object.freeze({ id: 'orbitHelmet', name: '轨道防守员', emoji: '🪐', description: '深蓝头盔搭配金色护目镜。', kit: 'orbitHelmet', requirement: 'defense', accessory: 'orbit' }),
  Object.freeze({ id: 'cornerCrown', name: '四角王冠', emoji: '👑', description: '碧石金冠，戴着它镇住四个角。', kit: 'cornerCrown', requirement: 'corners', accessory: 'crown' }),
  Object.freeze({ id: 'sliceBolt', name: '斜线闪电', emoji: '⚡', description: '冷蓝运动头带配双侧闪电章。', kit: 'sliceBolt', requirement: 'sliced', accessory: 'bolt' }),
  Object.freeze({ id: 'shuttle', name: '羽球成精', emoji: '🐤', description: '捧起一座冠军奖杯，解锁羽球头套。', kit: 'shuttle', requirement: 'champion', accessory: 'shuttle' }),
]);

export function playerCosmeticStatus(career, tourCareer, id, progress = {}) {
  const cosmetic = PLAYER_COSMETICS.find(item => item.id === id) || PLAYER_COSMETICS[0];
  return { cosmetic, ...requirements[cosmetic.requirement](career, tourCareer, progress) };
}

export function playerCosmeticOptions(career, tourCareer, progress = {}) {
  return PLAYER_COSMETICS.map(cosmetic => ({
    ...cosmetic,
    ...requirements[cosmetic.requirement](career, tourCareer, progress),
  }));
}

export function createPlayerCosmetics(THREE, athlete) {
  const origin = athlete.bind.head;
  const root = new THREE.Group();
  root.name = 'Lin Nan · playful outfit accessories';
  athlete.head.add(root);

  const material = (color, options = {}) => new THREE.MeshStandardMaterial({ color, roughness: .68, ...options });
  const colors = {
    yellow: material('#ffd84d'), orange: material('#f08a31'), white: material('#fff6df'),
    red: material('#e94d50'), pink: material('#ff93c4'), dark: material('#262b32'),
    lens: material('#72c6c0', { transparent: true, opacity: .62, metalness: .12, roughness: .25 }),
    green: material('#84d581'), blue: material('#456695'), gold: material('#e2b557', { metalness: .5, roughness: .4 }),
  };
  const outfitGroups = new Map();
  const at = (x, y, z) => new THREE.Vector3(x, y - origin.y, z - origin.z);
  const group = id => {
    const outfit = new THREE.Group();
    outfit.name = `Cosmetic · ${id}`;
    outfitGroups.set(id, outfit);
    root.add(outfit);
    return outfit;
  };
  const mesh = (parent, geometry, finish, position, scale) => {
    const item = new THREE.Mesh(geometry, finish);
    item.position.copy(at(...position));
    if (scale) item.scale.set(...scale);
    item.castShadow = true;
    item.receiveShadow = true;
    parent.add(item);
    return item;
  };
  const tube = (parent, points, radius, finish) => {
    const curve = new THREE.CatmullRomCurve3(points.map(point => at(...point)));
    const item = new THREE.Mesh(new THREE.TubeGeometry(curve, 20, radius, 8, false), finish);
    item.castShadow = true;
    parent.add(item);
    return item;
  };
  const sphere = (parent, finish, position, scale) => mesh(parent, new THREE.SphereGeometry(1, 24, 16), finish, position, scale);

  const duck = group('duck');
  mesh(duck, new THREE.CylinderGeometry(.105, .115, .025, 32), colors.yellow, [0, 1.804, .008]);
  sphere(duck, colors.yellow, [0, 1.838, .002], [.09, .058, .09]);
  for (const side of [-1, 1]) {
    sphere(duck, colors.white, [side * .03, 1.839, .145], [.014, .015, .009]);
    sphere(duck, colors.dark, [side * .03, 1.839, .153], [.006, .008, .004]);
  }
  const bill = mesh(duck, new THREE.ConeGeometry(.047, .064, 5), colors.orange, [0, 1.799, .157]);
  bill.rotation.x = Math.PI / 2;

  const glasses = group('glasses');
  for (const side of [-1, 1]) {
    mesh(glasses, new THREE.CircleGeometry(.036, 32), colors.lens, [side * .037, 1.684, .147]);
    const frame = mesh(glasses, new THREE.TorusGeometry(.036, .006, 8, 32), colors.dark, [side * .037, 1.684, .151]);
    frame.scale.set(1.14, .84, 1);
    tube(glasses, [[-.006, 1.685, .151], [0, 1.69, .154], [.006, 1.685, .151]], .004, colors.dark);
    tube(glasses, [[side * .078, 1.686, .148], [side * .091, 1.68, .108], [side * .09, 1.678, .07]], .003, colors.dark);
  }

  const bunny = group('bunny');
  for (const side of [-1, 1]) {
    const ear = sphere(bunny, colors.pink, [side * .051, 1.907, .005], [.028, .086, .026]);
    ear.rotation.z = side * -.16;
    const inner = sphere(bunny, colors.white, [side * .051, 1.907, .028], [.014, .059, .006]);
    inner.rotation.z = side * -.16;
  }

  const rooster = group('rooster');
  mesh(rooster, new THREE.CylinderGeometry(.07, .078, .022, 24), colors.white, [0, 1.813, .004]);
  for (let index = 0; index < 3; index++) {
    const crest = mesh(rooster, new THREE.ConeGeometry(.025, .076, 12), colors.red, [(-1 + index) * .036, 1.875 + (index === 1 ? .012 : 0), .005]);
    crest.rotation.z = (index - 1) * -.25;
  }
  const comb = mesh(rooster, new THREE.ConeGeometry(.031, .044, 8), colors.orange, [0, 1.82, .083]);
  comb.rotation.x = Math.PI / 2;

  const shuttle = group('shuttle');
  sphere(shuttle, colors.white, [0, 1.852, .002], [.064, .047, .064]);
  mesh(shuttle, new THREE.CylinderGeometry(.035, .066, .087, 10, 1, true), colors.green, [0, 1.899, -.004]);
  for (const side of [-1, 1]) {
    const feather = mesh(shuttle, new THREE.ConeGeometry(.022, .102, 8), colors.white, [side * .052, 1.902, .0]);
    feather.rotation.z = side * -.44;
  }
  mesh(shuttle, new THREE.TorusGeometry(.063, .007, 6, 24), colors.orange, [0, 1.854, .002]);

  const cat = group('cat');
  const catBand = mesh(cat, new THREE.TorusGeometry(.085, .008, 8, 30, Math.PI), colors.dark, [0, 1.768, .038]);
  catBand.scale.y = .67;
  for (const side of [-1, 1]) {
    const ear = mesh(cat, new THREE.ConeGeometry(.035, .079, 3), colors.white, [side * .062, 1.844, .037]);
    ear.rotation.set(.12, .5, side * -.20);
    const inner = mesh(cat, new THREE.ConeGeometry(.018, .044, 3), colors.pink, [side * .064, 1.846, .056]);
    inner.rotation.copy(ear.rotation);
  }

  const frog = group('frog');
  sphere(frog, colors.green, [0, 1.803, .021], [.111, .043, .096]);
  for (const side of [-1, 1]) {
    sphere(frog, colors.green, [side * .065, 1.854, .078], [.037, .037, .034]);
    sphere(frog, colors.white, [side * .065, 1.855, .104], [.024, .022, .014]);
    sphere(frog, colors.dark, [side * .061, 1.855, .117], [.009, .013, .006]);
  }
  tube(frog, [[-.034,1.811,.109], [0,1.805,.12], [.034,1.811,.109]], .004, colors.dark);

  const orbit = group('orbit');
  sphere(orbit, colors.blue, [0, 1.755, .033], [.111, .085, .118]);
  sphere(orbit, colors.gold, [0, 1.696, .149], [.087, .034, .022]).rotation.x = -.1;
  for (const side of [-1, 1]) sphere(orbit, colors.dark, [side * .109, 1.71, .027], [.018, .036, .034]);
  tube(orbit, [[-.075,1.715,.154], [0,1.728,.169], [.075,1.715,.154]], .003, colors.white);

  const crown = group('crown');
  const band = mesh(crown, new THREE.TorusGeometry(.083, .013, 9, 28), colors.gold, [0, 1.812, .025]);
  band.rotation.x = Math.PI / 2;
  for (let tooth = 0; tooth < 7; tooth++) {
    const angle = tooth * 2 * Math.PI / 7;
    const center = [Math.sin(angle) * .082, 1.845, .025 + Math.cos(angle) * .082];
    mesh(crown, new THREE.ConeGeometry(.025, .065, 4), colors.gold, center).rotation.y = angle;
    mesh(crown, new THREE.OctahedronGeometry(.012), colors.green, [center[0], 1.881, center[2]]);
  }

  const bolt = group('bolt');
  mesh(bolt, new THREE.CylinderGeometry(.092, .096, .022, 28), colors.blue, [0, 1.756, .026]);
  for (const side of [-1, 1]) {
    const x = side * .07;
    tube(bolt, [[x+.016,1.796,.101], [x-.012,1.758,.112], [x+.006,1.758,.115], [x-.013,1.724,.112]], .007, colors.gold);
  }

  const models=new Map();
  let active=null,selected=null;
  function select(id = 'linNan') {
    for (const outfit of outfitGroups.values()) outfit.visible=false;
    if(active)for(const item of active.parts)item.visible=false;
    if(festivalKit(id)&&!models.has(id)){
      const rig=makeFestivalOutfit(THREE,athlete,group(id),id);
      rig.cloth.alphaHash=true;
      athlete.fadeMaterials?.set(rig.cloth,1);
      models.set(id,rig);
    }
    active=models.get(id);
    if(active)for(const item of active.parts)item.visible=true;
    selected=outfitGroups.get(id);
    if(selected)selected.visible=true;
    return selected?id:'linNan';
  }
  function update(frame){
    if(active)active.update(frame);
    else if(selected)selected.rotation.z=.04*frame.motion*frame.run+.012*Math.sin(frame.time*3);
  }
  return { root, select, update };
}
