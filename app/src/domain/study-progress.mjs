// Andamento do estudo dos cards: estudados, faltam e tempo gasto. Funções puras (sem Firestore).

/** Sem tocar na tela nem no teclado por este tempo, o relógio para. */
export const IDLE_MS = 2 * 60000;
/** Um intervalo maior que este entre duas batidas do relógio é o aparelho dormindo, não estudo. */
const MAX_TICK_MS = 5000;

/** Hoje: cards distintos já respondidos e que não voltam agora, e os que estão na fila. Estudo personalizado não entra. */
export function dayProgress(scopeIds, reviews, queue, today) {
  const scope = new Set(scopeIds);
  const waiting = new Set(queue.map(c => c.id));
  const done = new Set();
  for (const r of reviews) if (r.day === today && !r.custom && scope.has(r.cardId) && !waiting.has(r.cardId)) done.add(r.cardId);
  return {done: done.size, left: waiting.size};
}

/** Estudo personalizado: `remaining` vem de sessionNext e inclui os que ainda voltam no aprendizado. */
export function sessionProgress(session, cards, remaining) {
  const live = new Set(cards.filter(c => !c.deleted).map(c => c.id));
  const total = new Set(session.cardIds.filter(id => live.has(id))).size;
  return {done: Math.max(0, total - remaining), left: remaining};
}

/** Tempo a somar entre duas batidas do relógio. */
export function activeMs(from, to, lastActivity, visible) {
  if (!visible || to - lastActivity > IDLE_MS) return 0;
  return Math.min(MAX_TICK_MS, Math.max(0, to - from));
}

/** Lê o tempo guardado; outro dia (ou outra sessão) ou formato inválido recomeça do zero. */
export function parseStudyTime(raw, key) {
  const empty = {key, cards: {}};
  let t;
  try { t = JSON.parse(raw); } catch { return empty; }
  if (!t || t.key !== key || !t.cards || typeof t.cards !== 'object' || Array.isArray(t.cards)) return empty;
  return {key, cards: Object.fromEntries(Object.entries(t.cards).filter(([, ms]) => Number.isFinite(ms) && ms > 0))};
}

export const addStudyTime = (time, cardId, ms) => ({...time, cards: {...time.cards, [cardId]: (time.cards[cardId] ?? 0) + ms}});

export const sumStudyTime = (time, cardIds) => cardIds.reduce((sum, id) => sum + (time.cards[id] ?? 0), 0);

const two = n => String(n).padStart(2, '0');

/** Relógio: 5:07 ou 1:02:09. */
export function clockLabel(ms) {
  const s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60;
  return h ? `${h}:${two(m)}:${two(s % 60)}` : `${m}:${two(s % 60)}`;
}

/** Por extenso: 45 s, 12 min ou 1 h 5 min. */
export function durationLabel(ms) {
  const s = Math.floor(ms / 1000), m = Math.floor(s / 60), h = Math.floor(m / 60);
  if (!m) return `${s} s`;
  return !h ? `${m} min` : m % 60 ? `${h} h ${m % 60} min` : `${h} h`;
}
