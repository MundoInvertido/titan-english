import {compareSpeech, normalizeWords} from './speech.mjs';

/** Karaokê do Music: o que foi ouvido em cada verso e a nota dele. Tempos em segundos do vídeo. */

/** O reconhecimento de voz entrega o texto um pouco depois de a pessoa cantar. */
export const KARAOKE_LAG = 1.5;

/** Janela de cada verso: do começo dele ao começo do seguinte + atraso (o último dura `lastLen` s). */
export function verseWindows(starts, lastLen = 6) {
  return starts.map((s, i) => ({from: s, to: (i + 1 < starts.length ? starts[i + 1] : s + lastLen) + KARAOKE_LAG}));
}

/** Texto dos trechos ouvidos `{from, to, text}` que cruzam a janela, na ordem em que começaram. */
export function heardIn(segments, w) {
  return segments.filter(s => s.text && s.from < w.to && s.to > w.from)
    .sort((a, b) => a.from - b.from).map(s => s.text.trim()).filter(Boolean).join(' ');
}

/**
 * Nota do verso (como no Falar) e as palavras que faltaram, com posição no verso (sem pontuação nas pontas),
 * para grifar. `null` se o verso não tem palavras (só "♪", por exemplo).
 */
export function scoreVerse(verse, heard) {
  const pieces = [...String(verse).matchAll(/\S+/g)].filter(m => normalizeWords(m[0]).length);
  if (!pieces.length) return null;
  const r = compareSpeech(verse, heard);
  const missed = [];
  r.words.forEach((w, k) => {
    if (w.status !== 'miss' || !pieces[k]) return;
    const raw = pieces[k][0];
    const lead = raw.length - raw.replace(/^[^\p{L}\p{N}]+/u, '').length;
    const core = raw.slice(lead).replace(/[^\p{L}\p{N}]+$/u, '');
    const start = pieces[k].index + lead;
    missed.push({start, end: start + core.length, word: core});
  });
  return {...r, missed};
}

/** Média arredondada das notas dos versos que contam (ignora `null`). */
export function karaokeAverage(scores) {
  const v = scores.filter(s => typeof s === 'number');
  return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : 0;
}
