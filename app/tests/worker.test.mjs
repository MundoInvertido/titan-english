import test from 'node:test';
import assert from 'node:assert/strict';
import {handle} from '../../worker/src/handler.mjs';

const ORIGIN = 'http://localhost:5173';
const req = (v, origin = ORIGIN, method = 'GET') =>
  new Request(`https://w.example/legenda?v=${v}`, {method, headers: origin ? {Origin: origin} : {}});
const json = body => new Response(JSON.stringify(body), {headers: {'content-type': 'application/json'}});
const player = tracks => json({playabilityStatus: {status: 'OK'}, videoDetails: {title: 'Sermão'},
  captions: {playerCaptionsTracklistRenderer: {captionTracks: tracks}}});
const fakeFetch = (tracks, fail = false) => async url => {
  if (fail) throw new Error('rede');
  if (String(url).includes('/player')) return player(tracks);
  return json({events: [{tStartMs: 2960, segs: [{utf8: 'God was very kind'}]}, {tStartMs: 10780, segs: [{utf8: 'Something came alive.'}]}]});
};
const noLibrary = async () => { throw new Error('sem biblioteca'); };

test('legenda manual em inglês pelo pedido direto', async () => {
  const r = await handle(req('JHdB1dYAteA'), {fetch: fakeFetch([{languageCode: 'en', baseUrl: 'https://yt/t?x=1'}]), library: noLibrary});
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('access-control-allow-origin'), ORIGIN);
  assert.deepEqual(await r.json(), {videoId: 'JHdB1dYAteA', title: 'Sermão', lang: 'en', kind: 'manual',
    lines: [{start: 2.96, text: 'God was very kind'}, {start: 10.78, text: 'Something came alive.'}]});
});

test('sem legenda em inglês: 404 com mensagem', async () => {
  const r = await handle(req('JHdB1dYAteA'), {fetch: fakeFetch([{languageCode: 'pt', baseUrl: 'x'}]), library: noLibrary});
  assert.equal(r.status, 404);
  assert.equal((await r.json()).error, 'Este vídeo não tem legenda em inglês.');
});

test('pedido direto falha e a biblioteca socorre', async () => {
  const library = async () => [{text: 'Hi &amp; there', offset: 2960}, {text: 'Bye', offset: 4000}];
  const r = await handle(req('JHdB1dYAteA'), {fetch: fakeFetch([], true), library});
  assert.equal(r.status, 200);
  const body = await r.json();
  assert.deepEqual(body.lines, [{start: 2.96, text: 'Hi & there'}, {start: 4, text: 'Bye'}]);
  assert.equal(body.kind, 'unknown');
});

test('os dois falham: 502', async () => {
  const r = await handle(req('JHdB1dYAteA'), {fetch: fakeFetch([], true), library: noLibrary, pause: 0});
  assert.equal(r.status, 502);
  const body = await r.json();
  assert.match(body.error, /cole a transcrição/);
  assert.match(body.detail, /6 tentativas; direto: rede \| biblioteca: sem biblioteca/);
});

test('origem fora da lista: 403; id inválido: 400; preflight', async () => {
  const deps = {fetch: fakeFetch([]), library: noLibrary};
  assert.equal((await handle(req('JHdB1dYAteA', 'https://evil.example'), deps)).status, 403);
  assert.equal((await handle(req('JHdB1dYAteA', null), deps)).status, 403);
  const bad = await handle(req('abc'), deps);
  assert.equal(bad.status, 400);
  assert.equal((await bad.json()).error, 'Link do YouTube inválido.');
  const pre = await handle(req('JHdB1dYAteA', 'https://mundoinvertido.github.io', 'OPTIONS'), deps);
  assert.equal(pre.status, 204);
  assert.equal(pre.headers.get('access-control-allow-origin'), 'https://mundoinvertido.github.io');
});

test('YouTube recusa as primeiras vezes: o servidor tenta de novo e entrega', async () => {
  let calls = 0;
  const flaky = async url => {
    if (String(url).includes('/player') && ++calls < 4) return json({playabilityStatus: {status: 'LOGIN_REQUIRED', reason: 'bot'}});
    return fakeFetch([{languageCode: 'en', baseUrl: 'https://yt/t?x=1'}])(url);
  };
  const r = await handle(req('JHdB1dYAteA'), {fetch: flaky, library: noLibrary, tries: 6, pause: 0});
  assert.equal(r.status, 200);
  assert.equal(calls, 4);
});

test('recusa em todas as tentativas: 502 depois do limite', async () => {
  let calls = 0;
  const refuse = async () => { calls++; return json({playabilityStatus: {status: 'LOGIN_REQUIRED', reason: 'bot'}}); };
  const r = await handle(req('JHdB1dYAteA'), {fetch: refuse, library: noLibrary, tries: 3, pause: 0});
  assert.equal(r.status, 502);
  assert.equal(calls, 3);
});
