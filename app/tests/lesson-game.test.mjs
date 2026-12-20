import {test} from 'node:test';
import assert from 'node:assert/strict';
import {sessionXp, goalProgress, streakDays, pathView, flattenTrack, XP, DEFAULT_GOAL, GOALS} from '../src/domain/lesson-game.mjs';
import {dashboardStats} from '../src/domain/dashboard.mjs';

test('sessionXp: 10 por acerto, +10 ao terminar, +20 sem erro com 3+ passos', () => {
  assert.equal(sessionXp(0, 0), 0);
  assert.equal(sessionXp(2, 5), 2 * XP.step + XP.finish);
  assert.equal(sessionXp(5, 5), 50 + 10 + 20);
  assert.equal(sessionXp(2, 2), 20 + 10, 'sem bônus perfeito com menos de 3');
  assert.equal(sessionXp(0, 4), 10);
});

test('goalProgress', () => {
  assert.deepEqual(goalProgress({'2026-12-20': 20}, '2026-12-20', 30), {xp: 20, goal: 30, done: false, ratio: 20 / 30});
  assert.equal(goalProgress({'2026-12-20': 45}, '2026-12-20', 30).done, true);
  assert.equal(goalProgress({'2026-12-20': 45}, '2026-12-20', 30).ratio, 1);
  assert.equal(goalProgress(undefined, '2026-12-20', undefined).goal, DEFAULT_GOAL);
  assert.ok(GOALS.includes(DEFAULT_GOAL));
});

test('streakDays conta a partir de hoje ou de ontem', () => {
  assert.equal(streakDays(['2026-12-18', '2026-12-19', '2026-12-20'], '2026-12-20'), 3);
  assert.equal(streakDays(['2026-12-18', '2026-12-19'], '2026-12-20'), 2);
  assert.equal(streakDays(['2026-12-17', '2026-12-19'], '2026-12-20'), 1);
  assert.equal(streakDays([], '2026-12-20'), 0);
  assert.equal(streakDays(['2026-12-31', '2027-01-01'], '2027-01-01'), 2);
});

test('dashboardStats soma os dias extras (lições) à constância', () => {
  const now = Date.parse('2026-12-20T15:00:00Z');
  const reviews = [{day: '2026-12-19', answer: 'easy'}];
  assert.equal(dashboardStats([], reviews, {}, now).streak, 1);
  assert.equal(dashboardStats([], reviews, {}, now, ['2026-12-18', '2026-12-20']).streak, 3);
});

const L = (id, status = 'new') => ({id, title: id.toUpperCase(), status});

test('pathView: 1ª aberta, próxima abre ao praticar, atual é a 1ª aberta não praticada', () => {
  const v = pathView([L('a', 'practiced'), L('b'), L('c'), L('d')], 0);
  assert.deepEqual(v.map(n => n.state), ['done', 'current', 'locked', 'locked']);
  const w = pathView([L('a'), L('b'), L('c')], 0);
  assert.deepEqual(w.map(n => n.state), ['current', 'locked', 'locked']);
});

test('pathView: lição já aberta (Vista) não tranca, e Começar daqui libera até o ponto', () => {
  assert.deepEqual(pathView([L('a'), L('b'), L('c', 'seen'), L('d')], 0).map(n => n.state), ['current', 'locked', 'open', 'locked']);
  assert.deepEqual(pathView([L('a'), L('b'), L('c'), L('d')], 2).map(n => n.state), ['current', 'open', 'open', 'locked']);
  assert.deepEqual(pathView([L('a', 'practiced'), L('b', 'practiced')], 0).map(n => n.state), ['done', 'done']);
  assert.equal(pathView([L('a')], 0)[0].index, 0);
});

test('flattenTrack mantém a ordem e o grupo', () => {
  const t = {id: 'levels', groups: [{title: 'A1', lessons: [L('a'), L('b')]}, {title: 'A2', lessons: [L('c')]}]};
  assert.deepEqual(flattenTrack(t).map(l => `${l.group}:${l.id}`), ['A1:a', 'A1:b', 'A2:c']);
});
