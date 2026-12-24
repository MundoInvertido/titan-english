import {
  collection, doc, getDoc, getDocFromCache, onSnapshot, query, updateDoc, where, writeBatch, setDoc,
  onSnapshotsInSync, deleteField, type Unsubscribe
} from 'firebase/firestore';
import {db, currentUid} from '../firebase';
import {scheduleAnswer, DEFAULT_SRS} from '../domain/scheduler.mjs';
import {reconcile} from '../domain/reconcile.mjs';
import {chunks} from '../domain/library.mjs';
import {cardStatsDoc, cardXpPatch} from './card-stats';

export type AnswerKey = 'veryHard' | 'hard' | 'medium' | 'easy' | 'veryEasy';

/** Explicação da IA para a expressão (ou a frase) do card. */
export interface Explanation { meaning: string; usage: string; examples: {en: string; pt: string}[]; caution: string }

export interface Card {
  id: string;
  expression: string | null;
  front: string;
  back: string;
  pronunciation: string;
  ipa: string;
  notes: string;
  explanation?: Explanation;
  source: string;
  deckId?: string;
  audio: boolean;
  audioPending?: boolean;
  audioClaim?: {by: string; at: number};
  srs?: Record<string, unknown>;
  /** Card criado num vídeo: o vídeo e o segundo da frase. */
  video?: {id: string; t: number};
  deleted?: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface ReviewLog {
  id: string; cardId: string; reviewedAt: string; day: string;
  answer: AnswerKey; wasNew: boolean; wasReview: boolean; after: Record<string, unknown>;
  /** Resposta dada num estudo personalizado: não conta nos limites do dia. */
  custom?: boolean;
}

export interface VoiceUsage {day: string; counts: Record<string, number>; exhausted: string[]}

export interface Settings {
  newLimit: number; reviewLimit: number; theme: 'system' | 'light' | 'dark';
  onlyListen: boolean; lastBackupAt: number; voiceUsage: VoiceUsage; speechCheer: boolean;
  /** Toca o áudio sozinho ao abrir cada card na Revisão. */
  autoPlay: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  newLimit: DEFAULT_SRS.newLimit, reviewLimit: DEFAULT_SRS.reviewLimit, theme: 'system',
  onlyListen: false, speechCheer: true, autoPlay: true, lastBackupAt: 0, voiceUsage: {day: '', counts: {}, exhausted: []}
};

const path = (name: string) => `users/${currentUid()}/${name}`;
export const cardsCol = () => collection(db, path('cards'));
export const reviewsCol = () => collection(db, path('reviews'));
export const audioDoc = (cardId: string) => doc(db, path('audio'), cardId);
export const settingsDoc = () => doc(db, path('settings'), 'main');

export function watchCards(cb: (cards: Card[]) => void): Unsubscribe {
  return onSnapshot(cardsCol(), snap => cb(snap.docs.map(d => ({...(d.data() as Card), id: d.id}))));
}

export function watchSettings(cb: (s: Settings) => void): Unsubscribe {
  return onSnapshot(settingsDoc(), snap => cb({...DEFAULT_SETTINGS, ...(snap.data() as Partial<Settings> | undefined)}));
}

export const saveSettings = (patch: Partial<Settings>) => setDoc(settingsDoc(), patch, {merge: true});

/** Substitui o uso de voz inteiro (merge mesclaria as contagens do dia anterior). */
export const saveVoiceUsage = (voiceUsage: VoiceUsage) => setDoc(settingsDoc(), {voiceUsage}, {mergeFields: ['voiceUsage']});

/** Revisões recentes: servem à fila do dia e à correção de conflitos. Depois da primeira carga só chegam as mudanças. */
export function watchRecentReviews(days: number, cb: (r: ReviewLog[]) => void): Unsubscribe {
  const since = new Date(Date.now() - days * 86400000).toISOString();
  return onSnapshot(query(reviewsCol(), where('reviewedAt', '>=', since)), snap =>
    cb(snap.docs.map(d => ({...(d.data() as ReviewLog), id: d.id}))));
}

const randomHex = () => [...crypto.getRandomValues(new Uint8Array(4))].map(b => b.toString(16).padStart(2, '0')).join('');

export async function answerCard(card: Card, answer: AnswerKey, options: Partial<Settings> = {}, now = Date.now(), custom = false, xp = 0): Promise<void> {
  const reviewId = `${card.id}_${now}_${randomHex()}`;
  const result = scheduleAnswer(card, answer, options, now, reviewId);
  const batch = writeBatch(db);
  batch.update(doc(cardsCol(), card.id), {srs: result.card.srs, updatedAt: now});
  batch.set(doc(reviewsCol(), reviewId), custom ? {...result.log, custom: true} : result.log);
  if (xp > 0) batch.set(cardStatsDoc(), cardXpPatch(xp, result.log.day), {merge: true});
  await batch.commit();
}

/** Ao abrir: se alguma revisão mais recente de outro aparelho não está refletida no card, corrige o agendamento. */
export async function repairConflicts(cards: Card[], reviews: ReviewLog[]): Promise<number> {
  const byCard = new Map<string, ReviewLog[]>();
  for (const r of reviews) byCard.set(r.cardId, [...(byCard.get(r.cardId) ?? []), r]);
  let fixed = 0;
  for (const card of cards) {
    const list = byCard.get(card.id);
    if (!list) continue;
    const next = reconcile(card, list) as Card;
    if (next !== card) { await updateDoc(doc(cardsCol(), card.id), {srs: next.srs}); fixed++; }
  }
  return fixed;
}

export const saveCardText = (id: string, text: Partial<Pick<Card, 'front' | 'back' | 'pronunciation' | 'ipa' | 'notes' | 'expression' | 'explanation'>>) =>
  updateDoc(doc(cardsCol(), id), {...text, updatedAt: Date.now()});

export const softDelete = (id: string) => updateDoc(doc(cardsCol(), id), {deleted: true, updatedAt: Date.now()});
export const restoreCard = (id: string) => updateDoc(doc(cardsCol(), id), {deleted: false, updatedAt: Date.now()});

/** Card criado à mão na Biblioteca. */
export const createCard = (card: Card) => { const {id, ...data} = card; return setDoc(doc(cardsCol(), id), data); };

/** Aplica a mesma mudança a vários cards, em lotes de até 200. */
async function inBatches(ids: string[], op: (b: ReturnType<typeof writeBatch>, id: string) => void): Promise<void> {
  for (const part of chunks(ids) as string[][]) {
    const batch = writeBatch(db);
    part.forEach(id => op(batch, id));
    await batch.commit();
  }
}

export const moveCards = (ids: string[], deckId: string) =>
  inBatches(ids, (b, id) => b.update(doc(cardsCol(), id), {deckId, updatedAt: Date.now()}));
export const trashCards = (ids: string[]) =>
  inBatches(ids, (b, id) => b.update(doc(cardsCol(), id), {deleted: true, updatedAt: Date.now()}));
export const restoreCards = (ids: string[]) =>
  inBatches(ids, (b, id) => b.update(doc(cardsCol(), id), {deleted: false, updatedAt: Date.now()}));

/** Apaga de vez o card e o áudio dele. As revisões ficam: são histórico (e as regras não deixam apagá-las). */
export const purgeCards = (ids: string[]) =>
  inBatches(ids, (b, id) => { b.delete(doc(cardsCol(), id)); b.delete(audioDoc(id)); });

/** Joga fora o áudio do card e o põe de volta na fila da voz. */
export async function redoAudio(id: string): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(cardsCol(), id), {audio: false, audioPending: true, audioClaim: deleteField(), updatedAt: Date.now()});
  batch.delete(audioDoc(id));
  await batch.commit();
}

/** Áudio do card: o que já está no aparelho toca na hora (getDoc sozinho iria ao servidor toda vez); a versão do
 * servidor é conferida por trás e vale na próxima vez, caso outro aparelho tenha refeito a voz. */
export async function loadAudio(cardId: string): Promise<string | null> {
  const ref = audioDoc(cardId);
  const local = await getDocFromCache(ref).catch(() => null);
  if (local?.exists()) {
    if (!prefetched.has(cardId)) getDoc(ref).then(() => prefetched.add(cardId), () => {});
    return local.data().mp3 as string;
  }
  const snap = await getDoc(ref);
  return snap.exists() ? (snap.data().mp3 as string) : null;
}

const prefetched = new Set<string>();
/** Baixa os áudios dos próximos cards para o cache local (uso offline). Falhas são ignoradas. */
export async function prefetchAudio(cardIds: string[]): Promise<number> {
  let n = 0;
  for (const id of cardIds) {
    if (prefetched.has(id)) continue;
    if (typeof navigator !== 'undefined' && !navigator.onLine) break;
    try { await getDoc(audioDoc(id)); prefetched.add(id); n++; } catch { break; }
  }
  return n;
}

export function watchSync(cb: (pending: boolean) => void): Unsubscribe {
  // Há envio pendente quando algum snapshot local ainda tem escritas não confirmadas.
  let pending = false;
  const unsubCards = onSnapshot(cardsCol(), {includeMetadataChanges: true}, snap => { pending = snap.metadata.hasPendingWrites; cb(pending); });
  const unsubSync = onSnapshotsInSync(db, () => cb(pending));
  return () => { unsubCards(); unsubSync(); };
}
