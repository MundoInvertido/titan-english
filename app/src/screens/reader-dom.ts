// Texto do leitor na tela: trecho, ponto tocado e seleção. Cada parágrafo tem data-para e o mesmo texto gravado.
import {normalizeSelection} from '../domain/texts.mjs';

/** Range sobre o trecho [start, end) do texto de um parágrafo do leitor (atravessa spans e grifos). */
export function rangeIn(el: HTMLElement, start: number, end: number): Range | null {
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  let at = 0, began = false;
  for (let n = walker.nextNode() as Text | null; n; n = walker.nextNode() as Text | null) {
    const len = n.data.length;
    if (!began && start <= at + len) { range.setStart(n, start - at); began = true; }
    if (began && end <= at + len) { range.setEnd(n, end - at); return range; }
    at += len;
  }
  return null;
}

/** Offset, no texto do parágrafo, do ponto tocado; null se o navegador não sabe dizer. */
export function offsetAt(x: number, y: number): {para: HTMLElement; offset: number} | null {
  const d = document as Document & {caretPositionFromPoint?: (x: number, y: number) => {offsetNode: Node; offset: number} | null};
  const cp = d.caretPositionFromPoint?.(x, y);
  const cr = cp ? null : document.caretRangeFromPoint?.(x, y);
  const node = cp?.offsetNode ?? cr?.startContainer;
  const off = cp?.offset ?? cr?.startOffset;
  if (!node || off === undefined) return null;
  const para = (node.nodeType === 1 ? node as Element : node.parentElement)?.closest<HTMLElement>('[data-para]');
  if (!para) return null;
  const before = document.createRange();
  before.selectNodeContents(para);
  before.setEnd(node, off);
  return {para, offset: before.toString().length};
}

export interface Pending {para: number; start: number; end: number; text: string}

/** Lê a seleção atual; só vale se começa e termina no mesmo parágrafo do leitor. */
export function readSelection(root: HTMLElement): {pending?: Pending; crossed?: boolean} {
  const sel = getSelection();
  if (!sel || sel.isCollapsed || !sel.rangeCount) return {};
  const range = sel.getRangeAt(0);
  const paraOf = (n: Node) => (n.nodeType === 1 ? (n as Element) : n.parentElement)?.closest<HTMLElement>('[data-para]') ?? null;
  const a = paraOf(range.startContainer), b = paraOf(range.endContainer);
  if (!a || !b || !root.contains(a) || !root.contains(b)) return {};
  if (a !== b) return {crossed: true};
  const before = document.createRange();
  before.selectNodeContents(a);
  before.setEnd(range.startContainer, range.startOffset);
  const start = before.toString().length;
  const end = start + range.toString().length;
  const paragraph = a.textContent ?? '';
  const norm = normalizeSelection(paragraph, start, end);
  return norm ? {pending: {para: Number(a.dataset.para), start: norm.start, end: norm.end, text: norm.text}} : {};
}
