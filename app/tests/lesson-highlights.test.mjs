import {test} from 'node:test';
import assert from 'node:assert/strict';
import {entryHighlight, entryHighlightId, exampleIndex, lessonTextId, isLessonTextId, lessonGroups} from '../src/domain/lesson-highlights.mjs';
import {addsHighlight} from '../src/domain/texts.mjs';

test('lessonTextId', () => {
  assert.equal(lessonTextId('pv-get-1'), 'lesson:pv-get-1');
  assert.ok(isLessonTextId('lesson:x'));
  assert.ok(!isLessonTextId('abc'));
});

test('lessonGroups: um texto virtual por lição, só grifos pendentes', () => {
  const hs = [
    {id: '1', textId: 'lesson:a', lessonTitle: 'A', status: 'done', deleted: false, createdAt: 2},
    {id: '2', textId: 't1', status: 'done', deleted: false, createdAt: 1},
    {id: '3', textId: 'lesson:a', lessonTitle: 'A', status: 'done', deleted: false, createdAt: 1},
    {id: '4', textId: 'lesson:b', lessonTitle: 'B', status: 'done', deleted: false, prepared: ['c'], createdAt: 1},
    {id: '5', textId: 'lesson:c', lessonTitle: 'C', status: 'done', deleted: true, createdAt: 1}
  ];
  const g = lessonGroups(hs, 'deckL');
  assert.equal(g.length, 1);
  assert.equal(g[0].text.id, 'lesson:a');
  assert.equal(g[0].text.title, 'Lessons · A');
  assert.equal(g[0].text.deckId, 'deckL');
  assert.deepEqual(g[0].items.map(h => h.id), ['3', '1']);
});

test('grifar duas vezes o mesmo trecho de um exemplo é recusado', () => {
  assert.equal(addsHighlight([{textId: 'lesson:a', part: 0, para: 1, start: 0, end: 4}], {part: 0, para: 1, start: 0, end: 4}), false);
  assert.equal(addsHighlight([{textId: 'lesson:a', part: 0, para: 1, start: 0, end: 4}], {part: 0, para: 2, start: 0, end: 4}), true);
});

test('entryHighlight: a frase do usuário vem primeiro; sem ela, a 1ª da lição', () => {
  const senses = [{title: 'continuar', examples: [{en: 'We went on.', pt: 'Continuamos.', target: 'went on'}, {en: 'Go on!', pt: 'Continue!'}]}];
  const e = {phrase: 'go on', senses, moments: {k: {sentence: 'What is going on?', target: 'going on'}}};
  assert.deepEqual(entryHighlight(e), {text: 'going on', context: 'What is going on?', translation: '', examples: [{en: 'We went on.', pt: 'Continuamos.'}, {en: 'Go on!', pt: 'Continue!'}]});
  assert.deepEqual(entryHighlight({...e, moments: {}}), {text: 'went on', context: 'We went on.', translation: 'Continuamos.', examples: [{en: 'Go on!', pt: 'Continue!'}]});
});
test('entryHighlight: uma frase de cada sentido primeiro, no máximo 8; termo e contexto da mesma frase', () => {
  const senses = Array.from({length: 8}, (_, n) => ({title: `s${n}`, examples: Array.from({length: 5}, (_, i) => ({en: `${n}-${i}`, pt: 'p', ...(n || i ? {target: `t${n}-${i}`} : {})}))}));
  const h = entryHighlight({phrase: 'go on', senses, moments: {}});
  assert.equal(h.text, `t${h.context}`);
  assert.equal(h.examples.length, 7);
  const mine = entryHighlight({phrase: 'go on', senses, moments: {k: {sentence: 'S', target: 'x'}}});
  assert.deepEqual(mine.examples.map(e => e.en), ['0-0', '1-0', '2-0', '3-0', '4-0', '5-0', '6-0']);
});
test('lição refeita ou recriada não reaproveita posições; recriada também não reaproveita os cards', () => {
  const senses = [{examples: [1, 2, 3]}, {examples: [1, 2]}];
  const a = {born: 1700000000000, rev: 0, senses}, redone = {...a, rev: 1}, again = {...a, born: 1700000060000};
  assert.equal(exampleIndex(a, 1, 1) - exampleIndex(a, 0, 0), 4);
  assert.equal(new Set([a, redone, again].map(e => exampleIndex(e, 0, 0))).size, 3);
  assert.equal(entryHighlightId('expr-x', a), entryHighlightId('expr-x', redone));
  assert.notEqual(entryHighlightId('expr-x', a), entryHighlightId('expr-x', again));
});
