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
