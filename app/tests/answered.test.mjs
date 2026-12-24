import {test} from 'node:test';
import assert from 'node:assert/strict';
import {hideAnswered} from '../src/domain/answered.mjs';

const cards = [{id: 'a', updatedAt: 1}, {id: 'b', updatedAt: 1}];

test('hideAnswered tira o card respondido enquanto o banco não devolve a versão nova', () => {
  assert.deepEqual(hideAnswered(cards, {a: 1}).map(c => c.id), ['b']);
});
test('hideAnswered devolve o card quando ele chega atualizado', () => {
  assert.deepEqual(hideAnswered([{id: 'a', updatedAt: 2}, cards[1]], {a: 1}).map(c => c.id), ['a', 'b']);
});
test('hideAnswered sem respostas pendentes devolve a mesma lista', () => {
  assert.equal(hideAnswered(cards, {}), cards);
  assert.equal(hideAnswered([{id: 'a', updatedAt: 2}], {a: 1}).length, 1);
});
