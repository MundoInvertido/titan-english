import test from 'node:test';
import assert from 'node:assert/strict';
import {planImport} from '../src/data/importer-plan.mjs';

const NOTE = `
![[a.mp3]]
The **demands in** the project.
?
As **demandas no** projeto.
<!--SR:!2026-02-08,37,290-->

![[b.mp3]]
Take your **savor** time.
?
Aproveite o **sabor**.
<!--SR:!2026-02-10,10,250-->

No audio **here**.
?
Sem áudio **aqui**.
`;
const files = [{name: 'Minha nota.md', text: NOTE}, {name: 'Transcrição.md', text: 'Só texto corrido, sem cards.'}];
const audio = new Map([['a.mp3', 1000]]); // b.mp3 ausente

test('contagens batem com o material de teste (3 blocos: 2 com SR, 1 sem)', async () => {
  const plan = await planImport(files, audio, new Set());
  assert.equal(plan.toCreate.length, 3);
  assert.equal(plan.withSchedule, 2);
  assert.equal(plan.notesWithoutCards, 1);
  assert.equal(plan.alreadyThere, 0);
});

test('áudio citado e ausente aparece em missingAudio mas o card ainda é criado', async () => {
  const plan = await planImport(files, audio, new Set());
  assert.deepEqual(plan.missingAudio, ['b.mp3']);
  assert.equal(plan.toCreate.find(c => c.expression === 'savor').audioRef, null);
  assert.equal(plan.toCreate.find(c => c.expression === 'demands in').audioRef, 'a.mp3');
});

test('segunda importação do mesmo material cria zero', async () => {
  const first = await planImport(files, audio, new Set());
  const second = await planImport(files, audio, new Set(first.toCreate.map(c => c.id)));
  assert.equal(second.toCreate.length, 0);
  assert.equal(second.alreadyThere, 3);
});

test('áudio grande demais vira card sem áudio e entra na lista', async () => {
  const plan = await planImport(files, new Map([['a.mp3', 900 * 1024], ['b.mp3', 10]]), new Set());
  assert.deepEqual(plan.bigAudio, ['a.mp3']);
  assert.equal(plan.toCreate.find(c => c.expression === 'demands in').audioRef, null);
});

test('mesma frase repetida na mesma nota entra uma vez só', async () => {
  const plan = await planImport([{name: 'n.md', text: NOTE + NOTE}], audio, new Set());
  assert.equal(plan.toCreate.length, 3);
});
