import {test} from 'node:test';
import assert from 'node:assert/strict';
import {questionStops, dueStop, stopKey, contextBefore} from '../src/domain/answer.mjs';

const parts = [['Hello there. Where did she go? She left.', 'Why?']];
const times = [[{t: [0, 2, 5]}, {t: [9]}]];

test('questionStops acha perguntas e o fim pela frase seguinte', () => {
  const s = questionStops(parts, times);
  assert.equal(s.length, 2);
  assert.deepEqual(s[0], {part: 0, para: 0, index: 1, text: 'Where did she go?', start: 2, end: 5});
  assert.deepEqual(s[1], {part: 0, para: 1, index: 0, text: 'Why?', start: 9, end: 13});
});

test('questionStops aceita aspas depois do ponto de interrogação', () => {
  assert.equal(questionStops([['He asked, "Ready?"']], [[{t: [0]}]]).length, 1);
});

test('questionStops ignora parte sem tempos', () => {
  assert.deepEqual(questionStops(parts, [null]), []);
});

test('questionStops usa a parte seguinte para o fim', () => {
  const s = questionStops([['Ready?'], ['Go.']], [[{t: [1]}], [{t: [7]}]]);
  assert.equal(s[0].end, 7);
});

test('dueStop dispara ao cruzar o fim', () => {
  const s = questionStops(parts, times);
  assert.deepEqual(dueStop(s, 4.8, 5.1, new Set()), s[0]);
  assert.equal(dueStop(s, 5.1, 5.3, new Set()), null);
  assert.equal(dueStop(s, 4.8, 5.1, new Set([stopKey(s[0])])), null);
});

test('dueStop ignora pulo', () => {
  const s = questionStops(parts, times);
  assert.equal(dueStop(s, 1, 6, new Set()), null);
});

test('contextBefore junta a frase e as anteriores', () => {
  const p = [['A one. B two.', 'C three?']];
  assert.equal(contextBefore(p, 0, 1, 0, 6), 'A one. B two. C three?');
  assert.equal(contextBefore(p, 0, 1, 0, 1), 'B two. C three?');
  assert.equal(contextBefore(p, 0, 0, 0), 'A one.');
});

import {buildQuestionPrompt, parseQuestion, buildCorrectionPrompt, parseCorrection, changedWords, buildAnswerCard} from '../src/domain/answer.mjs';
import {cardId} from '../src/domain/prepare.mjs';

test('parseQuestion lê en e pt', () => {
  assert.deepEqual(parseQuestion('```json\n{"en":"What would you do?","pt":"O que você faria?"}\n```'), {en: 'What would you do?', pt: 'O que você faria?'});
  assert.equal(parseQuestion('{"en":"No mark","pt":"x"}'), null);
  assert.equal(parseQuestion('lixo'), null);
  assert.match(buildQuestionPrompt('He left. Where did she go?', 'Vídeo X'), /Where did she go\?/);
});

test('parseCorrection limpa e limita', () => {
  const change = {from: 'go', to: 'went', why: 'passado'};
  const r = parseCorrection(JSON.stringify({natural: 'She went upstairs.', changes: Array(6).fill(change), pt: 'Ela subiu.', ipa: '/ʃi wɛnt/', pron: 'xi uént'}));
  assert.equal(r.changes.length, 4);
  assert.equal(r.pron, 'xi uént');
  assert.equal(r.ok, false);
  assert.equal(parseCorrection(JSON.stringify({natural: 'x', pron: 'ʃi'})).pron, '');
  assert.equal(parseCorrection(JSON.stringify({natural: '', ok: true})), null);
  assert.equal(parseCorrection('{quebrado'), null);
});

test('buildCorrectionPrompt inclui pergunta, resposta e intenção', () => {
  const p = buildCorrectionPrompt({question: 'Where did she go?', answer: 'she go to second', intent: 'ela foi para o segundo andar', title: 'Filme'});
  assert.match(p, /Where did she go\?/);
  assert.match(p, /she go to second/);
  assert.match(p, /segundo andar/);
  assert.doesNotMatch(buildCorrectionPrompt({question: 'Q?', answer: 'a', title: 'T'}), /português do usuário/);
});

test('changedWords marca o que é novo', () => {
  const w = changedWords('she go to second', 'She went to the second floor.');
  assert.deepEqual(w.map(x => x.word), ['She', 'went', 'to', 'the', 'second', 'floor.']);
  assert.deepEqual(w.map(x => x.changed), [false, true, false, true, false, true]);
});

test('buildAnswerCard monta o card', () => {
  const correction = {ok: false, natural: 'She went upstairs.', changes: [], pt: 'Ela subiu.', ipa: 'ʃi wɛnt ʌpˈstɛrz', pron: 'xi uént apstérz'};
  const c = buildAnswerCard({textId: 'T1', title: 'Vídeo X', deckId: 'D1', question: 'Where did she go?', answer: 'she go to second', correction, video: {id: 'abc', t: 2}, now: 10});
  assert.equal(c.id, cardId('ans-T1', 'She went upstairs.'));
  assert.equal(c.front, 'She went upstairs.');
  assert.equal(c.back, 'Ela subiu.');
  assert.match(c.notes, /Where did she go\?/);
  assert.match(c.notes, /she go to second/);
  assert.equal(c.source, 'Responder: Vídeo X');
  assert.deepEqual(c.video, {id: 'abc', t: 2});
  assert.equal(c.audioPending, true);
  assert.equal(c.expression, null);
  assert.equal(c.deckId, 'D1');
});

import {stopsFor, readStopMode, MIN_REPEAT_WORDS} from '../src/domain/answer.mjs';

test('stopsFor every ignora frases com menos de 4 palavras', () => {
  const p = [['Yes. I want to go home. Where did she go?']];
  const t = [[{t: [0, 1, 3]}]];
  assert.equal(MIN_REPEAT_WORDS, 4);
  assert.deepEqual(stopsFor(p, t, 'every').map(s => s.index), [1, 2]);
  assert.deepEqual(stopsFor(p, t, 'questions').map(s => s.index), [2]);
});

test('readStopMode aceita o valor antigo', () => {
  assert.equal(readStopMode('on'), 'questions');
  assert.equal(readStopMode('questions'), 'questions');
  assert.equal(readStopMode('every'), 'every');
  assert.equal(readStopMode(null), 'off');
  assert.equal(readStopMode('x'), 'off');
});

import {replayTick} from '../src/domain/answer.mjs';

test('replayTick só pausa depois de ver o trecho começar (ignora o tempo antigo do pulo)', () => {
  let r = {start: 30, end: 36, armed: false};
  let out = replayTick(r, 37); // tempo antigo, antes do pulo chegar
  assert.equal(out.done, false);
  out = replayTick(out.state, 30.2);
  assert.equal(out.done, false);
  assert.equal(out.state.armed, true);
  out = replayTick(out.state, 35.9);
  assert.equal(out.done, false);
  out = replayTick(out.state, 36.1);
  assert.equal(out.done, true);
});

import {nextStop} from '../src/domain/answer.mjs';

test('nextStop dá só a próxima frase, pulando as curtas e atravessando parágrafos e partes', () => {
  const p = [['I want to go home. Yes. Where did she go now?', 'She went to the store.'], ['This is the last one.']];
  const t = [[{t: [0, 3, 4]}, {t: [8]}], [{t: [12]}]];
  const all = stopsFor(p, t, 'every');
  const at = (part, para, index, end) => nextStop(all, {part, para, index, end});
  assert.equal(at(0, 0, 0, 3).text, 'Where did she go now?');
  assert.equal(at(0, 0, 1, 4).text, 'Where did she go now?'); // a partir de uma frase curta
  assert.equal(at(0, 0, 2, 8).text, 'She went to the store.');
  assert.equal(at(0, 1, 0, 12).text, 'This is the last one.');
  assert.equal(at(1, 0, 0, 16), null);
});

test('nextStop pula frase sem duração (mesmo tempo da atual)', () => {
  const all = stopsFor([['One two three four. Five six seven eight. Nine ten eleven twelve.']], [[{t: [0, 5, 5]}]], 'every');
  assert.equal(nextStop(all, {part: 0, para: 0, index: 0, end: 5}).index, 2);
});

import {originOf} from '../src/domain/library.mjs';

test('pedidos para texto não falam de vídeo; o padrão continua igual', () => {
  const q = buildQuestionPrompt('He left.', 'Livro', 'text');
  assert.doesNotMatch(q, /vídeo|ouvir|espectador/);
  assert.match(q, /He left\./);
  assert.match(buildQuestionPrompt('He left.', 'Filme'), /vídeo/);
  const c = {question: 'Why?', answer: 'because', title: 'Livro'};
  assert.doesNotMatch(buildCorrectionPrompt({...c, kind: 'text'}), /vídeo/);
  assert.match(buildCorrectionPrompt(c), /vídeo/);
});

test('buildAnswerCard sem vídeo: origem Texto e sem o campo video', () => {
  const correction = {ok: true, natural: 'He left early.', changes: [], pt: 'Ele saiu cedo.', ipa: '', pron: ''};
  const c = buildAnswerCard({textId: 'T1', title: 'Livro', deckId: 'D1', question: 'Why?', answer: 'x', correction, now: 10});
  assert.equal('video' in c, false); // o Firestore recusa undefined
  assert.equal(c.source, 'Texto: Livro');
  assert.equal(originOf(c), 'text');
  assert.equal(c.deckId, 'D1');
});

test('card da resposta sobre um livro guarda o capítulo', () => {
  const c = buildAnswerCard({textId: 't', title: 'Emma', deckId: 'd', question: 'q', answer: 'a', chapter: 'Chapter 2',
    correction: {natural: 'I agree.', pt: 'Concordo.', pron: '', ipa: ''}, now: 1});
  assert.equal(c.source, 'Livro: Emma — Chapter 2');
  assert.equal(originOf(c), 'book');
});
