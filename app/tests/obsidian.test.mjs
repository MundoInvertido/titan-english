import test from 'node:test';
import assert from 'node:assert/strict';
import {parseNote, cardKey, scheduleFromObsidian} from '../src/domain/obsidian.mjs';
import {validateSchedule} from '../src/domain/scheduler.mjs';

const DEMANDS = `
---

![[The-demands-in-the-n-14021756d.mp3]]
The **demands in** the new project are quite challenging.
?
As **demandas no** novo projeto são bastante desafiadoras.
**🔡 *Pronúncia aproximada (em português)*:**
\t**The demands in the new project** – _dâ di-mãnds ín dâ niú pró-djékt_
🔹 Dicas:
- "The demands" pode soar como _dâ di-mãnds_.
- "quite" soa como _kuáit_.
***🔤 IPA:***
\t/ðə dɪˈmændz ɪn ðə nuː ˈprɒdʒɛkt ɑr kwaɪt ˈʧælɪndʒɪŋ/
<!--SR:!2026-02-08,37,290-->



`;

const NO_SR_NO_AUDIO = `
Take your time and **savor** the moment.
?
Aproveite o tempo e **saboreie** o momento.

`;

const ORPHAN = `
---
?
Texto solto sem frase acima.

`;

const INLINE = `
Making quick decisions **will be far less taxing** than analyzing every detail.  ![[Making-quick-decisio-8f30058c.mp3]]?  
Tomar decisões rápidas **será muito menos desgastante** do que analisar cada detalhe.

`;

const CALLOUT = `
> [!Atento]
> - Overthinking is exhausting, so it **will be far less taxing**.![[--Overthinking-is-ex-f177b8c6.mp3]]
?
> - Pensar demais é exaustivo, então será **muito menos desgastante**.
<!--SR:!2026-03-06,83,210-->
`;

test('lê o bloco com ? e extrai frase, tradução, pronúncia, IPA e áudio', () => {
  const {cards, skipped} = parseNote(DEMANDS, 'Love Jesus');
  assert.equal(skipped.length, 0);
  assert.equal(cards.length, 1);
  const c = cards[0];
  assert.equal(c.front, 'The **demands in** the new project are quite challenging.');
  assert.equal(c.back, 'As **demandas no** novo projeto são bastante desafiadoras.');
  assert.equal(c.audioRef, 'The-demands-in-the-n-14021756d.mp3');
  assert.equal(c.ipa, '/ðə dɪˈmændz ɪn ðə nuː ˈprɒdʒɛkt ɑr kwaɪt ˈʧælɪndʒɪŋ/');
  assert.equal(c.expression, 'demands in');
  assert.match(c.notes, /soa como _kuáit_/);
  assert.match(c.pronunciation, /dâ di-mãnds/);
});

test('lê o agendamento', () => {
  const [c] = parseNote(DEMANDS, 'n').cards;
  assert.deepEqual(c.schedule, {due: '2026-02-08', intervalDays: 37, ease: 290});
});

test('bloco sem SR entra como novo e sem áudio entra com audioRef nulo', () => {
  const [c] = parseNote(NO_SR_NO_AUDIO, 'n').cards;
  assert.equal(c.schedule, null);
  assert.equal(c.audioRef, null);
  assert.equal(c.expression, 'savor');
});

test('separador ? sem frase acima vai para skipped com motivo', () => {
  const {cards, skipped} = parseNote(ORPHAN, 'n');
  assert.equal(cards.length, 0);
  assert.equal(skipped.length, 1);
  assert.match(skipped[0].reason, /sem frase/);
});

test('áudio na mesma linha do ? e citação em callout são reconhecidos', () => {
  const a = parseNote(INLINE, 'n').cards[0];
  assert.equal(a.audioRef, 'Making-quick-decisio-8f30058c.mp3');
  assert.equal(a.front, 'Making quick decisions **will be far less taxing** than analyzing every detail.');
  const b = parseNote(CALLOUT, 'n').cards[0];
  assert.equal(b.audioRef, '--Overthinking-is-ex-f177b8c6.mp3');
  assert.match(b.front, /^Overthinking is exhausting/);
  assert.equal(b.schedule.intervalDays, 83);
});

test('vários blocos na mesma nota viram vários cards, cada um com o seu agendamento', () => {
  const {cards} = parseNote(DEMANDS + NO_SR_NO_AUDIO + CALLOUT, 'n');
  assert.equal(cards.length, 3);
  assert.equal(cards[0].schedule.intervalDays, 37);
  assert.equal(cards[1].schedule, null);
  assert.equal(cards[2].schedule.intervalDays, 83);
});

test('a chave não muda ao reordenar os blocos e muda se a frase muda', async () => {
  const a = parseNote(DEMANDS + NO_SR_NO_AUDIO, 'n').cards;
  const b = parseNote(NO_SR_NO_AUDIO + DEMANDS, 'n').cards;
  const keyA = new Set(await Promise.all(a.map(c => cardKey('n', c.front, c.back))));
  const keyB = new Set(await Promise.all(b.map(c => cardKey('n', c.front, c.back))));
  assert.deepEqual([...keyA].sort(), [...keyB].sort());
  assert.notEqual(await cardKey('n', 'a', 'b'), await cardKey('n', 'a changed', 'b'));
  assert.equal((await cardKey('n', 'a', 'b')).length, 20);
});

test('scheduleFromObsidian produz srs válido, com facilidade alta dando dificuldade menor', () => {
  const high = scheduleFromObsidian({due: '2026-02-08', intervalDays: 37, ease: 290});
  const low = scheduleFromObsidian({due: '2026-02-08', intervalDays: 37, ease: 200});
  validateSchedule(high);
  assert.equal(high.due, '2026-02-08T07:00:00.000Z');
  assert.equal(high.scheduled_days, 37);
  assert.equal(high.stability, 37);
  assert.equal(high.state, 2);
  assert.ok(high.difficulty < low.difficulty);
  assert.ok(high.difficulty >= 1 && low.difficulty <= 10);
});

test('"?" solto colado ao agendamento não vira card e o agendamento fica com o card anterior', () => {
  const text = `The **big dog** barked.
?
O **cachorro grande** latiu.
/ʃi traɪd/
?
<!--SR:!2025-12-27,5,229-->

`;
  const {cards, skipped} = parseNote(text, 'n');
  assert.equal(cards.length, 1);
  assert.equal(skipped.length, 0);
  assert.equal(cards[0].schedule.intervalDays, 5);
});
