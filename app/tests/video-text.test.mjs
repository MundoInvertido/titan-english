import test from 'node:test';
import assert from 'node:assert/strict';
import {chunkLines, buildPolishPrompt, parsePolish, wordsOf, sameWords, acceptable, rawParagraphs, assemble} from '../src/domain/video-text.mjs';

const L = texts => texts.map((text, i) => ({start: i * 5, text}));

test('chunkLines corta em pedaços com o número da primeira linha', () => {
  const lines = L(Array.from({length: 320}, (_, i) => `w${i}`));
  const chunks = chunkLines(lines);
  assert.deepEqual(chunks.map(c => c.from), [0, 150, 300]);
  assert.equal(chunks[2].lines.length, 20);
});

test('o pedido numera as linhas e proíbe trocar palavras', () => {
  const p = buildPolishPrompt({from: 150, lines: L(['god was very kind', 'to me'])});
  assert.match(p, /150: god was very kind/);
  assert.match(p, /151: to me/);
  assert.match(p, /never (change|add|remove)/i);
});

test('parsePolish lê JSON em cerca e recusa outro formato', () => {
  assert.deepEqual(parsePolish('```json\n{"paragraphs":[[{"line":0,"text":"Hi."}]]}\n```'), [[{line: 0, text: 'Hi.'}]]);
  assert.equal(parsePolish('oi'), null);
  assert.equal(parsePolish('{"paragraphs":[[{"line":"x","text":"Hi."}]]}'), null);
  assert.equal(parsePolish('{"paragraphs":[]}'), null);
});

test('conferência de palavras: só pontuação passa, troca de palavra não', () => {
  const chunk = {from: 0, lines: L(["i'm gonna tell you", 'something'])};
  assert.deepEqual(wordsOf('“I’m gonna — tell you!”'), ["i'm", 'gonna', 'tell', 'you']);
  assert.equal(sameWords(chunk, [[{line: 0, text: "I'm gonna tell you something."}]]), true);
  assert.equal(sameWords(chunk, [[{line: 0, text: "I'm going to tell you something."}]]), false);
  assert.equal(acceptable(chunk, [[{line: 0, text: "I'm gonna tell you"}, {line: 1, text: 'something.'}]]), true);
  assert.equal(acceptable(chunk, [[{line: 7, text: "I'm gonna tell you something."}]]), false);
  assert.equal(acceptable(chunk, [[{line: 1, text: "I'm gonna tell you"}, {line: 0, text: 'something.'}]]), false);
});

test('reserva: uma frase por linha, parágrafos de 5', () => {
  const r = rawParagraphs({from: 10, lines: L(['a', 'b', 'c', 'd', 'e', 'f'])});
  assert.equal(r.length, 2);
  assert.deepEqual(r[1], [{line: 15, text: 'f'}]);
});

test('assemble junta frases em parágrafos e alinha os tempos', () => {
  const lines = [{start: 0, text: 'hello there how are you'}, {start: 9, text: 'fine'}];
  const {parts, times} = assemble(lines, [[[{line: 0, text: 'Hello there. How are you?'}, {line: 2, text: 'Fine.'}]]]);
  assert.deepEqual(parts, [['Hello there. How are you? Fine.']]);
  assert.deepEqual(times, [[{t: [0, 3.6, 9]}]]);
});

import {sentenceRange, videoMomentFor, sentenceAtTime} from '../src/domain/video-text.mjs';

const T = [[{t: [0, 4]}, {t: [9]}], [{t: [15, 20]}]];

test('sentenceRange vai até o começo da frase seguinte, atravessando parágrafo e parte', () => {
  assert.deepEqual(sentenceRange(T, 0, 0, 0), {start: 0, end: 4});
  assert.deepEqual(sentenceRange(T, 0, 0, 1), {start: 4, end: 9});
  assert.deepEqual(sentenceRange(T, 0, 1, 0), {start: 9, end: 15});
  assert.deepEqual(sentenceRange(T, 1, 0, 1), {start: 20, end: null});
  assert.equal(sentenceRange([null], 0, 0, 0), null);
  assert.equal(sentenceRange([], 0, 0, 0), null);
});

test('videoMomentFor dá o tempo da frase do grifo; sem tempos, null', () => {
  assert.deepEqual(videoMomentFor(T, 0, 0, 'Hello there. How are you?', 15), {t: 4});
  assert.deepEqual(videoMomentFor(T, 0, 0, 'Hello there. How are you?', 0), {t: 0});
  assert.equal(videoMomentFor([null], 0, 0, 'Hello.', 0), null);
  assert.equal(videoMomentFor(undefined, 0, 0, 'Hello.', 0), null);
});

test('sentenceAtTime acha a frase que está tocando', () => {
  assert.deepEqual(sentenceAtTime(T, 5), {part: 0, para: 0, index: 1});
  assert.deepEqual(sentenceAtTime(T, 16), {part: 1, para: 0, index: 0});
  assert.deepEqual(sentenceAtTime(T, 0), {part: 0, para: 0, index: 0});
  assert.equal(sentenceAtTime([null], 3), null);
});

import {wordClock} from '../src/domain/video-text.mjs';

test('wordClock reparte o tempo da linha entre as palavras', () => {
  const clock = wordClock([{start: 10, text: 'eternity. So I plead'}, {start: 14, text: 'Look to Jesus.'}]);
  assert.deepEqual(clock, [10, 11, 12, 13, 14, 14.4, 14.8]);
});

test('assemble dá a cada frase o tempo da sua primeira palavra, não o início da linha', () => {
  const lines = [{start: 10, text: 'from all eternity so i plead'}, {start: 16, text: 'look to jesus'}];
  const {times} = assemble(lines, [[[{line: 0, text: 'From all eternity.'}, {line: 0, text: 'So I plead.'}, {line: 1, text: 'Look to Jesus.'}]]]);
  assert.deepEqual(times, [[{t: [10, 13, 16]}]]);
});

test('assemble junta o parágrafo que termina no meio da frase ao seguinte (inclusive entre pedaços)', () => {
  const lines = [{start: 0, text: 'to the glory of gods'}, {start: 4, text: 'grace click'}, {start: 8, text: 'that is a machine'}];
  const polished = [
    [[{line: 0, text: "To the glory of God's"}]],
    [[{line: 1, text: 'grace.'}, {line: 1, text: 'Click.'}], [{line: 2, text: "That's a machine."}]],
  ];
  const {parts} = assemble(lines, polished);
  assert.deepEqual(parts, [["To the glory of God's grace. Click.", "That's a machine."]]);
});
