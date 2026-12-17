import test from 'node:test';
import assert from 'node:assert/strict';
import {
  VOICE_PROVIDERS, ttsText, speechRequest, pcmFrom, classifyStatus, today, freshUsage, nextVoiceJob, applyOutcome
} from '../src/domain/voice.mjs';

test('VOICE_PROVIDERS na ordem e com limites do plano', () => {
  assert.deepEqual(VOICE_PROVIDERS.map(p => [p.id, p.daily]), [['firebase', 10], ['gemini', 10], ['elevenlabs', null], ['openai', null]]);
  assert.equal(VOICE_PROVIDERS[0].model, 'gemini-3.8-flash-tts');
  assert.equal(VOICE_PROVIDERS[0].voice, 'Kore');
});

test('ttsText tira ** e normaliza espaços', () => {
  assert.equal(ttsText('It was  **rough**\n today.'), 'It was rough today.');
});

test('speechRequest do Gemini usa cabeçalho e não põe a chave na URL', () => {
  const {url, init} = speechRequest('gemini', {key: 'SEGREDO', model: 'gemini-3.8-flash-tts', voice: 'Kore'}, 'Hi.');
  assert.equal(url, 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash-tts:generateContent');
  assert.equal(init.method, 'POST');
  assert.equal(init.headers['x-goog-api-key'], 'SEGREDO');
  const body = JSON.parse(init.body);
  assert.deepEqual(body.generationConfig.responseModalities, ['AUDIO']);
  assert.equal(body.generationConfig.speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName, 'Kore');
  assert.equal(body.contents[0].parts[0].text, 'Hi.');
});

test('speechRequest do ElevenLabs e do OpenAI', () => {
  const e = speechRequest('elevenlabs', {key: 'K', model: 'eleven_multilingual_v2', voice: 'abc'}, 'Hi.');
  assert.equal(e.url, 'https://api.elevenlabs.io/v1/text-to-speech/abc?output_format=mp3_44100_64');
  assert.equal(e.init.headers['xi-api-key'], 'K');
  assert.deepEqual(JSON.parse(e.init.body), {text: 'Hi.', model_id: 'eleven_multilingual_v2'});
  const o = speechRequest('openai', {key: 'K', baseUrl: 'https://api.openai.com/v1/', model: 'gpt-4o-mini-tts', voice: 'alloy'}, 'Hi.');
  assert.equal(o.url, 'https://api.openai.com/v1/audio/speech');
  assert.equal(o.init.headers.Authorization, 'Bearer K');
  assert.deepEqual(JSON.parse(o.init.body), {model: 'gpt-4o-mini-tts', voice: 'alloy', input: 'Hi.', response_format: 'mp3', instructions: 'Speak at the speed of someone teaching another person a new language. Speak in American English.'});
  for (const r of [e, o]) assert.ok(!r.url.includes('K?') && !r.url.includes('key='));
});

test('speechRequest recusa sem chave, sem citar a chave', () => {
  assert.throws(() => speechRequest('elevenlabs', {voice: 'abc'}, 'Hi.'), /chave/i);
  assert.throws(() => speechRequest('gemini', {key: ' '}, 'Hi.'), /chave/i);
});

function wav(rate, samples) {
  const b = new Uint8Array(44 + samples.length * 2);
  const v = new DataView(b.buffer);
  [...'RIFF'].forEach((c, i) => b[i] = c.charCodeAt(0));
  [...'WAVEfmt '].forEach((c, i) => b[8 + i] = c.charCodeAt(0));
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true);
  [...'data'].forEach((c, i) => b[36 + i] = c.charCodeAt(0));
  v.setUint32(40, samples.length * 2, true);
  samples.forEach((s, i) => v.setInt16(44 + i * 2, s, true));
  return b;
}

test('pcmFrom lê WAV: amostras e taxa do cabeçalho', () => {
  const out = pcmFrom(wav(22050, [1, -2, 3, 4]), 'audio/wav');
  assert.equal(out.rate, 22050);
  assert.deepEqual([...out.samples], [1, -2, 3, 4]);
});

test('pcmFrom lê PCM cru com a taxa do tipo, 24000 por padrão', () => {
  const raw = new Uint8Array([1, 0, 255, 255]);
  assert.equal(pcmFrom(raw, 'audio/L16;codec=pcm;rate=16000').rate, 16000);
  const d = pcmFrom(raw, 'audio/L16');
  assert.equal(d.rate, 24000);
  assert.deepEqual([...d.samples], [1, -1]);
});

test('classifyStatus', () => {
  assert.equal(classifyStatus(429), 'quota');
  assert.equal(classifyStatus(401), 'key');
  assert.equal(classifyStatus(403), 'key');
  assert.equal(classifyStatus(402), 'quota');
  assert.equal(classifyStatus(400), 'provider');
  assert.equal(classifyStatus(500), 'provider');
});

test('today usa a data local', () => {
  assert.equal(today(new Date(2026, 11, 17, 23, 59).getTime()), '2026-12-17');
});

test('freshUsage zera na virada do dia e mantém no mesmo dia', () => {
  const u = {day: '2026-12-17', counts: {firebase: 4}, exhausted: ['gemini']};
  assert.deepEqual(freshUsage(u, '2026-12-17'), u);
  assert.deepEqual(freshUsage(u, '2026-12-18'), {day: '2026-12-18', counts: {}, exhausted: []});
  assert.deepEqual(freshUsage(undefined, '2026-12-18'), {day: '2026-12-18', counts: {}, exhausted: []});
});

const card = (id, extra = {}) => ({id, createdAt: Number(id.slice(1)), audioPending: true, audio: false, deleted: false, ...extra});
const empty = () => ({cards: new Set(), providers: new Set()});
const day = '2026-12-17';
const usage = (extra = {}) => ({day, counts: {}, exhausted: [], ...extra});

test('nextVoiceJob escolhe o card pendente mais antigo e o primeiro provedor livre', () => {
  const job = nextVoiceJob([card('c3'), card('c1'), card('c2')], ['firebase', 'elevenlabs'], usage(), day, empty(), 'A', 1000);
  assert.equal(job.card.id, 'c1');
  assert.equal(job.provider, 'firebase');
});

test('nextVoiceJob ignora card apagado, com áudio, não pendente ou pulado', () => {
  const cards = [card('c1', {deleted: true}), card('c2', {audio: true}), card('c3', {audioPending: false}), card('c4'), card('c5')];
  const skip = empty(); skip.cards.add('c4');
  assert.equal(nextVoiceJob(cards, ['firebase'], usage(), day, skip, 'A', 1000).card.id, 'c5');
});

test('nextVoiceJob respeita reserva recente de outro aparelho', () => {
  const cards = [card('c1', {audioClaim: {by: 'B', at: 1000}}), card('c2')];
  assert.equal(nextVoiceJob(cards, ['firebase'], usage(), day, empty(), 'A', 60000).card.id, 'c2');
  assert.equal(nextVoiceJob(cards, ['firebase'], usage(), day, empty(), 'A', 130000).card.id, 'c1');
  assert.equal(nextVoiceJob(cards, ['firebase'], usage(), day, empty(), 'B', 60000).card.id, 'c1');
});

test('nextVoiceJob pula provedor esgotado, no limite do dia ou com chave recusada', () => {
  const cards = [card('c1')];
  assert.equal(nextVoiceJob(cards, ['firebase', 'gemini'], usage({counts: {firebase: 10}}), day, empty(), 'A', 0).provider, 'gemini');
  assert.equal(nextVoiceJob(cards, ['firebase', 'gemini'], usage({exhausted: ['firebase']}), day, empty(), 'A', 0).provider, 'gemini');
  const skip = empty(); skip.providers.add('firebase');
  assert.equal(nextVoiceJob(cards, ['firebase', 'elevenlabs'], usage(), day, skip, 'A', 0).provider, 'elevenlabs');
  assert.equal(nextVoiceJob(cards, ['firebase'], usage({exhausted: ['firebase']}), day, empty(), 'A', 0), null);
  assert.equal(nextVoiceJob(cards, [], usage(), day, empty(), 'A', 0), null);
  assert.equal(nextVoiceJob([], ['firebase'], usage(), day, empty(), 'A', 0), null);
});

test('applyOutcome conta, esgota no limite e na cota, e pula card ou provedor', () => {
  let r = applyOutcome(usage({counts: {firebase: 9}}), day, 'firebase', 'ok');
  assert.deepEqual(r.usage, {day, counts: {firebase: 10}, exhausted: ['firebase']});
  assert.equal(r.skipCard, false); assert.equal(r.skipProvider, false);
  r = applyOutcome(usage(), day, 'elevenlabs', 'ok');
  assert.deepEqual(r.usage.counts, {elevenlabs: 1}); assert.deepEqual(r.usage.exhausted, []);
  r = applyOutcome(usage(), day, 'gemini', 'quota');
  assert.deepEqual(r.usage.exhausted, ['gemini']);
  r = applyOutcome(usage(), day, 'gemini', 'key');
  assert.equal(r.skipProvider, true); assert.equal(r.skipCard, false);
  r = applyOutcome(usage(), day, 'elevenlabs', 'provider');
  assert.equal(r.skipProvider, true); assert.equal(r.skipCard, false);
  r = applyOutcome(usage(), day, 'firebase', 'other');
  assert.equal(r.skipProvider, false); assert.equal(r.skipCard, false);
  for (const o of ['bad-audio']) {
    r = applyOutcome(usage(), day, 'firebase', o);
    assert.equal(r.skipCard, true); assert.deepEqual(r.usage.counts, {});
  }
});

test('applyOutcome começa do zero se o uso guardado é de outro dia', () => {
  const r = applyOutcome({day: '2026-12-16', counts: {firebase: 10}, exhausted: ['firebase']}, day, 'firebase', 'ok');
  assert.deepEqual(r.usage, {day, counts: {firebase: 1}, exhausted: []});
});

import {shouldRun} from '../src/domain/voice.mjs';

test('shouldRun: só com internet, login e 20 s depois do último pedido', () => {
  assert.equal(shouldRun(false, true, 0, 100000), false);
  assert.equal(shouldRun(true, false, 0, 100000), false);
  assert.equal(shouldRun(true, true, 100000, 119000), false);
  assert.equal(shouldRun(true, true, 100000, 120000), true);
  assert.equal(shouldRun(true, true, 0, 1), true);
});

import {pendingAudioCount} from '../src/domain/voice.mjs';

test('pendingAudioCount conta só cards vivos aguardando áudio', () => {
  assert.equal(pendingAudioCount([card('c1'), card('c2', {audio: true}), card('c3', {deleted: true}), card('c4', {audioPending: false})]), 1);
});

import {GEMINI_VOICES, voiceName} from '../src/domain/voice.mjs';

test('voiceName do Gemini aceita só nomes da lista e cai em Kore', () => {
  assert.ok(GEMINI_VOICES.includes('Kore') && GEMINI_VOICES.includes('Puck'));
  assert.equal(voiceName('firebase', 'Puck'), 'Puck');
  assert.equal(voiceName('firebase', 'hi, im fine'), 'Kore');
  assert.equal(voiceName('gemini', ''), 'Kore');
  assert.equal(voiceName('elevenlabs', ''), '21m00Tcm4TlvDq8ikWAM');
  assert.equal(voiceName('elevenlabs', ' abc '), 'abc');
});

test('speechRequest do Gemini não envia nome de voz inválido', () => {
  const body = JSON.parse(speechRequest('gemini', {key: 'K', voice: 'hi, im fine'}, 'Hi.').init.body);
  assert.equal(body.generationConfig.speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName, 'Kore');
});

import {OPENAI_VOICES, OPENAI_TTS_MODELS, DEFAULT_INSTRUCTIONS} from '../src/domain/voice.mjs';

test('listas da OpenAI como no Aloud', () => {
  assert.ok(OPENAI_VOICES.includes('ballad') && OPENAI_VOICES.includes('alloy'));
  assert.deepEqual(OPENAI_TTS_MODELS, ['gpt-4o-mini-tts', 'tts-1', 'tts-1-hd']);
  assert.match(DEFAULT_INSTRUCTIONS, /teaching another person a new language/);
});

test('speechRequest da OpenAI manda instruções só no gpt-4o-mini-tts, com padrão quando vazio', () => {
  const body = c => JSON.parse(speechRequest('openai', {key: 'K', ...c}, 'Hi.').init.body);
  assert.equal(body({model: 'gpt-4o-mini-tts', instructions: 'Slowly.'}).instructions, 'Slowly.');
  assert.equal(body({model: 'gpt-4o-mini-tts'}).instructions, DEFAULT_INSTRUCTIONS);
  assert.equal(body({model: 'tts-1', instructions: 'Slowly.'}).instructions, undefined);
});
