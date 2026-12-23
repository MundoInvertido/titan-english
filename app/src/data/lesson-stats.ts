import {doc, increment, onSnapshot, setDoc, type Unsubscribe} from 'firebase/firestore';
import {db, currentUid} from '../firebase';

/** Modo de jogo das Lessons: XP total, XP por dia e meta do dia. */
export interface LessonStats { xp: number; days: Record<string, number>; goal?: number }
export const EMPTY_LESSON_STATS: LessonStats = {xp: 0, days: {}};

const statsDoc = () => doc(db, `users/${currentUid()}/settings`, 'lessons');

export function watchLessonStats(cb: (s: LessonStats) => void): Unsubscribe {
  return onSnapshot(statsDoc(), snap => {
    const d = snap.data() ?? {};
    cb({xp: d.xp ?? 0, days: d.days ?? {}, goal: d.goal});
  }, () => cb(EMPTY_LESSON_STATS));
}

/** Soma XP ao total e ao dia (sem esperar o servidor: offline grava depois). */
export async function addLessonXp(points: number, day: string): Promise<void> {
  if (points <= 0) return;
  await setDoc(statsDoc(), {xp: increment(points), days: {[day]: increment(points)}, updatedAt: Date.now()}, {merge: true});
}

export const setLessonGoal = (goal: number): Promise<void> =>
  setDoc(statsDoc(), {goal, updatedAt: Date.now()}, {merge: true});

/** O que as telas das Lessons recebem do app: estatísticas, o dia de estudo e os dias que contam na ofensiva. */
export interface LessonGame { stats: LessonStats; today: string; studyDays: string[] }
