// Letras de música: LRC, título do vídeo, resultados do LRCLIB e tempos dos versos (puro, testável).
import {splitSentences} from './sentences.mjs';

const hasWords = s => /[\p{L}\p{N}]/u.test(s);

/** Tem ao menos uma marca de tempo [mm:ss(.xx)]? */
export function isLrc(text) {
  return /\[\d{1,3}:\d{2}(?:[.:]\d{1,3})?\]/.test(String(text));
}

/**
 * Versos com texto de um LRC, em ordem de tempo. Ignora metadados ([ar:…]), linhas sem palavras (♪)
 * e repete o verso para cada marca da linha ([00:12][01:30]refrão).
 * @returns {{start: number, text: string}[]}
 */
export function parseLrc(text) {
  const out = [];
  for (const line of String(text).split(/\r?\n/)) {
    const starts = [];
    let rest = line.trim(), m;
    while ((m = /^\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/.exec(rest))) {
      starts.push(Number(m[1]) * 60 + Number(m[2]) + (m[3] ? Number('0.' + m[3]) : 0));
      rest = rest.slice(m[0].length).trimStart();
    }
    const words = rest.replace(/\s+/g, ' ').trim();
    if (!starts.length || !hasWords(words)) continue;
    for (const start of starts) out.push({start, text: words});
  }
  return out.sort((a, b) => a.start - b.start);
}

/** Letra sem tempos: uma linha não vazia (com palavras) por verso. */
export function plainToLines(text) {
  return String(text).split(/\r?\n/).map(l => l.replace(/\s+/g, ' ').trim()).filter(hasWords).map(text => ({start: null, text}));
}

const NOISE = [
  /\((?:official|lyrics?|audio|video|music video|visuali[sz]er|live|hd|hq|4k)[^)]*\)/gi,
  /\[(?:official|lyrics?|audio|video|music video|visuali[sz]er|live|hd|hq|4k)[^\]]*\]/gi,
];

/** Título do YouTube sem "(Official Video)", "[Lyric Video]", "HD", "ft. …", "| …". */
export function cleanVideoTitle(title) {
  let s = String(title).split('|')[0];
  for (const re of NOISE) s = s.replace(re, ' ');
  s = s.replace(/\s(?:ft|feat|featuring)\.?\s.*$/i, ' ');
  s = s.replace(/\b(?:HD|HQ|4K)\b/g, ' ');
  return s.replace(/\s+/g, ' ').trim();
}

/**
 * Resultados do LRCLIB: os com tempo primeiro. Com a duração do vídeo (s), cada grupo vai da duração mais próxima
 * para a mais distante (sem duração no fim); sem ela, fica a ordem original.
 * @param {any[] | null | undefined} results
 * @param {number | null} [videoDuration]
 */
export function rankResults(results, videoDuration = null) {
  const list = results || [];
  const gap = r => (r.duration > 0 ? Math.abs(r.duration - videoDuration) : Infinity);
  const order = group => (videoDuration > 0 ? [...group].sort((a, b) => gap(a) - gap(b)) : group);
  return [...order(list.filter(r => r.syncedLyrics)), ...order(list.filter(r => !r.syncedLyrics))];
}

/** Diferença máxima (s) entre a faixa e o vídeo para sugerir a letra sozinho (clipes costumam ter alguns segundos a mais). */
export const MATCH_TOLERANCE = 5;

/**
 * A letra com tempo que combina com o vídeo pela duração (a mais próxima, até MATCH_TOLERANCE), ou null.
 * @param {any[]} results
 * @param {number | null} videoDuration
 */
export function matchByDuration(results, videoDuration) {
  if (!(videoDuration > 0)) return null;
  const best = rankResults(results, videoDuration)[0];
  return best?.syncedLyrics && best.duration > 0 && Math.abs(best.duration - videoDuration) <= MATCH_TOLERANCE ? best : null;
}

/**
 * Versos → parte única do leitor: um parágrafo por verso e, com tempos, `t` alinhado com splitSentences
 * (frases seguintes do verso ganham tempo repartido pela posição até o verso seguinte; o último verso dura 4 s).
 * @returns {{paragraphs: string[], times: {t: number[]}[] | null}}
 */
export function lyricsToPart(lines) {
  const paragraphs = lines.map(l => l.text);
  if (lines.some(l => l.start === null || l.start === undefined)) return {paragraphs, times: null};
  const times = lines.map((l, i) => {
    const next = lines[i + 1]?.start ?? l.start + 4;
    const span = Math.max(0, next - l.start);
    const sentences = splitSentences(l.text);
    const t = sentences.map((s, k) => (k === 0 ? l.start : Math.round((l.start + span * (s.start / l.text.length)) * 100) / 100));
    return {t: t.length ? t : [l.start]};
  });
  return {paragraphs, times};
}

/** Cópia dos tempos (por parte) com `offset` segundos somados; offset 0 devolve o mesmo array. */
export function shiftTimes(times, offset) {
  if (!offset) return times;
  return times.map(part => (part ? part.map(p => (p ? {...p, t: p.t.map(x => x + offset)} : p)) : part));
}

/**
 * Legenda do próprio vídeo → LRC (a sincronia exata do clipe). Tira marcas como [Music], (Instrumental) e ♪,
 * junta quebras de linha e descarta linhas vazias.
 * @param {{start: number, text: string}[]} lines
 */
export function captionsToLrc(lines) {
  const stamp = s => {
    const cs = Math.round(s * 100);
    return `[${String(Math.floor(cs / 6000)).padStart(2, '0')}:${String(Math.floor(cs / 100) % 60).padStart(2, '0')}.${String(cs % 100).padStart(2, '0')}]`;
  };
  return (lines || [])
    .map(l => ({start: l.start, text: String(l.text ?? '').replace(/\[[^\]]*\]|\([^)]*\)|[♪♫]/g, ' ').replace(/\s+/g, ' ').trim()}))
    .filter(l => l.text && Number.isFinite(l.start))
    .map(l => `${stamp(l.start)} ${l.text}`)
    .join('\n');
}
