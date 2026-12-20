// Lessons: situação das lições, correção das respostas e leitura do pacote. Funções puras.

const norm = s => String(s ?? '').toLowerCase().replace(/[’‘`´]/g, "'").replace(/[.!?;,]+\s*$/, '').replace(/\s+/g, ' ').trim();

/** Resposta digitada certa? Ignora maiúsculas, pontuação final, espaços a mais e apóstrofo curvo. */
export function checkAnswer(expected, given) {
  const g = norm(given);
  if (g === '') return false;
  // "burned/burnt": vale qualquer uma das formas, ou as duas como estão escritas.
  return g === norm(expected) || (expected.includes('/') && expected.split('/').some(e => norm(e) === g));
}

/** 80% ou mais de acertos → praticada; praticada nunca volta. */
export function statusAfter(right, total, prev) {
  if (prev === 'practiced') return 'practiced';
  return total > 0 && right / total >= 0.8 ? 'practiced' : 'seen';
}

/** Índice do pacote + estados salvos → trilhas com a situação de cada lição ('new' sem registro). */
export function listView(index, states) {
  return index.tracks.map(t => ({
    ...t,
    groups: t.groups.map(g => ({...g, lessons: g.lessons.map(l => ({...l, status: states[l.id]?.status ?? 'new'}))}))
  }));
}

export function lastOpened(states) {
  let best = null, at = 0;
  for (const [id, s] of Object.entries(states)) if ((s?.openedAt ?? 0) > at) { at = s.openedAt; best = id; }
  return best;
}

export const isGeneratedId = id => id.startsWith('mine-');

export function lessonUrl(base, id) {
  if (!/^[a-z0-9-]+$/.test(id)) throw new Error('Endereço de lição inválido.');
  return `${base.endsWith('/') ? base : base + '/'}lessons/${id}.json`;
}

export function parseLessonResponse(ok, json) {
  if (!ok || !json || typeof json.id !== 'string' || typeof json.title !== 'string') throw new Error('Não foi possível abrir a lição.');
  return json;
}

/** Melhor resultado por habilidade: fica o de maior acerto (empate: mais questões); ausente em `now` mantém `prev`. */
export function bestSkills(prev, now) {
  const out = {...(prev ?? {})};
  for (const [skill, r] of Object.entries(now ?? {})) {
    const p = out[skill];
    const better = !p || r.right / r.total > p.right / p.total || (r.right / r.total === p.right / p.total && r.total > p.total);
    if (better) out[skill] = {right: r.right, total: r.total};
  }
  return out;
}
