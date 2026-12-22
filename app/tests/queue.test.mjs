import test from 'node:test';
import assert from 'node:assert/strict';
import {buildQueue} from '../src/domain/queue.mjs';
import {studyDay} from '../src/domain/scheduler.mjs';

const NOW = Date.parse('2026-12-15T15:00:00Z');
const today = studyDay(NOW);
const srs = (state, dueOffsetMs) => ({algorithm: 'fsrs', state, due: new Date(NOW + dueOffsetMs).toISOString()});
const fresh = (id, expression) => ({id, expression});

test('limita novos por dia contando os já respondidos', () => {
  const cards = Array.from({length: 5}, (_, i) => fresh('n' + i, 'e' + i));
  const done = [{day: today, cardId: 'x1', wasNew: true}, {day: today, cardId: 'x2', wasNew: true}];
  assert.equal(buildQueue(cards, done, {newLimit: 3}, NOW).length, 1);
});

test('só um novo por expressão no dia, também contando os já respondidos', () => {
  const cards = [fresh('a', 'will be far less taxing'), fresh('b', 'Will be far less taxing'), fresh('c', 'savor')];
  assert.deepEqual(buildQueue(cards, [], {}, NOW).map(c => c.id), ['a', 'c']);
  const done = [{day: today, cardId: 'a', wasNew: true}];
  assert.deepEqual(buildQueue(cards, done, {}, NOW).map(c => c.id), ['c']);
});

test('dois novos sem expressão entram os dois', () => {
  assert.equal(buildQueue([fresh('a', null), fresh('b', null)], [], {}, NOW).length, 2);
});

test('aprendendo vem antes de revisão e revisão antes de novos', () => {
  const cards = [fresh('n', 'x'), {id: 'r', srs: srs(2, -1000)}, {id: 'l', srs: srs(1, -500)}];
  assert.deepEqual(buildQueue(cards, [], {}, NOW).map(c => c.id), ['l', 'r', 'n']);
});

test('card excluído nunca entra e card com due futuro não entra', () => {
  const cards = [{id: 'd', deleted: true}, {id: 'f', srs: srs(2, 86400000)}];
  assert.equal(buildQueue(cards, [], {}, NOW).length, 0);
});

test('limite de revisões conta as já feitas hoje', () => {
  const cards = [{id: 'r1', srs: srs(2, -1)}, {id: 'r2', srs: srs(2, -1)}];
  const done = [{day: today, cardId: 'z', wasReview: true}];
  assert.equal(buildQueue(cards, done, {reviewLimit: 2}, NOW).length, 1);
});

test('respostas do estudo personalizado não gastam os limites do dia', () => {
  const cards = Array.from({length: 4}, (_, i) => fresh('n' + i, 'e' + i));
  const custom = [{day: today, cardId: 'x1', wasNew: true, custom: true}, {day: today, cardId: 'x2', wasNew: true, custom: true}];
  assert.equal(buildQueue(cards, custom, {newLimit: 3}, NOW).length, 3);
  const old = [{day: today, cardId: 'x1', wasNew: true}];
  assert.equal(buildQueue(cards, old, {newLimit: 3}, NOW).length, 2);
});
