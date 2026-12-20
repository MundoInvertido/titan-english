import {doc, getDocs, writeBatch, collection} from 'firebase/firestore';
import {db, currentUid} from '../firebase';
import {cardsCol, reviewsCol, audioDoc, saveSettings} from './cards';
import {decksCol, deckDoc} from './decks';
import {textsCol, textDoc, partsCol, highlightsCol, highlightDoc, type ParaTimes} from './texts';
import {lessonsCol, lessonDoc} from './lessons';
import {buildBackupJson, parseBackup} from './backup-format.mjs';

export async function downloadBackup(): Promise<{cards: number; reviews: number; audio: number}> {
  const [cards, reviews, audio, decks, texts, highlights, lessons] = await Promise.all([
    getDocs(cardsCol()), getDocs(reviewsCol()), getDocs(collection(db, `users/${currentUid()}/audio`)), getDocs(decksCol()),
    getDocs(textsCol()), getDocs(highlightsCol()), getDocs(lessonsCol())
  ]);
  const textList = await Promise.all(texts.docs.map(async d => {
    const parts = (await getDocs(partsCol(d.id))).docs.map(p => p.data() as {n: number; paragraphs: string[]; times?: ParaTimes[]}).sort((a, b) => a.n - b.n);
    const timed = parts.some(p => p.times);
    return {...d.data(), id: d.id, parts: parts.map(p => p.paragraphs), ...(timed ? {partTimes: parts.map(p => p.times ?? null)} : {})};
  }));
  const json = buildBackupJson({
    cards: cards.docs.map(d => ({...d.data(), id: d.id})),
    reviews: reviews.docs.map(d => ({...d.data(), id: d.id})),
    audio: audio.docs.map(d => ({id: d.id, mp3: d.data().mp3})),
    decks: decks.docs.map(d => ({...d.data(), id: d.id})),
    texts: textList,
    highlights: highlights.docs.map(d => ({...d.data(), id: d.id})),
    lessons: lessons.docs.map(d => ({...d.data(), id: d.id}))
  });
  const url = URL.createObjectURL(new Blob([json], {type: 'application/json'}));
  const a = document.createElement('a');
  a.href = url; a.download = `titan-english-backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  await saveSettings({lastBackupAt: Date.now()});
  return {cards: cards.size, reviews: reviews.size, audio: audio.size};
}

export async function readBackup(file: File) {
  return parseBackup(await file.text()) as {cards: {id: string}[]; reviews: {id: string}[]; audio: {id: string; mp3: string}[]; decks: {id: string}[]; texts: {id: string; parts: string[][]; partTimes?: (ParaTimes[] | null)[]}[]; highlights: {id: string}[]; lessons: {id: string}[]; mode: 'restore' | 'import'};
}

export async function restoreBackup(data: Awaited<ReturnType<typeof readBackup>>, onProgress: (done: number, total: number) => void) {
  const ops: ((b: ReturnType<typeof writeBatch>) => void)[] = [];
  // Arquivo de importação: não mexe em cards que já existem (preserva as revisões feitas depois).
  const skip = data.mode === 'import' ? new Set((await getDocs(cardsCol())).docs.map(d => d.id)) : new Set<string>();
  const knownDecks = data.mode === 'import' ? new Set((await getDocs(decksCol())).docs.map(d => d.id)) : new Set<string>();
  for (const {id, ...d} of data.decks) if (!knownDecks.has(id)) ops.push(b => b.set(deckDoc(id), d));
  const textParts: {id: string; parts: string[][]; partTimes?: (ParaTimes[] | null)[]}[] = []; // partes são grandes: lotes menores (limite de 10 MB por lote)
  const knownTexts = data.mode === 'import' ? new Set((await getDocs(textsCol())).docs.map(d => d.id)) : new Set<string>();
  for (const {id, parts, partTimes, ...t} of data.texts) {
    if (knownTexts.has(id)) continue;
    ops.push(b => b.set(textDoc(id), t));
    textParts.push({id, parts, partTimes});
  }
  const knownHighlights = data.mode === 'import' ? new Set((await getDocs(highlightsCol())).docs.map(d => d.id)) : new Set<string>();
  for (const {id, ...h} of data.highlights) if (!knownHighlights.has(id)) ops.push(b => b.set(highlightDoc(id), h));
  const knownLessons = data.mode === 'import' ? new Set((await getDocs(lessonsCol())).docs.map(d => d.id)) : new Set<string>();
  for (const {id, ...l} of data.lessons) if (!knownLessons.has(id)) ops.push(b => b.set(lessonDoc(id), l));
  const audioSkip = new Set(data.cards.filter(c => skip.has(c.id)).map(c => c.id));
  for (const {id, ...c} of data.cards) if (!skip.has(id)) ops.push(b => b.set(doc(cardsCol(), id), c));
  // As revisões são imutáveis (as regras recusam alterar): só entram as que ainda não existem.
  const existing = new Set((await getDocs(reviewsCol())).docs.map(d => d.id));
  for (const {id, ...r} of data.reviews) if (!existing.has(id)) ops.push(b => b.set(doc(reviewsCol(), id), r));
  for (const {id, mp3} of data.audio) if (!audioSkip.has(id)) ops.push(b => b.set(audioDoc(id), {mp3}));
  for (let i = 0; i < ops.length; i += 200) {
    const batch = writeBatch(db);
    ops.slice(i, i + 200).forEach(op => op(batch));
    await batch.commit();
    onProgress(Math.min(ops.length, i + 200), ops.length);
  }
  for (const {id, parts, partTimes} of textParts) {
    for (let i = 0; i < parts.length; i += 5) {
      const batch = writeBatch(db);
      parts.slice(i, i + 5).forEach((paragraphs, k) => batch.set(doc(partsCol(id), String(i + k)), {n: i + k, paragraphs, ...(partTimes?.[i + k] ? {times: partTimes[i + k]} : {})}));
      await batch.commit();
    }
  }
}
