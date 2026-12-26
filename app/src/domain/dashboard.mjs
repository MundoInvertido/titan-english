// Indicadores do painel inicial, calculados só com os cards e as revisões recentes.
import {studyDay, normalizeSrsOptions} from './scheduler.mjs';
import {buildQueue} from './queue.mjs';
import {streakDays} from './lesson-game.mjs';

/** `extraDays`: outros dias com estudo (XP nas Lessons), que também contam na constância. */
export function dashboardStats(cards, reviews, options = {}, now = Date.now(), extraDays = []) {
  const o = normalizeSrsOptions(options);
  const today = studyDay(now, o.dayStartHour);
  const queue = buildQueue(cards, reviews, options, now);
  // Constância: dias seguidos com revisão ou lição; se hoje ainda está vazio, conta a partir de ontem.
  const streak = streakDays([...reviews.map(r => r.day), ...extraDays], today);
  const hard = reviews.filter(r => r.answer === 'veryHard').length;
  return {
    active: cards.filter(c => !c.deleted).length,
    queue: queue.length,
    reviewDue: queue.filter(c => c.srs).length,
    newDue: queue.filter(c => !c.srs).length,
    reviewedToday: reviews.filter(r => r.day === today).length,
    streak,
    accuracy: reviews.length ? Math.round((reviews.length - hard) / reviews.length * 100) : null
  };
}

const DAY = 86400000;

/** Gráficos do painel: revisões por dia (14 dias até hoje), cards que vencem nos próximos 7 dias e cards de hoje já feitos. */
export function dashboardCharts(cards, reviews, options = {}, now = Date.now()) {
  const o = normalizeSrsOptions(options);
  const dayAt = i => studyDay(now + i * DAY, o.dayStartHour);
  const today = dayAt(0);
  const byDay = new Map(), dueBy = new Map();
  for (const r of reviews) byDay.set(r.day, (byDay.get(r.day) ?? 0) + 1);
  for (const c of cards) {
    const due = c.deleted ? NaN : Date.parse(c.srs?.due || '');
    if (Number.isFinite(due)) { const day = studyDay(due, o.dayStartHour); dueBy.set(day, (dueBy.get(day) ?? 0) + 1); }
  }
  const waiting = new Set(buildQueue(cards, reviews, options, now).map(c => c.id));
  return {
    history: Array.from({length: 14}, (_, i) => dayAt(i - 13)).map(day => ({day, count: byDay.get(day) ?? 0})),
    forecast: Array.from({length: 7}, (_, i) => dayAt(i + 1)).map(day => ({day, count: dueBy.get(day) ?? 0})),
    doneToday: new Set(reviews.filter(r => r.day === today && !waiting.has(r.cardId)).map(r => r.cardId)).size
  };
}

/** Trechos do player: um por palavra, com o tamanho dela; `mark` diz se é da expressão do card. */
export function phraseSegments(front) {
  return String(front ?? '').split(/\*\*(.+?)\*\*/g)
    .flatMap((piece, i) => piece.split(/\s+/).map(w => ({size: w.replace(/[^\p{L}\p{N}]/gu, '').length, mark: i % 2 === 1})))
    .filter(w => w.size);
}
