import test from 'node:test';
import assert from 'node:assert/strict';
import {withSlashes, isPending, sentenceOf, markExpression, cardId, buildCards} from '../src/domain/prepare.mjs';

const h = {id: 'h1', text: 'put on an act', context: 'It was late. He tends to Put On An Act at parties! Nobody cared.', translation: 'fingir', pronunciation: 'pút on an ékt', ipa: '/pʊt/'};
const ctx = {deckId: 'd1', title: 'Texto1', now: 5};

test('isPending: só grifos sem card, sem descarte e não apagados', () => {
  assert.equal(isPending({}), true);
  assert.equal(isPending({prepared: ['a']}), false);
  assert.equal(isPending({dismissed: true}), false);
  assert.equal(isPending({deleted: true}), false);
  assert.equal(isPending({prepared: []}), true);
});

test('sentenceOf acha a frase da expressão sem diferenciar maiúsculas', () => {
  assert.equal(sentenceOf(h.context, h.text), 'He tends to Put On An Act at parties!');
});

test('sentenceOf cai no contexto cortado quando a expressão não aparece', () => {
  assert.equal(sentenceOf('abc. def.', 'zzz'), 'abc. def.');
  assert.equal(sentenceOf('x'.repeat(500), 'zzz').length, 300);
});

test('markExpression marca a primeira ocorrência e tolera ausência', () => {
  assert.equal(markExpression('He Put On An Act.', 'put on an act'), 'He **Put On An Act**.');
  assert.equal(markExpression('Nothing here.', 'rough'), 'Nothing here.');
  assert.equal(markExpression('A (b) c', '(b)'), 'A **(b)** c');
});

test('cardId é estável e ignora caixa e espaços extras', () => {
  assert.equal(cardId('h1', 'He  ran.'), cardId('h1', ' he ran. '));
  assert.notEqual(cardId('h1', 'He ran.'), cardId('h1', 'He walked.'));
  assert.notEqual(cardId('h1', 'He ran.'), cardId('h2', 'He ran.'));
});

test('buildCards monta cards completos e descarta vazios e duplicados', () => {
  const cards = buildCards(h, [
    {en: 'He tends to put on an act.', pt: 'fingir'},
    {en: '  ', pt: 'x'},
    {en: 'Stop it.', pt: ''},
    {en: 'he tends to put on an act.', pt: 'fingir'}
  ], ctx);
  assert.equal(cards.length, 1);
  const c = cards[0];
  assert.equal(c.front, 'He tends to **put on an act**.');
  assert.equal(c.back, 'fingir');
  assert.equal(c.expression, 'put on an act');
  assert.equal(c.pronunciation, 'pút on an ékt');
  assert.equal(c.ipa, '/pʊt/');
  assert.equal(c.source, 'Texto: Texto1');
  assert.equal(c.deckId, 'd1');
  assert.equal(c.audio, false);
  assert.equal(c.deleted, false);
  assert.equal(c.createdAt, 5);
  assert.equal(c.id, cardId('h1', 'He tends to put on an act.'));
});

test('buildCards sem pronúncia usa vazio', () => {
  const [c] = buildCards({id: 'h2', text: 'x'}, [{en: 'x y', pt: 'z'}], ctx);
  assert.equal(c.pronunciation, '');
  assert.equal(c.ipa, '');
});

test('buildCards usa a pronúncia da frase e cai na da expressão quando falta', () => {
  const cards = buildCards(h, [{en: 'A put on an act.', pt: 'a', pron: 'a pút on an ékt'}, {en: 'B put on an act.', pt: 'b'}], ctx);
  assert.equal(cards[0].pronunciation, 'a pút on an ékt');
  assert.equal(cards[1].pronunciation, 'pút on an ékt');
});

test('buildCards usa o IPA da frase e cai no da expressão quando falta', () => {
  const cards = buildCards(h, [{en: 'A put on an act.', pt: 'a', ipa: '/a pʊt/'}, {en: 'B put on an act.', pt: 'b'}], ctx);
  assert.equal(cards[0].ipa, '/a pʊt/');
  assert.equal(cards[1].ipa, '/pʊt/');
});

test('withSlashes põe barras no IPA sem mexer no que já as tem', () => {
  assert.equal(withSlashes('rʌf'), '/rʌf/');
  assert.equal(withSlashes(' /rʌf/ '), '/rʌf/');
  assert.equal(withSlashes('[rʌf]'), '[rʌf]');
  assert.equal(withSlashes(''), '');
});

test('buildCards grava o IPA com barras', () => {
  const [c] = buildCards(h, [{en: 'x put on an act', pt: 'y', ipa: 'pʊt'}], ctx);
  assert.equal(c.ipa, '/pʊt/');
});

test('buildCards cria cards sem áudio e marcados como aguardando áudio', () => {
  const [c] = buildCards({id: 'h1', text: 'rough'}, [{en: 'It was rough.', pt: 'Foi difícil.'}], {deckId: 'd', title: 't', now: 1});
  assert.equal(c.audio, false);
  assert.equal(c.audioPending, true);
});

test('buildCards grava pronúncia, IPA e dicas de cada frase', () => {
  const [c] = buildCards({id: 'h3', text: 'x'}, [{en: 'x y', pt: 'z', pron: 'éks uái', ipa: 'ɛks waɪ', notes: '"x" soa como _éks_.'}], ctx);
  assert.equal(c.pronunciation, 'éks uái');
  assert.equal(c.notes, '"x" soa como _éks_.');
});

test('buildCards de vídeo guarda o vídeo e o segundo; sem vídeo, nada muda', () => {
  const [c] = buildCards(h, [{en: 'He tends to put on an act.', pt: 'fingir'}], {...ctx, video: {id: 'JHdB1dYAteA', t: 42}});
  assert.deepEqual(c.video, {id: 'JHdB1dYAteA', t: 42});
  assert.equal(c.source, 'Vídeo: Texto1');
  const [d] = buildCards(h, [{en: 'He tends to put on an act.', pt: 'fingir'}], ctx);
  assert.equal('video' in d, false);
});

test('card de livro guarda o livro e o capítulo', () => {
  const make = chapter => buildCards({id: 'h1', text: 'give up'}, [{en: 'Never give up.', pt: 'Nunca desista.'}], {deckId: 'd', title: 'Emma', now: 1, chapter})[0].source;
  assert.equal(make('Chapter 2'), 'Livro: Emma — Chapter 2');
  assert.equal(make(''), 'Livro: Emma');
  assert.equal(make(undefined), 'Texto: Emma');
});

test('sentenceOf: frase muito longa mantém a expressão', () => {
  const s = sentenceOf('Word ' + 'word '.repeat(90) + 'and carry on then.', 'carry on');
  assert.ok(s.length <= 300 && s.includes('carry on'));
});

test('citação vira card com o trecho inteiro, sem negrito nem expressão', () => {
  const text = 'Long words '.repeat(60).trim() + '.';
  const [c] = buildCards({id: 'h1', text, passage: true}, [{en: text, pt: 'Tradução.'}], {deckId: 'd', title: 'Emma', now: 1, chapter: ''});
  assert.equal(c.front, text);
  assert.equal(c.expression, null);
});
