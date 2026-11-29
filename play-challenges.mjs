const formats = {
  5: { name: '闪电赛', points: 5, ranked: false, description: '先到 5 分获胜。' },
  7: { name: '抢七', points: 7, ranked: false, description: '先到 7 分获胜。' },
  11: { name: '11 分制', points: 11, ranked: true, description: '净胜两分，15 分封顶。' },
  21: { name: '21 分制', points: 21, ranked: true, description: '净胜两分，30 分封顶。' },
  placement: { name: '落点抢七', points: 7, ranked: false, description: '先到 7 分获胜。你用非杀球打出制胜球或逼迫失误得 2 分。' },
};

export function matchFormat(id, tournament = false) {
  const key = Object.hasOwn(formats, id) && (!tournament || formats[id].ranked) ? String(id) : '11';
  return { key, ...formats[key] };
}

const attacking = new Set(['smash', 'slicesmash', 'netkill']);

export function matchPointValue(format, point) {
  const tacticalWinner = point.shot && point.method === point.shot && !attacking.has(point.shot);
  return format.key === 'placement' && point.playerWon && tacticalWinner ? 2 : 1;
}

export const STROKE_MASTERY = Object.freeze({
  clear: '高远球', drop: '吊球', slicesmash: '劈杀', netcross: '勾对角',
});

export function readMastery(value = {}) {
  return Object.fromEntries(Object.keys(STROKE_MASTERY).map(type => {
    const entry = value?.[type];
    const attempts = Number.isSafeInteger(entry?.attempts) ? Math.max(0, entry.attempts) : 0;
    const landed = Number.isSafeInteger(entry?.landed) ? Math.min(attempts, Math.max(0, entry.landed)) : 0;
    return [type, { attempts, landed, best: Number.isFinite(entry?.best) && entry.best >= 0 ? entry.best : null }];
  }));
}

export function recordMastery(mastery, type, landing, intended, inside) {
  if (!Object.hasOwn(STROKE_MASTERY, type)) return false;
  const entry = mastery[type];
  entry.attempts++;
  if (inside) {
    entry.landed++;
    const error = Math.hypot(landing.x - intended.x, landing.z - intended.z);
    entry.best = entry.best === null ? error : Math.min(entry.best, error);
  }
  return true;
}

export function careerChapters(career, tourCareer) {
  const highestRound = Math.max(0, ...Object.values(career.bestRounds || {}));
  const rematchWin = Object.values(career.rivals || {}).some(rival => rival.wins > 0 && rival.losses > 0 && rival.lastWon);
  const chapters = [
    ['俱乐部首秀', '赢下一场计积分比赛', career.wins > 0],
    ['国际八强', '在国际赛事中闯入八强', highestRound >= 2],
    ['宿敌再战', '战胜一位曾击败过你的对手', Boolean(career.rematchWin || rematchWin)],
    ['决赛之夜', '在国际赛事中打进决赛', highestRound >= 4],
    ['首座奖杯', '赢下任意一项国际赛事', tourCareer.titles > 0],
  ];
  return chapters.map(([name, description, complete]) => ({ name, description, complete }));
}
