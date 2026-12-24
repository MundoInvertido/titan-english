import {test} from 'node:test';
import assert from 'node:assert/strict';
import {CARD_XP, marksFor, crossedMark, answerXp} from '../src/domain/card-game.mjs';

test('marksFor: três etapas a partir de 8 cards; com menos, só a metade', () => {
  assert.deepEqual(marksFor(8).map(m => m.at), [0.25, 0.5, 0.75]);
  assert.deepEqual(marksFor(7).map(m => m.at), [0.5]);
  assert.deepEqual(marksFor(1), []);
  assert.deepEqual(marksFor(0), []);
});

test('crossedMark: só a última etapa cruzada, nunca a já passada nem o fim', () => {
  assert.equal(crossedMark(20, 0.2, 0.25).at, 0.25);
  assert.equal(crossedMark(20, 0.2, 0.55).at, 0.5);
  assert.equal(crossedMark(20, 0.5, 0.5), null);
  assert.equal(crossedMark(20, 0.5, 0.45), null);
  assert.equal(crossedMark(2, 0.4, 1), null);
});

test('answerXp: só a primeira resposta do card no dia', () => {
  const reviews = [{cardId: 'a', day: '2026-12-24'}, {cardId: 'b', day: '2026-12-23'}];
  assert.equal(answerXp(reviews, 'a', '2026-12-24'), 0);
  assert.equal(answerXp(reviews, 'b', '2026-12-24'), CARD_XP.card);
  assert.equal(answerXp([], 'c', '2026-12-24'), 2);
});
