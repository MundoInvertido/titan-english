import {test} from 'node:test';
import assert from 'node:assert/strict';
import {assignExercises, buildGuided, introSections} from '../src/domain/lesson-guided.mjs';

const ex = i => ({en: `Sentence number ${i} is here.`, pt: `Frase ${i}.`, ref: `tatoeba:${i}`});
const q = (prompt, answer) => ({type: 'mcq', prompt, options: [answer, 'zzz'], answer});
const intro = `# Articles\n\nThree words.\n\n## a and an\n\nUse *an* before a vowel sound: an apple.\n\n## the\n\nThe reader knows which one.\n`;
const grammar = (over = {}) => ({
  id: 'g', title: 'Articles', level: 'A2', kind: 'grammar', sources: [], intro,
  examples: [1, 2, 3, 4, 5, 6, 7].map(ex),
  exercises: [q('___ apple', 'an'), q('The reader knows ___ one', 'which'), q('Pick one', 'xyz'), q('Another', 'qqq'), q('More', 'www'), q('Extra', 'eee'), q('Last', 'rrr')],
  ...over
});
const types = s => s.map(x => x.type);

test('introSections: corta nos ## e tira o título da lição', () => {
  const s = introSections(intro);
  assert.deepEqual(s.map(x => x.title), ['Introdução', 'a and an', 'the']);
  assert.match(s[0].md, /Three words/);
  assert.doesNotMatch(s[0].md, /# Articles/);
  assert.deepEqual(introSections('Só um parágrafo.').map(x => x.title), ['Introdução']);
  assert.deepEqual(introSections(''), []);
  assert.deepEqual(introSections(intro.replace(/\n/g, '\r\n')).map(x => x.title), ['Introdução', 'a and an', 'the']);
});

test('assignExercises: casa pelas palavras e reparte o resto sem repetir', () => {
  const texts = ['Use an before a vowel sound: an apple.', 'The reader knows which one.'];
  const exs = [q('The reader knows ___ one', 'which'), q('___ apple', 'an'), q('Nada', 'xyz'), q('Outra', 'kkk'), q('Mais', 'ppp')];
  const a = assignExercises(texts, exs, 2, () => 0.5);
  assert.ok(a[0].includes(1));
  assert.ok(a[1].includes(0));
  assert.ok(a.every(x => x.length <= 2));
  const all = a.flat();
  assert.equal(new Set(all).size, all.length);
  assert.equal(all.length, 4);
});

test('buildGuided: ler antes de praticar, na ordem da lição', () => {
  const s = buildGuided(grammar(), 'a');
  assert.equal(s[0].type, 'read');
  assert.equal(s[0].title, 'Introdução');
  const iAn = s.findIndex(x => x.type === 'read' && x.title === 'a and an');
  const iThe = s.findIndex(x => x.type === 'read' && x.title === 'the');
  assert.ok(iAn > 0 && iThe > iAn);
  assert.ok(s.slice(iAn + 1, iThe).some(x => x.type === 'exercise' && x.exercise.answer === 'an'));
  const iEx = s.findIndex(x => x.type === 'examples');
  assert.ok(iEx > iThe);
  assert.equal(s[iEx].examples.length, 3);
  assert.equal(s.filter(x => x.type === 'examples').length, 2);
  assert.equal(s.at(-1).type, 'free');
  assert.ok(s.filter(x => x.skill === 'read').every(x => x.type !== 'exercise'));
});

test('buildGuided: phrasal em pedaços da tabela com perguntas', () => {
  const items = Array.from({length: 8}, (_, i) => ({phrase: `look up${i}`, meaning: `m${i}`}));
  const s = buildGuided({id: 'p', title: 'Look', level: 'B1', kind: 'phrasal', sources: [], items, examples: [], exercises: [q('look up0 means', 'm0'), q('x', 'y')]}, 'a');
  assert.deepEqual(s.filter(x => x.type === 'items').map(x => x.items.length), [5, 3]);
  assert.equal(s[0].type, 'items');
  assert.equal(s[1].type, 'exercise');
});

test('buildGuided: pontos do meu conteúdo viram ler e falar', () => {
  const points = [1, 2, 3].map(i => ({kind: 'grammar', title: `P${i}`, sentence: `I have been here ${i}.`, target: 'have been', explanation: 'e', para: 0}));
  const s = buildGuided({id: 'm', title: 'Mine', level: '', kind: 'mine', sources: [], points, examples: [], exercises: []}, 'a');
  assert.deepEqual(types(s).slice(0, 4), ['point', 'speak', 'point', 'speak']);
  const noMic = buildGuided({id: 'm', title: 'Mine', level: '', kind: 'mine', sources: [], points, examples: [], exercises: []}, 'a', {voice: true, mic: false});
  assert.equal(noMic[1].type, 'dictation');
});

test('buildGuided: sem voz nem microfone, nada de escuta ou fala', () => {
  const s = buildGuided(grammar(), 'a', {voice: false, mic: false});
  assert.equal(s.filter(x => ['dictation', 'pick', 'speak'].includes(x.type)).length, 0);
  assert.ok(s.some(x => x.type === 'translate'));
});

test('buildGuided: sem leitura ou sem prática, vazio', () => {
  assert.deepEqual(buildGuided(grammar({intro: undefined, examples: []}), 'a'), []);
  assert.deepEqual(buildGuided({id: 'r', title: 'Ref', level: '', kind: 'reference', sources: [], intro, examples: [], exercises: []}, 'a'), []);
});

test('buildGuided: mesma semente, mesma sequência', () => {
  assert.deepEqual(buildGuided(grammar(), 'd1'), buildGuided(grammar(), 'd1'));
});
