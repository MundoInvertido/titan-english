import test from 'node:test';
import assert from 'node:assert/strict';
import {explainTarget, explainLabel, buildCardExplainPrompt, parseCardExplain} from '../src/domain/explain.mjs';

const full = {
  meaning: 'Aguentar algo chato.', usage: 'Informal, do dia a dia.',
  examples: [{en: 'I **put up with** it.', pt: 'Eu **aguento** isso.'}, {en: 'She puts up with him.', pt: 'Ela o aguenta.'}],
  caution: 'Não confunda com put up.'
};

test('explainTarget usa a expressão do card ou o negrito da frente', () => {
  assert.equal(explainTarget({expression: ' put up with ', front: 'I put up with it.'}), 'put up with');
  assert.equal(explainTarget({expression: null, front: 'She likes to **savor** it.'}), 'savor');
});

test('explainTarget vazio quando não há expressão ou ela é a frase inteira', () => {
  assert.equal(explainTarget({expression: null, front: 'Look at me.'}), '');
  assert.equal(explainTarget({expression: 'look at me', front: '**Look at me.**'}), '');
  assert.equal(explainTarget({front: undefined}), '');
});

test('explainLabel cita a expressão, a frase ou encurta', () => {
  assert.equal(explainLabel('savor'), 'Explicar “savor” com IA');
  assert.equal(explainLabel(''), 'Explicar a frase com IA');
  assert.equal(explainLabel('a'.repeat(41)), 'Explicar a expressão com IA');
});

test('buildCardExplainPrompt cita expressão, frase e tradução sem **', () => {
  const p = buildCardExplainPrompt('savor', 'She likes to **savor** it.', 'Ela gosta de **saborear**.');
  assert.ok(p.includes('"savor"') && p.includes('"She likes to savor it."') && p.includes('"Ela gosta de saborear."'));
  for (const k of ['meaning', 'usage', 'examples', 'caution']) assert.ok(p.includes(`"${k}"`));
  assert.ok(!buildCardExplainPrompt('', 'Look at me.', '').includes('Expressão estudada'));
});

test('parseCardExplain aceita JSON puro e em cerca, com 2 exemplos', () => {
  assert.deepEqual(parseCardExplain(JSON.stringify(full)), full);
  assert.deepEqual(parseCardExplain('```json\n' + JSON.stringify(full) + '\n```'), full);
  assert.equal(parseCardExplain(JSON.stringify({...full, examples: [...full.examples, full.examples[0]]})).examples.length, 2);
});

test('parseCardExplain exige o sentido e tolera o resto faltando', () => {
  assert.equal(parseCardExplain('desculpe'), null);
  assert.equal(parseCardExplain(undefined), null);
  assert.equal(parseCardExplain(JSON.stringify({...full, meaning: ' '})), null);
  assert.deepEqual(parseCardExplain(JSON.stringify({meaning: 'x', examples: [{en: 'só inglês'}, null], caution: null})), {meaning: 'x', usage: '', examples: [], caution: ''});
});
