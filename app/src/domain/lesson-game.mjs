// Modo de jogo das Lessons: XP, meta do dia, ofensiva e caminho com trava leve. Funções puras.

export const XP = {step: 10, finish: 10, perfect: 20};
export const GOALS = [10, 20, 30, 50];
export const DEFAULT_GOAL = 30;
/** Trilhas mostradas como caminho (as outras seguem em lista). */
export const PATH_TRACKS = ['levels', 'irregular'];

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

/** Lições de uma trilha em ordem, com o título do grupo. */
export const flattenTrack = track => track.groups.flatMap(g => g.lessons.map(l => ({...l, group: g.title})));

/**
 * Caminho: uma lição abre se é a 1ª, se a anterior foi praticada, se já foi aberta (não é Nova)
 * ou se está até o ponto "Começar daqui" (`start`). Atual = a 1ª aberta ainda não praticada.
 */
export function pathView(lessons, start = 0) {
  let current = false;
  return lessons.map((l, i) => {
    const open = i === 0 || lessons[i - 1].status === 'practiced' || l.status !== 'new' || i <= start;
    let state = l.status === 'practiced' ? 'done' : open ? 'open' : 'locked';
    if (state === 'open' && !current) { state = 'current'; current = true; }
    return {...l, index: i, state};
  });
}
