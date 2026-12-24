// Tempo gasto em cada card: fica só neste aparelho (localStorage).
import {addStudyTime, parseStudyTime, sumStudyTime} from '../domain/study-progress.mjs';

/** Qual contagem: a do dia ou a de uma sessão de estudo personalizado. */
export interface TimeBucket {slot: 'day' | 'custom'; key: string}

const storageKey = (b: TimeBucket) => `titan.studyTime.${b.slot}`;

function load(b: TimeBucket) {
  let raw: string | null = null;
  try { raw = localStorage.getItem(storageKey(b)); } catch { /* sem armazenamento: conta do zero */ }
  return parseStudyTime(raw, b.key);
}

export const studyTime = (b: TimeBucket, cardIds: string[]): number => sumStudyTime(load(b), cardIds);

export function recordStudyTime(b: TimeBucket, cardId: string, ms: number): void {
  if (ms <= 0) return;
  try { localStorage.setItem(storageKey(b), JSON.stringify(addStudyTime(load(b), cardId, ms))); } catch { /* armazenamento cheio ou bloqueado: o estudo segue */ }
}
