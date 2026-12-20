import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildExplainPrompt, parseExplain, buildPointsPrompt, parsePoints, validatePoints, blankExercise} from '../src/domain/lesson-ai.mjs';

test('validatePoints confere frase e alvo no texto, ignora aspas curvas, espaços e maiúsculas', () => {
  const paras = ['I’ve been here  since Monday.', 'She gave up smoking.'];
  const pts = validatePoints([
    {kind: 'grammar', title: 'Present perfect', sentence: "I've been here since Monday.", target: "I've been", explanation: '…', trailId: 'b1-present-perfect'},
    {kind: 'phrasal', title: 'give up', sentence: 'she GAVE UP smoking.', target: 'gave up', explanation: '…', trailId: 'nao-existe'},
    {kind: 'expression', title: 'x', sentence: 'Frase inventada.', target: 'x', explanation: '…'},
    {kind: 'phrasal', title: 'give up', sentence: 'She gave up smoking.', target: 'gave up', explanation: 'repetido'},
    {kind: 'grammar', title: 'alvo fora', sentence: 'She gave up smoking.', target: 'never', explanation: '…'}
  ], paras, new Set(['b1-present-perfect']));
  assert.equal(pts.length, 2);
  assert.equal(pts[0].para, 0);
  assert.equal(pts[0].trailId, 'b1-present-perfect');
  assert.equal(pts[1].para, 1);
  assert.equal(pts[1].trailId, undefined);
  assert.equal(pts[1].sentence, 'She gave up smoking.'); // a frase volta como está no texto
  assert.deepEqual(validatePoints([{kind: 'grammar', title: 't', sentence: 'Nope.', target: 'N', explanation: ''}], paras, new Set()), []);
});

test('frase que é parte de um parágrafo maior também vale', () => {
  const pts = validatePoints([{kind: 'phrasal', title: 'look after', sentence: 'He looks after his sister.', target: 'looks after', explanation: 'e'}],
    ['We met Tom. He looks after his sister. Then we left.'], new Set());
  assert.equal(pts.length, 1);
});

test('blankExercise', () => {
  assert.deepEqual(blankExercise({sentence: 'She gave up smoking.', target: 'gave up'}), {type: 'fill', prompt: 'She ___ smoking.', answer: 'gave up', speak: 'She gave up smoking.'});
  assert.equal(blankExercise({sentence: 'She GAVE UP.', target: 'gave up'}).prompt, 'She ___.');
});

test('parsePoints', () => {
  assert.equal(parsePoints('```json\n{"points":[]}\n```').length, 0);
  assert.equal(parsePoints('lixo'), null);
  const p = parsePoints('{"points":[{"kind":"phrasal","title":"t","sentence":"s","target":"a","explanation":"e"},{"kind":"x","title":"t"},{"kind":"weird","title":"t","sentence":"s","target":"b","explanation":"e"}]}');
  assert.equal(p.length, 2);
  assert.equal(p[1].kind, 'expression');
});

test('pedidos', () => {
  const pp = buildPointsPrompt(['a'], [{id: 'x', title: 'X'}]);
  assert.ok(pp.includes('x: X'));
  assert.ok(pp.includes('"points"'));
  assert.ok(buildExplainPrompt('The Perfect', '# The Perfect').includes('português do Brasil'));
  assert.equal(parseExplain('  Resumo.  '), 'Resumo.');
  assert.equal(parseExplain('   '), null);
});

test('placePoint: posição da frase e trecho do vídeo', async () => {
  const {placePoint} = await import('../src/domain/lesson-ai.mjs');
  const paragraph = 'I woke up late. Then I gave up on breakfast. It was fine.';
  const p = {sentence: 'Then I gave up on breakfast.', target: 'gave up', para: 2};
  const times = [null, [[], [], {t: [10, 12.5, 15]}]];
  assert.deepEqual(placePoint(p, paragraph, times, 1), {...p, offset: 16, t: 12.5, end: 15});
  // texto comum: sem tempos
  assert.deepEqual(placePoint(p, paragraph, [], 0), {...p, offset: 16});
  // frase que sumiu do parágrafo: sem offset
  assert.deepEqual(placePoint({...p, sentence: 'Gone.'}, paragraph, [], 0), {...p, sentence: 'Gone.'});
});

test('runPool: no máximo N ao mesmo tempo, resultados na ordem', async () => {
  const {runPool} = await import('../src/domain/lesson-ai.mjs');
  let now = 0, peak = 0;
  const jobs = [30, 10, 20, 5, 15].map((ms, i) => async () => {
    now++; peak = Math.max(peak, now);
    await new Promise(r => setTimeout(r, ms));
    now--;
    if (i === 3) throw new Error('falhou');
    return i;
  });
  const out = await runPool(jobs, 3);
  assert.equal(peak, 3);
  assert.deepEqual(out.map(r => r.ok ? r.value : r.error.message), [0, 1, 2, 'falhou', 4]);
});

test('buildWritingPrompt: tradução e frase livre', async () => {
  const {buildWritingPrompt} = await import('../src/domain/lesson-ai.mjs');
  const t = buildWritingPrompt({task: 'translate', pt: 'Ele desistiu.', reference: 'He gave up.', answer: 'He give up.'});
  assert.ok(t.includes('Ele desistiu.') && t.includes('He gave up.') && t.includes('He give up.'));
  assert.ok(t.includes('"correct"'));
  const f = buildWritingPrompt({task: 'free', topic: 'Present perfect', answer: 'I have went there.'});
  assert.ok(f.includes('Present perfect') && f.includes('I have went there.'));
});

test('parseWriting: JSON em bloco, quebrado ou incompleto', async () => {
  const {parseWriting} = await import('../src/domain/lesson-ai.mjs');
  assert.deepEqual(parseWriting('```json\n{"correct": false, "corrected": "He gave up.", "explanation": "Passado."}\n```'),
    {correct: false, corrected: 'He gave up.', explanation: 'Passado.'});
  assert.equal(parseWriting('{"correct": tru'), null);
  assert.equal(parseWriting('{"corrected": "x", "explanation": "y"}'), null);
  assert.equal(parseWriting('{"correct": true, "explanation": "y"}'), null);
  assert.deepEqual(parseWriting('{"correct": true, "corrected": "Ok."}'), {correct: true, corrected: 'Ok.', explanation: ''});
});
