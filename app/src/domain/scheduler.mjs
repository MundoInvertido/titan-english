// Agendamento de revisões. Adaptado de Titan_study/src/card-scheduler.mjs, sem baralhos.
import {createEmptyCard, fsrs, Rating, State} from 'ts-fsrs';

export const ANSWERS = [
  {key: 'veryHard', label: 'Muito difícil', rating: Rating.Again, hint: 'Não lembrei / errei'},
  {key: 'hard', label: 'Difícil', rating: Rating.Hard, hint: 'Lembrei com dificuldade'},
  {key: 'medium', label: 'Médio', rating: Rating.Good, hint: 'Lembrei com algum esforço'},
  {key: 'easy', label: 'Fácil', rating: Rating.Easy, hint: 'Lembrei sem esforço'},
  {key: 'veryEasy', label: 'Muito fácil', rating: Rating.Easy, hint: 'Fácil, com bônus de intervalo'}
];

export const DEFAULT_SRS = {
  retention: 0.9, maximumInterval: 36500, learningSteps: ['1m', '10m'], relearningSteps: ['10m'],
  newLimit: 20, reviewLimit: 200, veryEasyBonus: 1.3, dayStartHour: 4
};

const DAY = 86400000;
const dayFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23'
});

const numeric = (v, min, max, label, integer = false) => {
  const n = Number(v);
  if (!Number.isFinite(n) || n < min || n > max || (integer && !Number.isInteger(n))) throw new Error(`${label} deve ficar entre ${min} e ${max}.`);
  return n;
};

function steps(value, label) {
  const values = Array.isArray(value) ? value : String(value ?? '').trim().split(/\s+/).filter(Boolean);
  let previous = 0;
  if (values.length > 8) throw new Error('Use até 8 etapas.');
  return values.map(v => {
    const match = /^(\d+(?:\.\d+)?)(m|h)$/.exec(String(v));
    const minutes = match ? Number(match[1]) * (match[2] === 'h' ? 60 : 1) : NaN;
    if (!Number.isFinite(minutes) || minutes <= previous || minutes >= 1440) throw new Error(`${label}: use etapas crescentes menores que um dia, como 1m 10m.`);
    previous = minutes;
    return String(v);
  });
}

export function normalizeSrsOptions(raw = {}) {
  const o = {...DEFAULT_SRS, ...raw};
  return {
    retention: numeric(o.retention, 0.7, 0.99, 'Retenção'),
    maximumInterval: numeric(o.maximumInterval, 1, 36500, 'Intervalo máximo', true),
    learningSteps: steps(o.learningSteps, 'Aprendizagem'),
    relearningSteps: steps(o.relearningSteps, 'Reaprendizagem'),
    newLimit: numeric(o.newLimit, 0, 1000, 'Cards novos por dia', true),
    reviewLimit: numeric(o.reviewLimit, 0, 10000, 'Revisões por dia', true),
    veryEasyBonus: numeric(o.veryEasyBonus, 1, 3, 'Bônus de muito fácil'),
    dayStartHour: numeric(o.dayStartHour, 0, 23, 'Início do dia', true)
  };
}

export function studyDay(now = Date.now(), dayStartHour = 4) {
  const parts = Object.fromEntries(dayFormatter.formatToParts(new Date(now)).map(p => [p.type, p.value]));
  const day = new Date(Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day)));
  if (Number(parts.hour) < dayStartHour) day.setUTCDate(day.getUTCDate() - 1);
  return day.toISOString().slice(0, 10);
}

export function validateSchedule(s) {
  if (!s || s.algorithm !== 'fsrs' || !Number.isFinite(Date.parse(s.due)) || ![0, 1, 2, 3].includes(s.state)) throw new Error('Programação de card inválida.');
  for (const key of ['stability', 'difficulty', 'elapsed_days', 'scheduled_days', 'learning_steps', 'reps', 'lapses'])
    if (!Number.isFinite(s[key]) || s[key] < 0) throw new Error('Estado de memória inválido.');
  for (const key of ['learning_steps', 'reps', 'lapses']) if (!Number.isInteger(s[key])) throw new Error('Contagem de revisões inválida.');
  if (s.state !== State.New && (!s.last_review || !Number.isFinite(Date.parse(s.last_review)))) throw new Error('Última revisão inválida.');
  if (s.state !== State.New && (s.stability <= 0 || s.difficulty < 1 || s.difficulty > 10)) throw new Error('Estado de memória inválido.');
}

export function readFsrsCard(card, now = Date.now()) {
  if (!card.srs) return createEmptyCard(new Date(now));
  validateSchedule(card.srs);
  return {...card.srs, due: new Date(card.srs.due), last_review: card.srs.last_review ? new Date(card.srs.last_review) : undefined};
}

export function isDue(card, now = Date.now()) {
  if (card.deleted) return false;
  return !card.srs || (Number.isFinite(Date.parse(card.srs.due)) && Date.parse(card.srs.due) <= now);
}

export function scheduleAnswer(card, answer, options = {}, now = Date.now(), reviewId = 'preview') {
  const choice = ANSWERS.find(a => a.key === answer);
  if (!choice) throw new Error('Resposta inválida.');
  const o = normalizeSrsOptions(options);
  const before = readFsrsCard(card, now);
  if (before.last_review && before.last_review.getTime() > now) throw new Error('A data deste dispositivo é anterior à última revisão. Confira o relógio.');
  const engine = fsrs({
    request_retention: o.retention, maximum_interval: o.maximumInterval,
    learning_steps: o.learningSteps, relearning_steps: o.relearningSteps, enable_fuzz: false, enable_short_term: true
  });
  const result = engine.next(before, new Date(now), choice.rating);
  const next = {...result.card};
  let bonus = 1;
  if (answer === 'veryEasy' && next.state === State.Review) {
    bonus = o.veryEasyBonus;
    const days = Math.min(o.maximumInterval, Math.max(1, Math.round(next.scheduled_days * bonus)));
    next.scheduled_days = days;
    next.due = new Date(now + days * DAY);
  }
  const plain = value => JSON.parse(JSON.stringify(value));
  const srs = {...plain(next), algorithm: 'fsrs', engine: 'ts-fsrs', reviewId};
  return {
    card: {...card, srs},
    log: {
      id: reviewId, kind: 'cardReview', cardId: card.id, reviewedAt: new Date(now).toISOString(),
      day: studyDay(now, o.dayStartHour), answer, rating: choice.rating,
      wasNew: before.state === State.New, wasReview: before.state === State.Review,
      bonus, before: {...plain(before), algorithm: 'fsrs'}, after: srs
    },
    intervalMs: next.due.getTime() - now
  };
}

export function reviewPreviews(card, options, now = Date.now()) {
  return ANSWERS.map(answer => ({...answer, ...scheduleAnswer(card, answer.key, options, now)}));
}

export function intervalLabel(ms) {
  if (ms < 60000) return `${Math.max(1, Math.round(ms / 1000))} s`;
  if (ms < 3600000) return `${Math.max(1, Math.round(ms / 60000))} min`;
  if (ms < DAY) return `${Math.round(ms / 3600000)} h`;
  return `${Math.round(ms / DAY)} d`;
}
