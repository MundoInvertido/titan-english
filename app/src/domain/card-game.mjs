// Modo de jogo dos cards: etapas da barra e XP próprio. Funções puras.

export const CARD_XP = {card: 2, finish: 10};

const MARKS = [
  {at: 0.25, text: 'Bom começo!'},
  {at: 0.5, text: 'Metade já foi!'},
  {at: 0.75, text: 'Falta pouco!'}
];

/** Etapas da barra; com poucos cards, só a da metade. */
export const marksFor = total => (total >= 8 ? MARKS : total >= 2 ? MARKS.filter(m => m.at === 0.5) : []);

/** A última etapa cruzada entre dois pontos da barra, ou null. O fim tem a própria comemoração. */
export function crossedMark(total, before, now) {
  if (now >= 1) return null;
  return marksFor(total).filter(m => before < m.at && now >= m.at).at(-1) ?? null;
}

/** XP de uma resposta: só a primeira do card no dia, igual para qualquer nota (a nota decide o agendamento, não o prêmio). */
export const answerXp = (reviews, cardId, today) =>
  reviews.some(r => r.cardId === cardId && r.day === today) ? 0 : CARD_XP.card;
