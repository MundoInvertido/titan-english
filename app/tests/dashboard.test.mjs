import test from 'node:test';
import assert from 'node:assert/strict';
import {dashboardCharts, dashboardStats, phraseSegments} from '../src/domain/dashboard.mjs';

const NOW = Date.parse('2026-12-15T15:00:00Z'); // dia de estudo 2026-12-15 em São Paulo
const card = (id, srs, extra = {}) => ({id, expression: id, front: 'x', back: 'y', deleted: false, srs, ...extra});
const due = {state: 2, due: '2026-12-14T07:00:00.000Z', stability: 5, difficulty: 5, scheduled_days: 5, elapsed_days: 0, reps: 3, lapses: 0, last_review: '2026-12-09T07:00:00.000Z', learning_steps: 0};
const later = {...due, due: '2027-01-30T07:00:00.000Z'};
const log = (day, answer, cardId = 'a') => ({id: day + answer + cardId, cardId, day, answer, reviewedAt: day + 'T12:00:00Z', wasNew: false, wasReview: true});

test('conta cards ativos e a fila de hoje, ignorando apagados', () => {
  const cards = [card('a', due), card('b', later), card('c', due, {deleted: true}), card('d', undefined)];
  const s = dashboardStats(cards, [], {}, NOW);
  assert.equal(s.active, 3);
  assert.equal(s.queue, 2); // a (revisão vencida) + d (novo)
  assert.equal(s.reviewDue, 1);
  assert.equal(s.newDue, 1);
});

test('revisões de hoje e constância em dias seguidos', () => {
  const reviews = [log('2026-12-15', 'easy'), log('2026-12-14', 'medium'), log('2026-12-13', 'hard'), log('2026-12-11', 'easy')];
  const s = dashboardStats([card('a', later)], reviews, {}, NOW);
  assert.equal(s.reviewedToday, 1);
  assert.equal(s.streak, 3);
});

test('constância continua se hoje ainda não teve revisão mas ontem teve', () => {
  const s = dashboardStats([card('a', later)], [log('2026-12-14', 'easy'), log('2026-12-13', 'easy')], {}, NOW);
  assert.equal(s.streak, 2);
});

test('acerto é a parte das respostas que não foram "Muito difícil"', () => {
  const reviews = [log('2026-12-15', 'veryHard'), log('2026-12-15', 'easy'), log('2026-12-14', 'medium'), log('2026-12-14', 'hard')];
  assert.equal(dashboardStats([card('a', later)], reviews, {}, NOW).accuracy, 75);
  assert.equal(dashboardStats([card('a', later)], [], {}, NOW).accuracy, null);
});

test('gráficos: 14 dias até hoje, 7 dias à frente e o que já foi feito', () => {
  const tomorrow = {...due, due: '2026-12-16T15:00:00.000Z'};
  const cards = [card('a', tomorrow), card('b', tomorrow, {deleted: true}), card('c', later), card('d', due)];
  const c = dashboardCharts(cards, [log('2026-12-15', 'easy'), log('2026-12-15', 'hard'), log('2026-12-15', 'hard', 'd'), log('2026-12-02', 'easy')], {}, NOW);
  assert.equal(c.history.length, 14);
  assert.deepEqual(c.history[0], {day: '2026-12-02', count: 1});
  assert.deepEqual(c.history.at(-1), {day: '2026-12-15', count: 3});
  assert.equal(c.forecast.length, 7);
  assert.deepEqual(c.forecast[0], {day: '2026-12-16', count: 1});
  assert.equal(c.forecast.reduce((n, d) => n + d.count, 0), 1);
  assert.equal(c.doneToday, 1); // "d" ainda está na fila
});

test('trechos do player: um por palavra, com a expressão marcada', () => {
  assert.deepEqual(phraseSegments('It **struck me** — hard!'), [
    {size: 2, mark: false}, {size: 6, mark: true}, {size: 2, mark: true}, {size: 4, mark: false}
  ]);
  assert.deepEqual(phraseSegments(''), []);
});
