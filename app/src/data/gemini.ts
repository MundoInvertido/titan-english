import {getAI, getGenerativeModel, GoogleAIBackend, type Part} from 'firebase/ai';
import {app} from '../firebase';
import {buildTranslationPrompt, parseTranslation} from '../domain/gemini-format.mjs';
import {fail} from '../domain/providers.mjs';
import {SEGMENT, segmentPrompt} from '../domain/transcribe.mjs';

// Nome do modelo citado na documentação do SDK instalado; conferir no teste real (cota gratuita).
export const GEMINI_MODEL = 'gemini-3.6-flash';

export interface Translation { translation: string; examples: {en: string; pt: string; pron?: string; ipa?: string}[]; pronunciation: string; ipa: string }

const model = () => getGenerativeModel(getAI(app, {backend: new GoogleAIBackend()}), {
  model: GEMINI_MODEL,
  generationConfig: {responseMimeType: 'application/json'}
});

/** Envia um pedido que deve responder em JSON e devolve o texto. Uma tentativa só, sem repetição. */
export async function askGemini(prompt: string): Promise<string> {
  if (!navigator.onLine) throw fail('other', 'Sem internet. Tente de novo quando voltar.');
  try {
    const result = await model().generateContent(prompt);
    return result.response.text();
  } catch (e) {
    const msg = String((e as Error).message ?? e);
    if (/quota|429|RESOURCE_EXHAUSTED/i.test(msg)) throw fail('quota', 'A cota gratuita do Gemini acabou por agora. Tente mais tarde.');
    throw fail('other', 'Não consegui falar com o Gemini. Confira se o AI Logic está ativado e tente de novo.');
  }
}

/** Pede tradução e exemplos de uma expressão no contexto da frase. */
export async function translateHighlight(expression: string, context: string): Promise<Translation> {
  const parsed = parseTranslation(await askGemini(buildTranslationPrompt(expression, context)));
  if (!parsed) throw new Error('O Gemini respondeu em um formato inesperado. Tente de novo.');
  return parsed;
}

/** O trecho pedido começa depois do fim do vídeo (o Gemini responde 400 "empty, corrupted, or malformed"). */
export class PastEnd extends Error {}
/** Erro passageiro do Gemini (sobrecarga, 5xx, rede): vale tentar de novo daqui a pouco. */
export class Busy extends Error {}

/**
 * Reserva dos vídeos: o Gemini assiste a um trecho de 10 minutos do vídeo público (a partir de `from` segundos)
 * e devolve o texto do que foi falado. Um quadro a cada 10 s: só a fala importa e o custo cai a um terço.
 */
export async function transcribeYouTube(videoId: string, from: number): Promise<string> {
  if (!navigator.onLine) throw new Error('Sem internet.');
  try {
    const result = await model().generateContent([
      // videoMetadata em fileData não está no tipo do SDK, mas o servidor aceita (testado em 18/12: 13,7 mil → 4,7 mil tokens).
      {type: 'fileData', fileData: {mimeType: 'video/mp4', fileUri: `https://www.youtube.com/watch?v=${videoId}`},
        videoMetadata: {fps: 0.1, startOffset: `${from}s`, endOffset: `${from + SEGMENT}s`}} as unknown as Part,
      {type: 'text', text: segmentPrompt(from, from + SEGMENT)},
    ]);
    return result.response.text();
  } catch (e) {
    const msg = String((e as Error).message ?? e);
    if (/empty, corrupted, or malformed|Unable to process input/i.test(msg)) throw new PastEnd('fim do vídeo');
    if (/overloaded|UNAVAILABLE|\[50\d|Failed to fetch|NetworkError/i.test(msg)) throw new Busy('O Gemini está sobrecarregado agora. Tente de novo em alguns minutos ou cole a transcrição.');
    if (/quota|429|RESOURCE_EXHAUSTED/i.test(msg)) throw new Error('A cota gratuita do Gemini acabou por agora. Tente mais tarde ou cole a transcrição.');
    if (/tokens? (count|limit)|exceeds? the (maximum|limit)|too (large|long)/i.test(msg)) throw new Error('O vídeo é longo demais para o Gemini transcrever. Cole a transcrição.');
    throw new Error('O Gemini não conseguiu transcrever este vídeo. Tente de novo ou cole a transcrição.');
  }
}
