// Destaques exportados pelo Readest (.json e .md): leitura, limpeza e o que é novo. Funções puras.
import {isPending, sentenceOf} from './prepare.mjs';

const PREFIX = 'readest:';
/** Trecho com mais palavras que isto é uma citação, não uma expressão. */
const MAX_WORDS = 6;
const SAFE_ID = /^[\w-]+$/;
const NOT_READEST = 'Este arquivo não é uma exportação de destaques do Readest.';

export const readestTextId = hash => PREFIX + hash;
export const isReadestTextId = textId => typeof textId === 'string' && textId.startsWith(PREFIX);
/** Baralho do livro: id fixo, para não duplicar entre aparelhos. */
export const readestDeckId = textId => `readest-${textId.slice(PREFIX.length)}`;
/** Id do grifo: o mesmo destaque cai sempre no mesmo lugar, venha do .json ou do .md. */
export const highlightIdOf = (hash, id) => `readest-${hash}-${id}`;

const letters = s => s.toLowerCase().replace(/[^\p{L}]+/gu, '');
const wordCount = s => s.split(/\s+/).filter(Boolean).length;

/** Espaços em ordem e sem o número de nota colado ao fim da frase ("left.12"). */
const cleanText = s => String(s ?? '').replace(/\s+/g, ' ').trim().replace(/(\p{L}[.!?,;:]?["'”’)]*)(?<=[.!?,;:"'”’)])\d{1,3}$/u, '$1');

/** Ponto do CFI como lista de números ("/6/2!/4/8/1:48" → [6,2,4,8,1,48]). */
const point = s => {
  const nums = s.replace(/!/g, '').split(/[/:]/).filter(Boolean).map(Number);
  return nums.length && nums.every(Number.isFinite) ? nums : null;
};

/** Início e fim do destaque no livro; null se o CFI não for legível. */
function rangeOf(cfi) {
  const body = /^epubcfi\((.*)\)$/.exec(String(cfi ?? ''))?.[1].replace(/\[(?:\^.|[^\]^])*\]/g, '');
  if (!body) return null;
  const [base, from = '', to = from] = body.split(',');
  const start = point(base + from), end = point(base + to);
  return start && end ? {start, end} : null;
}

function compare(a, b) {
  for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] !== b[i]) return a[i] - b[i];
  return a.length - b.length;
}
const overlaps = (a, b) => !!a && !!b && compare(a.start, b.end) < 0 && compare(b.start, a.end) < 0;
const contains = (a, b) => !!a && !!b && compare(a.start, b.start) <= 0 && compare(b.end, a.end) <= 0;

function readJson(raw) {
  let data;
  try { data = JSON.parse(raw); } catch { throw new Error(NOT_READEST); }
  if (data?.$format !== 'readest-annotations' || !Array.isArray(data.annotations)) throw new Error(NOT_READEST);
  if (data.version !== 1) throw new Error('Esta versão do arquivo do Readest ainda não é aceita pelo Titan.');
  return {
    hash: data.book?.hash, title: data.book?.title,
    list: data.annotations.filter(a => a && a.type !== 'bookmark')
      .map(a => ({id: a.id, text: a.text, note: a.note, color: a.color || null, cfi: a.cfi}))
  };
}

const LINK = /^\*?\[[^\]]*\]\(\S*\/book\/([\w-]+)\/annotation\/([\w-]+)(?:\?cfi=(\S*?))?\)\*?\s*$/;
const NOTE = /^\*\*[^*]+\*\*:\s?/;
const decode = s => { try { return decodeURIComponent(s); } catch { return ''; } };

/** O .md tem, por destaque: citação com ">", nota opcional e o link, que fecha o destaque e traz o código e a posição. */
function readMarkdown(raw) {
  const list = [];
  let hash, title, quote = [], note = null;
  for (const line of raw.split(/\r\n?|\n/)) {
    const link = LINK.exec(line);
    if (link) {
      hash ??= link[1];
      list.push({id: link[2], text: quote.join('\n'), note: (note ?? []).join('\n'), color: null, cfi: decode(link[3] ?? '')});
      quote = []; note = null;
    } else if (note) note.push(line);
    else if (line.startsWith('>')) quote.push(line.slice(1));
    else if (quote.length && NOTE.test(line)) note = [line.replace(NOTE, '')];
    else if (quote.length) quote.push(line);
    else if (title === undefined && line.startsWith('# ')) title = line.slice(2);
  }
  return {hash, title, list};
}

/** Lê a exportação do Readest. Lança um erro com a mensagem para a tela. */
export function parseReadest(raw) {
  const body = String(raw ?? '').replace(/^\ufeff/, '').trim();
  const {hash, title, list} = /^[{[]/.test(body) ? readJson(body) : readMarkdown(body);
  const found = [];
  for (const a of list) {
    const text = cleanText(a.text);
    if (!text || !SAFE_ID.test(a.id ?? '') || found.some(f => f.ids.includes(a.id))) continue;
    let note = String(a.note ?? '').trim();
    if (letters(note) === letters(text)) note = '';
    const item = {id: a.id, ids: [a.id], text, note, color: a.color, range: rangeOf(a.cfi)};
    const twin = found.findIndex(f => letters(f.text) === letters(text) && overlaps(f.range, item.range));
    if (twin < 0) { found.push(item); continue; }
    const old = found[twin];
    const [keep, drop] = note && !old.note ? [item, old] : [old, item];
    found[twin] = {...keep, ids: [...keep.ids, ...drop.ids]};
  }
  if (!found.length) throw new Error(list.length || body.startsWith('{') ? 'Não há destaques neste arquivo.' : NOT_READEST);
  if (!SAFE_ID.test(hash ?? '')) throw new Error(NOT_READEST);

  const isPassage = i => wordCount(i.text) > MAX_WORDS;
  const contextOf = item => {
    if (isPassage(item)) return '';
    const around = found.find(f => f !== item && isPassage(f) && contains(f.range, item.range));
    const sentence = around ? sentenceOf(around.text, item.text) : '';
    return sentence.toLowerCase().includes(item.text.toLowerCase()) ? sentence : '';
  };
  const items = found.map(({range, ...i}) => ({
    ...i, context: contextOf(found.find(f => f.id === i.id)), passage: isPassage(i),
    on: i.color ? i.color === 'violet' : !isPassage(i) && !/(\.\.\.|…)$/.test(i.text)
  }));
  return {book: {hash, title: String(title ?? '').replace(/\s+/g, ' ').trim() || 'Livro do Readest'}, items};
}

/** Separa os destaques que ainda não entraram. `known` tem os ids de grifo já gravados, inclusive apagados. */
export function planImport(items, hash, known) {
  const fresh = items.filter(i => !i.ids.some(id => known.has(highlightIdOf(hash, id))));
  return {fresh, known: items.length - fresh.length};
}

/** O grifo a gravar. "new": a IA ainda não foi chamada; isso só acontece ao abrir no Preparar. */
export const readestHighlight = (book, item, now) => ({
  textId: readestTextId(book.hash), bookTitle: book.title, part: 0, para: 0, start: 0, end: 0,
  text: item.text, context: item.context, quick: item.note, passage: item.passage,
  status: 'new', translation: '', examples: [], createdAt: now, updatedAt: now, deleted: false
});

/** Um grupo por livro com destaques pendentes, no formato que o Preparar usa para os textos. */
export function readestGroups(highlights) {
  const byBook = new Map();
  for (const h of highlights) {
    if (!isReadestTextId(h.textId) || !isPending(h)) continue;
    if (!byBook.has(h.textId)) byBook.set(h.textId, []);
    byBook.get(h.textId).push(h);
  }
  return [...byBook].map(([id, items]) => ({
    text: {id, title: items[0].bookTitle, deckId: '', partCount: 1, readPos: {part: 0, para: 0}, createdAt: 0, updatedAt: 0, deleted: false},
    items: items.sort((a, b) => a.createdAt - b.createdAt)
  }));
}
