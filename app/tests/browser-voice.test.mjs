import {test} from 'node:test';
import assert from 'node:assert/strict';
import {browserRate, pickEnglishVoice, voiceLang} from '../src/domain/browser-voice.mjs';

const v = (name, lang, extra = {}) => ({name, lang, default: false, localService: true, ...extra});

test('voiceLang troca o sublinhado do Chrome do Android por hífen', () => {
  assert.equal(voiceLang(v('a', 'en_US')), 'en-US');
  assert.equal(voiceLang(v('a', 'pt-BR')), 'pt-BR');
  assert.equal(voiceLang(undefined), '');
});

test('pickEnglishVoice prefere en-US, mesmo escrito en_US', () => {
  const voices = [v('pt', 'pt_BR', {default: true}), v('uk', 'en_GB'), v('us', 'en_US')];
  assert.equal(pickEnglishVoice(voices).name, 'us');
});

test('pickEnglishVoice cai para en-GB e depois para outro inglês', () => {
  assert.equal(pickEnglishVoice([v('pt', 'pt-BR'), v('in', 'en-IN'), v('uk', 'en-GB')]).name, 'uk');
  assert.equal(pickEnglishVoice([v('pt', 'pt-BR'), v('au', 'en-AU')]).name, 'au');
});

test('pickEnglishVoice prefere a voz do aparelho a uma da internet', () => {
  const voices = [v('online', 'en-US', {localService: false}), v('local', 'en-US')];
  assert.equal(pickEnglishVoice(voices).name, 'local');
});

test('pickEnglishVoice devolve null sem voz em inglês ou sem lista', () => {
  assert.equal(pickEnglishVoice([v('pt', 'pt-BR')]), null);
  assert.equal(pickEnglishVoice([]), null);
  assert.equal(pickEnglishVoice(undefined), null);
});

test('browserRate reduz 10% e fica entre 0,5 e 2', () => {
  assert.equal(browserRate(1), 0.9);
  assert.equal(browserRate(0.6), 0.54);
  assert.equal(browserRate(0.4), 0.5);
  assert.equal(browserRate(3), 2);
});
