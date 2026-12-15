// Baralhos: um por nota/texto/vídeo. Funções puras (sem Firestore).
import {isDue} from './scheduler.mjs';
import {buildQueue} from './queue.mjs';

export const NO_DECK = 'sem-baralho';
export const NO_DECK_TITLE = 'Sem baralho';

const clean = s => String(s ?? '').replace(/\s+/g, ' ').trim();

export const deckTitleFor = source => clean(source);

export async function noteDeckId(title) {
  const data = new TextEncoder().encode(clean(title).toLowerCase());
  const digest = await crypto.subtle.digest('SHA-256', data);
  return 'note-' + [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 20);
}

const liveDeckIds = decks => new Set(decks.filter(d => !d.deleted).map(d => d.id));

/** Baralho efetivo do card: o dele, se existir e não estiver apagado; senão "Sem baralho". */
const effectiveDeck = (card, live) => (card.deckId && live.has(card.deckId) ? card.deckId : NO_DECK);

export function cardsOfDeck(cards, deckId, decks) {
  const live = liveDeckIds(decks);
  return cards.filter(c => !c.deleted && effectiveDeck(c, live) === deckId);
}

/** Cria o baralho de cada nota e liga os cards que ainda não têm baralho. Não toca no agendamento. */
export async function planDeckMigration(cards, decks, now = Date.now()) {
  const known = new Set(decks.map(d => d.id));
  const decksToCreate = [];
  const cardPatches = [];
  for (const card of cards) {
    if (card.deleted || card.deckId) continue;
    const title = deckTitleFor(card.source);
    if (!title) { cardPatches.push({id: card.id, deckId: NO_DECK}); continue; }
    const id = await noteDeckId(title);
    if (!known.has(id)) {
      known.add(id);
      decksToCreate.push({id, title, kind: 'note', parentId: null, createdAt: now, updatedAt: now, deleted: false});
    }
    cardPatches.push({id: card.id, deckId: id});
  }
  return {decksToCreate, cardPatches};
}

/** Fila de um baralho (ou de tudo, com deckId nulo), com os limites diários globais. */
export function deckQueue(cards, deckId, decks, reviews, options = {}, now = Date.now()) {
  if (deckId === null) return buildQueue(cards, reviews, options, now);
  const inDeck = new Set(cardsOfDeck(cards, deckId, decks).map(c => c.id));
  return buildQueue(cards, reviews, options, now, c => inDeck.has(c.id));
}

export function deckRows(decks, cards, reviews, options = {}, now = Date.now()) {
  const list = decks.filter(d => !d.deleted);
  const noDeck = {id: NO_DECK, title: NO_DECK_TITLE, kind: 'manual', parentId: null, deleted: false};
  const rows = [...list, noDeck].map(deck => {
    const group = cardsOfDeck(cards, deck.id, decks);
    return {
      deck,
      newCount: group.filter(c => !c.srs || c.srs.state === 0).length,
      reviewCount: group.filter(c => c.srs?.state === 2 && isDue(c, now)).length,
      available: deckQueue(cards, deck.id, decks, reviews, options, now).length,
      total: group.length
    };
  });
  return rows
    .filter(r => r.deck.id !== NO_DECK || r.total > 0)
    .sort((a, b) => (a.deck.id === NO_DECK) - (b.deck.id === NO_DECK) || a.deck.title.localeCompare(b.deck.title, 'pt-BR'));
}
