import test from 'node:test';
import assert from 'node:assert/strict';
import {TRANSCRIBE_PROMPT, parseTranscript} from '../src/domain/transcribe.mjs';

test('o pedido exige o que foi falado, em inglês, com o segundo de cada trecho', () => {
  assert.match(TRANSCRIBE_PROMPT, /verbatim/i);
  assert.match(TRANSCRIBE_PROMPT, /"start"/);
  assert.match(TRANSCRIBE_PROMPT, /English/);
  assert.match(TRANSCRIBE_PROMPT, /"MM:SS"/);
});

test('parseTranscript lê segundos ou mm:ss, ordena e descarta trechos vazios', () => {
  const text = '```json\n{"lines":[{"start":"1:05","text":" Look to Jesus. "},{"start":3.5,"text":"Hello."},{"start":9,"text":"  "}]}\n```';
  assert.deepEqual(parseTranscript(text), [{start: 3.5, text: 'Hello.'}, {start: 65, text: 'Look to Jesus.'}]);
});

test('parseTranscript aceita hh:mm:ss e uma lista solta', () => {
  assert.deepEqual(parseTranscript('[{"start":"1:00:02","text":"End."}]'), [{start: 3602, text: 'End.'}]);
});

test('parseTranscript: formato errado ou sem fala dá null', () => {
  assert.equal(parseTranscript('não sei'), null);
  assert.equal(parseTranscript('{"lines":[]}'), null);
  assert.equal(parseTranscript('{"lines":[{"start":"x","text":"Hi"}]}'), null);
});

import {SEGMENT, segmentPrompt, placeSegment} from '../src/domain/transcribe.mjs';

test('trechos de 10 minutos; o pedido do trecho diz o intervalo e pede tempo desde o início do vídeo', () => {
  assert.equal(SEGMENT, 600);
  const p = segmentPrompt(600, 1200);
  assert.match(p, /10:00/);
  assert.match(p, /20:00/);
  assert.match(p, /beginning of the full video/);
});

test('placeSegment: tempos contados do trecho viram tempos do vídeo; o que ficou antes do trecho sai', () => {
  assert.deepEqual(placeSegment([{start: 2, text: 'A.'}, {start: 30, text: 'B.'}], 600),
    [{start: 602, text: 'A.'}, {start: 630, text: 'B.'}]);
  assert.deepEqual(placeSegment([{start: 590, text: 'Repetida.'}, {start: 605, text: 'C.'}], 600),
    [{start: 605, text: 'C.'}]);
  assert.deepEqual(placeSegment([{start: 0, text: 'Início.'}], 0), [{start: 0, text: 'Início.'}]);
});
