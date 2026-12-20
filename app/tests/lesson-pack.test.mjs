import {test} from 'node:test';
import assert from 'node:assert/strict';
import {
  cleanPhrasal, phrasalForms, containsAny, pickExamples, groupPhrasal, parseVerbTable, chunkVerbs,
  phrasalExercises, irregularExercises, trainerLesson, hasWords
} from '../src/domain/lesson-pack.mjs';

test('cleanPhrasal separa o registro', () => {
  assert.deepEqual(cleanPhrasal({phrase: 'act up INFORMAL', meaning: 'm'}), {phrase: 'act up', meaning: 'm', register: 'informal'});
  assert.deepEqual(cleanPhrasal({phrase: 'add to', meaning: 'm'}), {phrase: 'add to', meaning: 'm'});
  assert.deepEqual(cleanPhrasal({phrase: 'put aside (2)', meaning: 'm'}), {phrase: 'put aside', meaning: 'm', sense: 2});
  assert.deepEqual(cleanPhrasal({phrase: 'hang out (1) INFORMAL', meaning: 'm'}), {phrase: 'hang out', meaning: 'm', register: 'informal', sense: 1});
});

test('phrasalForms', () => {
  assert.deepEqual(phrasalForms('give up', {give: {past: 'gave', pp: 'given'}}), ['give up', 'gives up', 'gave up', 'given up', 'giving up']);
  assert.deepEqual(phrasalForms('stop by'), ['stop by', 'stops by', 'stopped by', 'stopped by', 'stopping by']);
  assert.deepEqual(phrasalForms('carry on'), ['carry on', 'carries on', 'carried on', 'carried on', 'carrying on']);
  assert.deepEqual(phrasalForms('pass by'), ['pass by', 'passes by', 'passed by', 'passed by', 'passing by']);
  assert.deepEqual(phrasalForms('take after', {take: {past: 'took', pp: 'taken'}}).at(-1), 'taking after');
});

test('containsAny', () => {
  assert.ok(containsAny('Please turn the lights off.', phrasalForms('turn off')));
  assert.ok(containsAny('She GAVE UP smoking.', ['gave up']));
  assert.ok(!containsAny('He gave it up yesterday and upstairs', ['give in']));
  assert.ok(!containsAny('The setup was fine.', ['set up']));
  assert.ok(!containsAny('Turn left at the corner and go off road.', ['turn off']));
});

test('pickExamples', () => {
  const pairs = [{id: 1, en: 'I gave up.', pt: 'Desisti.'}, {id: 2, en: 'x '.repeat(16) + 'gave up', pt: '.'}, {id: 3, en: 'I gave up.', pt: 'Eu desisti.'}];
  const r = pickExamples(pairs, ['gave up']);
  assert.equal(r.length, 1);
  assert.deepEqual(r[0], {en: 'I gave up.', pt: 'Desisti.', ref: 'tatoeba:1'});
  const many = [...Array(9)].map((_, i) => ({id: i, en: 'We gave up' + ' now'.repeat(i) + '.', pt: 'p'}));
  assert.equal(pickExamples(many, ['gave up']).length, 6);
  assert.equal(pickExamples(many, ['gave up'])[0].ref, 'tatoeba:0');
});

test('groupPhrasal', () => {
  const g = groupPhrasal([...Array(13)].map((_, i) => ({phrase: `get x${i}`, meaning: 'm'})).concat([{phrase: 'zip up', meaning: 'z'}]));
  assert.deepEqual(g.map(x => x.id), ['pv-get-1', 'pv-get-2', 'pv-outros-1']);
  assert.equal(g[0].title, 'Phrasal verbs com GET (1)');
  assert.equal(g[0].items.length, 12);
  assert.equal(g[2].title, 'Outros verbos (1)');
  const one = groupPhrasal([...Array(5)].map((_, i) => ({phrase: `go x${i}`, meaning: 'm'})));
  assert.deepEqual(one.map(x => [x.id, x.title]), [['pv-go-1', 'Phrasal verbs com GO']]);
});

test('parseVerbTable', () => {
  const t = parseVerbTable('texto\n\n| verb | 3rd person | past simple | past participle | -ing | meaning |\n|---|---|---|---|---|---|\n| **go** | goes | went | gone | going | move |\n| **be** | bes | was | been | being |  |');
  assert.deepEqual(t[0], {verb: 'go', third: 'goes', past: 'went', pp: 'gone', ing: 'going', meaning: 'move'});
  assert.equal(t[1].meaning, '');
});

test('chunkVerbs', () => {
  const c = chunkVerbs([...Array(16)].map((_, i) => ({verb: 'v' + i})));
  assert.deepEqual(c.map(x => x.id), ['irr-01', 'irr-02']);
  assert.equal(c[0].title, 'Verbos irregulares 1–15');
  assert.equal(c[1].title, 'Verbos irregulares 16–16');
});

test('phrasalExercises', () => {
  const items = [{phrase: 'give up', meaning: 'stop'}, {phrase: 'look after', meaning: 'care for'}, {phrase: 'put off', meaning: 'postpone'}, {phrase: 'find out', meaning: 'discover'}];
  const ex = phrasalExercises(items, [{en: 'I gave up.', pt: '', ref: 'tatoeba:1'}], {give: {past: 'gave', pp: 'given'}});
  const mcq = ex.filter(e => e.type === 'mcq');
  assert.equal(mcq.length, 4);
  assert.equal(mcq[0].options.length, 4);
  assert.ok(mcq[0].options.includes('stop'));
  assert.equal(mcq[0].answer, 'stop');
  assert.equal(new Set(mcq[0].options).size, 4);
  assert.ok(ex.some(e => e.type === 'fill' && e.prompt === 'I gave ___.' && e.answer === 'up'));
  // com menos de 4 itens, a múltipla escolha usa as opções que houver
  assert.equal(phrasalExercises(items.slice(0, 2), [])[0].options.length, 2);
});

test('irregularExercises', () => {
  const ex = irregularExercises([{verb: 'go', past: 'went', pp: 'gone'}]);
  assert.equal(ex.map(e => e.answer).join(), 'went,gone');
  assert.equal(ex[0].prompt, 'Past simple of “go”: ___');
  assert.equal(ex[1].prompt, 'Past participle of “go”: ___');
});

test('trainerLesson', () => {
  const skill = {id: 'a1-x', title_en: 'Reading: A day', desc_en: 'd', exercises: [
    {type: 'mcq', prompt_es: 'es', prompt_en: 'Where?', passage_en: 'Ana lives here.', passage_es: 'x', options: ['a', 'b'], answer: 'a'},
    {type: 'fill', prompt_es: 'es', prompt_en: 'Nice to ___ you.', answer: 'meet', speak: 'Nice to meet you.'}
  ]};
  const l = trainerLesson(skill, 'A1', '# Intro', {'a1-x#1': 'Complete: "Prazer em ___ você."'});
  assert.equal(l.kind, 'reading');
  assert.equal(l.level, 'A1');
  assert.equal(l.intro, '# Intro');
  assert.deepEqual(l.exercises[0], {type: 'mcq', prompt: 'Where?', passage: 'Ana lives here.', options: ['a', 'b'], answer: 'a'});
  assert.deepEqual(l.exercises[1], {type: 'fill', prompt: 'Complete: "Prazer em ___ você."', answer: 'meet', speak: 'Nice to meet you.'});
  assert.equal(trainerLesson({...skill, title_en: 'Past simple'}, 'A2', '', {}).kind, 'grammar');
});

test('pickExamples com expressões fixas (gramática)', () => {
  const pairs = [{id: 1, en: 'I used to swim.', pt: 'a'}, {id: 2, en: 'I am used to it.', pt: 'b'}, {id: 3, en: 'However, no.', pt: 'c'}];
  assert.deepEqual(pickExamples(pairs, ['used to swim', 'however'], 6, hasWords).map(e => e.ref), ['tatoeba:3', 'tatoeba:1']);
  assert.ok(hasWords("What's your name, Tom?", ["what's your name"]));
  assert.ok(!hasWords('Somehow it worked.', ['how']));
});

test('curateVerbs: formas da lista curada, significado da tabela quando houver', async () => {
  const {curateVerbs} = await import('../src/domain/lesson-pack.mjs');
  const table = [
    {verb: 'bid', third: 'bids', past: 'in', pp: 'cards', ing: 'bidding', meaning: 'propose a payment'},
    {verb: 'work', third: 'works', past: 'worked', pp: 'worked', ing: 'working', meaning: 'do a job'}
  ];
  const out = curateVerbs(table, [['bid', 'bid', 'bid'], ['go', 'went', 'gone']]);
  assert.deepEqual(out, [
    {verb: 'bid', third: 'bids', past: 'bid', pp: 'bid', ing: 'bidding', meaning: 'propose a payment'},
    {verb: 'go', third: '', past: 'went', pp: 'gone', ing: '', meaning: ''}
  ]);
});
