// Livros (EPUB): o conteúdo de cada arquivo do livro vira parágrafos de texto, com a formatação à parte.
// O texto gravado é o mesmo que aparece no leitor: os grifos dependem dos índices.
import {segmentsOf, splitParts} from './texts.mjs';

/**
 * @typedef {{s: number, e: number, b?: true}} Mark Trecho em itálico; com `b`, em negrito.
 * @typedef {{text: string, kind?: string, marks?: Mark[]}} Block
 * @typedef {{href: string, blocks: Block[], anchors: Record<string, number>}} Section
 */

const SKIP = new Set(['script', 'style', 'head', 'nav', 'svg', 'math', 'rt', 'rp', 'img', 'template']);
const BLOCK = new Set(['address', 'article', 'aside', 'blockquote', 'body', 'center', 'dd', 'div', 'dl', 'dt', 'figcaption', 'figure',
  'footer', 'form', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'header', 'hr', 'li', 'main', 'ol', 'p', 'pre', 'section', 'table', 'tbody',
  'thead', 'tfoot', 'tr', 'caption', 'ul']);
const KIND = {h1: 'h1', h2: 'h2', h3: 'h3', h4: 'h3', h5: 'h3', h6: 'h3', blockquote: 'quote', li: 'li'};
const ITALIC = new Set(['i', 'em', 'cite']);
const BOLD = new Set(['b', 'strong']);
const NOTE = /^[\s\d*†‡[\]()]+$/;

const nameOf = el => (el.localName || '').toLowerCase();

/** Número de nota de rodapé (um link curto, só com dígitos ou * † ‡, dentro ou em volta de um sup). */
function isNote(el, name) {
  if (!NOTE.test(el.textContent || '')) return false;
  return name === 'sup' ? !!el.querySelector('a') : name === 'a' && !!el.querySelector('sup');
}

const PUNCT = '.,;:!?)\\]"\'”’»…';
const NOTE_LINK = new RegExp(`^\\s*([${PUNCT}]*)\\s*(?:\\[?\\d{1,3}\\]?|[*†‡]+)\\s*$`);
const GLUED = new RegExp(`[\\p{L}${PUNCT}]$`, 'u');
const AFTER_SENTENCE = /[.!?…]["'”’»)]* $/;
const ABBREV = /(?:^|[\s(])(?:p|pp|pg|ch|chap|vol|no|nos|n|fig|figs|sec|art|v|vv|cap|pág|págs)\. $/i;

/**
 * Nota sem sup: link curto só com o número (ou pontuação e número), colado à palavra ou logo depois da frase.
 * Devolve a pontuação que fica no texto, ou null se não for nota.
 */
function noteLink(el, name, before) {
  if (name !== 'a' || !(el.getAttribute('href') || '').includes('#')) return null;
  const m = NOTE_LINK.exec(el.textContent || '');
  if (!m) return null;
  return (m[1] ? /\p{L}$/u : GLUED).test(before) || (!m[1] && AFTER_SENTENCE.test(before) && !ABBREV.test(before)) ? m[1] : null;
}

function skipped(el, name) {
  if (SKIP.has(name) || el.hasAttribute('hidden')) return true;
  const type = (el.getAttribute('epub:type') || '').split(/\s+/);
  return type.includes('pagebreak') || type.includes('noteref') || isNote(el, name);
}

/** Junta as letras de mesmo estilo em marcas e apara os espaços das pontas. */
function marksOf(text, flags, bit, extra) {
  const out = [];
  for (let i = 0; i < text.length;) {
    if (!(flags[i] & bit)) { i++; continue; }
    let j = i;
    while (j < text.length && flags[j] & bit) j++;
    let s = i, e = j;
    while (s < e && text[s] === ' ') s++;
    while (e > s && text[e - 1] === ' ') e--;
    if (e > s) out.push({s, e, ...extra});
    i = j;
  }
  return out;
}

/**
 * Parágrafos de um arquivo do livro e a posição de cada id (para o sumário).
 * @param {Element} body
 * @returns {{blocks: Block[], anchors: Record<string, number>}}
 */
export function extractBlocks(body) {
  const blocks = [];
  const anchors = {};
  let text = '', flags = [], breaks = 0;

  function flush(kind) {
    breaks = 0;
    if (text.endsWith(' ')) { text = text.slice(0, -1); flags.pop(); }
    if (text) {
      const marks = [...marksOf(text, flags, 1, {}), ...marksOf(text, flags, 2, {b: true})].sort((a, b) => a.s - b.s || a.e - b.e);
      blocks.push({text, ...(kind ? {kind} : {}), ...(marks.length ? {marks} : {})});
    }
    text = ''; flags = [];
  }

  function add(raw, style) {
    for (const ch of raw.replace(/\u00AD/g, '').replace(/\s+/g, ' ')) {
      if (ch === ' ' && (!text || text.endsWith(' '))) continue;
      if (ch !== ' ') breaks = 0;
      text += ch;
      for (let k = 0; k < ch.length; k++) flags.push(style);
    }
  }

  function walk(node, style, kind) {
    for (const child of node.childNodes) {
      if (child.nodeType === 3 || child.nodeType === 4) { add(child.data, style); continue; }
      if (child.nodeType !== 1) continue;
      const name = nameOf(child);
      const block = BLOCK.has(name);
      if (block) flush(kind);
      const id = child.getAttribute('id') || (name === 'a' && child.getAttribute('name'));
      if (id && !(id in anchors)) anchors[id] = blocks.length;
      if (skipped(child, name)) continue;
      const kept = noteLink(child, name, text);
      if (kept !== null) { add(kept + (/\s$/.test(child.textContent) ? ' ' : ''), style); continue; }
      if (name === 'br') { if (++breaks > 1) flush(kind); else add(' ', style); continue; }
      if ((name === 'td' || name === 'th') && text) add(' · ', 0);
      const inner = style | (ITALIC.has(name) ? 1 : 0) | (BOLD.has(name) ? 2 : 0);
      const innerKind = kind === 'quote' || kind === 'li' ? kind : KIND[name] ?? kind;
      walk(child, inner, innerKind);
      if (block) flush(innerKind);
    }
  }

  const own = body.getAttribute('id');
  if (own) anchors[own] = 0;
  walk(body, 0, undefined);
  flush(undefined);
  for (const id of Object.keys(anchors)) anchors[id] = Math.max(0, Math.min(anchors[id], blocks.length - 1));
  return {blocks, anchors};
}

const bytes = s => new TextEncoder().encode(s).length;

/**
 * Capítulos do livro em partes de até maxBytes, e o sumário apontando para parte e parágrafo.
 * Um capítulo começa onde o sumário aponta para o início de um arquivo, ou onde um item de primeiro nível aponta
 * para o meio dele. Os outros itens só servem para navegar, como os que apontam para depois do último texto (contracapa).
 * Com a âncora perdida, o item vale o início do arquivo, mas não troca o nome do capítulo que já começa ali.
 * @param {Section[]} sections
 * @param {{label: string, href: string, depth: number}[]} toc
 */
export function buildBook(sections, toc, maxBytes = 250000) {
  const starts = new Map();
  const all = [];
  for (const s of sections) {
    if (!starts.has(s.href)) starts.set(s.href, {at: all.length, anchors: s.anchors});
    all.push(...s.blocks);
  }
  if (!all.length) return {parts: [], toc: []};

  const entries = [];
  for (const {label, href, depth} of toc) {
    const cut = href.indexOf('#');
    const file = starts.get(cut < 0 ? href : href.slice(0, cut));
    if (!file) continue;
    const anchor = cut < 0 ? '' : href.slice(cut + 1);
    const lost = !!anchor && file.anchors[anchor] === undefined;
    const inside = file.anchors[anchor] ?? 0;
    const at = file.at + inside;
    entries.push({title: label, depth, at: Math.min(at, all.length - 1), lost, breaks: at < all.length && (!depth || (!inside && !lost))});
  }

  // Título de cada capítulo pelo bloco em que começa; o item mais interno do sumário dá o nome.
  const titles = new Map();
  for (const e of entries) if (e.breaks && !(e.lost && titles.has(e.at))) titles.set(e.at, e.title);
  if (!titles.size) {
    let n = 0;
    for (const s of sections) {
      if (!s.blocks.length) continue;
      n++;
      titles.set(starts.get(s.href).at, s.blocks.find(b => /^h\d$/.test(b.kind ?? ''))?.text ?? `Seção ${n}`);
    }
  }
  if (!titles.has(0)) titles.set(0, 'Início');
  if (!entries.length) for (const [at, title] of [...titles].sort((a, b) => a[0] - b[0])) entries.push({title, depth: 0, at, lost: false, breaks: true});

  const parts = [];
  const where = []; // bloco → {part, para}
  const begins = [...titles.keys()].sort((a, b) => a - b);
  begins.forEach((from, c) => {
    const first = parts.length;
    let part = null, size = 0;
    const open = () => { part = {title: titles.get(from), paragraphs: [], format: []}; parts.push(part); size = 0; };
    open();
    for (let i = from; i < (begins[c + 1] ?? all.length); i++) {
      const {text, kind, marks} = all[i];
      const pieces = bytes(text) > maxBytes ? splitParts([text], maxBytes).flat() : [text];
      pieces.forEach((piece, k) => {
        const n = bytes(piece);
        if (size && size + n > maxBytes) open();
        if (!k) where[i] = {part: parts.length - 1, para: part.paragraphs.length};
        const keep = pieces.length === 1 ? marks : undefined;
        if (kind || keep) part.format.push({para: part.paragraphs.length, ...(kind ? {kind} : {}), ...(keep ? {marks: keep} : {})});
        part.paragraphs.push(piece);
        size += n;
      });
    }
    const count = parts.length - first;
    if (count > 1) for (let k = 0; k < count; k++) parts[first + k].title += ` (${k + 1}/${count})`;
  });
  return {parts, toc: entries.map(({title, depth, at}) => ({title, depth, ...where[at]}))};
}

/**
 * Fatias do parágrafo para desenhar: os grifos de segmentsOf, cortados onde a formatação muda.
 * @param {string} paragraph
 * @param {{id: string, start: number, end: number}[]} highlights
 * @param {Mark[]} [marks]
 * @returns {{text: string, highlightId?: string, em?: true, strong?: true}[]}
 */
export function styledSegments(paragraph, highlights, marks = []) {
  const segments = segmentsOf(paragraph, highlights);
  if (!marks.length) return segments;
  const edges = [...new Set(marks.flatMap(m => [m.s, m.e]))].sort((a, b) => a - b);
  const out = [];
  let at = 0;
  for (const seg of segments) {
    const end = at + seg.text.length;
    const cuts = [at, ...edges.filter(x => x > at && x < end), end];
    for (let i = 0; i + 1 < cuts.length; i++) {
      const [s, e] = [cuts[i], cuts[i + 1]];
      const on = marks.filter(m => m.s <= s && m.e >= e);
      out.push({...seg, text: paragraph.slice(s, e), ...(on.some(m => !m.b) ? {em: true} : {}), ...(on.some(m => m.b) ? {strong: true} : {})});
    }
    at = end;
  }
  return out;
}

/** Quanto do livro já foi lido (0 a 100), pelos caracteres antes da posição. No último parágrafo, 100. */
export function bookProgress(sizes, pos) {
  const total = sizes.reduce((n, s) => n + s.chars, 0);
  if (!total) return 0;
  const last = sizes.length - 1;
  if (pos.part > last || (pos.part === last && pos.para >= sizes[last].paras - 1 && (last > 0 || pos.para > 0))) return 100;
  const before = sizes.slice(0, pos.part).reduce((n, s) => n + s.chars, 0);
  const here = sizes[pos.part];
  return Math.min(99, Math.floor((before + here.chars * (pos.para / Math.max(1, here.paras))) / total * 100));
}

/** O que a estante e o leitor precisam saber do livro sem carregar as partes. */
export function bookInfo({author, parts, toc}, cover) {
  return {
    author, cover, chapters: parts.map(p => p.title), toc,
    sizes: parts.map(p => ({chars: p.paragraphs.reduce((n, s) => n + s.length, 0), paras: p.paragraphs.length}))
  };
}
