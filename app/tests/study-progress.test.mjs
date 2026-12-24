import {test} from 'node:test';
import assert from 'node:assert/strict';
import {
  IDLE_MS, dayProgress, sessionProgress, activeMs, parseStudyTime, addStudyTime, sumStudyTime, clockLabel, durationLabel
} from '../src/domain/study-progress.mjs';

const T = '2026-12-24';

test('dayProgress: conta cada card uma vez, só os de hoje, do baralho e fora do personalizado', () => {
  const reviews = [
    {cardId: 'a', day: T}, {cardId: 'a', day: T}, {cardId: 'b', day: '2026-12-23'},
    {cardId: 'c', day: T, custom: true}, {cardId: 'fora', day: T}, {cardId: 'd', day: T}
  ];
  assert.deepEqual(dayProgress(['a', 'b', 'c', 'd', 'e'], reviews, [{id: 'e'}, {id: 'd'}], T), {done: 1, left: 2});
});

test('sessionProgress: os que voltam no aprendizado ainda faltam; apagados saem', () => {
  const cards = [{id: '1'}, {id: '2'}, {id: '3'}, {id: '4', deleted: true}];
  assert.deepEqual(sessionProgress({cardIds: ['1', '2', '3', '4'], answered: ['1', '2']}, cards, 2), {done: 1, left: 2});
});

test('activeMs: para com a tela escondida, sem uso ou com o aparelho dormindo', () => {
  assert.equal(activeMs(0, 1000, 0, true), 1000);
  assert.equal(activeMs(0, 1000, 0, false), 0);
  assert.equal(activeMs(IDLE_MS, IDLE_MS + 1000, 0, true), 0);
  assert.equal(activeMs(0, 60000, 0, true), 5000);
  assert.equal(activeMs(1000, 0, 0, true), 0);
});

test('tempo guardado: soma por card e recomeça em outro dia ou com dado inválido', () => {
  let t = parseStudyTime(null, T);
  t = addStudyTime(addStudyTime(addStudyTime(t, 'a', 1000), 'a', 500), 'b', 2000);
  const raw = JSON.stringify(t);
  assert.equal(sumStudyTime(parseStudyTime(raw, T), ['a', 'b', 'x']), 3500);
  assert.equal(sumStudyTime(parseStudyTime(raw, T), ['a']), 1500);
  assert.deepEqual(parseStudyTime(raw, '2026-12-25').cards, {});
  assert.deepEqual(parseStudyTime('{quebrado', T).cards, {});
  assert.deepEqual(parseStudyTime(`{"key":"${T}","cards":{"a":"x"}}`, T).cards, {});
});

test('rótulos do tempo', () => {
  assert.equal(clockLabel(307900), '5:07');
  assert.equal(clockLabel(3729000), '1:02:09');
  assert.equal(durationLabel(45000), '45 s');
  assert.equal(durationLabel(725000), '12 min');
  assert.equal(durationLabel(3900000), '1 h 5 min');
  assert.equal(durationLabel(3600000), '1 h');
});
