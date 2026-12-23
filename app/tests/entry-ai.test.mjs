import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseDifference, buildDifferencePrompt, buildEntryPrompt, parseEntry, parseSense} from '../src/domain/entry-ai.mjs';

const raw = {answer: 'Continuar.', pt: ['continuar', 'Continuar', ''], similar: ['carry on'], used: [1, 0, 9],
  senses: [{title: 'continuar', note: '', examples: [{en: 'We went on.', pt: 'Continuamos.', target: 'WENT ON'}, {en: 'Go on!', pt: 'Continue!', target: 'inexistente'}, {en: 'We went on.', pt: 'repetida'}]}]};
test('parseEntry confere e limpa', () => {
  const e = parseEntry('```json\n' + JSON.stringify(raw) + '\n```');
  assert.deepEqual(e.pt, ['continuar']);
  assert.equal(e.senses[0].examples.length, 2);
  assert.equal(e.senses[0].examples[0].target, 'went on');   // como está na frase
  assert.equal('target' in e.senses[0].examples[1], false);
  assert.equal('note' in e.senses[0], false);
  assert.deepEqual(e.used, [0, null, null]);                 // a IA conta a partir de 1; 0 ou fora da lista = null
});
test('parseEntry recusa lição incompleta', () => {
  assert.equal(parseEntry('lixo'), null);
  assert.equal(parseEntry(JSON.stringify({...raw, answer: ''})), null);
  assert.equal(parseEntry(JSON.stringify({...raw, senses: []})), null);
  assert.equal(parseEntry(JSON.stringify({...raw, senses: [{title: 'a', examples: [{en: 'One.', pt: 'Um.'}]}]})), null);
});
test('parseSense', () => {
  assert.deepEqual(parseSense('{"sense": 2}', 3), {sense: 1});
  assert.deepEqual(parseSense('{"sense": 0}', 3), {sense: null});
  assert.equal(parseSense('x', 3), null);
});
test('pedidos', () => {
  const p = buildEntryPrompt('go on', 'phrasal', ['What is going on?']);
  for (const s of ['go on', '1. What is going on?', '"used"', 'frases próprias', 'português do Brasil']) assert.ok(p.includes(s), s);
  assert.ok(buildDifferencePrompt('go on', 'carry on').includes('carry on'));
});
test('parseEntry: sentido descartado não desloca o número usado', () => {
  const ok = t => ({title: t, examples: [{en: `${t} one.`, pt: 'um'}, {en: `${t} two.`, pt: 'dois'}]});
  const e = parseEntry(JSON.stringify({...raw, senses: [ok('a'), {title: 'ruim', examples: []}, ok('c')], used: [3, 2, 1]}));
  assert.deepEqual(e.senses.map(s => s.title), ['a', 'c']);
  assert.deepEqual(e.used, [1, null, 0]);
});
test('parseEntry: parecida sem letras não entra (viraria um endereço inválido)', () => {
  assert.deepEqual(parseEntry(JSON.stringify({...raw, similar: ['…', '-', 'carry on']})).similar, ['carry on']);
});
test('parseEntry: parecida só entre parênteses não entra (quebraria a página)', () => {
  assert.deepEqual(parseEntry(JSON.stringify({...raw, similar: ['(carry on)', 'привет', 'keep on']})).similar, ['keep on']);
});
test('parseDifference: os títulos são os dois termos, na ordem pedida', () => {
  const ex = [{en: 'A one.', pt: 'a'}, {en: 'B two.', pt: 'b'}];
  const d = (...titles) => JSON.stringify({answer: 'x', senses: titles.map(title => ({title, examples: ex}))});
  assert.deepEqual(parseDifference(d('To carry on', 'Go on'), 'go on', 'carry on').senses.map(s => s.title), ['go on', 'carry on']);
  assert.equal(parseDifference(d('go on', 'go on'), 'go on', 'carry on'), null);
  assert.equal(parseDifference(d('go on', 'continuar'), 'go on', 'carry on'), null);
  assert.equal(parseDifference(d('go on'), 'go on', 'carry on'), null);
});
