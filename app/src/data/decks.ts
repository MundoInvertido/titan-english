import {collection, doc, getDocs, onSnapshot, query, setDoc, updateDoc, where, writeBatch, type Unsubscribe} from 'firebase/firestore';
import {db, currentUid} from '../firebase';
import {cardsCol, type Card} from './cards';
import {NO_DECK, noteDeckId, planDeckMigration} from '../domain/decks.mjs';

export interface Deck {
  id: string; title: string; kind: 'note' | 'text' | 'video' | 'manual' | 'lessons';
  parentId: string | null; createdAt: number; updatedAt: number; deleted: boolean;
}

export const decksCol = () => collection(db, `users/${currentUid()}/decks`);
export const deckDoc = (id: string) => doc(decksCol(), id);

export function watchDecks(cb: (decks: Deck[]) => void): Unsubscribe {
  return onSnapshot(decksCol(), snap => cb(snap.docs.map(d => ({...(d.data() as Deck), id: d.id}))));
}

async function commitInBatches(ops: ((b: ReturnType<typeof writeBatch>) => void)[]): Promise<void> {
  for (let i = 0; i < ops.length; i += 200) {
    const batch = writeBatch(db);
    ops.slice(i, i + 200).forEach(op => op(batch));
    await batch.commit();
  }
}

/** Cria os baralhos das notas e liga os cards que ainda não têm baralho. Idempotente; não toca no agendamento. */
export async function migrateDecks(cards: Card[], decks: Deck[]): Promise<number> {
  const {decksToCreate, cardPatches} = await planDeckMigration(cards, decks, Date.now());
  const ops: ((b: ReturnType<typeof writeBatch>) => void)[] = [
    ...decksToCreate.map(({id, ...d}) => (b: ReturnType<typeof writeBatch>) => b.set(deckDoc(id), d)),
    ...cardPatches.map(p => (b: ReturnType<typeof writeBatch>) => b.update(doc(cardsCol(), p.id), {deckId: p.deckId}))
  ];
  await commitInBatches(ops);
  return cardPatches.length;
}

export async function createDeck(title: string, kind: Deck['kind'] = 'manual'): Promise<string> {
  const clean = title.replace(/\s+/g, ' ').trim();
  if (!clean) throw new Error('Dê um nome ao baralho.');
  const id = kind === 'note' ? await noteDeckId(clean) : doc(decksCol()).id;
  const now = Date.now();
  const write = setDoc(deckDoc(id), {title: clean, kind, parentId: null, createdAt: now, updatedAt: now, deleted: false});
  if (navigator.onLine) await write; else write.catch(() => {}); // offline: vale a gravação local
  return id;
}

export async function renameDeck(id: string, title: string): Promise<void> {
  const clean = title.replace(/\s+/g, ' ').trim();
  if (!clean || id === NO_DECK) throw new Error('Nome inválido.');
  await updateDoc(deckDoc(id), {title: clean, updatedAt: Date.now()});
}

/** Apaga o baralho; os cards continuam existindo e passam para "Sem baralho". */
export async function deleteDeck(id: string): Promise<number> {
  if (id === NO_DECK) throw new Error('"Sem baralho" não pode ser apagado.');
  const snap = await getDocs(query(cardsCol(), where('deckId', '==', id)));
  const now = Date.now();
  const ops = snap.docs.map(d => (b: ReturnType<typeof writeBatch>) => b.update(d.ref, {deckId: NO_DECK, updatedAt: now}));
  ops.push(b => b.update(deckDoc(id), {deleted: true, updatedAt: now}));
  await commitInBatches(ops);
  return snap.size;
}

export const moveCard = (cardId: string, deckId: string) => updateDoc(doc(cardsCol(), cardId), {deckId, updatedAt: Date.now()});

/** O baralho "Lessons" (cards dos grifos feitos nas lições da trilha); cria na primeira vez. */
export async function ensureLessonsDeck(decks: Deck[]): Promise<string> {
  const found = decks.find(d => d.kind === 'lessons' && !d.deleted);
  return found ? found.id : createDeck('Lessons', 'lessons');
}
