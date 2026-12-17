import {doc, updateDoc, writeBatch} from 'firebase/firestore';
import {db} from '../firebase';
import {cardsCol} from './cards';
import {acked, highlightDoc, type Highlight} from './texts';
import {buildCards} from '../domain/prepare.mjs';

export interface SentenceItem { en: string; pt: string }

/** Grava os cards e marca o grifo como preparado, numa só gravação. Devolve quantos cards foram criados. */
export async function createCards(h: Highlight, items: SentenceItem[], deckId: string, title: string): Promise<number> {
  const now = Date.now();
  const cards = buildCards(h, items, {deckId, title, now}) as {id: string}[];
  if (!cards.length) throw new Error('Marque ao menos uma frase com inglês e português.');
  const batch = writeBatch(db);
  cards.forEach(c => batch.set(doc(cardsCol(), c.id), c));
  batch.update(highlightDoc(h.id), {
    prepared: cards.map(c => c.id), pronunciation: h.pronunciation ?? '', ipa: h.ipa ?? '', updatedAt: now
  });
  await acked(batch.commit());
  return cards.length;
}

export const dismissHighlight = (id: string) => updateDoc(highlightDoc(id), {dismissed: true, updatedAt: Date.now()});

export const savePronunciation = (id: string, p: {pronunciation: string; ipa: string}) =>
  updateDoc(highlightDoc(id), {...p, updatedAt: Date.now()});
