// Fila do dia: aprendendo → revisão → novos, com limites diários e um novo por expressão por dia.
import {isDue, normalizeSrsOptions, studyDay} from './scheduler.mjs';

const priority = c => (c.srs && [1, 3].includes(c.srs.state) ? 0 : c.srs?.state === 2 ? 1 : 2);

// `inScope` restringe quais cards entram na fila (ex.: um baralho); os limites do dia continuam globais.
export function buildQueue(cards, reviewsToday, options = {}, now = Date.now(), inScope = () => true) {
  const o = normalizeSrsOptions(options);
  const today = studyDay(now, o.dayStartHour);
  const byId = new Map(cards.map(c => [c.id, c]));
  const newDone = new Set(), reviewDone = new Set(), expressionsDone = new Set();
  for (const log of reviewsToday) {
    if (log.day !== today || log.custom) continue; // estudo personalizado não gasta os limites
    if (log.wasNew) {
      newDone.add(log.cardId);
      const expression = byId.get(log.cardId)?.expression;
      if (expression) expressionsDone.add(expression.toLowerCase());
    }
    if (log.wasReview) reviewDone.add(log.cardId);
  }
  const due = cards
    .filter(c => inScope(c) && isDue(c, now))
    .sort((a, b) => priority(a) - priority(b) || (Date.parse(a.srs?.due || '') || 0) - (Date.parse(b.srs?.due || '') || 0) || a.id.localeCompare(b.id));
  const queue = [];
  let news = newDone.size, reviews = reviewDone.size;
  const expressions = new Set(expressionsDone);
  for (const c of due) {
    const p = priority(c);
    if (p === 0) { queue.push(c); continue; }
    if (p === 1) { if (reviews >= o.reviewLimit) continue; reviews++; queue.push(c); continue; }
    if (news >= o.newLimit) continue;
    const key = c.expression?.toLowerCase();
    if (key && expressions.has(key)) continue;
    if (key) expressions.add(key);
    news++;
    queue.push(c);
  }
  return queue;
}
