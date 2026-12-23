// Textos e grifos: funções puras (sem Firestore).
import {splitSentences} from './sentences.mjs';
const byteLength = s => new TextEncoder().encode(s).length;

/** Remove a sintaxe do Obsidian/Markdown e normaliza quebras de linha. */
export function cleanText(raw) {
  return String(raw ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/!\[\[[^\]]*\]\]/g, '')
    .replace(/\[\[([^\]|]*)\|([^\]]*)\]\]/g, '$2')
    .replace(/\[\[([^\]]*)\]\]/g, '$1')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\*\*|__/g, '')
    .replace(/(^|[\s(])_([^_\n]+)_(?=[\s.,;:!?)]|$)/g, '$1$2')
    .replace(/^[ \t]*#{1,6}[ \t]+/gm, '');
}

export function splitParagraphs(clean) {
  return String(clean).split(/\n\s*\n|\n(?=\s*\n)/).map(p => p.trim()).filter(Boolean);
}

/** Divide um parágrafo grande em pedaços de até maxBytes, cortando em fim de frase. */
function splitBySentences(paragraph, maxBytes) {
  const sentences = paragraph.match(/[^.!?]+[.!?]+["')\]]*\s*|[^.!?]+$/g) ?? [paragraph];
  const pieces = [];
  let current = '';
  const push = () => { if (current.trim()) pieces.push(current.trim()); current = ''; };
  for (const s of sentences) {
    if (byteLength(current + s) > maxBytes) push();
    if (byteLength(s) > maxBytes) {
      // Frase maior que o limite: corta por palavras.
      for (const w of s.split(/(\s+)/)) {
        if (byteLength(current + w) > maxBytes) push();
        current += w;
      }
    } else current += s;
  }
  push();
  return pieces;
}

/** Agrupa parágrafos em partes de até maxBytes, sem cortar um parágrafo no meio quando ele cabe. */
export function splitParts(paragraphs, maxBytes = 300000) {
  const parts = [];
  let current = [];
  let size = 0;
  const flush = () => { if (current.length) parts.push(current); current = []; size = 0; };
  const items = paragraphs.flatMap(p => (byteLength(p) > maxBytes ? splitBySentences(p, maxBytes) : [p]));
  for (const p of items) {
    const n = byteLength(p);
    if (size + n > maxBytes) flush();
    current.push(p);
    size += n;
  }
  flush();
  return parts;
}

const EDGE = /[\s.,;:!?"'“”‘’()\[\]—–-]/;

/** Aparra espaços e pontuação das pontas da seleção; null se não sobrar nada. */
export function normalizeSelection(paragraph, start, end) {
  let a = Math.max(0, Math.min(start, end));
  let b = Math.min(paragraph.length, Math.max(start, end));
  while (a < b && EDGE.test(paragraph[a])) a++;
  while (b > a && EDGE.test(paragraph[b - 1])) b--;
  if (b <= a) return null;
  return {start: a, end: b, text: paragraph.slice(a, b)};
}

/** Verdadeiro se o candidato não se sobrepõe a nenhum grifo do mesmo parágrafo. */
export function addsHighlight(existing, candidate) {
  return !existing.some(h => h.part === candidate.part && h.para === candidate.para
    && candidate.start < h.end && h.start < candidate.end);
}

/** Fatias do parágrafo em ordem, marcando as que são grifo. */
export function segmentsOf(paragraph, highlights) {
  const sorted = [...highlights].sort((x, y) => x.start - y.start);
  const out = [];
  let pos = 0;
  for (const h of sorted) {
    if (h.start < pos || h.end > paragraph.length) continue;
    if (h.start > pos) out.push({text: paragraph.slice(pos, h.start)});
    out.push({text: paragraph.slice(h.start, h.end), highlightId: h.id});
    pos = h.end;
  }
  if (pos < paragraph.length) out.push({text: paragraph.slice(pos)});
  return out.length ? out : [{text: paragraph}];
}

/**
 * Contexto do grifo com até `max` letras: o parágrafo inteiro ou, se for longo, as frases em volta do trecho.
 * Uma frase maior que o limite é cortada entre palavras, com o trecho dentro.
 */
export function contextAround(paragraph, start, end, max = 600) {
  if (paragraph.length <= max) return paragraph;
  const list = splitSentences(paragraph);
  let a = Math.max(0, list.findIndex(s => start < s.end));
  let b = a;
  while (b + 1 < list.length && list[b].end < end) b++;
  if (list[b].end - list[a].start > max) {
    let s = Math.max(0, Math.min(start - Math.floor((max - (end - start)) / 2), paragraph.length - max));
    if (end - start >= max) return paragraph.slice(start, start + max);
    let e = s + max;
    while (s > 0 && s < start && /\S/.test(paragraph[s - 1])) s++;
    while (e < paragraph.length && e > end && /\S/.test(paragraph[e])) e--;
    return paragraph.slice(s, e).trim();
  }
  for (let grew = true; grew;) {
    grew = false;
    if (a > 0 && list[b].end - list[a - 1].start <= max) { a--; grew = true; }
    if (b + 1 < list.length && list[b + 1].end - list[a].start <= max) { b++; grew = true; }
  }
  return paragraph.slice(list[a].start, list[b].end);
}
