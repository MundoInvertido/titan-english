import {doc, increment, onSnapshot, setDoc, type Unsubscribe} from 'firebase/firestore';
import {db, currentUid} from '../firebase';
import {CARD_XP} from '../domain/card-game.mjs';

/** Modo de jogo dos cards: XP total, XP por dia e o último dia com o prêmio de terminar. */
export interface CardStats { xp: number; days: Record<string, number>; bonusDay?: string }

export const cardStatsDoc = () => doc(db, `users/${currentUid()}/settings`, 'cards');

export function watchCardStats(cb: (s: CardStats) => void): Unsubscribe {
  return onSnapshot(cardStatsDoc(), snap => {
    const d = snap.data() ?? {};
    cb({xp: d.xp ?? 0, days: d.days ?? {}, bonusDay: d.bonusDay});
  }, () => {});
}

/** Mudança que soma XP ao total e ao dia (gravar com merge). */
export const cardXpPatch = (points: number, day: string) =>
  ({xp: increment(points), days: {[day]: increment(points)}, updatedAt: Date.now()});

export const addFinishBonus = (day: string): Promise<void> =>
  setDoc(cardStatsDoc(), {...cardXpPatch(CARD_XP.finish, day), bonusDay: day}, {merge: true});
