import test from 'node:test';
import assert from 'node:assert/strict';
import {LEVELS, wordsIn, buildBlanks, normalizeWord, isRight, choicesFor, verseAt, shouldPause, waitHere, typedComplete} from '../src/domain/lyrics-game.mjs';

const longVerse = i => `alpha${i} bravo${i} charlie${i} delta${i} echo${i}`;

test('LEVELS tem os 4 níveis do desenho', () => {
  assert.deepEqual(LEVELS.map(l => l.id), ['easy', 'medium', 'hard', 'extreme']);
  assert.deepEqual(LEVELS.map(l => l.lineRatio), [0.3, 0.65, 0.9, 1]);
  assert.deepEqual(LEVELS.map(l => l.max), [1, 2, 3, 4]);
});

test('wordsIn mantém contrações', () => {
  assert.deepEqual(wordsIn("I’m gonna rock'n'roll, ok?").map(w => w.word), ['I’m', 'gonna', "rock'n'roll", 'ok']);
});

test('buildBlanks é determinístico', () => {
  const verses = Array.from({length: 20}, (_, i) => longVerse(i));
  assert.deepEqual(buildBlanks(verses, 'medium', 'song-1'), buildBlanks(verses, 'medium', 'song-1'));
});

test('buildBlanks extreme põe lacuna em todo verso com candidata e respeita max', () => {
  const verses = Array.from({length: 10}, (_, i) => longVerse(i));
  for (const blanks of buildBlanks(verses, 'extreme', 's')) assert.ok(blanks.length >= 2 && blanks.length <= 4);
});

test('buildBlanks easy fica perto de 30%', () => {
  const verses = Array.from({length: 100}, (_, i) => longVerse(i));
  const withBlank = buildBlanks(verses, 'easy', 'x').filter(b => b.length);
  assert.ok(withBlank.length >= 15 && withBlank.length <= 45, String(withBlank.length));
  for (const b of withBlank) assert.equal(b.length, 1);
});

test('buildBlanks ignora palavras curtas', () => {
  assert.deepEqual(buildBlanks(['I am so in'], 'extreme', 's'), [[]]);
});

test('cada lacuna aponta para a palavra no verso', () => {
  const verses = ["I’m gonna love you, baby", 'Never gonna give you up', 'Amazing grace how sweet'];
  buildBlanks(verses, 'extreme', 'k').flat().forEach(b => assert.equal(verses[b.para].slice(b.start, b.end), b.word));
});

test('isRight ignora maiúsculas, acentos e apóstrofos', () => {
  assert.equal(isRight('im', 'I’m'), true);
  assert.equal(isRight("I'M", "i'm"), true);
  assert.equal(isRight('Cafe', 'café'), true);
  assert.equal(isRight('lost', 'last'), false);
  assert.equal(normalizeWord(' Don’t! '), 'dont');
});

test('choicesFor: 4 opções distintas com a certa', () => {
  const all = ['lost', 'last', 'loved', 'left', 'found', 'grace', 'sweet', 'sound', 'wretch'];
  const c = choicesFor('lost', all, 'seed');
  assert.equal(c.length, 4);
  assert.equal(c.filter(x => x === 'lost').length, 1);
  assert.equal(new Set(c.map(normalizeWord)).size, 4);
  assert.deepEqual(choicesFor('love', ['love', 'love'], 's'), ['love']);
});

test('verseAt acha o verso do segundo atual', () => {
  assert.equal(verseAt([2, 5, 9], 1), -1);
  assert.equal(verseAt([2, 5, 9], 5), 1);
  assert.equal(verseAt([2, 5, 9], 30), 2);
});

test('shouldPause no fim do verso, com folga', () => {
  assert.equal(shouldPause([2, 5, 9], 0, 4.84), false);
  assert.equal(shouldPause([2, 5, 9], 0, 4.86), true);
  assert.equal(shouldPause([2, 5, 9], 2, 99), false);
});

test('waitHere pausa no fim do verso pendente, também logo depois de passar dele', () => {
  const st = [2, 5, 9];
  assert.equal(waitHere({starts: st, prev: 0, cur: 0, sec: 4.9, prevPending: true, released: -1}), true);
  assert.equal(waitHere({starts: st, prev: 0, cur: 1, sec: 5.4, prevPending: true, released: -1}), true);
  assert.equal(waitHere({starts: st, prev: 0, cur: 1, sec: 5.4, prevPending: false, released: -1}), false);
  assert.equal(waitHere({starts: st, prev: 0, cur: 2, sec: 9.2, prevPending: true, released: -1}), false);
});

test('waitHere não pausa de novo o verso que o usuário mandou seguir pelo player', () => {
  assert.equal(waitHere({starts: [2, 5, 9], prev: 0, cur: 1, sec: 5.2, prevPending: true, released: 0}), false);
  assert.equal(waitHere({starts: [2, 5, 9], prev: 0, cur: 0, sec: 4.9, prevPending: true, released: 0}), false);
});

test('typedComplete: confere sozinho quando as letras digitadas chegam ao tamanho da palavra', () => {
  assert.equal(typedComplete('loo', 'Look'), false);
  assert.equal(typedComplete('look', 'Look'), true);
  assert.equal(typedComplete("I'", 'I’m'), false);
  assert.equal(typedComplete('im', 'I’m'), true);
  assert.equal(typedComplete('xxxx', 'Look'), true);
});
