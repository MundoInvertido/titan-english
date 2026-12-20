import {doc, getDoc, increment, onSnapshot, setDoc, updateDoc, type Unsubscribe} from 'firebase/firestore';
import {db, currentUid} from '../firebase';
import {createDeck} from './decks';
import {acked, partsCol, textDoc, textsCol, type LevelId, type MusicInfo, type ParaTimes} from './texts';
import {isLrc, lyricsToPart, parseLrc, plainToLines} from '../domain/lyrics.mjs';
import {timesFromStarts} from '../domain/verse-sync.mjs';

export interface NewMusic {
  title: string; videoId: string; artist: string; track: string; lrclibId?: number;
  /** LRC (com tempos) ou letra simples. */
  lyrics: string; kind: 'lrclib' | 'pasted' | 'captions';
}

/** Cria o baralho e a música (um texto com vídeo e `music`, parte única: um verso por parágrafo). Devolve o id. */
export async function createMusic(m: NewMusic): Promise<string> {
  const title = m.title.replace(/\s+/g, ' ').trim();
  if (!title) throw new Error('Dê um título à música.');
  const lines = isLrc(m.lyrics) ? parseLrc(m.lyrics) : plainToLines(m.lyrics);
  if (!lines.length) throw new Error('A letra está vazia.');
  const {paragraphs, times} = lyricsToPart(lines) as {paragraphs: string[]; times: {t: number[]}[] | null};
  const deckId = await createDeck(title, 'video');
  const id = doc(textsCol()).id;
  const now = Date.now();
  const music: MusicInfo = {artist: m.artist.trim(), track: m.track.trim(), offset: 0};
  if (m.lrclibId !== undefined) music.lrclibId = m.lrclibId;
  await acked(setDoc(textDoc(id), {title, deckId, partCount: 1, readPos: {part: 0, para: 0},
    video: {id: m.videoId, lang: 'en', kind: m.kind}, music, createdAt: now, updatedAt: now, deleted: false}));
  await acked(setDoc(doc(partsCol(id), '0'), times ? {n: 0, paragraphs, times} : {n: 0, paragraphs}));
  return id;
}

/** Grava o deslocamento da letra (arredondado a 0,05 s). */
export async function saveOffset(textId: string, offset: number): Promise<void> {
  await updateDoc(textDoc(textId), {'music.offset': Math.round(offset * 20) / 20, updatedAt: Date.now()});
}

interface MusicPart { paragraphs: string[]; times?: ParaTimes[]; origTimes?: ParaTimes[] }
const partZero = (textId: string) => doc(partsCol(textId), '0');

/** Versos e começos crus (sem o ajuste geral) da música, para a tela Ajustar versos. */
export async function loadVerseTimes(textId: string): Promise<{paragraphs: string[]; starts: number[] | null; hasOriginal: boolean}> {
  const d = (await getDoc(partZero(textId))).data() as MusicPart | undefined;
  return {paragraphs: d?.paragraphs ?? [], starts: d?.times ? d.times.map(p => p.t[0]) : null, hasOriginal: Boolean(d?.origTimes)};
}

/**
 * Grava os começos ajustados verso por verso (já com o ajuste geral embutido, que volta a zero).
 * Na primeira vez, guarda os tempos de antes em `origTimes`, para poder voltar ao original.
 */
export async function saveVerseTimes(textId: string, paragraphs: string[], starts: number[]): Promise<void> {
  const d = (await getDoc(partZero(textId))).data() as MusicPart | undefined;
  const times = timesFromStarts(paragraphs, starts) as ParaTimes[];
  await updateDoc(partZero(textId), d?.origTimes || !d?.times ? {times} : {times, origTimes: d.times});
  await updateDoc(textDoc(textId), {'music.offset': 0, 'music.synced': true, updatedAt: Date.now()});
}

/** Volta aos tempos de antes do primeiro ajuste verso por verso, sem ajuste geral. */
export async function restoreVerseTimes(textId: string): Promise<void> {
  const d = (await getDoc(partZero(textId))).data() as MusicPart | undefined;
  if (!d?.origTimes) return;
  await updateDoc(partZero(textId), {times: d.origTimes});
  await updateDoc(textDoc(textId), {'music.offset': 0, 'music.synced': false, updatedAt: Date.now()});
}

/** Grava o resultado do nível só se a porcentagem de acerto passar a guardada. */
export async function saveBest(textId: string, level: LevelId, score: {right: number; wrong: number}): Promise<void> {
  const total = score.right + score.wrong;
  if (!total) return;
  const snap = await getDoc(textDoc(textId));
  const old = (snap.data()?.music as MusicInfo | undefined)?.best?.[level];
  const pct = (s: {right: number; wrong: number}) => s.right / Math.max(1, s.right + s.wrong);
  if (old && pct(old) >= pct(score)) return;
  await updateDoc(textDoc(textId), {[`music.best.${level}`]: {...score, at: Date.now()}, updatedAt: Date.now()});
}

/** Grava o recorde de pontos do nível só se passar o guardado. */
export async function saveTop(textId: string, level: LevelId, points: number): Promise<void> {
  if (points <= 0) return;
  const snap = await getDoc(textDoc(textId));
  const old = (snap.data()?.music as MusicInfo | undefined)?.top?.[level] ?? 0;
  if (old >= points) return;
  await updateDoc(textDoc(textId), {[`music.top.${level}`]: points, updatedAt: Date.now()});
}

/** XP do Music (soma dos pontos de todas as partidas), num documento próprio em settings. */
const musicStatsDoc = () => doc(db, `users/${currentUid()}/settings`, 'music');

export function watchMusicXp(cb: (xp: number) => void): Unsubscribe {
  return onSnapshot(musicStatsDoc(), snap => cb((snap.data()?.xp as number | undefined) ?? 0), () => cb(0));
}

export async function addMusicXp(points: number): Promise<void> {
  if (points <= 0) return;
  await setDoc(musicStatsDoc(), {xp: increment(points), updatedAt: Date.now()}, {merge: true});
}
