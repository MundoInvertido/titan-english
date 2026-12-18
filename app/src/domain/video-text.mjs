// Legenda de vídeo → texto do leitor: pedaços para a IA, conferência de palavras e tempos por frase (puro).
import {splitSentences} from './sentences.mjs';
import {splitParts} from './texts.mjs';

/** Pedaços de `size` linhas, com o número da primeira linha. */
export function chunkLines(lines, size = 150) {
  const out = [];
  for (let from = 0; from < lines.length; from += size) out.push({from, lines: lines.slice(from, from + size)});
  return out;
}

export function buildPolishPrompt(chunk) {
  const numbered = chunk.lines.map((l, i) => `${chunk.from + i}: ${l.text}`).join('\n');
  return `These are numbered lines of an English YouTube caption, in order.
Turn them into readable text: add punctuation and capital letters, split into sentences, and group the sentences into paragraphs of 3 to 6 sentences.
Rules: never change, add or remove any word, keep every word in the same order; only punctuation, capitalization and the division may change.
For each sentence give the number of the line where it starts.
Answer only with JSON in this shape: {"paragraphs":[[{"line":N,"text":"Sentence."}]]}

${numbered}`;
}

/** Lê a resposta da IA; null se não for o formato pedido. */
export function parsePolish(text) {
  const body = String(text ?? '').replace(/^\s*```(?:json)?\s*|\s*```\s*$/g, '');
  let data;
  try { data = JSON.parse(body); } catch { return null; }
  const paragraphs = data?.paragraphs;
  if (!Array.isArray(paragraphs) || !paragraphs.length) return null;
  const ok = paragraphs.every(p => Array.isArray(p) && p.length &&
    p.every(s => Number.isInteger(s?.line) && typeof s.text === 'string' && s.text.trim()));
  return ok ? paragraphs.map(p => p.map(s => ({line: s.line, text: s.text.trim()}))) : null;
}

/** Palavras em minúsculas, sem pontuação (mantém apóstrofo interno). */
export function wordsOf(s) {
  return String(s).toLowerCase().replace(/[’‘]/g, "'").replace(/[^\p{L}\p{N}']+/gu, ' ')
    .split(' ').map(w => w.replace(/^'+|'+$/g, '')).filter(Boolean);
}

const join = paragraphs => paragraphs.flat().map(s => s.text).join(' ');

/** A IA manteve exatamente as mesmas palavras, na mesma ordem? */
export function sameWords(chunk, paragraphs) {
  const a = wordsOf(chunk.lines.map(l => l.text).join(' '));
  const b = wordsOf(join(paragraphs));
  return a.length === b.length && a.every((w, i) => w === b[i]);
}

/** Mesmas palavras e números de linha dentro do pedaço, sem voltar atrás. */
export function acceptable(chunk, paragraphs) {
  const nums = paragraphs.flat().map(s => s.line);
  const inRange = nums.every(n => n >= chunk.from && n < chunk.from + chunk.lines.length);
  const ordered = nums.every((n, i) => i === 0 || n >= nums[i - 1]);
  return inRange && ordered && sameWords(chunk, paragraphs);
}

/** Reserva sem IA: cada linha vira uma frase, 5 por parágrafo. */
export function rawParagraphs(chunk) {
  const sentences = chunk.lines.map((l, i) => ({line: chunk.from + i, text: l.text}));
  const out = [];
  for (let i = 0; i < sentences.length; i += 5) out.push(sentences.slice(i, i + 5));
  return out;
}

/** Um tempo para cada frase do leitor (splitSentences): o da frase da IA onde ela começa. */
export function timesFor(sentences, lines) {
  const starts = [];
  let pos = 0;
  for (const s of sentences) { starts.push(pos); pos += s.text.length + 1; }
  const paragraph = sentences.map(s => s.text).join(' ');
  return splitSentences(paragraph).map(r => {
    let k = 0;
    while (k + 1 < starts.length && starts[k + 1] <= r.start) k++;
    return lines[sentences[k].line]?.start ?? 0;
  });
}

/** Junta os pedaços ajustados em partes do leitor, com os tempos alinhados por parágrafo. */
export function assemble(lines, polished) {
  const paragraphs = polished.flat();
  const texts = paragraphs.map(p => p.map(s => s.text).join(' '));
  const all = paragraphs.map(p => ({t: timesFor(p, lines)}));
  const parts = splitParts(texts);
  let k = 0;
  const times = parts.map(part => { const slice = all.slice(k, k + part.length); k += part.length; return slice; });
  return {parts, times};
}

const at = (times, part, para) => times?.[part]?.[para]?.t;

/** Trecho de uma frase: do início dela ao início da seguinte (no parágrafo, no próximo ou na próxima parte); null sem tempos. */
export function sentenceRange(times, part, para, index) {
  const list = at(times, part, para);
  const start = list?.[index];
  if (start === undefined) return null;
  const end = list[index + 1] ?? at(times, part, para + 1)?.[0] ?? at(times, part + 1, 0)?.[0] ?? null;
  return {start, end};
}

/** Momento do vídeo para um grifo: o início da frase que contém o offset; null sem tempos. */
export function videoMomentFor(times, part, para, paragraph, offset) {
  const list = at(times, part, para);
  if (!list) return null;
  const sentences = splitSentences(paragraph);
  let i = sentences.findIndex(s => offset < s.end);
  if (i === -1) i = sentences.length - 1;
  const t = list[Math.max(0, i)];
  return t === undefined ? null : {t};
}

/**
 * Frase que está tocando no segundo `sec`: a última que começa até ele; null sem tempos.
 * @returns {{part: number, para: number, index: number} | null}
 */
export function sentenceAtTime(times, sec) {
  /** @type {{part: number, para: number, index: number} | null} */
  let found = null;
  (times || []).forEach((paras, part) => (paras || []).forEach((p, para) => (p?.t || []).forEach((t, index) => {
    if (t <= sec || found === null) found = {part, para, index};
  })));
  return found;
}
