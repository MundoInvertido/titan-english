import test from 'node:test';
import assert from 'node:assert/strict';
import {readPracticeMode, blocksOf, blockAt, practiceStop, blockText} from '../src/domain/practice.mjs';
import {splitSentences} from '../src/domain/sentences.mjs';

const S = parts => parts.map(p => p.map(splitSentences));
const LONG = 'The old man walked down to the river. He sat there until the sun went away.'; // 8 + 8 palavras
const at = (part, para, sent) => ({part, para, sent});

test('readPracticeMode', () => {
  assert.deepEqual(['every', 'paragraphs', 'on', null].map(readPracticeMode), ['every', 'paragraphs', 'off', 'off']);
});

test('blocksOf junta parágrafo curto ao seguinte', () => {
  assert.deepEqual(blocksOf(S([['Chapter one.', LONG, LONG]])[0]), [{from: 0, to: 1}, {from: 2, to: 2}]);
});

test('blocksOf no fim da parte: 4+ palavras pergunta, menos não', () => {
  assert.deepEqual(blocksOf(S([[LONG, 'He was very happy.']])[0]), [{from: 0, to: 0}, {from: 1, to: 1}]);
  assert.deepEqual(blocksOf(S([[LONG, 'The end.']])[0]), [{from: 0, to: 0}]);
});

test('blocksOf ignora parágrafos vazios nas pontas do bloco', () => {
  assert.deepEqual(blocksOf(S([['', 'He was very happy.', '']])[0]), [{from: 1, to: 1}]);
  assert.deepEqual(blocksOf([]), []);
});

test('practiceStop em cada frase: só com 4+ palavras', () => {
  const s = S([['Yes, I do. I want to go home.']]);
  assert.equal(practiceStop(s, at(0, 0, 0), 'every'), null);
  assert.deepEqual(practiceStop(s, at(0, 0, 1), 'every'), {kind: 'repeat'});
  assert.equal(practiceStop(s, at(0, 0, 1), 'off'), null);
});

test('practiceStop por parágrafo: só na última frase do bloco', () => {
  const s = S([['Chapter one.', LONG]]);
  assert.equal(practiceStop(s, at(0, 0, 0), 'paragraphs'), null);
  assert.equal(practiceStop(s, at(0, 1, 0), 'paragraphs'), null);
  assert.deepEqual(practiceStop(s, at(0, 1, 1), 'paragraphs'), {kind: 'ask', from: at(0, 0, 0), to: at(0, 1, 1)});
});

test('blockAt acha o bloco; fora de bloco, o próprio parágrafo', () => {
  const s = S([['Chapter one.', LONG, 'The end.']]);
  assert.deepEqual(blockAt(s, at(0, 0, 0)), {from: at(0, 0, 0), to: at(0, 1, 1)});
  assert.deepEqual(blockAt(s, at(0, 2, 0)), {from: at(0, 2, 0), to: at(0, 2, 0)});
});

test('blockText junta as frases e limita às últimas', () => {
  const s = S([['Chapter one.', LONG]]);
  assert.equal(blockText(s, at(0, 0, 0), at(0, 1, 1)), `Chapter one. ${LONG}`);
  assert.equal(blockText(s, at(0, 0, 0), at(0, 1, 1), 1), 'He sat there until the sun went away.');
});
