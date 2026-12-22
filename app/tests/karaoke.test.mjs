import test from 'node:test';
import assert from 'node:assert/strict';
import {KARAOKE_LAG, verseWindows, heardIn, scoreVerse, karaokeAverage} from '../src/domain/karaoke.mjs';

test('verseWindows vai do começo do verso ao começo do seguinte + atraso', () => {
  assert.deepEqual(verseWindows([10, 15, 22]), [
    {from: 10, to: 15 + KARAOKE_LAG}, {from: 15, to: 22 + KARAOKE_LAG}, {from: 22, to: 22 + 6 + KARAOKE_LAG}]);
});

test('heardIn junta os trechos que cruzam a janela, na ordem', () => {
  const segs = [{from: 9, to: 11, text: 'look at'}, {from: 11.5, to: 13, text: 'the stars'}, {from: 20, to: 21, text: 'far'}];
  assert.equal(heardIn(segs, {from: 10, to: 16.5}), 'look at the stars');
  assert.equal(heardIn(segs, {from: 14, to: 19}), '');
});

test('heardIn: trecho que atravessa dois versos conta para os dois', () => {
  const segs = [{from: 14, to: 17, text: 'end of one start of two'}];
  assert.equal(heardIn(segs, {from: 10, to: 15}), 'end of one start of two');
  assert.equal(heardIn(segs, {from: 15, to: 20}), 'end of one start of two');
});

test('scoreVerse dá a nota e as palavras que faltaram com posição', () => {
  const r = scoreVerse('Look at the stars,', 'look at the');
  assert.equal(r.score, 75);
  assert.deepEqual(r.missed, [{start: 12, end: 17, word: 'stars'}]);
});

test('scoreVerse: palavras sobrando não tiram nota', () => {
  assert.equal(scoreVerse('Look at the stars', 'oh look at the stars yeah').score, 100);
});

test('scoreVerse: nada ouvido = 0 e todas faltando', () => {
  const r = scoreVerse('I came along', '');
  assert.equal(r.score, 0);
  assert.deepEqual(r.missed.map(m => m.word), ['I', 'came', 'along']);
});

test('scoreVerse: verso sem palavras não conta', () => {
  assert.equal(scoreVerse('♪ ♪', 'hello'), null);
});

test('karaokeAverage ignora nulos', () => {
  assert.equal(karaokeAverage([100, null, 50, 75]), 75);
  assert.equal(karaokeAverage([null]), 0);
  assert.equal(karaokeAverage([]), 0);
});
