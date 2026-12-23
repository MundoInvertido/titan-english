import {getDoc, setDoc, updateDoc} from 'firebase/firestore';
import {lessonDoc, type Entry, type EntryCategory, type LessonDoc, type Moment} from './lessons';
import {acked} from './texts';
import {differenceWithLlm, entryWithLlm, senseWithLlm} from './llm';
import type {ProvidersDoc} from './providers';
import {applySenses, differenceId, entryId, momentKey} from '../domain/entries.mjs';

/** Frases da pessoa mandadas num pedido de lição. */
const MAX_SENTENCES = 12;

/** O Firestore recusa campos undefined (ex.: `t` em texto comum). */
const clean = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

/** A lição como está no banco: a lista da tela pode ainda não ter chegado, e gravar por cima perderia a lição. */
async function liveEntry(id: string): Promise<Entry | null> {
  const d = (await getDoc(lessonDoc(id))).data() as LessonDoc | undefined;
  return d?.entry && !d.deleted ? d.entry : null;
}

function create(id: string, entry: Entry): Promise<unknown> {
  const now = Date.now();
  return acked(setDoc(lessonDoc(id), clean({entry, status: 'seen', openedAt: now, updatedAt: now, deleted: false})));
}

/** Cria a lição da expressão ou, se ela já existe, só soma as frases novas. */
export async function addToLessons(phrase: string, category: Exclude<EntryCategory, 'difference'>, found: Moment[], providers: ProvidersDoc): Promise<{id: string; created: boolean}> {
  const id = entryId(phrase);
  const moments: Record<string, Moment> = Object.fromEntries(found.map(m => [momentKey(m), m]));
  const old = await liveEntry(id);
  if (old) {
    const fresh = Object.entries(moments).filter(([k]) => !old.moments[k]);
    if (!fresh.length) return {id, created: false};
    for (const [, m] of fresh) {
      // Sem o número do sentido a frase ainda vale: entra sem ele.
      m.sense = await senseWithLlm(old.phrase, old.senses, m.sentence, providers).then(r => r.sense, () => null);
    }
    await acked(setDoc(lessonDoc(id), clean({entry: {moments: Object.fromEntries(fresh)}, updatedAt: Date.now()}), {merge: true}));
    return {id, created: false};
  }
  const keys = Object.keys(moments).slice(0, MAX_SENTENCES);
  const {used, ...lesson} = await entryWithLlm(phrase, category, keys.map(k => moments[k].sentence), providers);
  await create(id, {phrase, category, ...lesson, moments: applySenses(moments, keys, used), rev: 0});
  return {id, created: true};
}

/** Troca a explicação e as frases da IA; as frases da pessoa e o progresso ficam. Se a IA falhar, nada muda. */
export async function redoEntry(d: LessonDoc, providers: ProvidersDoc): Promise<void> {
  const e = d.entry!;
  const keys = Object.keys(e.moments).slice(0, MAX_SENTENCES);
  const {used, ...lesson} = e.category === 'difference'
    ? await differenceWithLlm(e.senses[0].title, e.senses[1].title, providers)
    : await entryWithLlm(e.phrase, e.category, keys.map(k => e.moments[k].sentence), providers);
  await acked(updateDoc(lessonDoc(d.id), {
    'entry.answer': lesson.answer, 'entry.pt': lesson.pt, 'entry.senses': lesson.senses, 'entry.similar': lesson.similar,
    'entry.moments': applySenses(e.moments, keys, used), 'entry.rev': e.rev + 1, updatedAt: Date.now()
  }));
}

/** Lição de diferença entre a expressão e uma parecida; devolve o id. Se já existe, não chama a IA. */
export async function compareEntry(d: LessonDoc, other: string, providers: ProvidersDoc): Promise<string> {
  const phrase = d.entry!.phrase;
  const id = differenceId(phrase, other);
  if (await liveEntry(id)) return id;
  const {used: _, ...lesson} = await differenceWithLlm(phrase, other, providers);
  await create(id, {phrase: `${phrase} × ${other}`, category: 'difference', ...lesson, moments: {}, rev: 0, from: d.id});
  return id;
}

export const deleteEntry = (id: string): Promise<unknown> =>
  acked(updateDoc(lessonDoc(id), {deleted: true, updatedAt: Date.now()}));
