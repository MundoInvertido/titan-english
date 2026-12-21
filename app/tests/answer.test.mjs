import {test} from 'node:test';
import assert from 'node:assert/strict';
import {questionStops, dueStop, stopKey, contextBefore} from '../src/domain/answer.mjs';

const parts = [['Hello there. Where did she go? She left.', 'Why?']];
const times = [[{t: [0, 2, 5]}, {t: [9]}]];

test('questionStops acha perguntas e o fim pela frase seguinte', () => {
  const s = questionStops(parts, times);
  assert.equal(s.length, 2);
  assert.deepEqual(s[0], {part: 0, para: 0, index: 1, text: 'Where did she go?', start: 2, end: 5});
  assert.deepEqual(s[1], {part: 0, para: 1, index: 0, text: 'Why?', start: 9, end: 13});
});

test('questionStops aceita aspas depois do ponto de interrogação', () => {
  assert.equal(questionStops([['He asked, "Ready?"']], [[{t: [0]}]]).length, 1);
});

test('questionStops ignora parte sem tempos', () => {
  assert.deepEqual(questionStops(parts, [null]), []);
});

test('questionStops usa a parte seguinte para o fim', () => {
  const s = questionStops([['Ready?'], ['Go.']], [[{t: [1]}], [{t: [7]}]]);
  assert.equal(s[0].end, 7);
});

test('dueStop dispara ao cruzar o fim', () => {
  const s = questionStops(parts, times);
  assert.deepEqual(dueStop(s, 4.8, 5.1, new Set()), s[0]);
  assert.equal(dueStop(s, 5.1, 5.3, new Set()), null);
  assert.equal(dueStop(s, 4.8, 5.1, new Set([stopKey(s[0])])), null);
});

test('dueStop ignora pulo', () => {
  const s = questionStops(parts, times);
  assert.equal(dueStop(s, 1, 6, new Set()), null);
});

test('contextBefore junta a frase e as anteriores', () => {
  const p = [['A one. B two.', 'C three?']];
  assert.equal(contextBefore(p, 0, 1, 0, 6), 'A one. B two. C three?');
  assert.equal(contextBefore(p, 0, 1, 0, 1), 'B two. C three?');
  assert.equal(contextBefore(p, 0, 0, 0), 'A one.');
});
