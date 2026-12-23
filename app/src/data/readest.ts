import {doc, getDocsFromServer, query, setDoc, updateDoc, where, writeBatch} from 'firebase/firestore';
import {db} from '../firebase';
import {deckDoc, type Deck} from './decks';
import {generateWithLlm, passageWithLlm} from './llm';
import type {ProvidersDoc} from './providers';
import {acked, highlightDoc, highlightsCol, type Example, type Highlight} from './texts';
import {highlightIdOf, planImport, readestDeckId, readestHighlight, readestTextId} from '../domain/readest.mjs';

export interface ReadestBook { hash: string; title: string }
export interface ReadestItem {
  id: string; ids: string[]; text: string; note: string; color: string | null; context: string; passage: boolean; on: boolean;
}

const NEW_SENTENCES = 3;

/** Destaques deste livro que já entraram, inclusive os apagados. Só vale com o servidor: o cache pode estar incompleto. */
export async function knownReadestIds(hash: string): Promise<Set<string>> {
  try {
    const snap = await getDocsFromServer(query(highlightsCol(), where('textId', '==', readestTextId(hash))));
    return new Set(snap.docs.map(d => d.id));
  } catch (e) {
    if (navigator.onLine && (e as {code?: string}).code !== 'unavailable') throw e;
    throw new Error('Conecte-se à internet para importar: o Titan precisa ver o que já entrou.');
  }
}

/** Grava só o que ainda não existe; o que já entrou não é tocado. Devolve quantos entraram. */
export async function importReadest(book: ReadestBook, items: ReadestItem[]): Promise<number> {
  // Lê de novo: outro aparelho pode ter importado enquanto a lista estava aberta.
  const {fresh} = planImport(items, book.hash, await knownReadestIds(book.hash)) as {fresh: ReadestItem[]};
  const now = Date.now();
  for (let i = 0; i < fresh.length; i += 200) {
    const batch = writeBatch(db);
    fresh.slice(i, i + 200).forEach((item, k) => batch.set(doc(highlightsCol(), highlightIdOf(book.hash, item.id)), readestHighlight(book, item, now + i + k)));
    await batch.commit();
  }
  return fresh.length;
}

/** O que ajuda a IA a acertar o sentido quando não há a frase do livro. */
export const clueOf = (h: Highlight) => ({title: h.bookTitle ?? '', note: h.quick ?? ''});

async function examplesFor(h: Highlight, providers: ProvidersDoc): Promise<Example[]> {
  if (h.passage) return [{en: h.text, pt: (await passageWithLlm(h.text, h.bookTitle ?? '', providers)).pt, book: true}];
  const out = await generateWithLlm(h.text, h.context, h.context ? [h.context] : [], NEW_SENTENCES, providers, clueOf(h));
  return [...out.items.map(i => ({...i, en: h.context, book: true})), ...out.examples];
}

const running = new Set<string>();

/** Pede as frases à IA e guarda no grifo, para não pedir de novo. Um pedido por vez para cada grifo. */
export async function prepareReadest(h: Highlight, providers: ProvidersDoc): Promise<void> {
  if (running.has(h.id)) return;
  running.add(h.id);
  try {
    await acked(updateDoc(highlightDoc(h.id), {status: 'pending', error: '', updatedAt: Date.now()}));
    const result = await examplesFor(h, providers).then(
      examples => ({status: 'done', examples}),
      e => ({status: 'error', error: (e as Error).message}));
    await acked(updateDoc(highlightDoc(h.id), {...result, updatedAt: Date.now()}));
  } finally { running.delete(h.id); }
}

const plain = (s: string) => s.replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ').trim();

/** Frase do livro colada pela pessoa: traduz, guarda no grifo e devolve pronta. */
export async function addBookSentence(h: Highlight, sentence: string, providers: ProvidersDoc): Promise<Example> {
  const en = sentence.replace(/\s+/g, ' ').trim();
  if (!plain(en).toLowerCase().includes(plain(h.text).toLowerCase())) throw new Error(`A frase precisa conter “${h.text}”.`);
  const {items: [made]} = await generateWithLlm(h.text, en, [en], 0, providers, clueOf(h));
  const example: Example = {...made, en, book: true};
  await acked(updateDoc(highlightDoc(h.id), {context: en, status: 'done', error: '', examples: [example, ...h.examples], updatedAt: Date.now()}));
  return example;
}

/** O baralho do livro; nasce no primeiro card. */
export async function ensureReadestDeck(h: Highlight, decks: Deck[]): Promise<string> {
  const id = readestDeckId(h.textId);
  if (decks.some(d => d.id === id && !d.deleted)) return id;
  const now = Date.now();
  await acked(setDoc(deckDoc(id), {title: h.bookTitle ?? 'Livro do Readest', kind: 'text', parentId: null, createdAt: now, updatedAt: now, deleted: false}));
  return id;
}
