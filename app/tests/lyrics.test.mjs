import test from 'node:test';
import assert from 'node:assert/strict';
import {parseLrc, plainToLines, isLrc, cleanVideoTitle, rankResults, matchByDuration, MATCH_TOLERANCE, captionsToLrc, lyricsToPart, shiftTimes} from '../src/domain/lyrics.mjs';

test('parseLrc ignora metadados e linhas vazias', () => {
  assert.deepEqual(parseLrc('[ar:X]\n[00:01.50] Hello\n[00:03.00]\n[00:04.00] ♪\n[00:05.25]World'),
    [{start: 1.5, text: 'Hello'}, {start: 5.25, text: 'World'}]);
});

test('parseLrc expande várias marcas e ordena', () => {
  const r = parseLrc('[00:10.00][00:02.00]Chorus\n[00:05.00]Verse');
  assert.deepEqual(r.map(l => l.start), [2, 5, 10]);
  assert.deepEqual(r.map(l => l.text), ['Chorus', 'Verse', 'Chorus']);
});

test('parseLrc aceita mm:ss sem centésimos e [m:ss.xxx]', () => {
  assert.deepEqual(parseLrc('[1:02]A\n[01:03.123]B').map(l => l.start), [62, 63.123]);
});

test('isLrc reconhece marcas de tempo', () => {
  assert.equal(isLrc('[00:01.00]a'), true);
  assert.equal(isLrc('just words'), false);
});

test('plainToLines: uma linha não vazia por verso, sem tempo', () => {
  assert.deepEqual(plainToLines('One\n\n  Two  \n'), [{start: null, text: 'One'}, {start: null, text: 'Two'}]);
});

test('cleanVideoTitle tira os enfeites do título do YouTube', () => {
  assert.equal(cleanVideoTitle('Hillsong UNITED - Oceans (Where Feet May Fail) (Official Lyric Video) HD'), 'Hillsong UNITED - Oceans (Where Feet May Fail)');
  assert.equal(cleanVideoTitle('Coldplay - Yellow (Official Video) ft. Someone | 4K'), 'Coldplay - Yellow');
});

test('rankResults põe os com tempo antes e mantém a ordem', () => {
  const r = rankResults([{id: 1, syncedLyrics: null}, {id: 2, syncedLyrics: '[00:01]a'}, {id: 3, syncedLyrics: null}, {id: 4, syncedLyrics: '[00:01]b'}]);
  assert.deepEqual(r.map(x => x.id), [2, 4, 1, 3]);
});

test('rankResults com a duração do vídeo: com tempo primeiro, depois a duração mais próxima; sem duração no fim', () => {
  const r = rankResults([
    {id: 1, syncedLyrics: '[00:01]a', duration: 300},
    {id: 2, syncedLyrics: null, duration: 269},
    {id: 3, syncedLyrics: '[00:01]b', duration: 270},
    {id: 4, syncedLyrics: '[00:01]c', duration: 0},
    {id: 5, syncedLyrics: '[00:01]d', duration: 262},
  ], 273);
  assert.deepEqual(r.map(x => x.id), [3, 5, 1, 4, 2]);
});

test('matchByDuration sugere o primeiro com tempo dentro da tolerância; senão nada', () => {
  assert.equal(MATCH_TOLERANCE, 5);
  const list = [{id: 3, syncedLyrics: 'x', duration: 270}, {id: 2, syncedLyrics: null, duration: 273}];
  assert.equal(matchByDuration(list, 273)?.id, 3);
  assert.equal(matchByDuration(list, 280), null);
  assert.equal(matchByDuration([{id: 2, syncedLyrics: null, duration: 273}], 273), null);
  assert.equal(matchByDuration(list, null), null);
});

test('captionsToLrc: legenda do vídeo vira LRC, limpando marcas de música e linhas vazias', () => {
  const lrc = captionsToLrc([
    {start: 2, text: '[Music]'},
    {start: 9.24, text: '♪ You were the Word  at the beginning ♪'},
    {start: 75.5, text: 'So Jesus You brought\nheaven down'},
    {start: 80, text: '(Instrumental)'},
  ]);
  assert.equal(lrc, '[00:09.24] You were the Word at the beginning\n[01:15.50] So Jesus You brought heaven down');
  assert.deepEqual(parseLrc(lrc).map(l => l.start), [9.24, 75.5]);
});

test('lyricsToPart com tempos reparte as frases do verso', () => {
  const {paragraphs, times} = lyricsToPart([{start: 1, text: 'Hi there. How are you'}, {start: 9, text: 'Fine'}]);
  assert.deepEqual(paragraphs, ['Hi there. How are you', 'Fine']);
  assert.equal(times[0].t[0], 1);
  assert.equal(times[0].t.length, 2);
  assert.ok(times[0].t[1] > 1 && times[0].t[1] < 9);
  assert.deepEqual(times[1].t, [9]);
});

test('lyricsToPart sem tempos devolve times null', () => {
  assert.equal(lyricsToPart(plainToLines('a\nb')).times, null);
});

test('shiftTimes soma o deslocamento sem mexer na entrada', () => {
  const input = [[{t: [1, 2]}], null];
  assert.deepEqual(shiftTimes(input, 2), [[{t: [3, 4]}], null]);
  assert.deepEqual(input, [[{t: [1, 2]}], null]);
  assert.equal(shiftTimes(input, 0), input);
});
