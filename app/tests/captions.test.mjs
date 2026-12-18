import test from 'node:test';
import assert from 'node:assert/strict';
import {youtubeId, parseCaptions, pickTrack, json3ToLines} from '../src/domain/captions.mjs';

test('links do YouTube', () => {
  for (const u of ['https://www.youtube.com/watch?v=JHdB1dYAteA&ab_channel=x', 'https://youtu.be/JHdB1dYAteA?si=1',
    'https://youtube.com/shorts/JHdB1dYAteA', 'https://m.youtube.com/watch?v=JHdB1dYAteA', 'https://www.youtube.com/live/JHdB1dYAteA'])
    assert.equal(youtubeId(u), 'JHdB1dYAteA');
  assert.equal(youtubeId('https://exemplo.com/watch?v=JHdB1dYAteA'), null);
  assert.equal(youtubeId('qualquer coisa'), null);
});

test('SRT e VTT', () => {
  const srt = '1\r\n00:00:01,500 --> 00:00:04,000\r\nGod was very kind\r\nto me.\r\n\r\n2\r\n00:00:04,000 --> 00:00:06,250\r\n<i>Something came alive.</i>\r\n';
  assert.deepEqual(parseCaptions(srt), [{start: 1.5, end: 4, text: 'God was very kind to me.'}, {start: 4, end: 6.25, text: 'Something came alive.'}]);
  assert.deepEqual(parseCaptions('WEBVTT\n\n00:02.000 --> 00:03.000 align:start\nHi'), [{start: 2, end: 3, text: 'Hi'}]);
});

test('transcrição colada do YouTube', () => {
  assert.deepEqual(parseCaptions('0:05\nfirst line\nsecond part\n1:02:03\nlater'),
    [{start: 5, end: 3723, text: 'first line second part'}, {start: 3723, end: null, text: 'later'}]);
  assert.deepEqual(parseCaptions('0:01 same line\n0:03 other'), [{start: 1, end: 3, text: 'same line'}, {start: 3, end: null, text: 'other'}]);
  assert.deepEqual(parseCaptions('só um texto'), []);
});

test('faixa: manual em inglês antes da automática; sem inglês, nada', () => {
  assert.deepEqual(pickTrack([{languageCode: 'en', kind: 'asr', baseUrl: 'a'}, {languageCode: 'en-US', baseUrl: 'b'}]),
    {baseUrl: 'b', lang: 'en-US', kind: 'manual'});
  assert.deepEqual(pickTrack([{languageCode: 'pt', baseUrl: 'x'}, {languageCode: 'en', kind: 'asr', baseUrl: 'a'}]),
    {baseUrl: 'a', lang: 'en', kind: 'asr'});
  assert.equal(pickTrack([{languageCode: 'pt', baseUrl: 'x'}]), null);
  assert.equal(pickTrack(undefined), null);
});

test('json3 vira linhas sem vazias nem repetidas', () => {
  assert.deepEqual(json3ToLines({events: [
    {tStartMs: 1500, segs: [{utf8: 'God was\nvery kind'}]}, {tStartMs: 2000},
    {tStartMs: 3000, segs: [{utf8: 'God was very kind'}]}, {tStartMs: 4000, segs: [{utf8: ' '}]},
    {tStartMs: 5000, segs: [{utf8: 'to '}, {utf8: 'me.'}]}]}),
  [{start: 1.5, text: 'God was very kind'}, {start: 5, text: 'to me.'}]);
  assert.deepEqual(json3ToLines({}), []);
});
