// Indicadores do painel inicial, calculados só com os cards e as revisões recentes.
import {studyDay, normalizeSrsOptions} from './scheduler.mjs';
import {buildQueue} from './queue.mjs';

const previousDay = day => {
  const d = new Date(day + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
};

export function dashboardStats(cards, reviews, options = {}, now = Date.now()) {
  const o = normalizeSrsOptions(options);
  const today = studyDay(now, o.dayStartHour);
  const queue = buildQueue(cards, reviews, options, now);
  const daysWithReviews = new Set(reviews.map(r => r.day));
  // Constância: dias seguidos com revisão; se hoje ainda está vazio, conta a partir de ontem.
  let day = daysWithReviews.has(today) ? today : previousDay(today);
  let streak = 0;
  while (daysWithReviews.has(day)) { streak++; day = previousDay(day); }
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
