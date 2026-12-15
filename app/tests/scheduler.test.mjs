import test from 'node:test';
import assert from 'node:assert/strict';
import {scheduleAnswer, studyDay, isDue, validateSchedule} from '../src/domain/scheduler.mjs';

const NOW = Date.parse('2026-12-15T15:00:00Z');
const DAY = 86400000;
const reviewCard = () => ({
  id: 'c1',
  srs: {
    algorithm: 'fsrs', due: new Date(NOW - 1000).toISOString(), stability: 10, difficulty: 5, elapsed_days: 10,
    scheduled_days: 10, learning_steps: 0, reps: 3, lapses: 0, state: 2, last_review: new Date(NOW - 10 * DAY).toISOString()
  }
});

test('muito fácil aplica o bônus 1,3 ao intervalo de um card em revisão', () => {
  const easy = scheduleAnswer(reviewCard(), 'easy', {}, NOW, 'r1');
  const veryEasy = scheduleAnswer(reviewCard(), 'veryEasy', {}, NOW, 'r2');
  assert.ok(veryEasy.intervalMs > easy.intervalMs);
  assert.equal(veryEasy.card.srs.scheduled_days, Math.round(easy.card.srs.scheduled_days * 1.3));
  assert.equal(veryEasy.log.bonus, 1.3);
});

test('errar um card em revisão manda para reaprendizagem', () => {
  const r = scheduleAnswer(reviewCard(), 'veryHard', {}, NOW, 'r3');
  assert.equal(r.card.srs.state, 3);
  assert.equal(Math.round(r.intervalMs / 60000), 10);
  assert.equal(r.card.srs.lapses, 1);
});

test('relógio anterior à última revisão é recusado', () => {
  const card = reviewCard();
  assert.throws(() => scheduleAnswer(card, 'medium', {}, NOW - 11 * DAY, 'r4'), /anterior à última revisão/);
});

test('studyDay antes das 4 h conta como o dia anterior', () => {
  const at0330 = Date.parse('2026-12-15T06:30:00Z'); // 03:30 em São Paulo (UTC-3)
  const at0430 = Date.parse('2026-12-15T07:30:00Z');
  assert.equal(studyDay(at0330, 4), '2026-12-14');
  assert.equal(studyDay(at0430, 4), '2026-12-15');
});

test('card sem srs é novo e está devido; excluído nunca está', () => {
  assert.equal(isDue({id: 'n'}, NOW), true);
  assert.equal(isDue({id: 'n', deleted: true}, NOW), false);
});

test('a resposta gera um srs válido e um log com antes e depois', () => {
  const r = scheduleAnswer({id: 'novo'}, 'medium', {}, NOW, 'r5');
  validateSchedule(r.card.srs);
  assert.equal(r.log.wasNew, true);
  assert.equal(r.log.after.reviewId, 'r5');
});
