/** Tira da fila os cards já respondidos cuja gravação ainda não voltou do banco local.
 * `answered`: id do card → `updatedAt` que ele tinha ao ser respondido. */
export function hideAnswered(cards, answered) {
  if (!Object.keys(answered).length) return cards;
  return cards.filter(c => !(c.id in answered) || c.updatedAt !== answered[c.id]);
}
