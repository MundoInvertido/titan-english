import {test} from 'node:test';
import assert from 'node:assert/strict';
import {checkAnswer, statusAfter, lastOpened} from '../src/domain/lessons.mjs';

test('checkAnswer aceita maiúscula, pontuação final, espaço e apóstrofo curvo', () => {
  assert.ok(checkAnswer("I'm", 'i’m.'));
  assert.ok(checkAnswer('went', '  Went '));
  assert.ok(checkAnswer('look into', 'look   into!'));
  assert.ok(!checkAnswer('went', 'gone'));
  assert.ok(!checkAnswer('went', ''));
});

test('statusAfter', () => {
  assert.equal(statusAfter(4, 5), 'practiced');
  assert.equal(statusAfter(3, 5), 'seen');
  assert.equal(statusAfter(0, 5, 'practiced'), 'practiced');
  assert.equal(statusAfter(0, 0), 'seen');
});

test('lastOpened ignora apagadas e lições que saíram', () => {
  assert.equal(lastOpened([{id: 'a1-greetings', openedAt: 9}, {id: 'expr-x', openedAt: 8, deleted: true, entry: {}}, {id: 'expr-go-on', openedAt: 5, entry: {}}, {id: 'mine-1', openedAt: 3, generated: {}}]), 'expr-go-on');
  assert.equal(lastOpened([]), null);
});

test('checkAnswer aceita qualquer forma de "a/b"', () => {
  assert.ok(checkAnswer('burned/burnt', 'burnt'));
  assert.ok(checkAnswer('burned/burnt', 'Burned'));
  assert.ok(checkAnswer('was/were', 'were'));
  assert.ok(checkAnswer('burned/burnt', 'burned/burnt'));
  assert.ok(!checkAnswer('burned/burnt', 'burn'));
  assert.ok(!checkAnswer('was/were', ''));
});

test('bestSkills: nunca piora, soma nova, mantém ausente', async () => {
  const {bestSkills} = await import('../src/domain/lessons.mjs');
  const prev = {listening: {right: 3, total: 3}, speaking: {right: 1, total: 2}};
  assert.deepEqual(bestSkills(prev, {listening: {right: 1, total: 3}, speaking: {right: 2, total: 2}, writing: {right: 0, total: 1}}),
    {listening: {right: 3, total: 3}, speaking: {right: 2, total: 2}, writing: {right: 0, total: 1}});
  assert.deepEqual(bestSkills(undefined, {questions: {right: 2, total: 4}}), {questions: {right: 2, total: 4}});
  assert.deepEqual(bestSkills({questions: {right: 2, total: 2}}, {questions: {right: 4, total: 4}}), {questions: {right: 4, total: 4}});
  assert.deepEqual(bestSkills(prev, undefined), prev);
});
