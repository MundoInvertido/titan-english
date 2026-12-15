import test from 'node:test';
import assert from 'node:assert/strict';
import {NO_DECK, noteDeckId, planDeckMigration, deckRows, deckQueue, cardsOfDeck} from '../src/domain/decks.mjs';
import {scheduleFromObsidian} from '../src/domain/obsidian.mjs';

const NOW = Date.parse('2026-12-15T15:00:00Z');
const srs = scheduleFromObsidian({due: '2026-12-10', intervalDays: 20, ease: 250});
const card = (id, source, extra = {}) => ({id, expression: id, front: 'f', back: 'b', source, deleted: false, ...extra});

test('id de baralho de nota é estável e ignora caixa e espaços extras', async () => {
  assert.equal(await noteDeckId('Put on an act'), await noteDeckId('  put   on an ACT '));
  assert.match(await noteDeckId('x'), /^note-[0-9a-f]{20}$/);
});

test('migração cria um baralho por nota e liga os cards sem tocar no srs', async () => {
  const cards = [card('a', 'Nota A', {srs}), card('b', 'Nota A'), card('c', 'Nota B'), card('d', '   ')];
  const {decksToCreate, cardPatches} = await planDeckMigration(cards, [], NOW);
  assert.deepEqual(decksToCreate.map(d => d.title).sort(), ['Nota A', 'Nota B']);
  assert.equal(cardPatches.length, 4);
  assert.equal(cardPatches.find(p => p.id === 'd').deckId, NO_DECK);
  assert.equal(cardPatches.find(p => p.id === 'a').deckId, decksToCreate.find(d => d.title === 'Nota A').id);
  assert.ok(cardPatches.every(p => Object.keys(p).sort().join() === 'deckId,id'));
});

test('migrar de novo não recria baralhos nem refaz cards já ligados', async () => {
  const cards = [card('a', 'Nota A'), card('b', 'Nota B')];
  const first = await planDeckMigration(cards, [], NOW);
  const linked = cards.map(c => ({...c, deckId: first.cardPatches.find(p => p.id === c.id).deckId}));
  const second = await planDeckMigration(linked, first.decksToCreate, NOW);
  assert.deepEqual(second, {decksToCreate: [], cardPatches: []});
});

test('card ligado a baralho apagado ou inexistente conta como sem baralho', () => {
  const decks = [{id: 'note-1', title: 'A', deleted: true}];
  const cards = [card('a', 'A', {deckId: 'note-1'}), card('b', 'B', {deckId: 'note-9'}), card('c', 'C', {deckId: NO_DECK})];
  assert.equal(cardsOfDeck(cards, NO_DECK, decks).length, 3);
});

test('tabela conta novos, a revisar, disponíveis e total por baralho', () => {
  const decks = [{id: 'note-1', title: 'Alfa', deleted: false}, {id: 'note-2', title: 'Beta', deleted: false}];
  const cards = [card('a', 'x', {deckId: 'note-1', srs}), card('b', 'x', {deckId: 'note-1'}), card('c', 'x', {deckId: 'note-2', deleted: true})];
  const rows = deckRows(decks, cards, [], {}, NOW);
  const alfa = rows.find(r => r.deck.id === 'note-1');
  assert.deepEqual([alfa.newCount, alfa.reviewCount, alfa.available, alfa.total], [1, 1, 2, 2]);
  assert.equal(rows.find(r => r.deck.id === 'note-2').total, 0);
  assert.equal(rows.some(r => r.deck.id === NO_DECK), false);
});

test('estudar um baralho respeita o limite global de novos já usado em outro baralho', () => {
  const decks = [{id: 'note-1', title: 'A', deleted: false}, {id: 'note-2', title: 'B', deleted: false}];
  const cards = [card('a', 'x', {deckId: 'note-1'}), card('b', 'x', {deckId: 'note-2'}), card('c', 'x', {deckId: 'note-2'})];
  const reviews = [{id: 'r', cardId: 'a', day: '2026-12-15', answer: 'easy', wasNew: true, wasReview: false}];
  assert.equal(deckQueue(cards, 'note-2', decks, reviews, {newLimit: 2}, NOW).length, 1);
  assert.equal(deckQueue(cards, null, decks, reviews, {newLimit: 2}, NOW).length, 1);
});

test('baralho apagado não faz os cards sumirem de "Estudar tudo"', () => {
  const decks = [{id: 'note-1', title: 'A', deleted: true}];
  const cards = [card('a', 'x', {deckId: 'note-1'}), card('b', 'x', {deckId: 'note-1'})];
  assert.equal(deckQueue(cards, null, decks, [], {}, NOW).length, 2);
});
