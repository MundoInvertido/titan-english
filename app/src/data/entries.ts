import {getDoc, setDoc, updateDoc} from 'firebase/firestore';
import {lessonDoc, type Entry, type EntryCategory, type LessonDoc, type Moment} from './lessons';
import {acked} from './texts';
import {differenceWithLlm, entryWithLlm, senseWithLlm} from './llm';
import type {ProvidersDoc} from './providers';
import {addFlow, compareFlow, redoFlow} from '../domain/entry-flow.mjs';

/** O Firestore recusa campos undefined (ex.: `t` em texto comum). */
const clean = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

const store = {
  now: () => Date.now(),
  /** A lição como está no banco: a lista da tela pode ainda não ter chegado, e gravar por cima perderia a lição. */
  async read(id: string): Promise<Entry | null> {
    const d = (await getDoc(lessonDoc(id))).data() as LessonDoc | undefined;
    return d?.entry && !d.deleted ? d.entry : null;
  },
  create: (id: string, entry: Entry) =>
    acked(setDoc(lessonDoc(id), clean({entry, status: 'seen', openedAt: entry.born, updatedAt: entry.born, deleted: false}))),
  addMoments: (id: string, moments: Record<string, Moment>) =>
    acked(setDoc(lessonDoc(id), clean({entry: {moments}, updatedAt: Date.now()}), {merge: true})),
  /** Das frases da pessoa, só o sentido muda. */
  redo: (id: string, lesson: Pick<Entry, 'answer' | 'pt' | 'senses' | 'similar'>, senses: Record<string, number | null>, rev: number) =>
    acked(updateDoc(lessonDoc(id), {
      ...Object.fromEntries(Object.entries(clean(lesson)).map(([k, v]) => [`entry.${k}`, v])),
      ...Object.fromEntries(Object.entries(senses).map(([k, v]) => [`entry.moments.${k}.sense`, v])),
      'entry.rev': rev, updatedAt: Date.now()
    }))
};

const ai = (providers: ProvidersDoc) => ({
  entry: (phrase: string, category: EntryCategory, sentences: string[]) => entryWithLlm(phrase, category, sentences, providers),
  difference: (a: string, b: string) => differenceWithLlm(a, b, providers),
  sense: (phrase: string, senses: Entry['senses'], sentence: string) => senseWithLlm(phrase, senses, sentence, providers)
});

export const addToLessons = (phrase: string, category: Exclude<EntryCategory, 'difference'>, found: Moment[], providers: ProvidersDoc): Promise<{id: string; created: boolean}> =>
  addFlow(store, ai(providers), phrase, category, found);

export const redoEntry = (d: LessonDoc, providers: ProvidersDoc): Promise<void> => redoFlow(store, ai(providers), d.id);

export const compareEntry = (d: LessonDoc, other: string, providers: ProvidersDoc): Promise<string> =>
  compareFlow(store, ai(providers), d.id, d.entry!.phrase, other);

export const deleteEntry = (id: string): Promise<unknown> =>
  acked(updateDoc(lessonDoc(id), {deleted: true, updatedAt: Date.now()}));
