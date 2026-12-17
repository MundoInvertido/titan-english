import test from 'node:test';
import assert from 'node:assert/strict';
import {buildTranslationPrompt, parseTranslation} from '../src/domain/gemini-format.mjs';

const good = {translation: 'fingir', examples: [{en: 'He put on an act.', pt: 'Ele fingiu.', pron: '', ipa: ''}], pronunciation: '', ipa: ''};

test('parseTranslation aceita JSON puro e JSON em cerca', () => {
  const {pronunciation, ipa, ...bare} = {...good, examples: [{en: 'He put on an act.', pt: 'Ele fingiu.'}]};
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
  const out = parseTranslation(JSON.stringify({translation: 'fingir', examples: [{en: 'He put on an act.', pt: 'Ele fingiu.'}], pronunciation: 'pút on an ékt', ipa: '/pʊt ɒn/'}));
  assert.equal(out.pronunciation, 'pút on an ékt');
  assert.equal(out.ipa, '/pʊt ɒn/');
  assert.equal(parseTranslation(JSON.stringify({translation: 'x', examples: [{en: 'a', pt: 'b'}]})).pronunciation, '');
});

test('buildTranslationPrompt pede pronúncia e IPA', () => {
  const p = buildTranslationPrompt('rough', 'It was rough.');
  assert.ok(p.includes('pronunciation') && p.includes('ipa'));
});

import {cleanPron, buildMoreExamplesPrompt, parseExamples, buildPronunciationPrompt, parsePronunciation, buildAnnotatePrompt, parseAnnotations} from '../src/domain/gemini-format.mjs';

test('buildMoreExamplesPrompt cita expressão, contexto e frases a evitar', () => {
  const p = buildMoreExamplesPrompt('rough', 'The sea was rough.', ['It was rough.', 'A rough day.']);
  assert.ok(p.includes('rough') && p.includes('The sea was rough.') && p.includes('A rough day.') && p.includes('JSON'));
});

test('parseExamples lê a lista, descarta incompletas e limita a 5', () => {
  const many = Array.from({length: 8}, (_, i) => ({en: `e${i}`, pt: `p${i}`}));
  assert.equal(parseExamples(JSON.stringify({examples: many})).length, 5);
  assert.deepEqual(parseExamples('```json\n' + JSON.stringify({examples: [{en: 'a', pt: 'b', pron: 'ei', ipa: '/eɪ/'}, {en: 'x'}]}) + '\n```'), [{en: 'a', pt: 'b', pron: 'ei', ipa: '/eɪ/'}]);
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

test('os pedidos de exemplos pedem a pronúncia de cada frase', () => {
  assert.ok(buildTranslationPrompt('rough', 'x').includes('"pron"'));
  assert.ok(buildMoreExamplesPrompt('rough', 'x', []).includes('"pron"'));
});

test('parseTranslation guarda a pronúncia de cada exemplo', () => {
  const out = parseTranslation(JSON.stringify({translation: 'x', examples: [{en: 'It is rough.', pt: 'É difícil.', pron: 'it iz ráf'}]}));
  assert.equal(out.examples[0].pron, 'it iz ráf');
});

test('buildAnnotatePrompt lista as frases e a expressão', () => {
  const p = buildAnnotatePrompt('rough', ['It is rough.', 'A rough day.']);
  assert.ok(p.includes('rough') && p.includes('1. It is rough.') && p.includes('2. A rough day.') && p.includes('JSON'));
});

test('parseAnnotations devolve uma entrada por frase, na ordem', () => {
  const ok = JSON.stringify({items: [{pt: 'É difícil.', pron: 'it iz ráf'}, {pt: 'Um dia difícil.', pron: 'a ráf dei'}]});
  assert.deepEqual(parseAnnotations(ok, 2), [{pt: 'É difícil.', pron: 'it iz ráf', ipa: ''}, {pt: 'Um dia difícil.', pron: 'a ráf dei', ipa: ''}]);
  assert.deepEqual(parseAnnotations(JSON.stringify({items: [{pron: 'a', ipa: '/a/'}]}), 2), [{pt: '', pron: 'a', ipa: '/a/'}, {pt: '', pron: '', ipa: ''}]);
  assert.equal(parseAnnotations('nada', 2), null);
  assert.equal(parseAnnotations(JSON.stringify({items: []}), 2), null);
});

test('os pedidos pedem IPA da frase e a expressão marcada com ** no português', () => {
  const t = buildTranslationPrompt('rough', 'x');
  const m = buildMoreExamplesPrompt('rough', 'x', []);
  const a = buildAnnotatePrompt('rough', ['It is rough.']);
  for (const p of [t, m, a]) assert.ok(p.includes('"ipa"') && p.includes('**'), p);
});

test('parseTranslation guarda IPA e destaque do exemplo', () => {
  const out = parseTranslation(JSON.stringify({translation: 'x', examples: [{en: 'It is rough.', pt: 'É **difícil**.', pron: 'it iz ráf', ipa: '/ɪt ɪz rʌf/'}]}));
  assert.equal(out.examples[0].ipa, '/ɪt ɪz rʌf/');
  assert.equal(out.examples[0].pt, 'É **difícil**.');
});

test('cleanPron aceita só letras e acentos do português', () => {
  assert.equal(cleanPron('uatéver difarent mins'), 'uatéver difarent mins');
  assert.equal(cleanPron("dei ól tend tu dis end."), 'dei ól tend tu dis end.');
  assert.equal(cleanPron('xi ʎɪcáidəd tu implói'), '');
  assert.equal(cleanPron('uétivär difãrãt'), '');
  assert.equal(cleanPron('ˈimplói'), '');
  assert.equal(cleanPron(''), '');
});

test('as leituras descartam pronúncia com símbolos fora do português', () => {
  const ex = JSON.parse(JSON.stringify({translation: 'x', examples: [{en: 'a', pt: 'b', pron: 'ʎɪ bad', ipa: '/a/'}, {en: 'c', pt: 'd', pron: 'si dói'}]}));
  const out = parseTranslation(JSON.stringify(ex));
  assert.equal(out.examples[0].pron, '');
  assert.equal(out.examples[1].pron, 'si dói');
  assert.equal(parseAnnotations(JSON.stringify({items: [{pt: 'a', pron: 'ɪ', ipa: '/a/'}]}), 1)[0].pron, '');
});

test('os pedidos proíbem símbolos do IPA na pronúncia e dão exemplo', () => {
  for (const p of [buildTranslationPrompt('rough', 'x'), buildMoreExamplesPrompt('rough', 'x', []), buildAnnotatePrompt('rough', ['a'])]) {
    assert.ok(p.includes('SOMENTE letras e acentos do português') && p.includes('uatéver'), p);
  }
});
