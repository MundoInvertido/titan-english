import {shiftTimes} from '../domain/lyrics.mjs';
import {collection, doc, getDocs, onSnapshot, orderBy, query, setDoc, updateDoc, writeBatch, type Unsubscribe} from 'firebase/firestore';
import {db, currentUid} from '../firebase';
import {createDeck} from './decks';
import type {Translation} from './gemini';
import type {Entry} from './lessons';
import {translateWithLlm} from './llm';
import type {ProvidersDoc} from './providers';
import {knownSense, senseOf, type Spot} from './senses';
import {spotIn} from '../domain/quick-translate.mjs';
import {cleanText, splitParagraphs, splitParts, normalizeSelection, addsHighlight, contextAround} from '../domain/texts.mjs';
import {entryHighlight, entryHighlightId, lessonTextId} from '../domain/lesson-highlights.mjs';

/** `offset` só nos livros: a letra do parágrafo em que a página começa. */
export interface ReadPos { part: number; para: number; offset?: number }

export interface TextDoc {
  id: string; title: string; deckId: string; partCount: number;
  readPos: ReadPos; createdAt: number; updatedAt: number; deleted: boolean;
  /** Só nos textos que vieram de um vídeo do YouTube. */
  video?: VideoInfo;
  /** Só nas músicas (Music): artista, faixa, deslocamento da letra e melhor resultado por nível. */
  music?: MusicInfo;
  /** Só nos livros (EPUB); cada parte é um capítulo ou um pedaço dele. */
  book?: BookInfo;
}

export type LevelId = 'easy' | 'medium' | 'hard' | 'extreme';
export interface MusicInfo {
  artist: string; track: string; lrclibId?: number;
  /** Segundos somados aos tempos da letra ao tocar (positivo = letra mais tarde). */
  offset: number;
  /** Tempos conferidos e gravados na tela Ajustar versos. */
  synced?: boolean;
  best?: Partial<Record<LevelId, {right: number; wrong: number; at: number}>>;
  /** Recorde de pontos por nível. */
  top?: Partial<Record<LevelId, number>>;
}

/** `chapters` e `sizes` têm um item por parte. */
export interface BookInfo {
  author: string; cover: string; chapters: string[];
  toc: {title: string; depth: number; part: number; para: number}[];
  sizes: {chars: number; paras: number}[];
}
/** Formatação de um parágrafo do livro; sem `b`, a marca é itálico. */
export interface ParaFormat { para: number; kind?: 'h1' | 'h2' | 'h3' | 'quote' | 'li'; marks?: {s: number; e: number; b?: true}[] }

export interface VideoInfo { id: string; lang: string; kind: string }
/** Tempos (segundos) de cada frase de um parágrafo, alinhados com splitSentences. */
export interface ParaTimes { t: number[] }

/** Frase de exemplo do grifo. `book`: veio do livro, e não da IA (só nos destaques do Readest). */
export type Example = Translation['examples'][number] & {notes?: string; book?: boolean};

export interface Highlight {
  id: string; textId: string; part: number; para: number; start: number; end: number;
  text: string; context: string; status: 'new' | 'pending' | 'done' | 'error';
  translation: string; examples: Example[]; error?: string; quick?: string;
  pronunciation?: string; ipa?: string; prepared?: string[]; dismissed?: boolean;
  /** Só nos grifos feitos nos exemplos de uma lição (textId 'lesson:<id>'). */
  lessonTitle?: string;
  /** Só nos destaques do Readest (textId 'readest:<livro>'); `quick` guarda a nota, e "new" quer dizer que a IA ainda não foi chamada. */
  bookTitle?: string; passage?: boolean;
  createdAt: number; updatedAt: number; deleted: boolean;
}

/** Offline o Firestore só confirma a gravação ao reconectar; a gravação local já vale, então não esperamos. */
export const acked = <T,>(p: Promise<T>): Promise<T | void> => {
  if (navigator.onLine) return p;
  p.catch(() => {});
  return Promise.resolve();
};

const base = () => `users/${currentUid()}`;
export const textsCol = () => collection(db, `${base()}/texts`);
export const textDoc = (id: string) => doc(db, `${base()}/texts`, id);
export const partsCol = (textId: string) => collection(db, `${base()}/texts/${textId}/parts`);
export const highlightsCol = () => collection(db, `${base()}/highlights`);
export const highlightDoc = (id: string) => doc(db, `${base()}/highlights`, id);

export const watchTexts = (cb: (t: TextDoc[]) => void): Unsubscribe =>
  onSnapshot(textsCol(), snap => cb(snap.docs.map(d => ({...(d.data() as TextDoc), id: d.id})).filter(t => !t.deleted)
    .sort((a, b) => b.updatedAt - a.updatedAt)));

export const watchHighlights = (cb: (h: Highlight[]) => void): Unsubscribe =>
  onSnapshot(highlightsCol(), snap => cb(snap.docs.map(d => ({...(d.data() as Highlight), id: d.id})).filter(h => !h.deleted)));

export async function loadParts(textId: string): Promise<string[][]> {
  const snap = await getDocs(query(partsCol(textId), orderBy('n')));
  return snap.docs.map(d => (d.data().paragraphs as string[]));
}

/** Partes com os tempos das frases (null nas partes sem tempos, como nos textos comuns). */
export async function loadPartsWithTimes(textId: string, offset = 0): Promise<{paragraphs: string[][]; times: (ParaTimes[] | null)[]}> {
  const snap = await getDocs(query(partsCol(textId), orderBy('n')));
  const docs = snap.docs.map(d => d.data() as {paragraphs: string[]; times?: ParaTimes[]});
  return {paragraphs: docs.map(d => d.paragraphs), times: shiftTimes(docs.map(d => d.times ?? null), offset)};
}

/** Cria o baralho, o texto e as partes. Recusa título vazio e texto sem parágrafos. */
export async function createText(title: string, raw: string): Promise<string> {
  const cleanTitle = title.replace(/\s+/g, ' ').trim();
  if (!cleanTitle) throw new Error('Dê um título ao texto.');
  const parts = splitParts(splitParagraphs(cleanText(raw)));
  if (!parts.length) throw new Error('O texto está vazio.');
  const deckId = await createDeck(cleanTitle, 'text');
  const id = doc(textsCol()).id;
  const now = Date.now();
  await acked(setDoc(textDoc(id), {title: cleanTitle, deckId, partCount: parts.length, readPos: {part: 0, para: 0}, createdAt: now, updatedAt: now, deleted: false}));
  for (let i = 0; i < parts.length; i += 5) {
    const batch = writeBatch(db);
    parts.slice(i, i + 5).forEach((paragraphs, k) => batch.set(doc(partsCol(id), String(i + k)), {n: i + k, paragraphs}));
    await acked(batch.commit());
  }
  return id;
}

export const saveReadPos = (textId: string, readPos: ReadPos) =>
  updateDoc(textDoc(textId), {readPos, updatedAt: Date.now()});

/** Grava o grifo como "pending" e depois pede a tradução (uma tentativa). Devolve o id do grifo. */
export async function addHighlightTo(
  textId: string, part: number, para: number, start: number, end: number, paragraph: string, existing: Highlight[],
  providers: ProvidersDoc
): Promise<string> {
  const sel = normalizeSelection(paragraph, start, end);
  if (!sel) throw new Error('Selecione uma palavra ou expressão.');
  if (!addsHighlight(existing.filter(h => h.textId === textId), {part, para, start: sel.start, end: sel.end})) {
    throw new Error('Esse trecho já está grifado.');
  }
  const context = contextAround(paragraph, sel.start, sel.end);
  const spot = spotIn(paragraph, sel.start, sel.end);
  const id = doc(highlightsCol()).id;
  const now = Date.now();
  await acked(setDoc(highlightDoc(id), {
    textId, part, para, start: sel.start, end: sel.end, text: sel.text, context, quick: knownSense(spot)?.translation ?? '',
    status: 'pending', translation: '', examples: [], createdAt: now, updatedAt: now, deleted: false
  }));
  void quickInto(id, spot);
  void translateInto(id, sel.text, context, providers);
  return id;
}

/** Grifo num exemplo de lição: textId 'lesson:<id>', parte 0, parágrafo = índice do exemplo. */
export async function addLessonHighlight(
  lessonId: string, lessonTitle: string, exampleIndex: number, sentence: string, start: number, end: number,
  existing: Highlight[], providers: ProvidersDoc
): Promise<string> {
  const textId = lessonTextId(lessonId);
  const sel = normalizeSelection(sentence, start, end);
  if (!sel) throw new Error('Selecione uma palavra ou expressão.');
  if (!addsHighlight(existing.filter(h => h.textId === textId), {part: 0, para: exampleIndex, start: sel.start, end: sel.end})) {
    throw new Error('Esse trecho já está grifado.');
  }
  const spot = spotIn(sentence, sel.start, sel.end);
  const id = doc(highlightsCol()).id;
  const now = Date.now();
  await acked(setDoc(highlightDoc(id), {
    textId, lessonTitle, part: 0, para: exampleIndex, start: sel.start, end: sel.end, text: sel.text, context: sentence.slice(0, 600), quick: knownSense(spot)?.translation ?? '',
    status: 'pending', translation: '', examples: [], createdAt: now, updatedAt: now, deleted: false
  }));
  void quickInto(id, spot);
  void translateInto(id, sel.text, sentence, providers);
  return id;
}

/** "Criar cards" da lição de expressão: leva as frases prontas ao Preparar, sem pedir tradução. */
export async function sendEntryToPrepare(lessonId: string, entry: Entry): Promise<void> {
  const now = Date.now();
  await acked(setDoc(highlightDoc(entryHighlightId(lessonId, entry)), {
    textId: lessonTextId(lessonId), lessonTitle: entry.phrase, part: 0, para: 0, start: 0, end: 0, quick: '',
    ...entryHighlight(entry), status: 'done', createdAt: now, updatedAt: now, deleted: false
  }));
}

/** Grifo feito sem esperar a prévia (Music, Repita): guarda o sentido na frase enquanto a IA não responde. */
async function quickInto(id: string, spot: Spot): Promise<void> {
  if (knownSense(spot)) return;
  try { await updateDoc(highlightDoc(id), {quick: (await senseOf(spot)).translation}); } catch { /* sem prévia: fica só a IA */ }
}

async function translateInto(id: string, expression: string, context: string, providers: ProvidersDoc): Promise<void> {
  try {
    const t = await translateWithLlm(expression, context.slice(0, 600), providers);
    await updateDoc(highlightDoc(id), {status: 'done', translation: t.translation, examples: t.examples, pronunciation: t.pronunciation, ipa: t.ipa, error: '', updatedAt: Date.now()});
  } catch (e) {
    await updateDoc(highlightDoc(id), {status: 'error', error: (e as Error).message, updatedAt: Date.now()});
  }
}

export async function retranslate(h: Highlight, providers: ProvidersDoc): Promise<void> {
  await updateDoc(highlightDoc(h.id), {status: 'pending', error: '', updatedAt: Date.now()});
  await translateInto(h.id, h.text, h.context, providers);
}

export const removeHighlight = (id: string) => updateDoc(highlightDoc(id), {deleted: true, updatedAt: Date.now()});
export const deleteText = (id: string) => updateDoc(textDoc(id), {deleted: true, updatedAt: Date.now()});
