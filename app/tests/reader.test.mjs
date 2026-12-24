import test from 'node:test';
import assert from 'node:assert/strict';
import {bookIndex, foldText, fractionOf, pageLayout, placeAt, readPrefs, searchBook, swipeOf, tapZone, tocAt, DEFAULT_PREFS} from '../src/domain/reader.mjs';

test('preferências: vazias, corrompidas ou com valor desconhecido caem no padrão', () => {
  assert.deepEqual(readPrefs(null), DEFAULT_PREFS);
  assert.deepEqual(readPrefs('{x'), DEFAULT_PREFS);
  assert.deepEqual(readPrefs('null'), DEFAULT_PREFS);
  assert.deepEqual(readPrefs('{"paper":"sepia","size":99,"line":"a"}'), {...DEFAULT_PREFS, paper: 'sepia'});
});

test('preferências: aproveita o tamanho de letra do leitor antigo', () => {
  assert.equal(readPrefs(null, '1.35').size, 1.35);
  assert.equal(readPrefs(null, 'abc').size, DEFAULT_PREFS.size);
  assert.equal(readPrefs('{"size":1.5}', '1.35').size, 1.5);
});

test('página: uma coluna no celular, duas em tela larga, uma na rolagem e com letra enorme', () => {
  const phone = pageLayout({width: 375, height: 700, fontPx: 18, margin: 'medium', paged: true});
  assert.equal(phone.columns, 1);
  assert.ok(phone.width <= 375 - 40 && phone.width > 300);
  const wide = {width: 1400, height: 800, fontPx: 18, margin: 'medium'};
  const two = pageLayout({...wide, paged: true});
  assert.equal(two.columns, 2);
  assert.ok(two.width < 1400);
  assert.equal(pageLayout({...wide, paged: false}).columns, 1);
  assert.equal(pageLayout({...wide, width: 1000, fontPx: 30, paged: true}).columns, 1);
  assert.ok(pageLayout({...wide, margin: 'wide', paged: true}).width < two.width);
});

test('posição e fração: ida e volta, começo, fim e livro vazio', () => {
  const index = bookIndex([['abcde', 'fghij'], ['', 'klmnopqrst']]);
  assert.equal(fractionOf(index, {part: 0, para: 0}), 0);
  assert.equal(fractionOf(index, {part: 0, para: 1, offset: 2}), 7 / 20);
  assert.deepEqual(placeAt(index, 7 / 20), {part: 0, para: 1, offset: 2});
  assert.deepEqual(placeAt(index, 0), {part: 0, para: 0, offset: 0});
  assert.deepEqual(placeAt(index, 1), {part: 1, para: 1, offset: 9});
  assert.equal(fractionOf(bookIndex([[]]), {part: 0, para: 0}), 0);
  assert.deepEqual(placeAt(bookIndex([[]]), 0.5), {part: 0, para: 0, offset: 0});
});

test('busca: maiúsculas, acentos e aspas curvas, com índices do texto original', () => {
  const parts = [['He said: “Don’t go to the Café.”'], ['no', 'don\'t; DON’T']];
  const folded = parts.map(p => p.map(foldText));
  const hits = searchBook(parts, folded, "don't");
  assert.deepEqual(hits.map(h => [h.part, h.para, h.start]), [[0, 0, 10], [1, 1, 0], [1, 1, 7]]);
  assert.equal(parts[0][0].slice(hits[0].start, hits[0].end), 'Don’t');
  assert.equal(hits[0].hit, 'Don’t');
  assert.equal(searchBook(parts, folded, 'cafe').length, 1);
  assert.equal(searchBook(parts, folded, ' d ').length, 0);
  assert.equal(searchBook(parts, folded, "don't", 2).length, 2);
});

test('dobrar o texto mantém o tamanho', () => {
  for (const s of ['İstanbul ﬁm', 'naïve 😀 “x”', 'ABC']) assert.equal(foldText(s).length, s.length);
});

test('toque e gesto', () => {
  assert.deepEqual([tapZone(10, 400), tapZone(200, 400), tapZone(390, 400)], ['prev', 'menu', 'next']);
  assert.deepEqual([swipeOf(-80, 10), swipeOf(80, 10), swipeOf(-20, 0), swipeOf(-80, 90)], ['next', 'prev', null, null]);
});

test('sumário: o último item que começa até aqui', () => {
  const toc = [{part: 0, para: 0}, {part: 1, para: 0}, {part: 1, para: 5}];
  assert.deepEqual([tocAt(toc, 0, 9), tocAt(toc, 1, 4), tocAt(toc, 1, 5), tocAt([], 0, 0)], [0, 1, 2, -1]);
});
