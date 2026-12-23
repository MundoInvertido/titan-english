import {test} from 'node:test';
import assert from 'node:assert/strict';
import {addFlow, compareFlow, redoFlow} from '../src/domain/entry-flow.mjs';

const m = (textId, sentence) => ({textId, part: 0, para: 0, offset: 0, sentence, target: 'x', sense: null});
const parsed = (used, title = 'novo') => ({answer: 'a', pt: [], senses: [{title}, {title: 'outro'}], similar: [], used});
/** Banco de mentira com as mesmas escritas do Firestore: criar troca tudo, somar e refazer mexem só no que dizem. */
function fakeStore(docs = {}) {
  let clock = 1000;
  return {docs, now: () => clock++,
    read: async id => (docs[id] ? structuredClone(docs[id]) : null),
    create: async (id, e) => { docs[id] = structuredClone(e); },
    addMoments: async (id, moments) => { Object.assign(docs[id].moments, structuredClone(moments)); },
    redo: async (id, lesson, senses, rev) => { Object.assign(docs[id], lesson, {rev}); for (const [k, v] of Object.entries(senses)) docs[id].moments[k].sense = v; }};
}
const gate = () => { let open; const wait = new Promise(r => { open = r; }); return {wait, open}; };

test('criar: a frase recebe o sentido e a lição ganha a data de criação', async () => {
  const s = fakeStore();
  const r = await addFlow(s, {entry: async () => parsed([1])}, 'go on', 'phrasal', [m('A', 'a')]);
  assert.deepEqual(r, {id: 'expr-go-on', created: true});
  assert.equal(s.docs['expr-go-on'].moments.A_0_0_0.sense, 1);
  assert.ok(s.docs['expr-go-on'].born);
});
test('a mesma expressão criada por dois textos ao mesmo tempo fica com as duas frases', async () => {
  const s = fakeStore(), g = gate();
  const slow = addFlow(s, {entry: async () => { await g.wait; return parsed([0]); }, sense: async () => ({sense: 0})}, 'go on', 'phrasal', [m('A', 'a')]);
  await addFlow(s, {entry: async () => parsed([0])}, 'go on', 'phrasal', [m('B', 'b')]);
  g.open();
  assert.equal((await slow).created, false);
  assert.deepEqual(Object.keys(s.docs['expr-go-on'].moments).sort(), ['A_0_0_0', 'B_0_0_0']);
});
test('refazer não perde a frase somada enquanto a IA respondia', async () => {
  const s = fakeStore(), g = gate();
  await addFlow(s, {entry: async () => parsed([0], 'velho')}, 'go on', 'phrasal', [m('A', 'a')]);
  const redo = redoFlow(s, {entry: async () => { await g.wait; return parsed([1]); }}, 'expr-go-on');
  await new Promise(r => setTimeout(r, 5));
  await addFlow(s, {sense: async () => ({sense: 0})}, 'go on', 'phrasal', [m('B', 'b')]);
  g.open(); await redo;
  const e = s.docs['expr-go-on'];
  assert.equal(e.senses[0].title, 'novo');
  assert.equal(e.moments.A_0_0_0.sense, 1);
  assert.equal(e.moments.B_0_0_0.sense, null); // o número era dos sentidos antigos
  assert.equal(e.rev, 1);
});
test('somar uma frase enquanto a lição é refeita não aponta para o sentido antigo', async () => {
  const s = fakeStore(), g = gate();
  await addFlow(s, {entry: async () => parsed([0])}, 'go on', 'phrasal', [m('A', 'a')]);
  const add = addFlow(s, {sense: async () => { await g.wait; return {sense: 1}; }}, 'go on', 'phrasal', [m('B', 'b')]);
  await redoFlow(s, {entry: async () => parsed([1])}, 'expr-go-on');
  g.open(); await add;
  assert.equal(s.docs['expr-go-on'].moments.B_0_0_0.sense, null);
});
test('frase repetida não chama a IA; falha no sentido soma sem número', async () => {
  const s = fakeStore();
  await addFlow(s, {entry: async () => parsed([0])}, 'go on', 'phrasal', [m('A', 'a')]);
  await addFlow(s, {}, 'went on', 'phrasal', [m('A', 'a')]);
  await addFlow(s, {sense: async () => { throw new Error('sem IA'); }}, 'go on', 'phrasal', [m('B', 'b')]);
  assert.equal(s.docs['expr-go-on'].moments.B_0_0_0.sense, null);
});
test('refazer: se a IA falha nada muda; se a lição foi apagada, avisa', async () => {
  const s = fakeStore();
  await addFlow(s, {entry: async () => parsed([0])}, 'go on', 'phrasal', [m('A', 'a')]);
  const before = structuredClone(s.docs);
  await assert.rejects(redoFlow(s, {entry: async () => { throw new Error('sem IA'); }}, 'expr-go-on'), /sem IA/);
  assert.deepEqual(s.docs, before);
  await assert.rejects(redoFlow(s, {entry: async () => { delete s.docs['expr-go-on']; return parsed([0]); }}, 'expr-go-on'), /não existe mais/);
});
test('comparar: cria uma vez e guarda de onde veio', async () => {
  const s = fakeStore(); let calls = 0;
  const ai = {difference: async () => { calls++; return parsed([]); }};
  assert.equal(await compareFlow(s, ai, 'expr-go-on', 'go on', 'carry on'), 'dif-carry-on--go-on');
  await compareFlow(s, ai, 'expr-carry-on', 'carry on', 'go on');
  assert.equal(calls, 1);
  assert.equal(s.docs['dif-carry-on--go-on'].from, 'expr-go-on');
});
