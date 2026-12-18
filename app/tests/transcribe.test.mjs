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
