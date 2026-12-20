import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildSession, sentencesOf, textScore, sessionTotals} from '../src/domain/lesson-session.mjs';

const ex = i => ({en: `Sentence number ${i} is here.`, pt: `Frase ${i}.`, ref: `tatoeba:${i}`});
const exercise = i => ({type: 'mcq', prompt: `Q${i}`, options: ['a', 'b'], answer: 'a'});
const lesson = (over = {}) => ({
  id: 'x', title: 'Present perfect', level: 'B1', kind: 'phrasal', sources: [],
  examples: [1, 2, 3, 4, 5, 6].map(ex), exercises: [1, 2, 3, 4, 5, 6, 7, 8].map(exercise), ...over
});
const count = (steps, type) => steps.filter(s => s.type === type).length;

test('buildSession: quantidades por tipo', () => {
  const s = buildSession(lesson(), 'a');
  assert.equal(count(s, 'exercise'), 4);
  assert.equal(count(s, 'dictation'), 2);
  assert.equal(count(s, 'pick'), 1);
  assert.equal(count(s, 'speak'), 2);
  assert.equal(count(s, 'translate'), 1);
  assert.equal(count(s, 'free'), 0);
  assert.equal(count(buildSession(lesson({kind: 'grammar'}), 'a'), 'free'), 1);
});

test('buildSession: nunca 3 seguidos da mesma habilidade', () => {
  for (const seed of ['a', 'b', 'c', 'd', 'e']) {
    const s = buildSession(lesson({kind: 'grammar'}), seed);
    for (let i = 2; i < s.length; i++) assert.ok(!(s[i].skill === s[i - 1].skill && s[i].skill === s[i - 2].skill), seed);
  }
});

test('buildSession: mesma semente, mesma sessão; outra semente muda', () => {
  assert.deepEqual(buildSession(lesson(), 'dia1'), buildSession(lesson(), 'dia1'));
  const seeds = ['1', '2', '3', '4', '5'].map(k => JSON.stringify(buildSession(lesson(), k)));
  assert.ok(new Set(seeds).size > 1);
});

test('buildSession: aparelho sem voz ou sem microfone', () => {
  const noVoice = buildSession(lesson(), 'a', {voice: false, mic: true});
  assert.equal(count(noVoice, 'dictation') + count(noVoice, 'pick'), 0);
  assert.equal(count(buildSession(lesson(), 'a', {voice: true, mic: false}), 'speak'), 0);
});

test('buildSession: sem português, sem tradução', () => {
  const s = buildSession(lesson({examples: [1, 2, 3].map(i => ({...ex(i), pt: ''}))}), 'a');
  assert.equal(count(s, 'translate'), 0);
});

test('buildSession: lição gerada usa os pontos e frase livre com o alvo', () => {
  const points = [1, 2, 3].map(i => ({kind: 'phrasal', title: `T${i}`, sentence: `I gave up number ${i}.`, target: `gave up ${i}`, explanation: '', para: 0}));
  const s = buildSession(lesson({kind: 'mine', examples: [], points, exercises: []}), 'a');
  assert.deepEqual(sentencesOf(lesson({kind: 'mine', examples: [], points})).map(x => x.en), points.map(p => p.sentence));
  const free = s.filter(x => x.type === 'free');
  assert.equal(free.length, 1);
  assert.ok(points.some(p => p.target === free[0].topic));
  assert.equal(count(s, 'translate'), 0);
  assert.ok(count(s, 'dictation') > 0);
});

test('buildSession: pick tem opções distintas com a frase; some com menos de 2 frases', () => {
  const s = buildSession(lesson(), 'z');
  const pick = s.find(x => x.type === 'pick');
  assert.ok(pick.options.includes(pick.sentence));
  assert.equal(new Set(pick.options).size, pick.options.length);
  assert.ok(pick.options.length >= 2 && pick.options.length <= 4);
  assert.equal(count(buildSession(lesson({examples: [ex(1)]}), 'a'), 'pick'), 0);
});

test('buildSession: lição sem nada', () => {
  assert.deepEqual(buildSession(lesson({examples: [], exercises: []}), 'a'), []);
});

test('textScore ignora pontuação, maiúscula e apóstrofo curvo', () => {
  assert.equal(textScore("I'm fine.", 'i’m fine').score, 100);
  assert.equal(textScore('I am fine.', "I'm fine").score, 100);
  assert.ok(textScore('She gave up smoking.', 'she give up').score < 80);
});

test('sessionTotals ignora pulados', () => {
  const t = sessionTotals([
    {skill: 'questions', ok: true}, {skill: 'questions', ok: false},
    {skill: 'speaking', ok: null}, {skill: 'writing', ok: true}
  ]);
  assert.deepEqual(t, {right: 2, total: 3, bySkill: {questions: {right: 1, total: 2}, writing: {right: 1, total: 1}}});
});
