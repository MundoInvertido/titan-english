import {useMemo} from 'react';
import {Layers, Play} from 'lucide-react';
import {deckRows} from '../domain/decks.mjs';
import type {Card, ReviewLog, Settings} from '../data/cards';
import type {Deck} from '../data/decks';

export function Decks({decks, cards, reviews, settings}: {decks: Deck[]; cards: Card[]; reviews: ReviewLog[]; settings: Settings}) {
  const rows = useMemo(() => deckRows(decks, cards, reviews, settings, Date.now()), [decks, cards, reviews, settings]);
  const available = rows.reduce((sum, r) => sum + r.available, 0);
  if (!rows.length) {
    return <section className="card page-card"><p className="muted">Importe seus cards em Ajustes para criar baralhos.</p><a className="btn primary" href="#/importar">Importar cards</a></section>;
  }
  return (
    <section className="card">
      <div className="row deck-head">
        <span className="home-card-label"><Layers size={16} aria-hidden="true" /><span>{rows.length} {rows.length === 1 ? 'baralho' : 'baralhos'}</span></span>
        <a className="btn primary" href="#/revisar/todos"><Play size={16} aria-hidden="true" />Estudar tudo</a>
      </div>
      <div className="deck-table-wrap">
        <table className="deck-table">
          <thead><tr><th>Baralho</th><th title="Cards ainda não estudados">Novos</th><th title="Revisões com data vencida">A revisar</th><th title="Podem ser estudados agora, dentro dos limites do dia">Disponíveis</th><th>Total</th><th><span className="sr-only">Ações</span></th></tr></thead>
          <tbody>
            {rows.map(({deck, newCount, reviewCount, available: avail, total}) => (
              <tr key={deck.id}>
                <td className="deck-title">{deck.title}</td>
                <td data-label="Novos">{newCount}</td>
                <td data-label="A revisar">{reviewCount}</td>
                <td data-label="Disponíveis" className="deck-available">{avail}</td>
                <td data-label="Total">{total}</td>
                <td><a className={'btn' + (avail ? '' : ' quiet')} href={`#/revisar/${encodeURIComponent(deck.id)}`}><Play size={14} aria-hidden="true" />Estudar</a></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="muted hint">{available} {available === 1 ? 'card disponível' : 'cards disponíveis'} agora. Os limites diários valem para todos os baralhos juntos.</p>
    </section>
  );
}
