import {doc, setDoc, writeBatch} from 'firebase/firestore';
import {db} from '../firebase';
import {createDeck} from './decks';
import {polishWithLlm, type CaptionLine, type PolishedSentence} from './llm';
import type {ProvidersDoc} from './providers';
import {acked, partsCol, textDoc, textsCol, type VideoInfo} from './texts';
import {acceptable, assemble, chunkLines, rawParagraphs} from '../domain/video-text.mjs';
import {parseTranscript} from '../domain/transcribe.mjs';
import {transcribeYouTube} from './gemini';

/** Servidor da legenda na Cloudflare (pasta worker/). */
export const CAPTIONS_URL = 'https://titan-legenda.nathan-nathanael.workers.dev/legenda';

export interface Captions { title: string; lang: string; kind: string; lines: CaptionLine[] }

/** Erro do servidor que a reserva do Gemini não resolve (link errado, vídeo sem inglês, sem internet). */
export class FinalError extends Error {}

/** Título do vídeo pelo oEmbed do YouTube (aceita pedidos do site); vazio se falhar. */
export async function videoTitle(videoId: string): Promise<string> {
  try {
    const r = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent('https://www.youtube.com/watch?v=' + videoId)}`);
    return r.ok ? String((await r.json()).title ?? '') : '';
  } catch { return ''; }
}

/** Reserva: o Gemini transcreve o vídeo (texto da IA, não a legenda do YouTube). */
export async function transcribeCaptions(videoId: string): Promise<Captions> {
  const lines = parseTranscript(await transcribeYouTube(videoId));
  if (!lines) throw new Error('O Gemini respondeu em um formato inesperado. Tente de novo ou cole a transcrição.');
  return {title: await videoTitle(videoId), lang: 'en', kind: 'gemini', lines};
}

/** Busca a legenda em inglês do vídeo; o erro traz a mensagem do servidor. */
export async function fetchCaptions(videoId: string): Promise<Captions> {
  if (!navigator.onLine) throw new FinalError('Sem internet.');
  let r: Response;
  try {
    r = await fetch(`${CAPTIONS_URL}?v=${encodeURIComponent(videoId)}`);
  } catch {
    throw new Error('Não deu para falar com o servidor da legenda. Tente de novo ou cole a transcrição.');
  }
  const body = await r.json().catch(() => ({})) as Partial<Captions> & {error?: string};
  if (r.status === 400 || r.status === 404) throw new FinalError(body.error || 'Este vídeo não tem legenda em inglês.');
  if (!r.ok || !body.lines?.length) throw new Error(body.error || 'O YouTube não entregou a legenda agora. Tente de novo ou cole a transcrição.');
  return {title: body.title || await videoTitle(videoId), lang: body.lang ?? 'en', kind: body.kind ?? 'unknown', lines: body.lines};
}

/**
 * Ajusta a legenda pela IA (pedaço a pedaço; pedaço recusado ou com palavras trocadas fica cru),
 * cria o baralho e grava o vídeo como texto, com os tempos nas partes. Devolve o id do texto.
 */
export async function createVideo(
  title: string, video: VideoInfo, lines: CaptionLine[], providers: ProvidersDoc,
  onProgress: (done: number, total: number, raw: number) => void,
): Promise<string> {
  const cleanTitle = title.replace(/\s+/g, ' ').trim();
  if (!cleanTitle) throw new Error('Dê um título ao vídeo.');
  if (!lines.length) throw new Error('A legenda está vazia.');
  const chunks = chunkLines(lines);
  const polished: PolishedSentence[][][] = new Array(chunks.length);
  let raw = 0, done = 0, next = 0;
  onProgress(0, chunks.length, raw);
  // Até 3 pedidos ao mesmo tempo: cada pedaço leva cerca de 40 s na IA.
  const worker = async () => {
    for (let i = next++; i < chunks.length; i = next++) {
      const chunk = chunks[i];
      let result: PolishedSentence[][] | null = null;
      try {
        const p = await polishWithLlm(chunk, providers);
        if (acceptable(chunk, p)) result = p;
      } catch { /* fica cru */ }
      if (!result) { result = rawParagraphs(chunk) as PolishedSentence[][]; raw++; }
      polished[i] = result;
      onProgress(++done, chunks.length, raw);
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  const {parts, times} = assemble(lines, polished) as {parts: string[][]; times: {t: number[]}[][]};
  const deckId = await createDeck(cleanTitle, 'video');
  const id = doc(textsCol()).id;
  const now = Date.now();
  await acked(setDoc(textDoc(id), {title: cleanTitle, deckId, partCount: parts.length, readPos: {part: 0, para: 0},
    video, createdAt: now, updatedAt: now, deleted: false}));
  for (let i = 0; i < parts.length; i += 5) {
    const batch = writeBatch(db);
    parts.slice(i, i + 5).forEach((paragraphs, k) =>
      batch.set(doc(partsCol(id), String(i + k)), {n: i + k, paragraphs, times: times[i + k]}));
    await acked(batch.commit());
  }
  return id;
}
