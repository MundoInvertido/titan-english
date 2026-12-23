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

import {cleanIpa, buildTipsPrompt, parseTips, cleanNotes, cleanPron, buildPronunciationPrompt, parsePronunciation, buildGeneratePrompt, parseGenerate} from '../src/domain/gemini-format.mjs';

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

test('parseTranslation guarda a pronúncia de cada exemplo', () => {
  const out = parseTranslation(JSON.stringify({translation: 'x', examples: [{en: 'It is rough.', pt: 'É difícil.', pron: 'it iz ráf'}]}));
  assert.equal(out.examples[0].pron, 'it iz ráf');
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

test('buildGeneratePrompt cita expressão, frases numeradas, quantidade nova e as regras', () => {
  const p = buildGeneratePrompt('rough', 'The sea was rough.', ['It was rough.', 'A rough day.'], 5);
  for (const s of ['"rough"', 'The sea was rough.', '1. It was rough.', '2. A rough day.', '5 frases novas', '"items"', '"examples"', '"pron"', '"ipa"', '**', 'SOMENTE letras e acentos do português', 'uatéver']) assert.ok(p.includes(s), s);
  assert.ok(!buildGeneratePrompt('rough', 'x', ['It was rough.'], 0).includes('frases novas'));
  assert.ok(!buildGeneratePrompt('rough', 'x', [], 5).includes('Para cada frase abaixo'));
});

test('buildGeneratePrompt pede para não repetir as frases existentes', () => {
  assert.ok(buildGeneratePrompt('rough', 'x', ['It was rough.'], 5).includes('Não repita'));
});

test('parseGenerate lê items e examples e completa items até count', () => {
  const out = parseGenerate('```json\n' + JSON.stringify({items: [{pt: 'Foi **difícil**.', pron: 'it uóz ráf', ipa: '/ɪt wəz rʌf/'}], examples: [{en: 'A rough day.', pt: 'Um dia **difícil**.', pron: 'a ráf dei', ipa: '/ə rʌf deɪ/'}, {en: 'x'}]}) + '\n```', 2);
  assert.deepEqual(out.items, [{pt: 'Foi **difícil**.', pron: 'it uóz ráf', ipa: '/ɪt wəz rʌf/', notes: ''}, {pt: '', pron: '', ipa: '', notes: ''}]);
  assert.deepEqual(out.examples, [{en: 'A rough day.', pt: 'Um dia **difícil**.', pron: 'a ráf dei', ipa: '/ə rʌf deɪ/', notes: ''}]);
});

test('parseGenerate limita a 5 exemplos e descarta pronúncia com símbolos do IPA', () => {
  const many = Array.from({length: 8}, (_, i) => ({en: `e${i}`, pt: `p${i}`, pron: 'ʃi'}));
  const out = parseGenerate(JSON.stringify({examples: many}), 0);
  assert.equal(out.examples.length, 5);
  assert.equal(out.examples[0].pron, '');
  assert.deepEqual(out.items, []);
});

test('parseGenerate devolve null fora do formato ou sem nada útil', () => {
  assert.equal(parseGenerate('nada', 1), null);
  assert.equal(parseGenerate(JSON.stringify({items: [], examples: []}), 1), null);
  assert.equal(parseGenerate(JSON.stringify({}), 0), null);
});

test('buildGeneratePrompt pede dicas de pronúncia em "notes"', () => {
  const p = buildGeneratePrompt('rough', 'x', ['It was rough.'], 5);
  assert.ok(p.includes('"notes"'));
  assert.ok(p.includes('dicas de pronúncia'));
});

test('parseGenerate lê as dicas de items e examples', () => {
  const out = parseGenerate(JSON.stringify({items: [{notes: '"rough" soa como _ráf_.'}], examples: [{en: 'A rough day.', pt: 'Um dia **difícil**.', notes: '- "day" soa como _dêi_.\n\n"a" é fraco.'}]}), 1);
  assert.equal(out.items[0].notes, '"rough" soa como _ráf_.');
  assert.equal(out.examples[0].notes, '"day" soa como _dêi_.\n"a" é fraco.');
});

test('cleanNotes limita a 3 linhas e ignora o que não é texto', () => {
  assert.equal(cleanNotes('a\nb\nc\nd'), 'a\nb\nc');
  assert.equal(cleanNotes(42), '');
});

test('buildTipsPrompt cita a frase sem ** e pede notes, pron e ipa', () => {
  const p = buildTipsPrompt('She likes to **savor** it.', 'Ela gosta de **saborear**.');
  assert.ok(p.includes('"She likes to savor it."'));
  assert.ok(p.includes('"notes"') && p.includes('"pron"') && p.includes('"ipa"'));
});

test('parseTips exige dicas e limpa a pronúncia', () => {
  assert.deepEqual(parseTips(JSON.stringify({notes: '"savor" soa como _sêi-vâr_.', pron: 'xí láiks', ipa: '/ʃi/'})), {notes: '"savor" soa como _sêi-vâr_.', pron: 'xí láiks', ipa: '/ʃi/'});
  assert.equal(parseTips(JSON.stringify({notes: '', pron: 'x'})), null);
  assert.equal(parseTips('nada'), null);
  assert.equal(parseTips(JSON.stringify({notes: 'a', pron: 'ʃi'})).pron, '');
});

test('cleanIpa descarta IPA da tradução em português', () => {
  assert.equal(cleanIpa('/ˈɛsɐ aˈfiʁmaˌsɐ̃w̃/'), '');
  assert.equal(cleanIpa('/ðɪs ˈsteɪtmənt/'), '/ðɪs ˈsteɪtmənt/');
});

test('parseGenerate descarta IPA em português', () => {
  const out = parseGenerate(JSON.stringify({items: [{pt: 'Essa **afirmação**.', ipa: '/ˈɛsɐ aˈfiʁmaˌsɐ̃w̃/'}]}), 1);
  assert.equal(out.items[0].ipa, '');
});

import {buildPassagePrompt, parsePassage} from '../src/domain/gemini-format.mjs';

test('buildGeneratePrompt com pista do livro: título, nota e nenhuma frase de origem vazia', () => {
  const p = buildGeneratePrompt('given in', '', [], 3, {title: 'My Book', note: 'Cedido'});
  assert.ok(p.includes('My Book') && p.includes('Cedido') && p.includes('3 frases novas'));
  assert.ok(!p.includes('Frase de origem'));
  assert.ok(!buildGeneratePrompt('given in', '', [], 3, {title: 'My Book', note: ''}).includes('Anotação'));
  assert.ok(buildGeneratePrompt('given in', 'He had given in.', [], 3).includes('Frase de origem: "He had given in."'));
});

test('citação: pedido com o trecho inteiro e tradução sem corte de 300', () => {
  const text = 'word '.repeat(200).trim();
  const p = buildPassagePrompt(text, 'My Book');
  assert.ok(p.includes(text) && p.includes('My Book'));
  assert.equal(parsePassage(JSON.stringify({pt: 'a'.repeat(900)})).pt.length, 900);
  assert.equal(parsePassage(JSON.stringify({pt: ' '})), null);
  assert.equal(parsePassage('nada'), null);
});
