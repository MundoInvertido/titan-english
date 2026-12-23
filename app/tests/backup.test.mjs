import test from 'node:test';
import assert from 'node:assert/strict';
import {buildBackupJson, parseBackup, packParts, unpackPart} from '../src/data/backup-format.mjs';

const data = {
  cards: [{id: 'c1', front: 'a **b**', back: 'x', srs: {due: '2026-01-01T00:00:00.000Z'}}],
  reviews: [{id: 'r1', cardId: 'c1', reviewedAt: '2026-12-15T10:00:00.000Z'}],
  audio: [{id: 'c1', mp3: 'AAEC'}]
};

test('ida e volta preserva cards, revisões e áudio', () => {
  const back = parseBackup(buildBackupJson(data, 123));
  assert.deepEqual(back.cards, data.cards);
  assert.deepEqual(back.reviews, data.reviews);
  assert.deepEqual(back.audio, data.audio);
  assert.equal(back.createdAt, 123);
});

test('arquivo com formato desconhecido é recusado com mensagem', () => {
  assert.throws(() => parseBackup('{"format":"outro"}'), /Formato de backup desconhecido/);
  assert.throws(() => parseBackup('isso não é json'), /não é um backup/);
});

test('backup incompleto ou com card inválido é recusado', () => {
  assert.throws(() => parseBackup(JSON.stringify({format: 'titan-english-backup@1', cards: [], reviews: []})), /incompleto/);
  assert.throws(() => parseBackup(buildBackupJson({...data, cards: [{id: 1}]})), /card inválido/);
});

test('restaurar usa os mesmos ids, então não duplica', () => {
  const a = parseBackup(buildBackupJson(data));
  const b = parseBackup(buildBackupJson(data));
  assert.deepEqual(a.cards.map(c => c.id), b.cards.map(c => c.id));
});

test('arquivo de importação mantém o modo; sem modo é restauração', () => {
  assert.equal(parseBackup(buildBackupJson(data, 1, 'import')).mode, 'import');
  assert.equal(parseBackup(buildBackupJson(data)).mode, 'restore');
});

test('backup antigo sem decks continua válido e traz decks vazios; backup novo preserva decks', () => {
  const old = JSON.stringify({format: 'titan-english-backup@1', createdAt: 1, cards: [], reviews: [], audio: []});
  assert.deepEqual(parseBackup(old).decks, []);
  const withDecks = parseBackup(buildBackupJson({cards: [], reviews: [], audio: [], decks: [{id: 'note-1', title: 'A'}]}));
  assert.equal(withDecks.decks[0].id, 'note-1');
});

test('backup antigo sem texts/highlights traz listas vazias; novo preserva', () => {
  const old = JSON.stringify({format: 'titan-english-backup@1', createdAt: 1, cards: [], reviews: [], audio: []});
  const o = parseBackup(old);
  assert.deepEqual([o.texts, o.highlights], [[], []]);
  const n = parseBackup(buildBackupJson({cards: [], reviews: [], audio: [], texts: [{id: 't', title: 'T', parts: [['a']]}], highlights: [{id: 'h', text: 'x'}]}));
  assert.equal(n.texts[0].parts[0][0], 'a');
  assert.equal(n.highlights[0].id, 'h');
});

test('ida e volta preserva o vídeo e os tempos das partes', () => {
  const texts = [{id: 't1', title: 'Sermão', video: {id: 'JHdB1dYAteA', lang: 'en', kind: 'manual'}, parts: [['Hi. Bye.']], partTimes: [[{t: [0, 3]}]]}];
  const back = parseBackup(buildBackupJson({...data, texts}, 1));
  assert.deepEqual(back.texts, texts);
});

test('backup antigo sem lessons traz lista vazia; novo preserva', () => {
  assert.deepEqual(parseBackup(buildBackupJson(data)).lessons, []);
  const back = parseBackup(buildBackupJson({...data, lessons: [{id: 'a1-greetings', status: 'seen'}]}));
  assert.deepEqual(back.lessons, [{id: 'a1-greetings', status: 'seen'}]);
});

test('partes de livro e de vídeo voltam iguais do backup; texto comum não ganha campos', () => {
  const book = [{n: 1, paragraphs: ['b']}, {n: 0, paragraphs: ['a'], format: [{para: 0, kind: 'h1'}]}];
  const packed = packParts(book);
  assert.deepEqual(packed, {parts: [['a'], ['b']], partFormats: [[{para: 0, kind: 'h1'}], null]});
  assert.deepEqual([0, 1].map(i => unpackPart(packed, i)), [book[1], book[0]]);
  const video = [{n: 0, paragraphs: ['a'], times: [{t: [1]}]}];
  assert.deepEqual(unpackPart(packParts(video), 0), video[0]);
  assert.deepEqual(packParts([{n: 0, paragraphs: ['a']}]), {parts: [['a']]});
});
