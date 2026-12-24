import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeWords, compareSpeech, bestAlternative, encodeWav, buildFeedbackPrompt, parseFeedback, geminiAudioRequest, phraseAt} from '../src/domain/speech.mjs';

test('normalizeWords tira marcação, pontuação e caixa', () => {
  assert.deepEqual(normalizeWords('She likes to **savor** every bite!'), ['she', 'likes', 'to', 'savor', 'every', 'bite']);
});

test('normalizeWords expande contrações e escreve números', () => {
  assert.deepEqual(normalizeWords("I didn’t see 2 cats, I'm sure"), ['i', 'did', 'not', 'see', 'two', 'cats', 'i', 'am', 'sure']);
  assert.deepEqual(normalizeWords("can't won't let's"), ['can', 'not', 'will', 'not', 'let', 'us']);
  assert.deepEqual(normalizeWords('mind-boggling'), ['mind', 'boggling']);
  assert.deepEqual(normalizeWords("What's up"), ["what's", 'up']);
});

test('frase idêntica vale 100', () => {
  const r = compareSpeech('Take your time and **savor** the moment.', 'take your time and savor the moment');
  assert.equal(r.score, 100);
  assert.ok(r.words.every(w => w.ok));
  assert.deepEqual(r.extra, []);
});

test('palavra faltando ou trocada baixa a nota', () => {
  const r = compareSpeech('Take your time and savor the moment.', 'take your time and saver the moment');
  assert.deepEqual(r.words.filter(w => !w.ok).map(w => w.word), ['savor']);
  assert.equal(compareSpeech('I am here now', 'i am now').score, 75);
});

test('words guarda a palavra original da frase, com pontuação e caixa', () => {
  const r = compareSpeech('Hello, **World**!', 'hello world');
  assert.deepEqual(r.words.map(w => w.word), ['Hello,', 'World!']);
});

test('ordem diferente só conta a maior sequência comum', () => {
  assert.equal(compareSpeech('one two three four', 'four three two one').score, 25);
});

test('contração dos dois lados', () => {
  assert.equal(compareSpeech("I didn't know", 'I did not know').score, 100);
  assert.equal(compareSpeech('I did not know', "I didn't know").score, 100);
  const r = compareSpeech("I didn't know", 'I did know');
  assert.deepEqual(r.words.map(w => w.ok), [true, false, true]);
});

test('número e por extenso são iguais', () => {
  assert.equal(compareSpeech('I have 3 dogs', 'i have three dogs').score, 100);
});

test('alvo vazio dá 0 sem quebrar', () => {
  assert.deepEqual(compareSpeech('...', 'hello'), {score: 0, words: [], extra: ['hello']});
});

test('bestAlternative escolhe a de maior nota; empate fica com a primeira', () => {
  const r = bestAlternative('savor the moment', ['saver the moment', 'savor the moment']);
  assert.equal(r.heard, 'savor the moment');
  assert.equal(r.score, 100);
  assert.equal(bestAlternative('a b', ['a x', 'x b']).heard, 'a x');
  assert.equal(bestAlternative('a b', []).score, 0);
});

test('encodeWav gera cabeçalho RIFF PCM 16 bits mono', () => {
  const wav = encodeWav(new Int16Array([0, 1, -1, 32767]), 16000);
  assert.equal(wav.length, 44 + 8);
  const text = (a, b) => String.fromCharCode(...wav.subarray(a, b));
  assert.equal(text(0, 4), 'RIFF');
  assert.equal(text(8, 12), 'WAVE');
  assert.equal(text(36, 40), 'data');
  const view = new DataView(wav.buffer);
  assert.equal(view.getUint32(4, true), 36 + 8);
  assert.equal(view.getUint16(22, true), 1);
  assert.equal(view.getUint32(24, true), 16000);
  assert.equal(view.getUint16(34, true), 16);
  assert.equal(view.getUint32(40, true), 8);
  assert.equal(view.getInt16(48, true), -1);
});

test('buildFeedbackPrompt leva frase, IPA e pronúncia e pede JSON', () => {
  const p = buildFeedbackPrompt({sentence: 'Take your time and **savor** it.', ipa: '/teɪk/', pron: 'teik iôr táim'});
  assert.match(p, /Take your time and savor it\./);
  assert.match(p, /\/teɪk\//);
  assert.match(p, /teik iôr táim/);
  assert.match(p, /"score"/);
  assert.match(p, /JSON/);
});

test('parseFeedback lê o JSON, com ou sem cerca de código', () => {
  const body = {score: 72.4, words: [{word: 'savor', ok: false, heard: 'saver', tip: 'sêi-vâr'}, {word: 'the', ok: true}], summary: 'Quase lá.'};
  const r = parseFeedback('```json\n' + JSON.stringify(body) + '\n```');
  assert.deepEqual(r, {score: 72, words: [{word: 'savor', ok: false, heard: 'saver', tip: 'sêi-vâr'}, {word: 'the', ok: true, heard: '', tip: ''}], summary: 'Quase lá.'});
});

test('parseFeedback recusa o que está fora do formato', () => {
  assert.equal(parseFeedback('não sei'), null);
  assert.equal(parseFeedback(JSON.stringify({score: 140, words: [], summary: ''})), null);
  assert.equal(parseFeedback(JSON.stringify({score: 50, words: 'x', summary: ''})), null);
  assert.equal(parseFeedback(JSON.stringify({score: 50, words: [{word: 1, ok: true}], summary: ''})), null);
  assert.equal(parseFeedback(JSON.stringify({score: 50, words: [{word: 'a', ok: 'sim'}], summary: ''})), null);
  assert.equal(parseFeedback(''), null);
});

test('parseFeedback corta listas e campos longos', () => {
  const words = Array.from({length: 60}, () => ({word: 'a'.repeat(500), ok: true}));
  const r = parseFeedback(JSON.stringify({score: 10, words, summary: 'b'.repeat(500)}));
  assert.equal(r.words.length, 40);
  assert.equal(r.words[0].word.length, 200);
  assert.equal(r.summary.length, 200);
});

test('geminiAudioRequest usa cabeçalho, áudio inline e não expõe a chave', () => {
  const {url, init} = geminiAudioRequest({key: 'SEGREDO', model: 'gemini-2.5-flash'}, 'avalie', 'QUJD');
  assert.equal(url, 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent');
  assert.equal(init.method, 'POST');
  assert.equal(init.headers['x-goog-api-key'], 'SEGREDO');
  assert.ok(!url.includes('SEGREDO') && !init.body.includes('SEGREDO'));
  const body = JSON.parse(init.body);
  assert.deepEqual(body.contents[0].parts, [{text: 'avalie'}, {inline_data: {mime_type: 'audio/wav', data: 'QUJD'}}]);
  assert.equal(body.generationConfig.responseMimeType, 'application/json');
});

test('geminiAudioRequest usa o modelo padrão e exige chave', () => {
  assert.match(geminiAudioRequest({key: 'k'}, 'p', 'a').url, /models\/gemini-2\.5-flash:/);
  assert.throws(() => geminiAudioRequest({key: ' '}, 'p', 'a'), e => e.kind === 'key');
});

import {openaiKey, openaiFeedbackRequest, OPENAI_FEEDBACK_MODEL} from '../src/domain/speech.mjs';

test('openaiKey usa a chave da IA de texto, senão a da voz no endereço da OpenAI', () => {
  assert.equal(openaiKey({configs: {openai: {key: ' T '}}, voice: {configs: {openai: {key: 'V'}}}}), 'T');
  assert.equal(openaiKey({configs: {}, voice: {configs: {openai: {key: 'V', baseUrl: ''}}}}), 'V');
  assert.equal(openaiKey({configs: {}, voice: {configs: {openai: {key: 'V', baseUrl: 'https://api.openai.com/v1'}}}}), 'V');
  assert.equal(openaiKey({configs: {}, voice: {configs: {openai: {key: 'V', baseUrl: 'https://outro.exemplo/v1'}}}}), '');
  assert.equal(openaiKey({configs: {}}), '');
});

test('openaiFeedbackRequest manda texto e áudio WAV, com a chave só no cabeçalho', () => {
  const {url, init} = openaiFeedbackRequest('SEGREDO', 'avalie', 'QUJD');
  assert.equal(url, 'https://api.openai.com/v1/chat/completions');
  assert.equal(init.headers.Authorization, 'Bearer SEGREDO');
  assert.ok(!init.body.includes('SEGREDO'));
  const body = JSON.parse(init.body);
  assert.equal(body.model, OPENAI_FEEDBACK_MODEL);
  assert.deepEqual(body.modalities, ['text']);
  assert.deepEqual(body.messages[0].content, [{type: 'text', text: 'avalie'}, {type: 'input_audio', input_audio: {data: 'QUJD', format: 'wav'}}]);
  assert.throws(() => openaiFeedbackRequest('', 'p', 'a'), e => e.kind === 'key');
});

import {buildTranscribePrompt, parseTranscript} from '../src/domain/speech.mjs';

test('buildTranscribePrompt pede transcrição literal em JSON', () => {
  const p = buildTranscribePrompt();
  assert.match(p, /verbatim|literal/i);
  assert.match(p, /"text"/);
});

test('parseTranscript lê {"text"} e recusa o resto', () => {
  assert.equal(parseTranscript('```json\n{"text": " i think so "}\n```'), 'i think so');
  assert.equal(parseTranscript('{"text": ""}'), '');
  assert.equal(parseTranscript('{"texto": "x"}'), null);
  assert.equal(parseTranscript('oi'), null);
  assert.equal(parseTranscript('{"text": "' + 'a'.repeat(900) + '"}').length, 500);
});

import {wordSimilarity, scoreBand, nearlyPerfect} from '../src/domain/speech.mjs';

test('wordSimilarity mede letras em comum', () => {
  assert.equal(wordSimilarity('savor', 'savor'), 1);
  assert.equal(wordSimilarity('savor', 'saver'), 0.8);
  assert.equal(wordSimilarity('the', 'a'), 0);
  assert.equal(wordSimilarity('', ''), 1);
});

test('palavra parecida vira quase, vale meio ponto e guarda o que soou', () => {
  const r = compareSpeech('Take your time and savor the moment.', 'take your time and saver the moment');
  assert.equal(r.score, 93);
  const savor = r.words.find(w => w.word === 'savor');
  assert.deepEqual(savor, {word: 'savor', ok: false, status: 'near', heard: 'saver'});
  assert.deepEqual(r.extra, []);
  assert.equal(r.words[0].status, 'ok');
});

test('palavra diferente continua erro e sobra como extra', () => {
  const r = compareSpeech('I like the cat', 'i like a cat');
  assert.equal(r.words[2].status, 'miss');
  assert.deepEqual(r.extra, ['a']);
  assert.equal(r.score, 75);
});

test('palavra que faltou é erro sem "soou como"', () => {
  const r = compareSpeech('I am here now', 'i am now');
  assert.deepEqual(r.words[2], {word: 'here', ok: false, status: 'miss', heard: ''});
});

test('scoreBand e nearlyPerfect', () => {
  assert.equal(scoreBand(80), 'good');
  assert.equal(scoreBand(79), 'mid');
  assert.equal(scoreBand(60), 'mid');
  assert.equal(scoreBand(59), 'low');
  assert.equal(nearlyPerfect([{status: 'ok'}, {status: 'near'}]), true);
  assert.equal(nearlyPerfect([{status: 'near'}, {status: 'near'}]), false);
  assert.equal(nearlyPerfect([{status: 'ok'}, {status: 'miss'}]), false);
});

test('phraseAt: palavra ou expressão escolhida, sem a pontuação em volta', () => {
  const words = '“Don’t worry — think on your feet,” she said. It cost 3.5 dollars.'.split(' ');
  assert.equal(phraseAt(words, 0, 0), 'Don’t');
  assert.equal(phraseAt(words, 3, 6), 'think on your feet');
  assert.equal(phraseAt(words, 6, 3), 'think on your feet');
  assert.equal(phraseAt(words, 1, 3), 'worry think');
  assert.equal(phraseAt(words, 2, 2), '');
  assert.equal(phraseAt(words, 10, 12), 'cost 3.5 dollars'.split(' ').slice(0).join(' '));
});
