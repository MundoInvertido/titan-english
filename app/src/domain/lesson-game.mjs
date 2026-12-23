// Modo de jogo das Lessons: XP, meta do dia e ofensiva. Funções puras.

export const XP = {step: 10, finish: 10, perfect: 20};
export const GOALS = [10, 20, 30, 50];
export const DEFAULT_GOAL = 30;

/** XP de uma sessão: 10 por acerto, +10 ao terminar, +20 sem erro (com 3 passos ou mais). */
export function sessionXp(right, total) {
  if (!total) return 0;
  return right * XP.step + XP.finish + (right === total && total >= 3 ? XP.perfect : 0);
}

/** Andamento da meta de hoje. `days`: XP por dia (AAAA-MM-DD). */
export function goalProgress(days, today, goal) {
  const g = GOALS.includes(goal) ? goal : DEFAULT_GOAL;
  const xp = days?.[today] ?? 0;
  return {xp, goal: g, done: xp >= g, ratio: Math.min(1, xp / g)};
}

const previousDay = day => {
  const d = new Date(day + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
};

/** Dias seguidos com atividade; se hoje ainda está vazio, conta a partir de ontem. */
export function streakDays(dayList, today) {
  const days = new Set(dayList);
  let day = days.has(today) ? today : previousDay(today);
  let n = 0;
  while (days.has(day)) { n++; day = previousDay(day); }
  return n;
}

/** Dias com XP nas Lessons. */
export const activeDays = days => Object.entries(days ?? {}).filter(([, xp]) => xp > 0).map(([d]) => d);
