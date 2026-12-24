import test from 'node:test';
import assert from 'node:assert/strict';
import {parseGoogle, parseMyMemory, quickTranslate, spotIn, parseMarked, translateSpot, nearTarget} from '../src/domain/quick-translate.mjs';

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

const PARA = 'Social skills are skills like any other. In the end you have to practice to really get things down. You’ve probably socialized less.';
const at = (p, t) => spotIn(p, p.indexOf(t), p.indexOf(t) + t.length);
const said = text => ok([[[text, '']]]);
const queryOf = url => new URL(url).searchParams.get('q');

test('spotIn separa o trecho da frase em que ele está', () => {
  assert.deepEqual(at(PARA, 'get things down'), {before: 'In the end you have to practice to really ', text: 'get things down', after: '.'});
});

test('spotIn junta as frases quando o trecho passa de uma para outra', () => {
  assert.deepEqual(at('One here. Two there. Three.', 'here. Two'), {before: 'One ', text: 'here. Two', after: ' there.'});
});

test('spotIn fica sem contexto quando o trecho já é a frase inteira', () => {
  assert.deepEqual(at(PARA, 'Social skills are skills like any other'), {before: '', text: 'Social skills are skills like any other', after: ''});
});

test('spotIn fica sem contexto se a frase não cabe no pedido ou já tem colchetes', () => {
  assert.equal(at('word '.repeat(250) + 'target here', 'target').before, '');
  assert.equal(at('See [1] and get it now', 'get it').before, '');
});

test('parseMarked separa o sentido do resto da frase', () => {
  assert.deepEqual(parseMarked('para realmente [[ entender as coisas ]].'), {before: 'para realmente ', target: 'entender as coisas', after: '.'});
});

test('parseMarked recusa marca perdida, vazia, quebrada ou repetida', () => {
  for (const t of ['Não aguento mais.', 'a [[ ]] b', 'a [[b c', 'a ]]b[[ c', '[[a]] e [[b]]']) assert.equal(parseMarked(t), null, t);
});

test('translateSpot pede a frase marcada e devolve o sentido com a frase', async () => {
  const f = route(said('No final, praticar para [[entender as coisas]].'), ok(memory));
  assert.deepEqual(await translateSpot(at(PARA, 'get things down'), f), {
    translation: 'entender as coisas', source: 'google', sentence: {before: 'No final, praticar para ', target: 'entender as coisas', after: '.'}
  });
  assert.deepEqual(f.calls.map(queryOf), ['In the end you have to practice to really [[get things down]].']);
});

test('translateSpot com a marca perdida mostra a frase e avisa que o sentido é do trecho sozinho', async () => {
  const f = async url => said(queryOf(url).includes('[[') ? 'Não aguento mais esse barulho.' : 'aguentar')();
  assert.deepEqual(await translateSpot(at("I can't put up with this noise anymore.", 'put up with'), f), {
    translation: 'aguentar', source: 'google', alone: true, sentence: {before: 'Não aguento mais esse barulho.', target: '', after: ''}
  });
});

test('translateSpot com o Google fora do ar usa a reserva só com o trecho', async () => {
  const f = route(fail, ok(memory));
  assert.deepEqual(await translateSpot(at(PARA, 'get things down'), f), {translation: 'olá', source: 'mymemory', alone: true});
  assert.equal(queryOf(f.calls.at(-1)), 'get things down');
});

test('translateSpot sem contexto traduz o trecho em um pedido, sem aviso', async () => {
  const f = route(said('Olá.'), ok(memory));
  assert.deepEqual(await translateSpot({before: '', text: 'Hello', after: ''}, f), {translation: 'Olá.', source: 'google'});
  assert.equal(f.calls.length, 1);
});

test('nearTarget corta o começo longo numa palavra, para o destaque ficar à vista', () => {
  assert.equal(nearTarget('curto ', 20), 'curto ');
  assert.equal(nearTarget('Os conselhos podem ajudar o processo a ', 20), '… o processo a ');
});

test('parseMarked aceita a marca que voltou com um colchete a menos', () => {
  assert.deepEqual(parseMarked('Eles [[reconciliaram-se] depois.'), {before: 'Eles ', target: 'reconciliaram-se', after: ' depois.'});
});

test('translateSpot não deixa colchete sobrando na frase', async () => {
  const f = async url => said(queryOf(url).includes('[[') ? 'O que você está fazendo]?' : 'até')();
  assert.equal((await translateSpot(at('What are you up to?', 'up to'), f)).sentence.before, 'O que você está fazendo?');
});
