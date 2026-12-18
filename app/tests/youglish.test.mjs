import test from 'node:test';
import assert from 'node:assert/strict';
import {ACCENTS, accentOrDefault, queryOf, captionSegments, captionText, sayTarget, fetchMessage} from '../src/domain/youglish.mjs';

test('queryOf limpa aspas, pontuação, quebras e corta em 80 sem partir palavra', () => {
  assert.equal(queryOf('  “take it  for\ngranted.” '), 'take it for granted');
  assert.equal(queryOf('**savor**!'), 'savor');
  const long = 'word '.repeat(30);
  assert.ok(queryOf(long).length <= 80);
  assert.ok(!queryOf(long).endsWith(' '));
  assert.match(queryOf(long), /^(word )*word$/);
});

test('captionSegments marca a busca e decodifica entidades', () => {
  assert.deepEqual(captionSegments('you [[[take it for granted]]] &amp; move on'),
    [{text: 'you ', query: false}, {text: 'take it for granted', query: true}, {text: ' & move on', query: false}]);
  assert.equal(captionText('it&#39;s  [[[fine]]] '), "it's fine");
});

test('sayTarget usa a legenda e cai na expressão sem legenda', () => {
  assert.equal(sayTarget('caption', ' I love it ', 'love'), 'I love it');
  assert.equal(sayTarget('caption', '', 'love'), 'love');
  assert.equal(sayTarget('expression', 'I love it', 'love'), 'love');
});

test('accentOrDefault aceita só sotaques da lista', () => {
  assert.equal(accentOrDefault('uk'), 'uk');
  assert.equal(accentOrDefault('xx'), '');
  assert.equal(accentOrDefault(null), '');
  assert.equal(ACCENTS[0].id, '');
});

test('fetchMessage avisa quando não há vídeos', () => {
  assert.equal(fetchMessage(3), '');
  assert.equal(fetchMessage(0), 'Nenhum vídeo com essa expressão.');
});

test('captionSegments decodifica a legenda que o widget manda como endereço', () => {
  assert.deepEqual(captionSegments('we%20almost%20%5B%5B%5Btake%5D%5D%5D%20%5B%5B%5Bit%5D%5D%5D.'),
    [{text: 'we almost ', query: false}, {text: 'take', query: true}, {text: ' ', query: false}, {text: 'it', query: true}, {text: '.', query: false}]);
  assert.equal(captionText('100%25%20sure'), '100% sure');
  assert.equal(captionText('50% off'), '50% off');
});
