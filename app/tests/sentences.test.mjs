import test from 'node:test';
import assert from 'node:assert/strict';
import {splitSentences, sentenceAt, nextPos, firstPos, audioKey} from '../src/domain/sentences.mjs';

const texts = p => splitSentences(p).map(s => s.text);

test('splitSentences corta em . ! ? seguidos de maiúscula', () => {
  assert.deepEqual(texts('Hello there. How are you? I am fine! Thanks.'), ['Hello there.', 'How are you?', 'I am fine!', 'Thanks.']);
});

test('splitSentences não corta em abreviações, decimais nem reticências com minúscula', () => {
  assert.deepEqual(texts('Mr. Smith met Dr. Jones in the U.S. at 3.5 p.m. today. It was fine.'),
    ['Mr. Smith met Dr. Jones in the U.S. at 3.5 p.m. today.', 'It was fine.']);
  assert.deepEqual(texts('Use tools, e.g. hammers. Then wait... and see. Done.'), ['Use tools, e.g. hammers.', 'Then wait... and see.', 'Done.']);
});

test('splitSentences aceita aspas e parênteses de fechamento', () => {
  assert.deepEqual(texts('He said "Stop." Then he left. (It rained.) "Why?" she asked.'),
    ['He said "Stop."', 'Then he left.', '(It rained.)', '"Why?" she asked.']);
});

test('splitSentences guarda índices no parágrafo e lida com texto sem ponto ou vazio', () => {
  const p = '  One. Two words';
  const s = splitSentences(p);
  assert.deepEqual(s.map(x => p.slice(x.start, x.end)), ['One.', 'Two words']);
  assert.deepEqual(splitSentences('   '), []);
});

test('sentenceAt acha a frase do offset, ou a seguinte, e -1 sem frases', () => {
  const s = splitSentences('One. Two. Three.');
  assert.equal(sentenceAt(s, 0), 0);
  assert.equal(sentenceAt(s, 6), 1);
  assert.equal(sentenceAt(s, 4), 1);
  assert.equal(sentenceAt(s, 99), 2);
  assert.equal(sentenceAt([], 3), -1);
});

test('nextPos avança na frase, pula parágrafo vazio, muda de parte e acaba em null', () => {
  const counts = [[2, 0, 1], [], [1]];
  assert.deepEqual(nextPos(counts, {part: 0, para: 0, sent: 0}), {part: 0, para: 0, sent: 1});
  assert.deepEqual(nextPos(counts, {part: 0, para: 0, sent: 1}), {part: 0, para: 2, sent: 0});
  assert.deepEqual(nextPos(counts, {part: 0, para: 2, sent: 0}), {part: 2, para: 0, sent: 0});
  assert.equal(nextPos(counts, {part: 2, para: 0, sent: 0}), null);
});

test('firstPos começa no parágrafo pedido ou no próximo com frases', () => {
  const counts = [[2, 0, 1], [1]];
  assert.deepEqual(firstPos(counts, 0, 1), {part: 0, para: 2, sent: 0});
  assert.deepEqual(firstPos(counts, 0, 5), {part: 1, para: 0, sent: 0});
  assert.equal(firstPos([[0]], 0, 0), null);
});

test('audioKey muda com voz, modelo, instruções e texto, e usa os padrões nos vazios', () => {
  const a = audioKey({}, 'Hi.');
  assert.equal(a, audioKey({model: 'gpt-4o-mini-tts', voice: 'alloy'}, 'Hi.'));
  assert.notEqual(a, audioKey({voice: 'ballad'}, 'Hi.'));
  assert.notEqual(a, audioKey({instructions: 'Slowly.'}, 'Hi.'));
  assert.notEqual(a, audioKey({}, 'Hi!'));
});

import {prevPos, progressOf} from '../src/domain/sentences.mjs';

test('prevPos volta na frase, pula parágrafo vazio, volta de parte e fica no início', () => {
  const counts = [[2, 0, 1], [], [1]];
  assert.deepEqual(prevPos(counts, {part: 0, para: 0, sent: 1}), {part: 0, para: 0, sent: 0});
  assert.deepEqual(prevPos(counts, {part: 0, para: 2, sent: 0}), {part: 0, para: 0, sent: 1});
  assert.deepEqual(prevPos(counts, {part: 2, para: 0, sent: 0}), {part: 0, para: 2, sent: 0});
  assert.deepEqual(prevPos(counts, {part: 0, para: 0, sent: 0}), {part: 0, para: 0, sent: 0});
});

test('progressOf dá a frase atual, o total e a porcentagem', () => {
  const counts = [[2, 0, 1], [], [1]];
  assert.deepEqual(progressOf(counts, {part: 0, para: 0, sent: 0}), {index: 1, total: 4, percent: 25});
  assert.deepEqual(progressOf(counts, {part: 2, para: 0, sent: 0}), {index: 4, total: 4, percent: 100});
  assert.deepEqual(progressOf([], {part: 0, para: 0, sent: 0}), {index: 0, total: 0, percent: 0});
});

test('parágrafo enorme é dividido sem travar', () => {
  const p = 'He left. '.repeat(20000).trim();
  const t = performance.now();
  assert.equal(splitSentences(p).length, 20000);
  assert.ok(performance.now() - t < 1000);
});
