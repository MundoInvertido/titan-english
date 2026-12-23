// Lessons: situação das lições e correção das respostas. Funções puras.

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

/** A lição aberta por último que ainda abre: apagadas e as antigas do pacote (só o registro) ficam de fora. */
export function lastOpened(docs) {
  let best = null, at = 0;
  for (const d of docs) if (!d.deleted && (d.entry || d.generated) && (d.openedAt ?? 0) > at) { at = d.openedAt; best = d.id; }
  return best;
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
