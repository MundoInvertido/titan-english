import {collection, doc, onSnapshot, setDoc, updateDoc, type Unsubscribe} from 'firebase/firestore';
import {db, currentUid} from '../firebase';
import {acked} from './texts';
import {statusAfter, isGeneratedId, lessonUrl, parseLessonResponse, bestSkills} from '../domain/lessons.mjs';

export interface Exercise { type: 'mcq' | 'fill' | 'listen'; prompt: string; passage?: string; options?: string[]; answer: string; speak?: string }
export interface Example { en: string; pt: string; ref: string }
export interface Source { name: string; url?: string; license: string }
export interface PhrasalItem { phrase: string; meaning: string; register?: string; sense?: number; example?: Example }
export interface VerbItem { verb: string; third: string; past: string; pp: string; ing: string; meaning: string }
export type PointKind = 'grammar' | 'phrasal' | 'expression' | 'pronunciation';
export interface Point {
  kind: PointKind; title: string; sentence: string; target: string; explanation: string; pattern?: string; trailId?: string;
  /** Parágrafo da parte de origem e posição da frase nele. */
  para: number; offset?: number;
  /** Trecho do vídeo (segundos), quando o texto é de vídeo e tem tempos. */
  t?: number; end?: number | null;
}
export interface Lesson {
  id: string; title: string; level: string;
  kind: 'grammar' | 'reading' | 'phrasal' | 'irregular' | 'reference' | 'mine' | 'entry';
  description?: string; intro?: string;
  items?: (PhrasalItem | VerbItem)[];
  examples: Example[]; exercises: Exercise[]; sources: Source[];
  points?: Point[];
  origin?: {textId: string; part: number; title: string; videoId?: string};
}
export type EntryCategory = 'phrasal' | 'expression' | 'difference';
export interface EntryExample { en: string; pt: string; target?: string; note?: string }
/** Um sentido da expressão; nas diferenças, um dos dois termos. */
export interface Sense { title: string; note?: string; examples: EntryExample[] }
/** Frase do texto ou vídeo da pessoa em que a expressão aparece. `sense`: índice do sentido, ou null. */
export interface Moment {
  textId: string; textTitle: string; source: 'text' | 'video' | 'music'; part: number; para: number; offset: number;
  sentence: string; target: string; sense: number | null; videoId?: string; t?: number; end?: number | null;
}
/** Lição de uma expressão (doc `expr-…`) ou de uma diferença (`dif-…`). */
export interface Entry {
  phrase: string; category: EntryCategory; answer: string; pt: string[]; senses: Sense[]; similar: string[];
  moments: Record<string, Moment>;
  /** Sobe a cada Refazer. */
  rev: number;
  /** Nas diferenças: a lição em que nasceu. */
  from?: string;
}
export interface IndexLesson { id: string; title: string; level: string; kind: Lesson['kind'] }
export interface LessonIndex { tracks: {id: string; title: string; groups: {title: string; lessons: IndexLesson[]}[]}[]; trail: {id: string; title: string}[] }
export type LessonStatus = 'seen' | 'practiced';
export type Skill = 'questions' | 'listening' | 'speaking' | 'writing';
export type SkillScores = Partial<Record<Skill, {right: number; total: number}>>;
export interface LessonDoc {
  id: string; status?: LessonStatus; right?: number; total?: number; ptExplanation?: string;
  openedAt?: number; updatedAt: number; deleted?: boolean; generated?: Lesson; entry?: Entry; skills?: SkillScores;
}

const lessonsCol = () => collection(db, `users/${currentUid()}/lessons`);
const lessonDoc = (id: string) => doc(lessonsCol(), id);
const base = (): string => import.meta.env.BASE_URL;

let indexCache: Promise<LessonIndex> | null = null;
export function loadIndex(): Promise<LessonIndex> {
  indexCache ??= fetch(`${base()}lessons/index.json`).then(async r => {
    if (!r.ok) throw new Error('Não foi possível abrir a lista de lições.');
    return r.json() as Promise<LessonIndex>;
  }).catch(e => { indexCache = null; throw e instanceof TypeError ? new Error('Não foi possível abrir a lista de lições.') : e; });
  return indexCache;
}

/** Lição da trilha (arquivo do pacote) ou gerada (Firestore, já carregada em `docs`). */
export async function loadLesson(id: string, docs: LessonDoc[] = []): Promise<Lesson> {
  if (isGeneratedId(id)) {
    const g = docs.find(d => d.id === id && !d.deleted)?.generated;
    if (!g) throw new Error('Lição não encontrada.');
    return g;
  }
  let r: Response;
  try { r = await fetch(lessonUrl(base(), id)); } catch { throw new Error('Não foi possível abrir a lição.'); }
  return parseLessonResponse(r.ok, r.ok ? await r.json().catch(() => null) : null) as Lesson;
}

export const watchLessons = (cb: (docs: LessonDoc[]) => void): Unsubscribe =>
  onSnapshot(lessonsCol(), s => cb(s.docs.map(d => ({...d.data(), id: d.id}) as LessonDoc)));

export function markSeen(id: string, prev?: LessonDoc): Promise<unknown> {
  const now = Date.now();
  return acked(setDoc(lessonDoc(id), {status: prev?.status ?? 'seen', openedAt: now, updatedAt: now}, {merge: true}));
}

export function savePractice(id: string, right: number, total: number, prev?: LessonDoc, skills?: SkillScores): Promise<unknown> {
  return acked(setDoc(lessonDoc(id), {
    status: statusAfter(right, total, prev?.status), right, total, skills: bestSkills(prev?.skills, skills), updatedAt: Date.now()
  }, {merge: true}));
}

export const savePtExplanation = (id: string, text: string): Promise<unknown> =>
  acked(setDoc(lessonDoc(id), {ptExplanation: text, updatedAt: Date.now()}, {merge: true}));

/** Grava uma lição gerada e devolve o id (`mine-…`). */
export async function saveGenerated(lesson: Omit<Lesson, 'id'>): Promise<string> {
  const id = `mine-${doc(lessonsCol()).id.toLowerCase()}`;
  const now = Date.now();
  await acked(setDoc(lessonDoc(id), {generated: {...lesson, id}, status: 'seen', openedAt: now, updatedAt: now, deleted: false}));
  return id;
}

export const renameGenerated = (id: string, title: string): Promise<unknown> =>
  acked(updateDoc(lessonDoc(id), {'generated.title': title, updatedAt: Date.now()}));

export const deleteGenerated = (id: string): Promise<unknown> =>
  acked(updateDoc(lessonDoc(id), {deleted: true, updatedAt: Date.now()}));

export {lessonsCol, lessonDoc};
