// Frases do leitor e ordem de leitura (puro, testável).
import {DEFAULT_INSTRUCTIONS, VOICE_PROVIDERS} from './voice.mjs';

const ABBREV = new Set(['mr', 'mrs', 'ms', 'dr', 'st', 'vs', 'jr', 'sr', 'prof', 'mt', 'no']);

/** A palavra antes do ponto é abreviação? (Mr, Dr, e.g, U.S, inicial "J"). */
function isAbbrev(word) {
  const w = word.replace(/^["'(“‘]+/, '');
  if (ABBREV.has(w.toLowerCase())) return true;
  if (/^([a-z]\.)+[a-z]$/i.test(w)) return true;
  return /^[B-HJ-Z]$/.test(w);
}

/**
 * Divide o parágrafo em frases. Corta depois de . ! ? (com aspas ou parênteses de fechamento)
 * quando vem espaço e letra maiúscula, dígito ou abertura de aspas/parênteses.
 * @returns {{start: number, end: number, text: string}[]} índices no parágrafo, sem espaços nas pontas
 */
export function splitSentences(p) {
  const cuts = [];
  const re = /[.!?]+["')\]”’]*(?=\s+["'(“‘]?[A-Z0-9])/g;
  for (let m; (m = re.exec(p));) {
    if (m[0].startsWith('.') && !m[0].startsWith('..')) {
      const before = p.slice(Math.max(0, m.index - 40), m.index).match(/\S+$/)?.[0] ?? '';
      if (isAbbrev(before)) continue;
    }
    cuts.push(m.index + m[0].length);
  }
  cuts.push(p.length);
  const out = [];
  let from = 0;
  for (const cut of cuts) {
    let start = from, end = cut;
    while (start < end && /\s/.test(p[start])) start++;
    while (end > start && /\s/.test(p[end - 1])) end--;
    if (end > start) out.push({start, end, text: p.slice(start, end)});
    from = cut;
  }
  return out;
}

/** Índice da frase que contém o offset (ou a seguinte); a última se passar do fim; -1 sem frases. */
export function sentenceAt(list, offset) {
  if (!list.length) return -1;
  const i = list.findIndex(s => offset < s.end);
  return i === -1 ? list.length - 1 : i;
}

/** Primeira frase a partir de (part, para), pulando parágrafos sem frases. */
export function firstPos(counts, part, para) {
  for (let pt = part; pt < counts.length; pt++) {
    for (let pa = pt === part ? para : 0; pa < counts[pt].length; pa++) {
      if (counts[pt][pa] > 0) return {part: pt, para: pa, sent: 0};
    }
  }
  return null;
}

/** Próxima frase depois de pos, ou null no fim do texto. counts[part][para] = número de frases. */
export function nextPos(counts, pos) {
  if (pos.sent + 1 < (counts[pos.part]?.[pos.para] ?? 0)) return {...pos, sent: pos.sent + 1};
  return firstPos(counts, pos.part, pos.para + 1);
}

/** Chave do áudio guardado: muda se a voz, o modelo, as instruções ou o texto mudarem. */
export function audioKey(cfg, text) {
  const preset = VOICE_PROVIDERS.find(p => p.id === 'openai');
  const model = cfg.model?.trim() || preset.model;
  const voice = cfg.voice?.trim() || preset.voice;
  const instructions = model === 'gpt-4o-mini-tts' ? cfg.instructions?.trim() || DEFAULT_INSTRUCTIONS : '';
  return JSON.stringify([model, voice, instructions, text]);
}

/** Frase anterior a pos (pulando parágrafos vazios); no início do texto, a própria pos. */
export function prevPos(counts, pos) {
  if (pos.sent > 0) return {...pos, sent: pos.sent - 1};
  for (let pt = pos.part; pt >= 0; pt--) {
    for (let pa = pt === pos.part ? pos.para - 1 : (counts[pt]?.length ?? 0) - 1; pa >= 0; pa--) {
      const n = counts[pt][pa];
      if (n > 0) return {part: pt, para: pa, sent: n - 1};
    }
  }
  return pos;
}

/** Posição da frase no texto todo: número (a partir de 1), total e porcentagem arredondada. */
export function progressOf(counts, pos) {
  let total = 0, before = 0;
  counts.forEach((paras, pt) => paras.forEach((n, pa) => {
    if (pt < pos.part || (pt === pos.part && pa < pos.para)) before += n;
    total += n;
  }));
  if (!total) return {index: 0, total: 0, percent: 0};
  const index = before + pos.sent + 1;
  return {index, total, percent: Math.round(index / total * 100)};
}
