import test from 'node:test';
import assert from 'node:assert/strict';
import {parseReadest, planImport, readestHighlight, highlightIdOf, readestTextId, isReadestTextId, readestDeckId, readestGroups} from '../src/domain/readest.mjs';

const HASH = 'abc123';
const PASSAGE = 'The old boat left the harbor. Nobody on the pier had given in to the storm.';
const ann = (id, text, cfi, extra = {}) => ({id, type: 'annotation', cfi: `epubcfi(${cfi})`, note: '', text, style: 'highlight', color: 'violet', ...extra});
const json = (annotations, extra = {}) => JSON.stringify({$format: 'readest-annotations', version: 1, book: {title: 'My Book', hash: HASH}, annotations, ...extra});
const mdItem = (id, text, cfi, note) => [`> ${text}`, '', ...(note ? [`**Nota**: ${note}`, ''] : []),
  `*[Página: 3](https://web.readest.com/o/book/${HASH}/annotation/${id}?cfi=${encodeURIComponent(`epubcfi(${cfi})`)})*`, '', ''].join('\n');
const md = body => `# My Book\n**Autor**: Someone\n\n**Exportado do Readest**: 2026-12-23\n\n---\n\n## Destaques e Anotações\n\n### Chapter 1\n${body}`;

const LONG = ann('long', `${PASSAGE}4`, '/6/2!/4/8,/1:0,/2[note^]_1]/1:1', {color: 'yellow'});
const INSIDE = ann('in', ' given in', '/6/2!/4/8,/1:48,/1:57', {note: 'Cedido'});

test('json e md: mesmo livro, mesmos destaques', () => {
  const a = parseReadest(json([LONG, INSIDE]));
  const b = parseReadest(md(mdItem('long', `${PASSAGE}4`, '/6/2!/4/8,/1:0,/2[note^]_1]/1:1') + mdItem('in', ' given in', '/6/2!/4/8,/1:48,/1:57', 'Cedido')));
  assert.deepEqual(a.book, {hash: HASH, title: 'My Book'});
  assert.deepEqual(b.book, a.book);
  const pick = r => r.items.map(({id, text, note, context, passage}) => ({id, text, note, context, passage}));
  assert.deepEqual(pick(a), pick(b));
  assert.deepEqual(pick(a), [
    {id: 'long', text: PASSAGE, note: '', context: '', passage: true},
    {id: 'in', text: 'given in', note: 'Cedido', context: 'Nobody on the pier had given in to the storm.', passage: false}
  ]);
});

test('a frase só vem da citação que contém a posição', () => {
  const r = parseReadest(json([LONG, ann('x', 'given in', '/6/2!/4/12,/1:3,/1:11')]));
  assert.equal(r.items[1].context, '');
});

test('marcadores e trechos vazios ficam de fora', () => {
  const r = parseReadest(json([{id: 'b', type: 'bookmark', cfi: 'epubcfi(/6/2)', text: 'As I look'}, ann('e', ' \n ', '/6/2'), ann('a', 'carry on', '/6/2!/4/2,/1:0,/1:8')]));
  assert.deepEqual(r.items.map(i => i.id), ['a']);
  assert.deepEqual(parseReadest(md(mdItem('c', '\n>    ', '/6/2') + mdItem('a', 'carry on', '/6/2!/4/2,/1:0,/1:8'))).items.map(i => i.id), ['a']);
});

test('nota igual ao trecho é ignorada; a útil fica', () => {
  const r = parseReadest(json([ann('a', ' carry on', '/6/2!/4/2,/1:0,/1:9', {note: ' carry on.1'}), ann('b', 'give up', '/6/2!/4/4,/1:0,/1:7', {note: 'Desistir\n\n'})]));
  assert.deepEqual(r.items.map(i => i.note), ['', 'Desistir']);
});

test('iguais no mesmo ponto viram um; longe um do outro, ficam os dois', () => {
  const r = parseReadest(json([
    ann('a', ' carry on', '/6/2!/4/2,/1:9,/1:18'),
    ann('b', 'carry on.', '/6/2!/4/2,/1:10,/1:19', {note: 'Continuar'}),
    ann('c', 'carry on', '/6/2!/4/6,/1:0,/1:8')
  ]));
  assert.deepEqual(r.items.map(i => [i.id, i.ids, i.note]), [['b', ['b', 'a'], 'Continuar'], ['c', ['c'], '']]);
});

test('o que vem marcado: violeta sim, outras cores não; sem cor, até 6 palavras', () => {
  const r = parseReadest(json([ann('a', 'one', '/6/2!/4/2,/1:0,/1:3'), ann('b', 'two', '/6/2!/4/4,/1:0,/1:3', {color: 'yellow'})]));
  assert.deepEqual(r.items.map(i => i.on), [true, false]);
  const m = parseReadest(md(mdItem('a', 'one two three four five six', '/6/2') + mdItem('b', 'one two three four five six seven', '/6/4') + mdItem('c', 'cut here...', '/6/6')));
  assert.deepEqual(m.items.map(i => i.on), [true, false, false]);
});

test('md com CRLF, BOM e nota de várias linhas', () => {
  const r = parseReadest('\ufeff' + md(mdItem('a', 'give up', '/6/2', 'Desistir\n\n> de algo')).replace(/\n/g, '\r\n'));
  assert.equal(r.items[0].note, 'Desistir\n\n> de algo');
  assert.equal(r.book.title, 'My Book');
});

test('número comum no fim do trecho não sai', () => {
  const r = parseReadest(json([ann('a', 'in 1984', '/6/2'), ann('b', 'He left.12', '/6/4'), ann('c', 'version 2.10', '/6/6')]));
  assert.deepEqual(r.items.map(i => i.text), ['in 1984', 'He left.', 'version 2.10']);
});

test('arquivos que não servem são recusados', () => {
  for (const raw of ['', '{', '{}', '[]', 'null', '# Só um texto', json([], {version: 2}), json([ann('a', 'x', '/6/2')], {book: {title: 'x', hash: 'a/b'}}), json([])]) assert.throws(() => parseReadest(raw), Error, raw);
  assert.throws(() => parseReadest(json([], {version: 2})), /versão/);
});

test('posição ilegível não derruba a importação', () => {
  const r = parseReadest(json([ann('a', 'one', 'zzz'), {id: 'b', type: 'annotation', text: 'one'}, null, {id: 'x/y', type: 'annotation', text: 'z'}]));
  assert.deepEqual(r.items.map(i => i.id), ['a', 'b']);
});

test('planImport: só os novos, inclusive quando o repetido já entrou', () => {
  const {items} = parseReadest(json([
    ann('a', 'carry on', '/6/2!/4/2,/1:9,/1:17'), ann('b', 'carry on.', '/6/2!/4/2,/1:9,/1:18', {note: 'Continuar'}), ann('c', 'give up', '/6/4')]));
  const r = planImport(items, HASH, new Set([highlightIdOf(HASH, 'a')]));
  assert.deepEqual(r.fresh.map(i => i.id), ['c']);
  assert.equal(r.known, 1);
  assert.equal(planImport(items, HASH, new Set([highlightIdOf(HASH, 'b'), highlightIdOf(HASH, 'c')])).fresh.length, 0);
});

test('grifo gravado e grupo no Preparar', () => {
  const {book, items} = parseReadest(json([LONG, INSIDE]));
  const h = readestHighlight(book, items[1], 7);
  assert.deepEqual(h, {textId: 'readest:abc123', bookTitle: 'My Book', part: 0, para: 0, start: 0, end: 0, text: 'given in',
    context: 'Nobody on the pier had given in to the storm.', quick: 'Cedido', passage: false, status: 'new', translation: '', examples: [],
    createdAt: 7, updatedAt: 7, deleted: false});
  assert.equal(highlightIdOf(HASH, 'in'), 'readest-abc123-in');
  assert.ok(isReadestTextId(readestTextId(HASH)) && !isReadestTextId('lesson:a') && !isReadestTextId(undefined));
  assert.equal(readestDeckId('readest:abc123'), 'readest-abc123');
  const g = readestGroups([{...h, id: '2', createdAt: 9}, {...h, id: '1'}, {...h, id: '3', dismissed: true}, {...h, id: '4', textId: 't'}]);
  assert.equal(g.length, 1);
  assert.equal(g[0].text.title, 'My Book');
  assert.deepEqual(g[0].items.map(x => x.id), ['1', '2']);
});
