import test from 'node:test';
import assert from 'node:assert/strict';
import {cleanText, splitParagraphs, splitParts, normalizeSelection, addsHighlight, segmentsOf, contextAround} from '../src/domain/texts.mjs';

const bytes = s => new TextEncoder().encode(s).length;

test('cleanText remove sintaxe do Obsidian', () => {
  assert.equal(cleanText('## T\n**a** [[b|c]] _d_'), 'T\na c d');
  assert.equal(cleanText('![[img.png]]x [[n]] [t](http://u)'), 'x n t');
});

test('splitParagraphs ignora linhas vazias', () => {
  assert.deepEqual(splitParagraphs('a\n\n\n  b  \n\n'), ['a', 'b']);
});

test('texto só com espaços resulta em nenhum parágrafo', () => {
  assert.deepEqual(splitParagraphs(cleanText('  \n \n\t')), []);
});

test('splitParts não corta parágrafo e respeita o limite (bytes, não caracteres)', () => {
  const p = 'é'.repeat(60000); // 120 mil bytes
  const parts = splitParts([p, p, p, p, p], 300000);
  assert.deepEqual(parts.map(x => x.length), [2, 2, 1]);
  assert.ok(parts.every(part => part.reduce((n, s) => n + bytes(s), 0) <= 300000));
});

test('splitParts divide parágrafo gigante por frases', () => {
  const sentence = 'Palavra '.repeat(40) + 'fim. ';
  const huge = sentence.repeat(30);
  const parts = splitParts([huge], 2000);
  assert.ok(parts.length > 1);
  assert.ok(parts.every(part => part.every(s => bytes(s) <= 2000)));
  assert.equal(parts.flat().join(' ').replace(/\s+/g, ' ').trim(), huge.replace(/\s+/g, ' ').trim());
});

test('normalizeSelection apara espaços e pontuação e recusa vazio', () => {
  const para = 'He said, "put on an act." Then left.';
  const start = para.indexOf(' "put');
  const end = para.indexOf('."') + 2;
  const sel = normalizeSelection(para, start, end);
  assert.equal(sel.text, 'put on an act');
  assert.equal(para.slice(sel.start, sel.end), 'put on an act');
  assert.equal(normalizeSelection(para, 7, 9), null);
  assert.equal(normalizeSelection(para, 5, 5), null);
});

test('addsHighlight recusa sobreposição e aceita adjacente', () => {
  const existing = [{part: 0, para: 1, start: 5, end: 10}];
  assert.equal(addsHighlight(existing, {part: 0, para: 1, start: 8, end: 12}), false);
  assert.equal(addsHighlight(existing, {part: 0, para: 1, start: 10, end: 14}), true);
  assert.equal(addsHighlight(existing, {part: 0, para: 2, start: 5, end: 10}), true);
});

test('segmentsOf cobre o parágrafo inteiro com e sem grifos', () => {
  const para = 'Put on an act now';
  assert.deepEqual(segmentsOf(para, []), [{text: para}]);
  const segs = segmentsOf(para, [{id: 'h', start: 4, end: 13}, ]);
  assert.deepEqual(segs, [{text: 'Put '}, {text: 'on an act', highlightId: 'h'}, {text: ' now'}]);
  assert.equal(segs.map(s => s.text).join(''), para);
});

test('contextAround: parágrafo curto inteiro; no longo, as frases em volta do trecho', () => {
  assert.equal(contextAround('Short one. He gave up.', 14, 21), 'Short one. He gave up.');
  const long = 'Some filler words go here. '.repeat(40) + 'She had to carry on alone. ' + 'More filler follows it. '.repeat(40).trim();
  const at = long.indexOf('carry on');
  const c = contextAround(long, at, at + 8);
  assert.ok(c.length <= 600 && c.length > 400);
  assert.ok(c.includes('She had to carry on alone.'));
  assert.match(c, /^(Some|She)/);
  assert.match(c, /\.$/);
});

test('contextAround: frase maior que o limite é cortada em palavras, com o trecho dentro', () => {
  const long = 'word '.repeat(300) + 'carry on ' + 'tail '.repeat(300).trim();
  const at = long.indexOf('carry on');
  const c = contextAround(long, at, at + 8);
  assert.ok(c.length <= 600 && c.includes('carry on'));
  assert.match(c, /^word .* tail$/);
});
