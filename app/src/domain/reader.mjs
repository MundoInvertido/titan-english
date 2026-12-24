// Leitor de livros em páginas: preferências, medidas da página, posição no livro e busca (puro, testável).

export const SIZES = [0.85, 0.95, 1.05, 1.2, 1.35, 1.5, 1.7, 1.9];
export const LINES = [1.4, 1.6, 1.8];
const CHOICES = {
  size: SIZES, line: LINES, margin: ['narrow', 'medium', 'wide'], font: ['literata', 'outfit', 'instrument'],
  align: ['justify', 'left'], mode: ['pages', 'scroll'], paper: ['auto', 'light', 'sepia', 'dark', 'black']
};
/**
 * @typedef {{size: number, line: number, margin: 'narrow' | 'medium' | 'wide', font: 'literata' | 'outfit' | 'instrument',
 *   align: 'justify' | 'left', mode: 'pages' | 'scroll', paper: 'auto' | 'light' | 'sepia' | 'dark' | 'black'}} Prefs
 */
/** @type {Prefs} */
export const DEFAULT_PREFS = {size: 1.2, line: 1.6, margin: 'medium', font: 'literata', align: 'justify', mode: 'pages', paper: 'auto'};

/**
 * Preferências guardadas no aparelho; o que não for reconhecido vale o padrão.
 * @param {string | null} raw
 * @param {string | null} [oldSize] tamanho de letra do leitor antigo
 * @returns {Prefs}
 */
export function readPrefs(raw, oldSize = null) {
  let saved = {};
  try { saved = JSON.parse(raw ?? '') ?? {}; } catch { /* nada guardado ou corrompido */ }
  const base = {...DEFAULT_PREFS, ...(SIZES.includes(Number(oldSize)) ? {size: Number(oldSize)} : {})};
  return /** @type {Prefs} */ (Object.fromEntries(Object.keys(base).map(k => [k, CHOICES[k].includes(saved[k]) ? saved[k] : base[k]])));
}

const PAD = {narrow: 0.03, medium: 0.06, wide: 0.12};
const LINE_EM = {narrow: 42, medium: 36, wide: 31};

/** Colunas, largura da mancha de texto e vão entre colunas (e entre páginas), em px. */
export function pageLayout({width, height, fontPx, margin, paged}) {
  const room = Math.floor(width - 2 * Math.max(20, width * PAD[margin]));
  const columns = paged && width > height && width >= 960 && room >= 2 * 20 * fontPx + 64 ? 2 : 1;
  const gap = columns === 2 ? 64 : 40;
  return {columns, gap, width: Math.max(1, Math.min(room, Math.floor(columns * LINE_EM[margin] * fontPx) + (columns - 1) * gap))};
}

/** Quantos caracteres vêm antes de cada parágrafo. */
export function bookIndex(parts) {
  let total = 0;
  const starts = parts.map(paras => paras.map(p => { const at = total; total += p.length; return at; }));
  return {starts, total};
}

/** Posição → fração do livro (0 a 1). */
export function fractionOf({starts, total}, {part, para, offset = 0}) {
  return total ? Math.min(1, ((starts[part]?.[para] ?? 0) + offset) / total) : 0;
}

/** Fração do livro (0 a 1) → posição. */
export function placeAt({starts, total}, fraction) {
  const at = Math.max(0, Math.min(total - 1, Math.round(fraction * total)));
  let found = {part: 0, para: 0, offset: 0};
  starts.forEach((paras, part) => {
    if (!paras.length || paras[0] > at) return;
    let lo = 0, hi = paras.length - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (paras[mid] <= at) lo = mid; else hi = mid - 1; }
    found = {part, para: lo, offset: Math.max(0, at - paras[lo])};
  });
  return found;
}

const QUOTES = {'’': "'", '‘': "'", '“': '"', '”': '"'};
/** Sem maiúsculas, acentos nem aspas curvas, com o mesmo tamanho: os índices valem no texto original. */
export function foldText(s) {
  if (/^[\x00-\x7F]*$/.test(s)) return s.toLowerCase();
  let out = '';
  for (let i = 0; i < s.length; i++) out += QUOTES[s[i]] ?? (s[i].normalize('NFD')[0].toLowerCase()[0]);
  return out;
}

/** Trechos do livro com a expressão, na ordem. Menos de duas letras não busca. */
export function searchBook(parts, folded, query, limit = 200) {
  const q = foldText(query.trim());
  const out = [];
  if (q.length < 2) return out;
  for (let part = 0; part < parts.length; part++) {
    for (let para = 0; para < parts[part].length; para++) {
      const text = parts[part][para];
      for (let at = folded[part][para].indexOf(q); at >= 0; at = folded[part][para].indexOf(q, at + q.length)) {
        const end = at + q.length;
        const from = Math.max(0, at - 40), to = Math.min(text.length, end + 60);
        out.push({part, para, start: at, end,
          before: (from ? '…' : '') + text.slice(from, at), hit: text.slice(at, end), after: text.slice(end, to) + (to < text.length ? '…' : '')});
        if (out.length >= limit) return out;
      }
    }
  }
  return out;
}

/** Toque nas laterais vira a página; no centro, mostra os controles. */
export const tapZone = (x, width) => (x < width * 0.3 ? 'prev' : x > width * 0.7 ? 'next' : 'menu');

/** Deslizar na horizontal vira a página; movimento curto ou na vertical, não. */
export const swipeOf = (dx, dy) => (Math.abs(dx) < 48 || Math.abs(dx) < 1.5 * Math.abs(dy) ? null : dx < 0 ? 'next' : 'prev');

/** Item do sumário em que a leitura está; -1 antes do primeiro. */
export function tocAt(toc, part, para) {
  let here = -1;
  toc.forEach((it, i) => { if (it.part < part || (it.part === part && it.para <= para)) here = i; });
  return here;
}
