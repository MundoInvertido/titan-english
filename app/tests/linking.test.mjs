import {test} from 'node:test';
import assert from 'node:assert/strict';
import {findLinks, chunks, linkAfter} from '../src/domain/linking.mjs';
import {normalizeWords} from '../src/domain/speech.mjs';

const kinds = s => findLinks(s).links.map(l => `${findLinks(s).words.slice(l.start, l.end + 1).join(' ')}:${l.kind}`);

test('consoante igual ou do mesmo par', () => {
  assert.deepEqual(kinds('but to'), ['but to:same']);
  assert.deepEqual(kinds('bad time'), ['bad time:same']);
  assert.deepEqual(kinds('some more'), ['some more:same']);
  assert.deepEqual(kinds('black cat'), ['black cat:same']);
  assert.match(findLinks('but to').links[0].note, /\*t\* de \*but\*/);
});

test('t entre vogais vira r leve', () => {
  assert.deepEqual(kinds('get it'), ['get it:flap']);
  assert.deepEqual(kinds('a lot about'), ['lot about:flap']);
  assert.deepEqual(kinds('right on'), ['right on:flap']);
  assert.deepEqual(kinds('late again'), ['late again:flap']);
});

test('consoante liga na vogal seguinte', () => {
  assert.deepEqual(kinds('pick it up'), ['pick it:link', 'it up:flap']);
  assert.deepEqual(kinds('turn off'), ['turn off:link']);
  assert.deepEqual(kinds('make it'), ['make it:link']);
  assert.deepEqual(kinds('an hour'), ['an hour:link']);
});

test('não liga com vogal falsa nem depois de vogal', () => {
  assert.deepEqual(kinds('this use'), []);
  assert.deepEqual(kinds('his one'), []);
  assert.deepEqual(kinds('go out'), []);
  assert.deepEqual(kinds('the end'), []);
});

test('t ou d mais you', () => {
  assert.deepEqual(kinds("don't you"), ["don't you:yod"]);
  assert.deepEqual(kinds('did you'), ['did you:yod']);
  assert.match(findLinks('did you').links[0].note, /dj/);
  assert.match(findLinks('what your').links[0].note, /tch/);
});

test('h que cai', () => {
  assert.deepEqual(kinds('tell him'), ['tell him:h']);
  assert.deepEqual(kinds('ask her'), ['ask her:h']);
});

test('reduções têm prioridade e cobrem o trecho', () => {
  assert.deepEqual(kinds('I want to go'), ['want to:reduction']);
  assert.deepEqual(kinds('a lot of time'), ['a lot of:reduction']);
  assert.match(findLinks('going to').links[0].note, /gonna/);
});

test('pontuação quebra a ligação', () => {
  assert.deepEqual(kinds('but, to'), []);
  assert.deepEqual(kinds('get — it'), []);
  assert.deepEqual(kinds('Stop. Ask him'), ['Ask him:h']);
});

test('negrito e maiúsculas não atrapalham; índices batem com as palavras', () => {
  const r = findLinks('Take your time and **savor** it.');
  assert.deepEqual(r.words, ['Take', 'your', 'time', 'and', 'savor', 'it.']);
  assert.deepEqual(r.links.map(l => [l.start, l.end, l.kind]), [[2, 3, 'link'], [4, 5, 'link']]);
});

test('chunks junta ligações seguidas, até quatro palavras', () => {
  assert.deepEqual(chunks('pick it up now'), [{start: 0, end: 2, text: 'pick it up'}]);
  assert.deepEqual(chunks('I want to get it'), [{start: 1, end: 2, text: 'want to'}, {start: 3, end: 4, text: 'get it'}]);
  assert.deepEqual(chunks('not at all at all'), [{start: 0, end: 3, text: 'not at all at'}, {start: 3, end: 4, text: 'at all'}]);
  assert.deepEqual(chunks('Hello world'), []);
});

test('linkAfter marca a palavra que se liga à seguinte', () => {
  assert.deepEqual(linkAfter('but to go'), [true, false, false]);
});

test('reduções faladas contam como a forma escrita', () => {
  assert.deepEqual(normalizeWords('I wanna go, gonna try, gotta run'), ['i', 'want', 'to', 'go', 'going', 'to', 'try', 'got', 'to', 'run']);
  assert.deepEqual(normalizeWords('kinda lemme gimme outta'), ['kind', 'of', 'let', 'me', 'give', 'me', 'out', 'of']);
});
