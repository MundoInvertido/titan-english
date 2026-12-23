// Praticar no texto: onde a voz do leitor para para repetir a frase ou responder à pergunta do parágrafo (puro, testável).
import {MIN_REPEAT_WORDS, wordCount} from './answer.mjs';

/**
 * @typedef {{part: number, para: number, sent: number}} Pos
 * @typedef {{text: string}[][][]} Sents frases por parte, parágrafo e frase
 */

/** Parágrafos somam pelo menos isto antes de uma pergunta; os mais curtos se juntam ao seguinte. */
export const MIN_BLOCK_WORDS = 12;

/** Modo salvo em localStorage. */
export function readPracticeMode(raw) {
  return raw === 'every' || raw === 'paragraphs' ? raw : 'off';
}

/**
 * Blocos de parágrafos de uma parte, cada um com uma pergunta. A sobra do fim vale com MIN_REPEAT_WORDS+ palavras.
 * @param {{text: string}[][]} paras
 * @returns {{from: number, to: number}[]} índices de parágrafos com frases
 */
export function blocksOf(paras) {
  const out = [];
  let from = -1, to = -1, words = 0;
  const close = () => { out.push({from, to}); from = -1; words = 0; };
  (paras || []).forEach((sentences, para) => {
    if (!sentences.length) return;
    if (from < 0) from = para;
    to = para;
    words += sentences.reduce((n, s) => n + wordCount(s.text), 0);
    if (words >= MIN_BLOCK_WORDS) close();
  });
  if (from >= 0 && words >= MIN_REPEAT_WORDS) close();
  return out;
}

const span = (paras, part, b) => ({
  from: {part, para: b.from, sent: 0},
  to: {part, para: b.to, sent: paras[b.to].length - 1}
});

/** O bloco em que a frase está; fora de qualquer bloco (sobra curta), o próprio parágrafo. */
export function blockAt(sents, pos) {
  const paras = sents[pos.part];
  const block = blocksOf(paras).find(b => b.from <= pos.para && pos.para <= b.to);
  return span(paras, pos.part, block ?? {from: pos.para, to: pos.para});
}

/**
 * O que fazer quando a voz termina a frase `pos`: nada, abrir o Repita ou perguntar sobre o bloco.
 * @param {Sents} sents
 * @param {Pos} pos
 * @param {'off'|'every'|'paragraphs'} mode
 * @returns {null | {kind: 'repeat'} | {kind: 'ask', from: Pos, to: Pos}}
 */
export function practiceStop(sents, pos, mode) {
  const paras = sents[pos.part];
  const sentence = paras?.[pos.para]?.[pos.sent];
  if (!sentence) return null;
  if (mode === 'every') return wordCount(sentence.text) >= MIN_REPEAT_WORDS ? {kind: 'repeat'} : null;
  if (mode !== 'paragraphs' || pos.sent !== paras[pos.para].length - 1) return null;
  const block = blocksOf(paras).find(b => b.to === pos.para);
  return block ? {kind: 'ask', ...span(paras, pos.part, block)} : null;
}

/** Texto do bloco para o pedido à IA: as últimas `max` frases. */
export function blockText(sents, from, to, max = 12) {
  return sents[from.part].slice(from.para, to.para + 1).flat().map(s => s.text).slice(-max).join(' ');
}
