// Responder ao vídeo: paradas nas perguntas, trecho de contexto, pedidos à IA e card (puro, testável).
import {splitSentences} from './sentences.mjs';

const isQuestion = s => /\?[\s"')\]”’]*$/.test(s);

/** Tempo da primeira frase depois de (part, para, index), atravessando parágrafos e partes; null no fim. */
function nextStart(times, part, para, index) {
  const list = times[part]?.[para]?.t;
  if (list && list[index + 1] !== undefined) return list[index + 1];
  for (let pt = part; pt < times.length; pt++) {
    const paras = times[pt] || [];
    for (let p = pt === part ? para + 1 : 0; p < paras.length; p++) {
      const first = paras[p]?.t?.[0];
      if (first !== undefined) return first;
    }
  }
  return null;
}

/**
 * Frases terminadas em "?" que têm tempo, com o fim (início da frase seguinte, ou 4 s depois).
 * @param {string[][]} parts
 * @param {({t: number[]}[] | null)[]} times
 * @returns {{part: number, para: number, index: number, text: string, start: number, end: number}[]}
 */
export function questionStops(parts, times) {
  const out = [];
  (parts || []).forEach((paras, part) => {
    if (!times?.[part]) return;
    (paras || []).forEach((paragraph, para) => {
      const list = times[part][para]?.t;
      if (!list) return;
      splitSentences(paragraph).forEach((s, index) => {
        const start = list[index];
        if (start === undefined || !isQuestion(s.text)) return;
        out.push({part, para, index, text: s.text, start, end: nextStart(times, part, para, index) ?? start + 4});
      });
    });
  });
  return out;
}

export const stopKey = s => `${s.part}:${s.para}:${s.index}`;

/** Maior salto entre dois tempos do player que ainda conta como reprodução (mais que isso foi um pulo). */
const MAX_STEP = 1.5;

/** A pergunta cujo fim o vídeo acabou de cruzar tocando (não num pulo), ainda não respondida nesta sessão. */
export function dueStop(stops, prevSec, nowSec, done) {
  if (!(nowSec > prevSec) || nowSec - prevSec > MAX_STEP) return null;
  return stops.find(s => prevSec < s.end && s.end <= nowSec && !done.has(stopKey(s))) ?? null;
}

/** A frase e até `n` frases anteriores do mesmo trecho (parte), para a IA criar a pergunta. */
export function contextBefore(parts, part, para, index, n = 6) {
  const sentences = [];
  (parts?.[part] || []).slice(0, para + 1).forEach((paragraph, p) => {
    const list = splitSentences(paragraph).map(s => s.text);
    sentences.push(...(p === para ? list.slice(0, index + 1) : list));
  });
  return sentences.slice(-(n + 1)).join(' ');
}
