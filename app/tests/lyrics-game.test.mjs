import test from 'node:test';
import assert from 'node:assert/strict';
import {LEVELS, wordsIn, buildBlanks, normalizeWord, isRight, choicesFor, verseAt, shouldPause, waitHere, typedComplete} from '../src/domain/lyrics-game.mjs';

const longVerse = i => `alpha${i} bravo${i} charlie${i} delta${i} echo${i}`;

test('LEVELS: parte de todas as palavras da letra, como no LyricsTraining (15/30/60/100%)', () => {
  assert.deepEqual(LEVELS.map(l => l.id), ['easy', 'medium', 'hard', 'extreme']);
  assert.deepEqual(LEVELS.map(l => l.wordRatio), [0.15, 0.3, 0.6, 1]);
});

test('wordsIn mantém contrações', () => {
  assert.deepEqual(wordsIn("I’m gonna rock'n'roll, ok?").map(w => w.word), ['I’m', 'gonna', "rock'n'roll", 'ok']);
});

test('buildBlanks é determinístico', () => {
  const verses = Array.from({length: 20}, (_, i) => longVerse(i));
  assert.deepEqual(buildBlanks(verses, 'medium', 'song-1'), buildBlanks(verses, 'medium', 'song-1'));
});

const mixed = Array.from({length: 20}, (_, i) => `I love the night${i} and you are so in to me`); // 11 palavras: 6 longas, 5 curtas

test('buildBlanks esconde a parte certa de todas as palavras em cada nível', () => {
  const total = 220;
  const count = level => buildBlanks(mixed, level, 'song').flat().length;
  assert.equal(count('easy'), Math.round(total * 0.15));
  assert.equal(count('medium'), Math.round(total * 0.3));
  assert.equal(count('hard'), Math.round(total * 0.6));
  assert.equal(count('extreme'), total);
});

test('buildBlanks prefere palavras de 3 letras ou mais e só usa as curtas quando faltam', () => {
  const blanks = buildBlanks(mixed, 'medium', 'song').flat();
  for (const b of blanks) assert.ok(normalizeWord(b.word).length >= 3, b.word);
  const hard = buildBlanks(mixed, 'hard', 'song').flat();
  assert.ok(hard.some(b => normalizeWord(b.word).length < 3));
});

test('buildBlanks extreme inclui palavras curtas, em ordem dentro do verso', () => {
  const [first] = buildBlanks(['I am so in'], 'extreme', 's');
  assert.deepEqual(first.map(b => b.word), ['I', 'am', 'so', 'in']);
});

test('buildBlanks espalha as lacunas pela música no nível fácil', () => {
  const verses = Array.from({length: 100}, (_, i) => longVerse(i));
  const withBlank = buildBlanks(verses, 'easy', 'x').filter(b => b.length).length;
  assert.ok(withBlank >= 40, String(withBlank));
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
