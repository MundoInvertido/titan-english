// Tradução rápida da seleção: Google (endereço não oficial) com MyMemory de reserva. Uma tentativa em cada.
import {splitSentences} from './sentences.mjs';

const MAX_CHARS = 1000;
const MYMEMORY_MAX_BYTES = 500;
const googleUrl = q => `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=pt&dt=t&q=${encodeURIComponent(q)}`;

export function parseGoogle(json) {
  const parts = Array.isArray(json) && Array.isArray(json[0]) ? json[0] : null;
  if (!parts) return null;
  const text = parts.map(p => (Array.isArray(p) && typeof p[0] === 'string' ? p[0] : '')).join('').trim();
  return text || null;
}

export function parseMyMemory(json) {
  if (!json || Number(json.responseStatus) !== 200) return null;
  const text = json.responseData?.translatedText;
  return typeof text === 'string' && text.trim() ? text.trim() : null;
}

async function attempt(url, parse, fetchFn) {
  try {
    const res = await fetchFn(url);
    return res.ok ? parse(await res.json()) : null;
  } catch { return null; }
}

export async function quickTranslate(text, fetchFn = fetch) {
  const q = String(text ?? '').trim();
  if (!q) throw new Error('Nada para traduzir.');
  if (q.length > MAX_CHARS) throw new Error(`Selecione até ${MAX_CHARS} caracteres para traduzir.`);
  const google = await attempt(googleUrl(q), parseGoogle, fetchFn);
  if (google) return {translation: google, source: 'google'};
  if (new TextEncoder().encode(q).length <= MYMEMORY_MAX_BYTES) {
    const memory = await attempt(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(q)}&langpair=en|pt-BR`, parseMyMemory, fetchFn);
    if (memory) return {translation: memory, source: 'mymemory'};
  }
  throw new Error('A tradução rápida não respondeu agora. Você ainda pode grifar.');
}

const MARKS = /[[\]]/;

/**
 * O trecho e o resto da(s) frase(s) em que ele está. `before` e `after` vazios: traduzir só o trecho
 * (ele já é a frase inteira, a frase não cabe no pedido ou o texto já tem colchetes).
 * @returns {{before: string, text: string, after: string}}
 */
export function spotIn(paragraph, start, end) {
  const text = paragraph.slice(start, end);
  const alone = {before: '', text, after: ''};
  const touched = splitSentences(paragraph).filter(s => s.start < end && s.end > start);
  if (!touched.length) return alone;
  const before = paragraph.slice(Math.min(touched[0].start, start), start);
  const after = paragraph.slice(end, Math.max(touched.at(-1).end, end));
  if (!/[\p{L}\p{N}]/u.test(before + after)) return alone;
  if (before.length + text.length + after.length + 4 > MAX_CHARS || MARKS.test(before + text + after)) return alone;
  return {before, text, after};
}

/** Lê a frase traduzida com um único [[trecho]] (o Google às vezes come um colchete); null se a tradução perdeu ou quebrou a marca. */
export function parseMarked(translated) {
  const m = /^([^[\]]*)\[{1,2}([^[\]]*)\]{1,2}([^[\]]*)$/.exec(translated);
  const target = m?.[2].trim();
  return target ? {before: m[1], target, after: m[3]} : null;
}

/**
 * Tradução do trecho no sentido que ele tem na frase: o Google recebe a frase com o trecho entre [[ ]].
 * `alone`: o sentido veio do trecho sozinho, sem o contexto.
 */
export async function translateSpot({before, text, after}, fetchFn = fetch) {
  if (!before && !after) return quickTranslate(text, fetchFn);
  const marked = await attempt(googleUrl(`${before}[[${text}]]${after}`), parseGoogle, fetchFn);
  const sentence = marked && parseMarked(marked);
  if (sentence) return {translation: sentence.target, source: 'google', sentence};
  const quick = {...await quickTranslate(text, fetchFn), alone: true};
  return marked ? {...quick, sentence: {before: marked.replace(/[[\]]/g, ''), target: '', after: ''}} : quick;
}

/** Encurta o que vem antes do destaque, sem partir palavra, para ele caber nas duas linhas da prévia. */
export function nearTarget(before, max = 48) {
  if (before.length <= max) return before;
  return '…' + before.slice(-max).replace(/^\S*/, '');
}
