import {test} from 'node:test';
import assert from 'node:assert/strict';
import {applySenses, basePhrase, differenceId, entryExercises, entryId, entryLesson, entryList, groupPoints, isEntryId, momentKey} from '../src/domain/entries.mjs';
import {buildSession} from '../src/domain/lesson-session.mjs';

const entry = (over = {}) => ({phrase: 'go on', category: 'phrasal', answer: 'Continuar ou acontecer.', pt: ['continuar', 'acontecer'], similar: ['carry on'], moments: {}, rev: 0,
  senses: [
    {title: 'continuar', examples: [{en: 'The show went on for hours.', pt: 'O show continuou por horas.', target: 'went on'}, {en: 'Go on, I am listening.', pt: 'Continue, estou ouvindo.', target: 'Go on'}]},
    {title: 'acontecer', examples: [{en: 'Something is going on here.', pt: 'Algo está acontecendo aqui.', target: 'going on'}, {en: 'A lot went on last night.', pt: 'Muita coisa aconteceu ontem à noite.'}]}
  ], ...over});

test('entryId: mesma expressão, mesmo id', () => {
  for (const s of ['go on', 'Go On', ' to go  on ', 'go on.']) assert.equal(entryId(s), 'expr-go-on');
  assert.equal(entryId('look after someone'), 'expr-look-after');
  assert.equal(entryId('give up (something)'), 'expr-give-up');
  assert.equal(entryId('push someone over the edge'), 'expr-push-over-the-edge');
  assert.equal(entryId('that’s it'), entryId("that's it"));
  assert.throws(() => entryId('…'), /Expressão inválida/);
});
test('differenceId não depende da ordem', () => {
  assert.equal(differenceId('go on', 'carry on'), 'dif-carry-on--go-on');
  assert.equal(differenceId('carry on', 'go on'), 'dif-carry-on--go-on');
});
test('entryExercises: lacuna com tradução e pergunta de sentido', () => {
  const e = entryExercises(entry());
  const fills = e.filter(x => x.type === 'fill'), mcqs = e.filter(x => x.type === 'mcq');
  assert.equal(fills.length, 3);                       // a frase sem target não vira lacuna
  assert.deepEqual(fills[0], {type: 'fill', prompt: 'The show ___ for hours. (O show continuou por horas.)', answer: 'went on', speak: 'The show went on for hours.'});
  assert.equal(mcqs.length, 4);
  assert.deepEqual(mcqs[0].options, ['continuar', 'acontecer']);
  assert.equal(mcqs[0].answer, 'continuar');
  assert.equal(entryExercises(entry({senses: [entry().senses[0]]})).filter(x => x.type === 'mcq').length, 0);
});
test('entryLesson serve à prática', () => {
  const l = entryLesson('expr-go-on', entry());
  assert.equal(l.kind, 'entry');
  assert.equal(l.examples.length, 4);
  assert.ok(buildSession(l, 'a').some(x => x.type === 'free' && x.topic === 'go on'));
  assert.equal(entryLesson('dif-a--b', entry({category: 'difference'})).topic, undefined);
});
test('entryList: categorias, português e busca', () => {
  const docs = [{id: 'expr-go-on', entry: entry(), status: 'seen'}, {id: 'expr-x', entry: entry({phrase: 'x'}), deleted: true}, {id: 'a1-greetings', status: 'seen'},
    {id: 'dif-carry-on--go-on', entry: entry({phrase: 'carry on × go on', category: 'difference', pt: []})}];
  assert.deepEqual(entryList(docs, 'phrasal', '').map(x => x.id), ['expr-go-on']);
  assert.deepEqual(entryList(docs, 'say', '').map(x => [x.title, x.subtitle]), [['acontecer', 'go on'], ['continuar', 'go on']]);
  assert.equal(entryList(docs, 'say', 'CONTÍNUAR').length, 1);
  assert.equal(entryList(docs, 'difference', 'carry').length, 1);
  assert.equal(entryList(docs, 'phrasal', 'zzz').length, 0);
});

test('basePhrase não esvazia expressões curtas; isEntryId e momentKey', () => {
  assert.equal(basePhrase('or something'), 'or something');
  assert.equal(isEntryId('expr-go-on') && isEntryId('dif-a--b'), true);
  assert.equal(isEntryId('mine-1') || isEntryId('a1-greetings'), false);
  assert.equal(momentKey({textId: 't', part: 1, para: 2, offset: 30}), 't_1_2_30');
});
test('entryExercises: diferença pede o termo que completa', () => {
  const d = entry({category: 'difference', phrase: 'carry on × go on', senses: [
    {title: 'carry on', examples: [{en: 'Carry on with your work.', pt: 'Continue o trabalho.', target: 'Carry on'}]},
    {title: 'go on', examples: [{en: 'The show must go on.', pt: 'O show tem de continuar.', target: 'go on'}, {en: 'Sem alvo.', pt: 'x'}]}]});
  const e = entryExercises(d);
  assert.deepEqual(e.map(x => x.type), ['mcq', 'mcq']);
  assert.deepEqual(e[1], {type: 'mcq', prompt: 'Qual completa melhor? The show must ___. (O show tem de continuar.)', options: ['carry on', 'go on'], answer: 'go on', speak: 'The show must go on.'});
});
test('applySenses: cada frase recebe o sentido novo; sem resposta fica null', () => {
  const m = {a: {sense: 3}, b: {sense: 1}, c: {sense: 0}};
  assert.deepEqual(applySenses(m, ['a', 'b'], [0, null]), {a: {sense: 0}, b: {sense: null}, c: {sense: null}});
  assert.equal(m.a.sense, 3); // não altera o original
});
test('groupPoints: uma linha por expressão, com todas as frases; título inválido sai', () => {
  const p = (title, sentence, kind = 'phrasal') => ({title, sentence, kind, explanation: sentence});
  const g = groupPoints([p('go on', 'A.'), p('over the edge', 'B.', 'expression'), p('To go on', 'C.'), p('…', 'D.')]);
  assert.deepEqual(g.map(x => [x.id, x.phrase, x.kind, x.points.map(q => q.sentence)]),
    [['expr-go-on', 'go on', 'phrasal', ['A.', 'C.']], ['expr-over-the-edge', 'over the edge', 'expression', ['B.']]]);
});
test('entryId: flexão, objeto no meio, possessivo e "be" não criam outra lição', () => {
  const same = (...xs) => assert.equal(new Set(xs.map(entryId)).size, 1, xs.map(entryId).join(' | '));
  same('go on', 'went on', 'going on', 'goes on', 'gone on');
  same('turn off', 'turn something off', 'turned off', 'turning sth off');
  same('look after', 'look after someone/something', 'looks after sb');
  same('carry on', 'carried on', 'carries on');
  same('get on', 'getting on', 'got on');
  same('fed up with', 'be fed up with', 'to be fed up with something');
  same("get on someone's nerves", "get on one's nerves", 'get on your nerves', "getting on somebody's nerves");
  assert.notEqual(entryId('used to'), entryId('be used to'));
  assert.notEqual(entryId('go on'), entryId('go off'));
  assert.equal(entryId('or something'), 'expr-or-something');
});
test('entryExercises: verbo separado pelo objeto não vira lacuna', () => {
  const e = entry({phrase: 'turn off', senses: [{title: 'apagar', examples: [
    {en: 'She turned the light off.', pt: 'Ela apagou a luz.', target: 'turned the light off'},
    {en: 'Turn off the TV.', pt: 'Desligue a TV.', target: 'Turn off'}]}]});
  assert.deepEqual(entryExercises(e).map(x => x.answer), ['Turn off']);
});
test('groupPoints: título sem letras latinas sai sem derrubar a lista', () => {
  assert.deepEqual(groupPoints([{title: 'привет'}, {title: 'go on'}]).map(g => g.id), ['expr-go-on']);
});
test('prática da expressão: lacuna e tradução vêm antes de a frase aparecer', () => {
  const sense = (n, k) => ({title: `s${n}`, examples: Array.from({length: k}, (_, i) => ({en: `They went on ${n}-${i}.`, pt: `P ${n}-${i}`, target: 'went on'}))});
  for (const [senses, k] of [[1, 2], [1, 3], [2, 3], [3, 4], [5, 4]]) {
    const l = entryLesson('expr-go-on', entry({senses: Array.from({length: senses}, (_, n) => sense(n, k))}));
    for (let seed = 0; seed < 200; seed++) {
      const seen = new Set(), steps = buildSession(l, seed);
      assert.ok(steps.some(x => x.type === 'exercise') && steps.some(x => x.type === 'translate'));
      for (const x of steps) {
        const own = x.sentence ?? x.exercise?.speak;
        if (x.type === 'translate' || x.exercise?.type === 'fill') assert.ok(!seen.has(own), `${senses}x${k} semente ${seed}: ${own}`);
        for (const en of [own, ...(x.options ?? [])]) if (en) seen.add(en);
      }
    }
  }
});
