import test from 'node:test';
import assert from 'node:assert/strict';
import {retry} from '../src/domain/retry.mjs';

test('retry tenta de novo até dar certo', async () => {
  let n = 0;
  const v = await retry(async () => { if (++n < 3) throw new Error('recusou'); return 'ok'; }, {times: 4});
  assert.equal(v, 'ok');
  assert.equal(n, 3);
});

test('retry desiste no limite e devolve o último erro', async () => {
  let n = 0;
  await assert.rejects(retry(async () => { throw new Error(`falha ${++n}`); }, {times: 4}), /falha 4/);
  assert.equal(n, 4);
});

test('retry não repete erro final e avisa cada nova tentativa', async () => {
  let n = 0; const seen = [];
  class Final extends Error {}
  await assert.rejects(retry(async () => { n++; throw new Final('sem inglês'); }, {times: 4, isFinal: e => e instanceof Final}), /sem inglês/);
  assert.equal(n, 1);
  let m = 0;
  await retry(async () => { if (++m < 2) throw new Error('x'); return 1; }, {times: 3, onRetry: k => seen.push(k)});
  assert.deepEqual(seen, [2]);
});

test('retry espera delay(n) antes da tentativa n', async () => {
  const waits = []; let n = 0;
  const v = await retry(async () => { if (++n < 3) throw new Error('x'); return 'ok'; }, {times: 3, delay: k => k * 10, sleep: async ms => { waits.push(ms); }});
  assert.equal(v, 'ok');
  assert.deepEqual(waits, [20, 30]);
});
