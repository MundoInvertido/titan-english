import {collection, doc, onSnapshot, setDoc, updateDoc, type Unsubscribe} from 'firebase/firestore';
import {db, currentUid} from '../firebase';
import {acked} from './texts';
import {statusAfter, bestSkills} from '../domain/lessons.mjs';

export interface Exercise { type: 'mcq' | 'fill' | 'listen'; prompt: string; passage?: string; options?: string[]; answer: string; speak?: string }
export interface Example { en: string; pt: string; ref: string }
export type PointKind = 'grammar' | 'phrasal' | 'expression' | 'pronunciation';
export interface Point {
  kind: PointKind; title: string; sentence: string; target: string; explanation: string; pattern?: string;
  /** Parágrafo da parte de origem e posição da frase nele. */
  para: number; offset?: number;
  /** Trecho do vídeo (segundos), quando o texto é de vídeo e tem tempos. */
  t?: number; end?: number | null;
}
export interface Lesson {
  id: string; title: string; level: string;
  /** `mine`: gerada de um texto, no formato antigo; `entry`: montada de uma `Entry` para a prática. */
  kind: 'mine' | 'entry';
  description?: string;
  /** Expressão para escrever uma frase própria na prática. */
  topic?: string;
  examples: Example[]; exercises: Exercise[];
  points?: Point[];
  origin?: {textId: string; part: number; title: string; videoId?: string};
}
export type EntryCategory = 'phrasal' | 'expression' | 'difference';
export interface EntryExample { en: string; pt: string; target?: string; note?: string }
/** Um sentido da expressão; nas diferenças, um dos dois termos. */
export interface Sense { title: string; note?: string; examples: EntryExample[] }
/** Frase do texto ou vídeo da pessoa em que a expressão aparece. `sense`: índice do sentido, ou null. */
export interface Moment {
  textId: string; textTitle: string; source: 'text' | 'video' | 'music' | 'book'; part: number; para: number; offset: number;
  sentence: string; target: string; sense: number | null; videoId?: string; t?: number; end?: number | null;
}
/** Lição de uma expressão (doc `expr-…`) ou de uma diferença (`dif-…`). */
export interface Entry {
  phrase: string; category: EntryCategory; answer: string; pt: string[]; senses: Sense[]; similar: string[];
  moments: Record<string, Moment>;
  /** Sobe a cada Refazer. */
  rev: number;
  /** Quando foi criada: apagar e gerar de novo começa do zero. */
  born: number;
  /** Nas diferenças: a lição em que nasceu. */
  from?: string;
}
export type LessonStatus = 'seen' | 'practiced';
export type Skill = 'questions' | 'listening' | 'speaking' | 'writing';
export type SkillScores = Partial<Record<Skill, {right: number; total: number}>>;
export interface LessonDoc {
  id: string; status?: LessonStatus; right?: number; total?: number;
  openedAt?: number; updatedAt: number; deleted?: boolean; generated?: Lesson; entry?: Entry; skills?: SkillScores;
}

const lessonsCol = () => collection(db, `users/${currentUid()}/lessons`);
const lessonDoc = (id: string) => doc(lessonsCol(), id);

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

export const renameGenerated = (id: string, title: string): Promise<unknown> =>
  acked(updateDoc(lessonDoc(id), {'generated.title': title, updatedAt: Date.now()}));

export const deleteGenerated = (id: string): Promise<unknown> =>
  acked(updateDoc(lessonDoc(id), {deleted: true, updatedAt: Date.now()}));

export {lessonsCol, lessonDoc};
