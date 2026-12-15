import test from 'node:test';
import assert from 'node:assert/strict';
import {buildTranslationPrompt, parseTranslation} from '../src/domain/gemini-format.mjs';

const good = {translation: 'fingir', examples: [{en: 'He put on an act.', pt: 'Ele fingiu.'}]};

test('parseTranslation aceita JSON puro e JSON em cerca', () => {
  assert.deepEqual(parseTranslation(JSON.stringify(good)), good);
  assert.deepEqual(parseTranslation('```json\n' + JSON.stringify(good) + '\n```'), good);
});

test('parseTranslation recusa texto sem JSON, sem translation e exemplos vazios', () => {
  assert.equal(parseTranslation('desculpe, não consegui'), null);
  assert.equal(parseTranslation(JSON.stringify({examples: good.examples})), null);
  assert.equal(parseTranslation(JSON.stringify({translation: 'x', examples: []})), null);
  assert.equal(parseTranslation(JSON.stringify({translation: 'x', examples: [{en: '', pt: ''}, {en: 'a'}]})), null);
  assert.equal(parseTranslation(''), null);
  assert.equal(parseTranslation(undefined), null);
});

test('parseTranslation limita a 3 exemplos e corta campos longos', () => {
  const many = {translation: 'a'.repeat(500), examples: Array.from({length: 6}, (_, i) => ({en: `e${i}`, pt: `p${i}`}))};
  const out = parseTranslation(JSON.stringify(many));
  assert.equal(out.examples.length, 3);
  assert.equal(out.translation.length, 300);
});

test('buildTranslationPrompt contém a expressão e a frase', () => {
  const p = buildTranslationPrompt('put on an act', 'He tends to put on an act at parties.');
  assert.ok(p.includes('put on an act') && p.includes('at parties'));
  assert.ok(p.includes('JSON'));
});
