import {test} from 'node:test';
import assert from 'node:assert/strict';
import {
  stageOf, originOf, deckOf, deckTree, deckIdsUnder, matches, filterCards, groupCounts,
  sortCards, dueLabel, manualCard, newCardId, chunks
} from '../src/domain/library.mjs';
import {NO_DECK} from '../src/domain/decks.mjs';

const NOW = new Date(2026, 11, 19, 12, 0, 0).getTime();
const H = 3600000, D = 86400000;
const iso = ms => new Date(ms).toISOString();
const srs = (state, due) => ({state, due: typeof due === 'number' ? iso(due) : due});

test('stageOf', () => {
  assert.equal(stageOf({}, NOW), 'new');
  assert.equal(stageOf({srs: srs(0, NOW + D)}, NOW), 'new');
  assert.equal(stageOf({srs: srs(2, NOW - D)}, NOW), 'due');
  assert.equal(stageOf({srs: srs(1, NOW + H)}, NOW), 'learning');
  assert.equal(stageOf({srs: srs(2, NOW + 3 * D)}, NOW), 'scheduled');
});

test('stageOf tolerates bad srs', () => {
  assert.equal(stageOf({srs: srs(2, 'x')}, NOW), 'scheduled');
});

test('originOf', () => {
  assert.equal(originOf({source: 'Texto: Sermão'}), 'text');
  assert.equal(originOf({source: 'Vídeo: X'}), 'video');
  assert.equal(originOf({source: 'Texto: X', video: {id: 'a', t: 1}}), 'video');
  assert.equal(originOf({source: 'Manual'}), 'manual');
  assert.equal(originOf({source: 'Obsidian nota'}), 'obsidian');
});

test('deck group uses effective deck', () => {
  const decks = [{id: 'a', title: 'A'}, {id: 'b', title: 'B', deleted: true}];
  const cards = [{id: '1', deckId: 'b'}, {id: '2'}, {id: '3', deckId: 'a'}];
  assert.equal(deckOf(cards[0], decks), NO_DECK);
  const got = filterCards(cards, decks, {kind: 'deck', id: NO_DECK}, '', NOW).map(c => c.id);
  assert.deepEqual(got.sort(), ['1', '2']);
  assert.equal(groupCounts(cards, decks, NOW).decks[NO_DECK], 2);
});

test('deck group includes descendants', () => {
  const decks = [{id: 'z', title: 'Zeta'}, {id: 'a', title: 'Alfa'}, {id: 'a1', title: 'Filho', parentId: 'a'}];
  const cards = [{id: '1', deckId: 'a1'}];
  assert.deepEqual(filterCards(cards, decks, {kind: 'deck', id: 'a'}, '', NOW).map(c => c.id), ['1']);
  assert.equal(groupCounts(cards, decks, NOW).decks.a, 1);
  assert.deepEqual([...deckIdsUnder(decks, 'a')].sort(), ['a', 'a1']);
  const tree = deckTree(decks);
  const i = tree.findIndex(d => d.id === 'a');
  assert.deepEqual(tree[i + 1], {id: 'a1', title: 'Filho', depth: 1});
  assert.equal(tree.at(-1).id, NO_DECK);
});

test('search ignores accents, case and markers', () => {
  assert.equal(matches({front: 'Você **foi**'}, 'voce'), true);
  assert.equal(matches({front: '**Look to** Jesus'}, 'look to'), true);
  assert.equal(matches({front: 'abc', back: 'def'}, 'zzz'), false);
  assert.equal(matches({front: 'abc', ipa: '/pliːd/'}, 'pliːd'), true);
  assert.equal(matches({front: 'abc'}, '  '), true);
});

test('trash only in trash group', () => {
  const cards = [{id: '1'}, {id: '2', deleted: true}];
  assert.deepEqual(filterCards(cards, [], {kind: 'all'}, '', NOW).map(c => c.id), ['1']);
  assert.deepEqual(filterCards(cards, [], {kind: 'trash'}, '', NOW).map(c => c.id), ['2']);
  const n = groupCounts(cards, [], NOW);
  assert.equal(n.all, 1);
  assert.equal(n.trash, 1);
});

test('noAudio', () => {
  const cards = [{id: '1', audio: false}, {id: '2', audio: true}];
  assert.deepEqual(filterCards(cards, [], {kind: 'noAudio'}, '', NOW).map(c => c.id), ['1']);
  assert.equal(groupCounts(cards, [], NOW).noAudio, 1);
});

test('stage and origin groups and counts', () => {
  const cards = [{id: '1', source: 'Manual'}, {id: '2', source: 'Texto: X', srs: srs(2, NOW - D)}];
  assert.deepEqual(filterCards(cards, [], {kind: 'stage', id: 'due'}, '', NOW).map(c => c.id), ['2']);
  assert.deepEqual(filterCards(cards, [], {kind: 'origin', id: 'manual'}, '', NOW).map(c => c.id), ['1']);
  const n = groupCounts(cards, [], NOW);
  assert.equal(n.stage.new, 1);
  assert.equal(n.origin.text, 1);
});

test('sortCards', () => {
  const list = [{id: 'b', front: '**b** x'}, {id: 'a', front: 'a y'}];
  assert.deepEqual(sortCards(list, 'front', 1, []).map(c => c.id), ['a', 'b']);
  assert.deepEqual(sortCards(list, 'front', -1, []).map(c => c.id), ['b', 'a']);
  const due = [{id: 'n'}, {id: 's', srs: srs(2, NOW + D)}];
  assert.deepEqual(sortCards(due, 'due', 1, []).map(c => c.id), ['s', 'n']);
});

test('dueLabel', () => {
  assert.equal(dueLabel({}, NOW), 'novo');
  assert.equal(dueLabel({srs: srs(2, NOW - 2 * H)}, NOW), 'hoje');
  assert.equal(dueLabel({srs: srs(2, new Date(2026, 11, 20, 10).getTime())}, NOW), 'amanhã');
  assert.equal(dueLabel({srs: srs(2, NOW + 6 * D)}, NOW), 'em 6 d');
});

test('manualCard with expression', () => {
  const c = manualCard({front: 'I plead with you.', expression: 'plead', back: 'Eu suplico a você.', ipa: 'aɪ pliːd', pronunciation: '', notes: '', deckId: 'a'}, NOW, 'm-1');
  assert.equal(c.id, 'm-1');
  assert.equal(c.front, 'I **plead** with you.');
  assert.equal(c.expression, 'plead');
  assert.equal(c.ipa, '/aɪ pliːd/');
  assert.equal(c.source, 'Manual');
  assert.equal(c.audio, false);
  assert.equal(c.audioPending, true);
  assert.equal(c.deleted, false);
  assert.equal(c.deckId, 'a');
  assert.equal('srs' in c, false);
  assert.equal(c.createdAt, NOW);
});

test('manualCard without expression', () => {
  const base = {front: 'Hello there.', back: 'Olá.', ipa: '', pronunciation: '', notes: '', deckId: 'a'};
  const a = manualCard({...base, expression: ''}, NOW, 'm-2');
  assert.equal(a.expression, null);
  assert.equal(a.front, 'Hello there.');
  assert.equal(a.ipa, '');
  assert.equal(manualCard({...base, expression: 'xyz'}, NOW, 'm-3').front, 'Hello there.');
  assert.equal(manualCard({...base, front: 'A **b** c', expression: 'c'}, NOW, 'm-4').front, 'A **b** c');
});

test('newCardId', () => {
  assert.match(newCardId(() => 0.5), /^m-[0-9a-z]+-[0-9a-z]{6}$/);
});

test('chunks splits by 200', () => {
  const sizes = chunks(Array.from({length: 450}, (_, i) => i)).map(c => c.length);
  assert.deepEqual(sizes, [200, 200, 50]);
});

test('origem Livros', () => {
  assert.equal(originOf({source: 'Livro: Emma — Chapter 2'}), 'book');
  assert.equal(groupCounts([{id: 'a', front: 'x', back: 'y', source: 'Livro: Emma'}], [], 0).origin.book, 1);
});
