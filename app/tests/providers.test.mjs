import test from 'node:test';
import assert from 'node:assert/strict';
import {PROVIDERS, chatEndpoint, validateConfig, chatComplete} from '../src/domain/providers.mjs';

test('a lista traz os provedores previstos', () => {
  assert.deepEqual(PROVIDERS.map(p => p.id), ['firebase', 'openai', 'gemini', 'openrouter', 'deepseek', 'groq', 'custom']);
});

test('chatEndpoint não duplica /chat/completions', () => {
  assert.equal(chatEndpoint('https://a/v1/'), 'https://a/v1/chat/completions');
  assert.equal(chatEndpoint('https://a/v1/chat/completions'), 'https://a/v1/chat/completions');
});

test('validateConfig exige chave e https no endereço próprio, e aceita http://localhost', () => {
  assert.equal(validateConfig('firebase', {}), null);
  assert.match(validateConfig('openai', {key: ' ', model: 'm'}), /chave/i);
  assert.match(validateConfig('custom', {baseUrl: 'http://exemplo.com/v1', model: 'm'}), /https/);
  assert.match(validateConfig('custom', {baseUrl: 'http://localhost.mal.com/v1', model: 'm'}), /https/);
  assert.equal(validateConfig('custom', {baseUrl: 'http://localhost:11434/v1', model: 'm'}), null);
  assert.match(validateConfig('openai', {key: 'k', model: ''}), /modelo/i);
});

test('chatComplete manda a chave só ao endereço do provedor e remove <think>', async () => {
  let seen;
  const f = async (url, init) => { seen = {url, init}; return {ok: true, status: 200, json: async () => ({choices: [{message: {content: '<think>x</think> {"a":1}'}}]})}; };
  // baseUrl enviado pelo chamador é ignorado em provedor pronto
  const out = await chatComplete('openai', {key: 'segredo', model: 'm', baseUrl: 'https://mal.example'}, 'oi', f);
  assert.equal(out, '{"a":1}');
  assert.equal(seen.url, 'https://api.openai.com/v1/chat/completions');
  assert.equal(seen.init.headers.Authorization, 'Bearer segredo');
});

test('chatComplete não mostra a chave nos erros', async () => {
  const bad = status => async () => ({ok: false, status, json: async () => ({error: {message: 'Incorrect API key: segredo'}})});
  for (const status of [401, 429, 500]) {
    await assert.rejects(chatComplete('openai', {key: 'segredo', model: 'm'}, 'oi', bad(status)), e => !e.message.includes('segredo') && e.message.length > 0);
  }
  await assert.rejects(chatComplete('openai', {key: 'segredo', model: 'm'}, 'oi', async () => { throw new Error('segredo'); }), e => !e.message.includes('segredo'));
});
