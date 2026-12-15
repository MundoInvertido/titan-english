import {doc, getDocs, writeBatch, collection} from 'firebase/firestore';
import {db, currentUid} from '../firebase';
import {cardsCol, reviewsCol, audioDoc, saveSettings} from './cards';
import {decksCol, deckDoc} from './decks';
import {buildBackupJson, parseBackup} from './backup-format.mjs';

export async function downloadBackup(): Promise<{cards: number; reviews: number; audio: number}> {
  const [cards, reviews, audio, decks] = await Promise.all([
    getDocs(cardsCol()), getDocs(reviewsCol()), getDocs(collection(db, `users/${currentUid()}/audio`)), getDocs(decksCol())
  ]);
  const json = buildBackupJson({
    cards: cards.docs.map(d => ({...d.data(), id: d.id})),
    reviews: reviews.docs.map(d => ({...d.data(), id: d.id})),
    audio: audio.docs.map(d => ({id: d.id, mp3: d.data().mp3})),
    decks: decks.docs.map(d => ({...d.data(), id: d.id}))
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
  return parseBackup(await file.text()) as {cards: {id: string}[]; reviews: {id: string}[]; audio: {id: string; mp3: string}[]; decks: {id: string}[]; mode: 'restore' | 'import'};
}

export async function restoreBackup(data: Awaited<ReturnType<typeof readBackup>>, onProgress: (done: number, total: number) => void) {
  const ops: ((b: ReturnType<typeof writeBatch>) => void)[] = [];
  // Arquivo de importação: não mexe em cards que já existem (preserva as revisões feitas depois).
  const skip = data.mode === 'import' ? new Set((await getDocs(cardsCol())).docs.map(d => d.id)) : new Set<string>();
  const knownDecks = data.mode === 'import' ? new Set((await getDocs(decksCol())).docs.map(d => d.id)) : new Set<string>();
  for (const {id, ...d} of data.decks) if (!knownDecks.has(id)) ops.push(b => b.set(deckDoc(id), d));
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
}
