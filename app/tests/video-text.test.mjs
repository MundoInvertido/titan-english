import test from 'node:test';
import assert from 'node:assert/strict';
import {chunkLines, buildPolishPrompt, parsePolish, wordsOf, sameWords, acceptable, rawParagraphs, timesFor, assemble} from '../src/domain/video-text.mjs';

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

test('timesFor dá um tempo para cada frase do leitor, mesmo com divisão diferente', () => {
  const lines = [{start: 0, text: ''}, {start: 5, text: ''}, {start: 9, text: ''}];
  assert.deepEqual(timesFor([{line: 0, text: 'Hello there. How are you?'}, {line: 2, text: 'Fine.'}], lines), [0, 0, 9]);
  assert.deepEqual(timesFor([{line: 0, text: 'One'}, {line: 1, text: 'sentence split.'}], lines), [0]);
});

test('assemble junta frases em parágrafos e alinha os tempos', () => {
  const lines = [{start: 0, text: 'hello there how are you'}, {start: 5, text: 'x'}, {start: 9, text: 'fine'}];
  const {parts, times} = assemble(lines, [[[{line: 0, text: 'Hello there. How are you?'}, {line: 2, text: 'Fine.'}]]]);
  assert.deepEqual(parts, [['Hello there. How are you? Fine.']]);
  assert.deepEqual(times, [[{t: [0, 0, 9]}]]);
});
