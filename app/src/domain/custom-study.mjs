// Estudo personalizado: escolhe os cards de cada tipo e conduz a sessão. Funções puras (sem Firestore).
import {cardsOfDeck, deckQueue} from './decks.mjs';
import {isDue} from './scheduler.mjs';

const DAY = 86400000;

export const CUSTOM_KINDS = {
  moreNew: {field: 'count', def: 10, min: 1, max: 200},
  moreReview: {field: 'count', def: 50, min: 1, max: 500},
  forgotten: {field: 'days', def: 1, min: 1, max: 14},
  ahead: {field: 'days', def: 1, min: 1, max: 30},
  byState: {field: 'count', def: 50, min: 1, max: 500}
};

const clamp = (value, {def, min, max}) => {
  const n = Math.round(Number(value));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def;
};

const dueMs = c => Date.parse(c.srs?.due ?? '');
const isNew = c => !c.srs || c.srs.state === 0;

/** Cards do escopo: todos fora da lixeira (deckId nulo) ou os do baralho, como no botão Estudar. */
export function scopeCards(cards, decks, deckId) {
  return deckId === null ? cards.filter(c => !c.deleted) : cardsOfDeck(cards, deckId, decks);
}

function shuffle(list, random) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Ids dos cards de um tipo de sessão, já limitados. */
export function customCandidates(kind, params, ctx) {
  const spec = CUSTOM_KINDS[kind];
  if (!spec) throw new Error('Tipo de estudo inválido.');
  const {cards, decks, reviews = [], options = {}, now = Date.now(), deckId = null, random = Math.random} = ctx;
  const value = clamp(params?.[spec.field], spec);
  const scope = scopeCards(cards, decks, deckId);
  const inQueue = () => new Set(deckQueue(cards, deckId, decks, reviews, options, now).map(c => c.id));
  let list;
  if (kind === 'moreNew') {
    const queued = inQueue();
    // Mesma ordem da fila normal: data (os novos não têm) e depois id.
    list = scope.filter(c => isNew(c) && !queued.has(c.id))
      .sort((a, b) => (dueMs(a) || 0) - (dueMs(b) || 0) || a.id.localeCompare(b.id));
  } else if (kind === 'moreReview') {
    const queued = inQueue();
    list = scope.filter(c => c.srs?.state === 2 && isDue(c, now) && !queued.has(c.id)).sort((a, b) => dueMs(a) - dueMs(b));
  } else if (kind === 'forgotten') {
    const ids = new Set(scope.map(c => c.id));
    const since = now - value * DAY;
    const seen = new Set();
    const order = reviews
      .filter(r => r.answer === 'veryHard' && ids.has(r.cardId) && Date.parse(r.reviewedAt) >= since)
      .sort((a, b) => Date.parse(b.reviewedAt) - Date.parse(a.reviewedAt));
    for (const r of order) seen.add(r.cardId);
    return [...seen];
  } else if (kind === 'ahead') {
    const until = now + value * DAY;
    return scope.filter(c => !isNew(c) && dueMs(c) > now && dueMs(c) <= until).sort((a, b) => dueMs(a) - dueMs(b)).map(c => c.id);
  } else {
    const state = params?.state ?? 'new';
    if (state === 'new') list = scope.filter(isNew).sort((a, b) => a.id.localeCompare(b.id));
    else if (state === 'due') list = scope.filter(c => !isNew(c) && isDue(c, now)).sort((a, b) => dueMs(a) - dueMs(b));
    else list = shuffle(scope, random);
  }
  return list.slice(0, value).map(c => c.id);
}

/** Nova sessão: só a lista de ids e o que já foi respondido. */
export function newSession({title, scope, kind, train, cardIds}, now, id) {
  return {id, title, scope, kind, train: Boolean(train), cardIds: [...cardIds], answered: [], createdAt: now};
}

/** Próximo card da sessão, quantos restam e, se só houver cards esperando, quando o primeiro volta. */
export function sessionNext(session, cards, now) {
  const live = new Map(cards.filter(c => !c.deleted).map(c => [c.id, c]));
  const answered = new Set(session.answered);
  const pending = session.cardIds.filter(id => !answered.has(id) && live.has(id)).map(id => live.get(id));
  let ready = [], waiting = [];
  if (!session.train) {
    const learning = session.answered.map(id => live.get(id)).filter(c => c && [1, 3].includes(c.srs?.state));
    ready = learning.filter(c => dueMs(c) <= now).sort((a, b) => dueMs(a) - dueMs(b));
    waiting = learning.filter(c => !(dueMs(c) <= now));
  }
  const card = ready[0] ?? pending[0] ?? null;
  const times = waiting.map(dueMs).filter(Number.isFinite);
  return {
    card,
    remaining: ready.length + pending.length + waiting.length,
    waitUntil: card || !times.length ? null : Math.min(...times)
  };
}

export function markAnswered(session, cardId) {
  return session.answered.includes(cardId) ? session : {...session, answered: [...session.answered, cardId]};
}

/** Só treinar: Acertei tira o card; Errei o devolve três cards depois (ou ao fim). */
export function trainAnswer(session, cardId, right) {
  if (right) return markAnswered(session, cardId);
  const answered = new Set(session.answered);
  const rest = session.cardIds.filter(id => id !== cardId);
  const from = session.cardIds.indexOf(cardId);
  let seen = 0, at = rest.length;
  for (let i = Math.max(0, from); i < rest.length; i++) {
    if (answered.has(rest[i])) continue;
    if (++seen === 3) { at = i + 1; break; }
  }
  return {...session, cardIds: [...rest.slice(0, at), cardId, ...rest.slice(at)]};
}

const strings = v => Array.isArray(v) && v.every(x => typeof x === 'string');

/** Lê a sessão guardada; qualquer coisa fora do formato vira null. */
export function parseSession(raw) {
  if (typeof raw !== 'string') return null;
  let s;
  try { s = JSON.parse(raw); } catch { return null; }
  if (!s || typeof s !== 'object') return null;
  const ok = typeof s.id === 'string' && typeof s.title === 'string' && (s.scope === null || typeof s.scope === 'string')
    && typeof s.kind === 'string' && typeof s.train === 'boolean' && strings(s.cardIds) && strings(s.answered)
    && typeof s.createdAt === 'number';
  return ok ? s : null;
}
