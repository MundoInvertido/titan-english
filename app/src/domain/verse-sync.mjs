import {lyricsToPart} from './lyrics.mjs';

/** Ajuste fino da letra verso por verso (tela Ajustar versos do Music). Tempos em segundos. */

const r2 = x => Math.round(x * 100) / 100;

/**
 * Move só o verso i, preso entre o anterior e o seguinte (com folga `gap`). O primeiro não fica abaixo de zero.
 * @param {number[]} starts @param {number} i @param {number} delta
 */
export function nudgeVerse(starts, i, delta, gap = 0.1) {
  const out = starts.slice();
  const lo = i > 0 ? starts[i - 1] + gap : 0;
  const hi = i < starts.length - 1 ? starts[i + 1] - gap : Infinity;
  out[i] = r2(Math.min(hi, Math.max(lo, starts[i] + delta)));
  return out;
}

/** Move todos os versos juntos, sem nenhum ficar abaixo de zero. */
export function shiftAll(starts, delta) {
  return starts.map(s => r2(Math.max(0, s + delta)));
}

/**
 * Marca o começo do verso i no instante t (modo Marcar tocando). Os seguintes andam o mesmo tanto, para a
 * ordem continuar certa se o usuário parar no meio. Nunca antes do verso anterior + `gap`.
 */
export function markVerse(starts, i, t, gap = 0.1) {
  const at = Math.max(i > 0 ? starts[i - 1] + gap : 0, t);
  const d = at - starts[i];
  return starts.map((s, k) => (k < i ? s : r2(s + d)));
}

/** Tempos da parte (como na criação da música) a partir dos versos e dos novos começos. */
export function timesFromStarts(paragraphs, starts) {
  return lyricsToPart(paragraphs.map((text, i) => ({text, start: starts[i]}))).times;
}
