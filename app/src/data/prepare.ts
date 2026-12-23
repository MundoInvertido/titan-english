import {doc, getDoc, updateDoc, writeBatch} from 'firebase/firestore';
import {db} from '../firebase';
import {cardsCol} from './cards';
import {acked, highlightDoc, partsCol, type Highlight, type ParaTimes, type TextDoc} from './texts';
import {buildCards} from '../domain/prepare.mjs';
import {videoMomentFor} from '../domain/video-text.mjs';
import {shiftTimes} from '../domain/lyrics.mjs';

export interface SentenceItem { en: string; pt: string; pron?: string; ipa?: string; notes?: string }

/** Grava os cards e marca o grifo como preparado, numa só gravação. Devolve quantos cards foram criados. */
export async function createCards(h: Highlight, items: SentenceItem[], deckId: string, title: string, video: {id: string; t: number} | null = null, chapter?: string): Promise<number> {
  const now = Date.now();
  const cards = buildCards(h, items, {deckId, title, now, video, chapter}) as {id: string}[];
  if (!cards.length) throw new Error('Marque ao menos uma frase com inglês e português.');
  const batch = writeBatch(db);
  cards.forEach(c => batch.set(doc(cardsCol(), c.id), c));
  batch.update(highlightDoc(h.id), {
    prepared: cards.map(c => c.id), updatedAt: now
  });
  await acked(batch.commit());
  return cards.length;
}

export const dismissHighlight = (id: string) => updateDoc(highlightDoc(id), {dismissed: true, updatedAt: Date.now()});


/** Momento do vídeo para o grifo (início da frase dele); null em texto comum ou sem tempos. */
export async function videoMomentOf(h: Highlight, text: TextDoc): Promise<{id: string; t: number} | null> {
  if (!text.video) return null;
  const snap = await getDoc(doc(partsCol(text.id), String(h.part)));
  const data = snap.data() as {paragraphs?: string[]; times?: ParaTimes[]} | undefined;
  const times: (ParaTimes[] | null)[] = [];
  times[h.part] = shiftTimes([data?.times ?? null], text.music?.offset ?? 0)[0];
  const m = videoMomentFor(times, h.part, h.para, data?.paragraphs?.[h.para] ?? h.context, h.start);
  return m ? {id: text.video.id, t: m.t} : null;
}
