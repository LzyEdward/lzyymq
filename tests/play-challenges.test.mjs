import test from 'node:test';
import assert from 'node:assert/strict';
import { freshCareer, matchFinished, parseCareer, settleMatch } from '../competition.mjs';
import { careerChapters, matchFormat, matchPointValue, readMastery, recordMastery } from '../play-challenges.mjs';
import { OpponentMemory } from '../tactics.mjs';

test('quick matches finish on the target and tournaments use a ranked format', () => {
 for (const points of [5, 7]) {
  const format = matchFormat(points);
  assert.equal(format.ranked, false);
  assert.equal(matchFinished([points - 1, points - 1], points), false);
  assert.equal(matchFinished([points, points - 1], points), true);
  assert.equal(matchFormat(points, true).points, 11);
 }
 const bonus = matchFormat('placement');
 for (const [point, value] of [
  [{ playerWon: true, shot: 'net', method: 'net' }, 2],
  [{ playerWon: true, shot: 'net', method: 'opponentError' }, 1],
  [{ playerWon: true, shot: 'smash', method: 'smash' }, 1],
  [{ playerWon: false, shot: 'net', method: 'lost' }, 1],
 ]) assert.equal(matchPointValue(bonus, point), value);
});

test('career preserves a revenge win after another loss and a save reload', () => {
 let career = freshCareer();
 for (const [id, score] of [['loss1', [7, 11]], ['win', [11, 8]], ['loss2', [6, 11]]]) {
  career = settleMatch(career, { id, score, opponentId: 'linDan' }).career;
 }
 const restored = parseCareer(JSON.stringify(career));
 assert.equal(careerChapters(restored, { titles: 0 }).find(chapter => chapter.name === '宿敌再战').complete, true);
});

test('mastery measures real landings and remembers the closest legal return', () => {
 const mastery = readMastery();
 const goal = { x: 1, z: -5 };
 recordMastery(mastery, 'clear', { x: 1.5, z: -5 }, goal, true);
 recordMastery(mastery, 'clear', null, goal, false);
 recordMastery(mastery, 'clear', { x: 1.25, z: -5 }, goal, true);
 assert.deepEqual(readMastery(JSON.parse(JSON.stringify(mastery))).clear, { attempts: 3, landed: 2, best: .25 });
});

test('opponents adapt to observed repeated short shots and drop it when the pattern changes', () => {
 const memory = new OpponentMemory();
 const level = { anticipation: .8 };
 const add = (type, z, fault) => memory.observe({
  type, target: { x: 0, z }, position: { x: 0, z: -3.9 }, level, fault,
 });
 for (let i = 0; i < 3; i++) add('drop', -1.3);
 add('drop', -1.3, 'net');
 assert.equal(memory.pattern(), null);
 add('drop', -1.3);
 assert.equal(memory.pattern(), 'front');
 assert.ok(memory.base({ x: 0, z: -3.9 }, level).z > -3.35);
 for (let i = 0; i < 3; i++) add('clear', -5.8);
 assert.equal(memory.pattern(), 'rear');
 memory.reset();
 assert.equal(memory.pattern(), null);
});
