// Preparar: grifos viram cards. Funções puras.
import {contextAround} from './texts.mjs';
const norm = s => String(s ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** IPA entre barras para exibir; mantém colchetes e barras que já existem. */
export const withSlashes = ipa => {
  const v = String(ipa ?? '').trim();
  return !v || /^[/[]/.test(v) ? v : `/${v}/`;
};

export const isPending = h => !h.deleted && !h.dismissed && !(h.prepared?.length);

/** Frase de `context` que contém `text` (sem diferenciar maiúsculas); senão o contexto cortado a 300. */
export function sentenceOf(context, text) {
  const ctx = String(context ?? '').trim();
  const needle = norm(text);
  const sentences = ctx.match(/[^.!?]+[.!?]+["')\]]*|[^.!?]+$/g) ?? [];
  const found = needle && sentences.find(s => norm(s).includes(needle));
  const s = (found ?? ctx).trim();
  const at = Math.max(0, s.toLowerCase().indexOf(String(text ?? '').trim().toLowerCase()));
  return at + String(text ?? '').length <= 300 ? s.slice(0, 300) : contextAround(s, at, at + String(text).length, 300);
}

/** Envolve a primeira ocorrência da expressão em ** (negrito do card). */
export function markExpression(sentence, expression) {
  const e = String(expression ?? '').trim();
  if (!e) return sentence;
  return sentence.replace(new RegExp(esc(e), 'i'), m => `**${m}**`);
}

/** Origem do card de um livro; sem nome de capítulo, só o livro. */
export const bookSource = (title, chapter) => `Livro: ${title}${chapter ? ` — ${chapter}` : ''}`;

/** Id estável por grifo e frase: criar de novo não duplica. */
export function cardId(highlightId, en) {
  let hash = 5381;
  for (const ch of norm(en)) hash = ((hash * 33) ^ ch.codePointAt(0)) >>> 0;
  return `h-${highlightId}-${hash.toString(36)}`;
}

/**
 * Cards a gravar: descarta frases sem inglês ou sem português e repetidas. Com `video`, o card guarda o vídeo e o segundo; com `chapter`, o livro e o capítulo.
 * @param {any} h
 * @param {any[]} items
 * @param {{deckId: string, title: string, now: number, video?: {id: string, t: number} | null, chapter?: string}} ctx
 */
export function buildCards(h, items, {deckId, title, now, video = null, chapter}) {
  const seen = new Set();
  const cards = [];
  for (const item of items) {
    const en = String(item.en ?? '').trim();
    const pt = String(item.pt ?? '').trim();
    if (!en || !pt) continue;
    const id = cardId(h.id, en);
    if (seen.has(id)) continue;
    seen.add(id);
    cards.push({
      id, expression: h.passage ? null : h.text, front: h.passage ? en : markExpression(en, h.text), back: pt,
      pronunciation: String(item.pron ?? '').trim() || h.pronunciation || '', ipa: withSlashes(item.ipa) || withSlashes(h.ipa), notes: String(item.notes ?? '').trim(), source: chapter !== undefined ? bookSource(title, chapter) : `${video ? 'Vídeo' : 'Texto'}: ${title}`,
      deckId, audio: false, audioPending: true, deleted: false, createdAt: now, updatedAt: now,
      ...(video ? {video: {id: video.id, t: video.t}} : {})
    });
  }
  return cards;
}
