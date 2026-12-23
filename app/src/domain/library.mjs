// Biblioteca: grupos, busca e ordenação dos cards. Funções puras (sem Firestore).
import {NO_DECK, NO_DECK_TITLE} from './decks.mjs';
import {markExpression, withSlashes} from './prepare.mjs';

/**
 * @typedef {{kind: 'all'} | {kind: 'deck', id: string} | {kind: 'stage', id: 'new'|'due'|'learning'|'scheduled'}
 *   | {kind: 'origin', id: 'text'|'book'|'video'|'obsidian'|'manual'} | {kind: 'noAudio'} | {kind: 'trash'}} Group
 */

export const STAGES = ['new', 'due', 'learning', 'scheduled'];
export const ORIGINS = ['text', 'book', 'video', 'obsidian', 'manual'];

/** Situação do card: novo, para hoje (vencido), em aprendizagem ou agendado. Nunca lança erro. */
export function stageOf(card, now) {
  const s = card.srs;
  if (!s || s.state === 0) return 'new';
  const due = Date.parse(s.due);
  if (!Number.isFinite(due)) return 'scheduled';
  if (due <= now) return 'due';
  return s.state === 1 || s.state === 3 ? 'learning' : 'scheduled';
}

export function originOf(card) {
  const src = String(card.source ?? '');
  if (card.video || src.startsWith('Vídeo:')) return 'video';
  if (src.startsWith('Texto:')) return 'text';
  if (src.startsWith('Livro:')) return 'book';
  if (src === 'Manual') return 'manual';
  return 'obsidian';
}

const liveDecks = decks => decks.filter(d => !d.deleted);

/** Baralho efetivo: o do card, se existir e não estiver apagado; senão "Sem baralho". */
export function deckOf(card, decks) {
  return card.deckId && liveDecks(decks).some(d => d.id === card.deckId) ? card.deckId : NO_DECK;
}

const byTitle = (a, b) => String(a.title).localeCompare(String(b.title), 'pt-BR');

/** Baralhos vivos em ordem alfabética, cada filho logo abaixo do pai; "Sem baralho" no fim. */
export function deckTree(decks) {
  const live = liveDecks(decks);
  const ids = new Set(live.map(d => d.id));
  const out = [];
  const seen = new Set();
  const walk = (parent, depth) => {
    for (const d of live.filter(x => (x.parentId && ids.has(x.parentId) ? x.parentId : null) === parent).sort(byTitle)) {
      if (seen.has(d.id)) continue;
      seen.add(d.id);
      out.push({id: d.id, title: d.title, depth});
      walk(d.id, depth + 1);
    }
  };
  walk(null, 0);
  out.push({id: NO_DECK, title: NO_DECK_TITLE, depth: 0});
  return out;
}

/** O baralho e todos os seus descendentes. */
export function deckIdsUnder(decks, id) {
  const live = liveDecks(decks);
  const out = new Set([id]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const d of live) if (d.parentId && out.has(d.parentId) && !out.has(d.id)) { out.add(d.id); grew = true; }
  }
  return out;
}

const fold = s => String(s ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/[*_]/g, '').toLowerCase();

/** Busca em frente, tradução, expressão e IPA, sem acento, maiúsculas nem marcadores. */
export function matches(card, query) {
  const q = fold(query).trim();
  if (!q) return true;
  return [card.front, card.back, card.expression, card.ipa].some(f => fold(f).includes(q));
}

function inGroup(card, group, decks, now, under) {
  switch (group.kind) {
    case 'trash': return !!card.deleted;
    case 'all': return true;
    case 'deck': return under.has(deckOf(card, decks));
    case 'stage': return stageOf(card, now) === group.id;
    case 'origin': return originOf(card) === group.id;
    case 'noAudio': return !card.audio;
    default: return false;
  }
}

/** Cards do grupo que batem com a busca. Fora da Lixeira, apagados nunca aparecem. */
export function filterCards(cards, decks, group, query, now) {
  const under = group.kind === 'deck' ? deckIdsUnder(decks, group.id) : new Set();
  return cards.filter(c => (group.kind === 'trash' || !c.deleted) && inGroup(c, group, decks, now, under) && matches(c, query));
}

/** Contagens de cada grupo; a de um baralho inclui os subbaralhos. */
export function groupCounts(cards, decks, now) {
  const n = {all: 0, trash: 0, noAudio: 0, decks: {}, stage: {}, origin: {}};
  for (const s of STAGES) n.stage[s] = 0;
  for (const o of ORIGINS) n.origin[o] = 0;
  const parent = new Map(liveDecks(decks).map(d => [d.id, d.parentId ?? null]));
  for (const c of cards) {
    if (c.deleted) { n.trash++; continue; }
    n.all++;
    if (!c.audio) n.noAudio++;
    n.stage[stageOf(c, now)]++;
    n.origin[originOf(c)]++;
    const seen = new Set();
    for (let id = deckOf(c, decks); id && !seen.has(id); id = parent.get(id) ?? null) {
      seen.add(id);
      n.decks[id] = (n.decks[id] ?? 0) + 1;
    }
  }
  return n;
}

const plain = s => String(s ?? '').replace(/[*_]/g, '').trim();

/** Ordena por frente, tradução, baralho, próxima revisão ou criação. Novos ficam depois dos agendados. */
export function sortCards(list, key, dir, decks) {
  const title = new Map(deckTree(decks).map(d => [d.id, d.title]));
  const dueOf = c => {
    if (!c.srs || c.srs.state === 0) return Infinity;
    const t = Date.parse(c.srs.due);
    return Number.isFinite(t) ? t : Infinity;
  };
  const cmp = {
    front: (a, b) => plain(a.front).localeCompare(plain(b.front), 'pt-BR'),
    back: (a, b) => plain(a.back).localeCompare(plain(b.back), 'pt-BR'),
    deck: (a, b) => String(title.get(deckOf(a, decks))).localeCompare(String(title.get(deckOf(b, decks))), 'pt-BR'),
    due: (a, b) => {
      const x = dueOf(a), y = dueOf(b);
      if (x === y) return 0;
      if (x === Infinity) return dir;
      if (y === Infinity) return -dir;
      return (x - y) * dir;
    },
    created: (a, b) => (a.createdAt ?? 0) - (b.createdAt ?? 0)
  }[key];
  return [...list].sort((a, b) => key === 'due' ? cmp(a, b) : cmp(a, b) * dir);
}

const DAY = 86400000;
const dayStart = ms => { const d = new Date(ms); d.setHours(0, 0, 0, 0); return d.getTime(); };

/** "novo", "hoje", "amanhã" ou "em N d", por dia do calendário local. */
export function dueLabel(card, now) {
  if (!card.srs || card.srs.state === 0) return 'novo';
  const due = Date.parse(card.srs.due);
  if (!Number.isFinite(due)) return '—';
  const days = Math.round((dayStart(due) - dayStart(now)) / DAY);
  if (days <= 0) return 'hoje';
  if (days === 1) return 'amanhã';
  return `em ${days} d`;
}

/** Card criado à mão na Biblioteca: novo, sem agendamento, com o áudio na fila. */
export function manualCard({front, expression, back, ipa, pronunciation, notes, deckId}, now, id) {
  const f = String(front ?? '').trim();
  const e = String(expression ?? '').trim();
  return {
    id, expression: e || null, front: e && !f.includes('**') ? markExpression(f, e) : f,
    back: String(back ?? '').trim(), pronunciation: String(pronunciation ?? '').trim(), ipa: withSlashes(ipa),
    notes: String(notes ?? '').trim(), source: 'Manual', deckId: deckId || NO_DECK,
    audio: false, audioPending: true, deleted: false, createdAt: now, updatedAt: now
  };
}

export function newCardId(random = Math.random) {
  let tail = '';
  for (let i = 0; i < 6; i++) tail += Math.floor(random() * 36).toString(36);
  return `m-${Date.now().toString(36)}-${tail}`;
}

export function chunks(list, size = 200) {
  const out = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}
