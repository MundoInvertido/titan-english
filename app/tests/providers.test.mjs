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

import {initialOrder, runChain} from '../src/domain/providers.mjs';

test('chatComplete marca o tipo do erro', async () => {
  const bad = status => async () => ({ok: false, status, json: async () => ({})});
  await assert.rejects(chatComplete('openai', {key: 'k', model: 'm'}, 'oi', bad(429)), e => e.kind === 'quota');
  await assert.rejects(chatComplete('openai', {key: 'k', model: 'm'}, 'oi', bad(401)), e => e.kind === 'key');
  await assert.rejects(chatComplete('openai', {key: 'k', model: 'm'}, 'oi', bad(500)), e => e.kind === 'other');
});

test('initialOrder usa a lista salva ou o provedor antigo com o Firebase de reserva', () => {
  assert.deepEqual(initialOrder({llm: 'groq', order: ['openai', 'firebase']}), ['openai', 'firebase']);
  assert.deepEqual(initialOrder({llm: 'firebase'}), ['firebase']);
  assert.deepEqual(initialOrder({llm: 'groq', order: []}), ['groq', 'firebase']);
  assert.deepEqual(initialOrder({}), ['firebase']);
});

const fail = (kind, message) => Object.assign(new Error(message), {kind});
const configs = {groq: {key: 'k', model: 'm'}, openai: {key: 'k', model: 'm'}};
const fresh = () => ({exhausted: new Map(), notices: []});

test('runChain devolve o primeiro que funciona e pula os mal configurados', async () => {
  const tried = [];
  const out = await runChain(['deepseek', 'groq', 'openai'], configs, async id => { tried.push(id); if (id === 'groq') throw fail('other', 'formato'); return id; }, fresh(), 'd1');
  assert.deepEqual(out, {id: 'openai', value: 'openai'});
  assert.deepEqual(tried, ['groq', 'openai']);
});

test('runChain deixa de lado o provedor sem cota até o dia seguinte', async () => {
  const state = fresh();
  const tried = [];
  const attempt = async id => { tried.push(id); if (id === 'groq' && tried.length === 1) throw fail('quota', 'cota'); return id; };
  await runChain(['groq', 'firebase'], configs, attempt, state, 'd1');
  await runChain(['groq', 'firebase'], configs, attempt, state, 'd1');
  await runChain(['groq', 'firebase'], configs, attempt, state, 'd2');
  assert.deepEqual(tried, ['groq', 'firebase', 'firebase', 'groq']);
});

test('runChain registra aviso de chave recusada e segue', async () => {
  const state = fresh();
  const out = await runChain(['groq', 'firebase'], configs, async id => { if (id === 'groq') throw fail('key', 'Groq recusou a chave.'); return 'ok'; }, state, 'd1');
  assert.equal(out.id, 'firebase');
  assert.deepEqual(state.notices, ['Groq recusou a chave.']);
});

test('runChain lança a mensagem do último erro, ou pede um provedor', async () => {
  await assert.rejects(runChain(['groq', 'openai'], configs, async id => { throw fail('other', `falhou ${id}`); }, fresh(), 'd1'), /falhou openai/);
  await assert.rejects(runChain([], configs, async () => 'x', fresh(), 'd1'), /Escolha ao menos um provedor de IA/);
  await assert.rejects(runChain(['deepseek'], configs, async () => 'x', fresh(), 'd1'), /Escolha ao menos um provedor de IA/);
});
