// Conflito entre aparelhos: vale o agendamento da revisão mais recente pelo horário.
// Empate de horário: maior id.
export function latestReview(reviews) {
  let best = null;
  for (const r of reviews) {
    if (!r || !r.after || !Number.isFinite(Date.parse(r.reviewedAt))) continue;
    if (!best) { best = r; continue; }
    const a = Date.parse(r.reviewedAt), b = Date.parse(best.reviewedAt);
    if (a > b || (a === b && String(r.id) > String(best.id))) best = r;
  }
  return best;
}

export function reconcile(card, reviews) {
  const latest = latestReview(reviews);
  if (!latest) return card;
  if (card.srs && card.srs.reviewId === latest.id) return card;
  // O card já está à frente da revisão mais recente conhecida (revisão ainda não chegou): não regride.
  const cardTime = card.srs?.last_review ? Date.parse(card.srs.last_review) : -Infinity;
  if (cardTime > Date.parse(latest.reviewedAt)) return card;
  return {...card, srs: latest.after};
}
