import test from 'node:test';
import assert from 'node:assert/strict';
import {parseGoogle, parseMyMemory, quickTranslate} from '../src/domain/quick-translate.mjs';

const ok = json => async () => ({ok: true, status: 200, json: async () => json});
const google = [[['Olá ', 'Hello '], ['mundo', 'world']]];
const memory = {responseStatus: 200, responseData: {translatedText: 'olá'}};
const route = (g, m) => { const calls = []; const f = async url => { calls.push(url); return url.includes('googleapis') ? g() : m(); }; f.calls = calls; return f; };
const fail = async () => ({ok: false, status: 429, json: async () => ({})});

test('parseGoogle junta os pedaços e recusa formato estranho', () => {
  assert.equal(parseGoogle(google), 'Olá mundo');
  assert.equal(parseGoogle({a: 1}), null);
  assert.equal(parseGoogle([[]]), null);
});

test('parseMyMemory recusa resposta de erro', () => {
  assert.equal(parseMyMemory(memory), 'olá');
  assert.equal(parseMyMemory({responseStatus: 429, responseData: {translatedText: 'MYMEMORY WARNING'}}), null);
});

test('quickTranslate usa o Google e, se falhar, o MyMemory', async () => {
  assert.deepEqual(await quickTranslate('hello', ok(google)), {translation: 'Olá mundo', source: 'google'});
  const f = route(fail, ok(memory));
  assert.deepEqual(await quickTranslate('hello', f), {translation: 'olá', source: 'mymemory'});
  const g = route(async () => { throw new TypeError('net'); }, ok(memory));
  assert.equal((await quickTranslate('hello', g)).source, 'mymemory');
});

test('quickTranslate não usa MyMemory acima de 500 bytes', async () => {
  const f = route(fail, ok(memory));
  await assert.rejects(quickTranslate('é'.repeat(300), f), /tradu/i);
  assert.equal(f.calls.length, 1);
});

test('quickTranslate recusa texto acima de 1000 caracteres sem chamar a rede', async () => {
  const f = route(ok(google), ok(memory));
  await assert.rejects(quickTranslate('a'.repeat(1001), f), /1000/);
  assert.equal(f.calls.length, 0);
});
