import test from 'node:test';
import assert from 'node:assert/strict';
import {buildTranslationPrompt, parseTranslation} from '../src/domain/gemini-format.mjs';

const good = {translation: 'fingir', examples: [{en: 'He put on an act.', pt: 'Ele fingiu.'}], pronunciation: '', ipa: ''};

test('parseTranslation aceita JSON puro e JSON em cerca', () => {
  const {pronunciation, ipa, ...bare} = good;
  assert.deepEqual(parseTranslation(JSON.stringify(bare)), good);
  assert.deepEqual(parseTranslation('```json\n' + JSON.stringify(bare) + '\n```'), good);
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

test('parseTranslation lê pronúncia e IPA e tolera ausência', () => {
  const out = parseTranslation(JSON.stringify({...good, pronunciation: 'pút on an ékt', ipa: '/pʊt ɒn/'}));
  assert.equal(out.pronunciation, 'pút on an ékt');
  assert.equal(out.ipa, '/pʊt ɒn/');
  assert.equal(parseTranslation(JSON.stringify({translation: 'x', examples: good.examples})).pronunciation, '');
});

test('buildTranslationPrompt pede pronúncia e IPA', () => {
  const p = buildTranslationPrompt('rough', 'It was rough.');
  assert.ok(p.includes('pronunciation') && p.includes('ipa'));
});

import {buildMoreExamplesPrompt, parseExamples, buildPronunciationPrompt, parsePronunciation} from '../src/domain/gemini-format.mjs';

test('buildMoreExamplesPrompt cita expressão, contexto e frases a evitar', () => {
  const p = buildMoreExamplesPrompt('rough', 'The sea was rough.', ['It was rough.', 'A rough day.']);
  assert.ok(p.includes('rough') && p.includes('The sea was rough.') && p.includes('A rough day.') && p.includes('JSON'));
});

test('parseExamples lê a lista, descarta incompletas e limita a 5', () => {
  const many = Array.from({length: 8}, (_, i) => ({en: `e${i}`, pt: `p${i}`}));
  assert.equal(parseExamples(JSON.stringify({examples: many})).length, 5);
  assert.deepEqual(parseExamples('```json\n' + JSON.stringify({examples: [{en: 'a', pt: 'b'}, {en: 'x'}]}) + '\n```'), [{en: 'a', pt: 'b'}]);
  assert.equal(parseExamples('nada'), null);
  assert.equal(parseExamples(JSON.stringify({examples: []})), null);
  assert.equal(parseExamples(JSON.stringify({})), null);
});

test('parsePronunciation exige ao menos um campo e corta o excesso', () => {
  assert.deepEqual(parsePronunciation(JSON.stringify({pronunciation: 'ráuf', ipa: '/rʌf/'})), {pronunciation: 'ráuf', ipa: '/rʌf/'});
  assert.deepEqual(parsePronunciation(JSON.stringify({pronunciation: 'ráuf'})), {pronunciation: 'ráuf', ipa: ''});
  assert.equal(parsePronunciation(JSON.stringify({pronunciation: '', ipa: ''})), null);
  assert.equal(parsePronunciation('texto solto'), null);
  assert.equal(parsePronunciation(JSON.stringify({pronunciation: 'a'.repeat(500)})).pronunciation.length, 300);
});

test('buildPronunciationPrompt cita a expressão e pede o formato', () => {
  const p = buildPronunciationPrompt('put on an act');
  assert.ok(p.includes('put on an act') && p.includes('pronunciation') && p.includes('ipa'));
});
