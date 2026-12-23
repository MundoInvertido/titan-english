// Lições de expressão: criar, somar frases, refazer e comparar. O banco e a IA vêm de fora.
// A IA demora; por isso a lição é lida de novo depois da resposta, e cada escrita mexe só no que mudou.
import {applySenses, differenceId, entryId, momentKey} from './entries.mjs';

/** Frases da pessoa mandadas num pedido de lição. */
const MAX_SENTENCES = 12;
const GONE = 'Esta lição não existe mais.';

/** Soma as frases que a lição ainda não tem. Sem o número do sentido a frase ainda vale: entra sem ele. */
async function addMoments(store, ai, id, old, moments) {
  const fresh = Object.entries(moments).filter(([k]) => !old.moments[k]).map(([k, m]) => [k, {...m}]);
  if (!fresh.length) return;
  for (const [, m] of fresh) m.sense = await ai.sense(old.phrase, old.senses, m.sentence).then(r => r.sense, () => null);
  const now = await store.read(id);
  if (!now) throw new Error(GONE);
  // Refeita nesse meio-tempo: o número era dos sentidos antigos.
  if (now.rev !== old.rev || now.born !== old.born) for (const [, m] of fresh) m.sense = null;
  await store.addMoments(id, Object.fromEntries(fresh));
}

/** Cria a lição da expressão ou, se ela já existe, só soma as frases novas. */
export async function addFlow(store, ai, phrase, category, found) {
  const id = entryId(phrase);
  const moments = Object.fromEntries(found.map(m => [momentKey(m), m]));
  let old = await store.read(id);
  if (!old) {
    const keys = Object.keys(moments).slice(0, MAX_SENTENCES);
    const {used, ...lesson} = await ai.entry(phrase, category, keys.map(k => moments[k].sentence));
    old = await store.read(id); // outro texto pode ter criado a mesma lição
    if (!old) {
      await store.create(id, {phrase, category, ...lesson, moments: applySenses(moments, keys, used), rev: 0, born: store.now()});
      return {id, created: true};
    }
  }
  await addMoments(store, ai, id, old, moments);
  return {id, created: false};
}

/** Troca a explicação e as frases da IA; as frases da pessoa e o progresso ficam. Se a IA falhar, nada muda. */
export async function redoFlow(store, ai, id) {
  const e = await store.read(id);
  if (!e) throw new Error(GONE);
  const keys = Object.keys(e.moments).slice(0, MAX_SENTENCES);
  const {used, ...lesson} = e.category === 'difference'
    ? await ai.difference(e.senses[0].title, e.senses[1].title)
    : await ai.entry(e.phrase, e.category, keys.map(k => e.moments[k].sentence));
  const now = await store.read(id);
  if (!now) throw new Error(GONE);
  const senses = Object.fromEntries(Object.entries(applySenses(now.moments, keys, used)).map(([k, m]) => [k, m.sense]));
  await store.redo(id, lesson, senses, now.rev + 1);
}

/** Lição de diferença entre a expressão e uma parecida; devolve o id. Se já existe, não chama a IA. */
export async function compareFlow(store, ai, from, phrase, other) {
  const id = differenceId(phrase, other);
  if (await store.read(id)) return id;
  const {used: _, ...lesson} = await ai.difference(phrase, other);
  if (!await store.read(id)) await store.create(id, {phrase: `${phrase} × ${other}`, category: 'difference', ...lesson, moments: {}, rev: 0, born: store.now(), from});
  return id;
}
