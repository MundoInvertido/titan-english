import test from 'node:test';
import assert from 'node:assert/strict';
import {nudgeVerse, shiftAll, markVerse, timesFromStarts} from '../src/domain/verse-sync.mjs';

test('nudgeVerse move só o verso pedido', () => {
  assert.deepEqual(nudgeVerse([1, 5, 9], 1, 0.1), [1, 5.1, 9]);
  assert.deepEqual(nudgeVerse([1, 5, 9], 1, -0.3), [1, 4.7, 9]);
});

test('nudgeVerse não passa dos vizinhos (folga de 0,1 s)', () => {
  assert.deepEqual(nudgeVerse([1, 5, 9], 1, 10), [1, 8.9, 9]);
  assert.deepEqual(nudgeVerse([1, 5, 9], 1, -10), [1, 1.1, 9]);
});

test('nudgeVerse: primeiro não fica negativo, último não tem teto', () => {
  assert.deepEqual(nudgeVerse([0.05, 5], 0, -1), [0, 5]);
  assert.deepEqual(nudgeVerse([1, 5], 1, 3), [1, 8]);
});

test('nudgeVerse não muda a lista original e arredonda a centésimos', () => {
  const s = [1, 2.2, 3];
  const r = nudgeVerse(s, 1, 0.1);
  assert.deepEqual(s, [1, 2.2, 3]);
  assert.equal(r[1], 2.3);
});

test('shiftAll move tudo sem ficar abaixo de zero', () => {
  assert.deepEqual(shiftAll([1, 2.5, 4], 0.5), [1.5, 3, 4.5]);
  assert.deepEqual(shiftAll([0.2, 2, 4], -0.5), [0, 1.5, 3.5]);
});

test('markVerse põe o verso no toque e leva os seguintes junto', () => {
  assert.deepEqual(markVerse([1, 5, 9, 12], 1, 6), [1, 6, 10, 13]);
  assert.deepEqual(markVerse([1, 5, 9, 12], 2, 8), [1, 5, 8, 11]);
});

test('markVerse nunca põe o verso antes do anterior', () => {
  assert.deepEqual(markVerse([1, 5, 9], 1, 0.5), [1, 1.1, 5.1]);
});

test('timesFromStarts recalcula as frases internas com os novos começos', () => {
  const t = timesFromStarts(['Hi there. Bye now.', 'Next'], [10, 20]);
  assert.equal(t.length, 2);
  assert.equal(t[0].t[0], 10);
  assert.ok(t[0].t[1] > 10 && t[0].t[1] < 20);
  assert.deepEqual(t[1].t, [20]);
});
