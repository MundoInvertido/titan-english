import {doc, getDocs, orderBy, query, setDoc, writeBatch} from 'firebase/firestore';
import {db} from '../firebase';
import {createDeck} from './decks';
import {acked, partsCol, textDoc, textsCol, type BookInfo, type ParaFormat} from './texts';
import {bookInfo} from '../domain/book.mjs';

export interface OpenedBook {
  title: string; author: string; cover: Blob | null; toc: BookInfo['toc'];
  parts: {title: string; paragraphs: string[]; format: ParaFormat[]}[];
}

const MAX_FILE = 200 * 1024 * 1024;
const MAX_COVER = 60000;

/** Lê o arquivo no próprio aparelho. O leitor de EPUB só é baixado aqui, na primeira vez. */
export async function readBook(file: File): Promise<OpenedBook> {
  if (file.size > MAX_FILE) throw new Error('Este arquivo é grande demais (limite de 200 MB).');
  const {openEpub} = await import('../epub/open.mjs');
  return await openEpub(new Uint8Array(await file.arrayBuffer())) as OpenedBook;
}

/** Capa pequena em JPEG (data URL); '' se não houver ou se a imagem não abrir. */
async function smallCover(cover: Blob | null): Promise<string> {
  if (!cover) return '';
  try {
    const image = await createImageBitmap(cover);
    const scale = Math.min(1, 240 / image.width);
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    image.close();
    return [0.75, 0.5].map(q => canvas.toDataURL('image/jpeg', q)).find(url => url.length <= MAX_COVER) ?? '';
  } catch { return ''; }
}

/** Grava as partes e o baralho e, por último, o livro: se algo falhar antes, nada aparece na estante. */
export async function saveBook(book: OpenedBook): Promise<string> {
  const id = doc(textsCol()).id;
  const info = bookInfo(book, await smallCover(book.cover)) as BookInfo;
  for (let i = 0; i < book.parts.length; i += 5) {
    const batch = writeBatch(db);
    book.parts.slice(i, i + 5).forEach(({paragraphs, format}, k) => batch.set(doc(partsCol(id), String(i + k)), {n: i + k, paragraphs, format}));
    await acked(batch.commit());
  }
  const deckId = await createDeck(book.title, 'text');
  const now = Date.now();
  await acked(setDoc(textDoc(id), {
    title: book.title.replace(/\s+/g, ' ').trim(), deckId, partCount: book.parts.length, readPos: {part: 0, para: 0},
    book: info, createdAt: now, updatedAt: now, deleted: false
  }));
  return id;
}

export async function loadBookParts(textId: string): Promise<{paragraphs: string[][]; formats: ParaFormat[][]}> {
  const snap = await getDocs(query(partsCol(textId), orderBy('n')));
  const docs = snap.docs.map(d => d.data() as {paragraphs: string[]; format?: ParaFormat[]});
  return {paragraphs: docs.map(d => d.paragraphs), formats: docs.map(d => d.format ?? [])};
}
