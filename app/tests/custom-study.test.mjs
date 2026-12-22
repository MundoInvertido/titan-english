import {test} from 'node:test';
import assert from 'node:assert/strict';
import {
  CUSTOM_KINDS, scopeCards, customCandidates, newSession, sessionNext, markAnswered, trainAnswer, parseSession
} from '../src/domain/custom-study.mjs';

const NOW = new Date(2026, 11, 22, 12, 0, 0).getTime();
const H = 3600000, D = 86400000;
const iso = ms => new Date(ms).toISOString();
const srs = (state, due) => ({state, due: typeof due === 'number' ? iso(due) : due});
const decks = [{id: 'a', title: 'A', deleted: false}, {id: 'b', title: 'B', deleted: false}];
const fresh = (id, deckId = 'a') => ({id, deckId, expression: 'e-' + id});
const base = extra => ({cards: [], decks, reviews: [], options: {}, now: NOW, deckId: 'a', ...extra});

test('scopeCards: todos sem lixeira, ou só o baralho', () => {
  const cards = [fresh('1'), fresh('2', 'b'), {...fresh('3'), deleted: true}];
  assert.deepEqual(scopeCards(cards, decks, null).map(c => c.id), ['1', '2']);
  assert.deepEqual(scopeCards(cards, decks, 'a').map(c => c.id), ['1']);
});

test('moreNew: só os novos fora da fila de hoje, com limite', () => {
  const cards = ['1', '2', '3', '4', '5'].map(id => fresh(id));
  const ctx = base({cards, options: {newLimit: 2}});
  assert.deepEqual(customCandidates('moreNew', {count: 10}, ctx), ['3', '4', '5']);
  assert.equal(customCandidates('moreNew', {count: 1}, ctx).length, 1);
  const many = Array.from({length: 300}, (_, i) => fresh('m' + i));
  const big = customCandidates('moreNew', {count: 999}, base({cards: many, options: {newLimit: 1}}));
  assert.equal(big.length, CUSTOM_KINDS.moreNew.max);
});

test('moreReview: vencidos que passaram do limite, o mais vencido primeiro', () => {
  const cards = [
    {...fresh('r1'), srs: srs(2, NOW - 1 * D)},
    {...fresh('r2'), srs: srs(2, NOW - 3 * D)},
    {...fresh('r3'), srs: srs(2, NOW - 2 * D)}
  ];
  assert.deepEqual(customCandidates('moreReview', {count: 50}, base({cards, options: {reviewLimit: 1}})), ['r3', 'r1']);
});

test('forgotten: Muito difícil nos últimos dias, sem repetir', () => {
  const cards = [fresh('f1'), fresh('f2'), fresh('f3')];
  const reviews = [
    {cardId: 'f1', answer: 'veryHard', reviewedAt: iso(NOW - 2 * H)},
    {cardId: 'f1', answer: 'veryHard', reviewedAt: iso(NOW - 5 * H)},
    {cardId: 'f2', answer: 'veryHard', reviewedAt: iso(NOW - 3 * D)},
    {cardId: 'f3', answer: 'hard', reviewedAt: iso(NOW - 1 * H)}
  ];
  assert.deepEqual(customCandidates('forgotten', {days: 1}, base({cards, reviews})), ['f1']);
  assert.deepEqual(customCandidates('forgotten', {days: 5}, base({cards, reviews})), ['f1', 'f2']);
});

test('ahead: vence nos próximos dias, sem novos', () => {
  const cards = [
    {...fresh('a1'), srs: srs(2, NOW + 12 * H)},
    {...fresh('a2'), srs: srs(2, NOW + 3 * D)},
    {...fresh('a3'), srs: srs(0, NOW + H)},
    {...fresh('a4'), srs: srs(1, NOW + 2 * H)}
  ];
  assert.deepEqual(customCandidates('ahead', {days: 1}, base({cards})), ['a4', 'a1']);
});

test('byState: novos, vencidos e todos', () => {
  const cards = [
    fresh('s1'),
    {...fresh('s2'), srs: srs(0, NOW + D)},
    {...fresh('s3'), srs: srs(2, NOW - D)},
    {...fresh('s4'), srs: srs(1, NOW - H)},
    {...fresh('s5'), srs: srs(2, NOW + D)}
  ];
  const ctx = base({cards, random: () => 0});
  assert.deepEqual(customCandidates('byState', {state: 'new', count: 50}, ctx).sort(), ['s1', 's2']);
  assert.deepEqual(customCandidates('byState', {state: 'due', count: 50}, ctx).sort(), ['s3', 's4']);
  const all = customCandidates('byState', {state: 'all', count: 50}, ctx);
  assert.deepEqual([...all].sort(), ['s1', 's2', 's3', 's4', 's5']);
  assert.deepEqual(customCandidates('byState', {state: 'all', count: 50}, ctx), all);
  assert.equal(customCandidates('byState', {state: 'all', count: 2}, ctx).length, 2);
});

const session = (cardIds, train = false) => newSession({title: 'T', scope: 'a', kind: 'moreNew', train, cardIds}, NOW, 'id1');

test('sessionNext: aprendendo espera e volta ao vencer', () => {
  let s = markAnswered(session(['c1', 'c2']), 'c1');
  const learning = {...fresh('c1'), srs: srs(1, NOW + 60000)};
  let r = sessionNext(s, [learning, fresh('c2')], NOW);
  assert.equal(r.card.id, 'c2');
  assert.equal(r.remaining, 2);
  s = markAnswered(s, 'c2');
  const done2 = {...fresh('c2'), srs: srs(2, NOW + 3 * D)};
  r = sessionNext(s, [learning, done2], NOW);
  assert.equal(r.card, null);
  assert.equal(r.remaining, 1);
  assert.equal(r.waitUntil, NOW + 60000);
  r = sessionNext(s, [learning, done2], NOW + 60000);
  assert.equal(r.card.id, 'c1');
  assert.equal(r.waitUntil, null);
});

test('sessionNext: apagados e ausentes não contam', () => {
  const s = session(['c1', 'c2', 'gone']);
  const r = sessionNext(s, [{...fresh('c1'), deleted: true}, fresh('c2')], NOW);
  assert.equal(r.card.id, 'c2');
  assert.equal(r.remaining, 1);
});

test('trainAnswer: Errei volta três cards depois; Acertei tira', () => {
  const cards = ['a', 'b', 'c', 'd', 'e'].map(id => fresh(id));
  let s = trainAnswer(session(['a', 'b', 'c', 'd', 'e'], true), 'a', false);
  assert.deepEqual(s.cardIds, ['b', 'c', 'd', 'a', 'e']);
  assert.equal(sessionNext(s, cards, NOW).card.id, 'b');
  let one = trainAnswer(session(['x'], true), 'x', false);
  assert.equal(sessionNext(one, [fresh('x')], NOW).card.id, 'x');
  one = trainAnswer(one, 'x', true);
  const r = sessionNext(one, [fresh('x')], NOW);
  assert.equal(r.card, null);
  assert.equal(r.remaining, 0);
});

test('trainAnswer: no treino, aprendendo não segura a sessão', () => {
  let s = trainAnswer(session(['c1'], true), 'c1', true);
  const r = sessionNext(s, [{...fresh('c1'), srs: srs(1, NOW + 60000)}], NOW);
  assert.equal(r.remaining, 0);
});

test('parseSession: rejeita lixo, aceita sessão válida', () => {
  for (const raw of [null, 'x', '{}', JSON.stringify({...session(['a']), cardIds: 'a'})]) assert.equal(parseSession(raw), null);
  const s = markAnswered(session(['a', 'b']), 'a');
  assert.deepEqual(parseSession(JSON.stringify(s)), s);
});
