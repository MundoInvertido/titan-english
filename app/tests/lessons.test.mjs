import {test} from 'node:test';
import assert from 'node:assert/strict';
import {checkAnswer, statusAfter, listView, lastOpened, lessonUrl, parseLessonResponse, isGeneratedId} from '../src/domain/lessons.mjs';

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

test('listView marca a situação de cada lição', () => {
  const v = listView({tracks: [{id: 'levels', title: 'Níveis', groups: [{title: 'A1', lessons: [{id: 'a', title: 'A'}, {id: 'b', title: 'B'}, {id: 'c', title: 'C'}]}]}]},
    {a: {status: 'seen'}, c: {status: 'practiced'}});
  assert.deepEqual(v[0].groups[0].lessons.map(l => l.status), ['seen', 'new', 'practiced']);
  assert.equal(v[0].id, 'levels');
});

test('lastOpened', () => {
  assert.equal(lastOpened({a: {openedAt: 1}, b: {openedAt: 5}, c: {}}), 'b');
  assert.equal(lastOpened({}), null);
});

test('endereço e resposta da lição', () => {
  assert.equal(lessonUrl('/titan-english/', 'pv-get-1'), '/titan-english/lessons/pv-get-1.json');
  assert.equal(lessonUrl('/', 'a1-greetings'), '/lessons/a1-greetings.json');
  assert.throws(() => parseLessonResponse(false, null), /Não foi possível abrir a lição\./);
  assert.throws(() => parseLessonResponse(true, {nada: 1}), /Não foi possível abrir a lição\./);
  assert.deepEqual(parseLessonResponse(true, {id: 'x', title: 'X'}), {id: 'x', title: 'X'});
  assert.throws(() => lessonUrl('/', '../x'), /lição/);
});

test('isGeneratedId', () => {
  assert.ok(isGeneratedId('mine-abc'));
  assert.ok(!isGeneratedId('a1-greetings'));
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
