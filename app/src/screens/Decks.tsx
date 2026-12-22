import {pendingAudioCount} from '../domain/voice.mjs';
import {useMemo, useState} from 'react';
import {Layers, Pencil, Play, SlidersHorizontal, Trash2} from 'lucide-react';
import {CustomStudyDialog, type CustomScope} from './CustomStudy';
import {useCustomSession} from '../data/custom-study';
import {sessionNext} from '../domain/custom-study.mjs';
import {deckRows, NO_DECK} from '../domain/decks.mjs';
import type {Card, ReviewLog, Settings} from '../data/cards';
import {deleteDeck, renameDeck, type Deck} from '../data/decks';

async function rename(deck: Deck) {
  const title = prompt('Novo nome do baralho:', deck.title);
  if (title === null || title.trim() === deck.title) return;
  try { await renameDeck(deck.id, title); } catch (e) { alert((e as Error).message); }
}

async function remove(deck: Deck, total: number) {
  if (!confirm(`Apagar o baralho "${deck.title}"? Os ${total} cards continuam existindo e vão para "Sem baralho".`)) return;
  try { await deleteDeck(deck.id); } catch (e) { alert((e as Error).message); }
}

export function Decks({decks, cards, reviews, settings}: {decks: Deck[]; cards: Card[]; reviews: ReviewLog[]; settings: Settings}) {
  const rows = useMemo(() => deckRows(decks, cards, reviews, settings, Date.now()), [decks, cards, reviews, settings]);
  const available = rows.reduce((sum, r) => sum + r.available, 0);
  const [scope, setScope] = useState<CustomScope | null>(null);
  const session = useCustomSession();
  const left = session && cards.length ? (sessionNext(session, cards, Date.now()).remaining as number) : 0;
  if (!rows.length) {
    return <section className="card page-card"><p className="muted">Importe seus cards em Ajustes para criar baralhos.</p><a className="btn primary" href="#/importar">Importar cards</a></section>;
  }
  const waiting = pendingAudioCount(cards);
  return (
    <section className="card">
      <div className="row deck-head">
        <span className="home-card-label"><Layers size={16} aria-hidden="true" /><span>{rows.length} {rows.length === 1 ? 'baralho' : 'baralhos'}</span></span>
        <span className="row" style={{gap: 8}}>
          <button className="btn quiet" onClick={() => setScope({deckId: null, title: 'Todos os baralhos'})}><SlidersHorizontal size={16} aria-hidden="true" />Estudo personalizado</button>
          <a className="btn primary" href="#/revisar/todos"><Play size={16} aria-hidden="true" />Estudar tudo</a>
        </span>
      </div>
      {left > 0 && (
        <p className="notice row cs-resume">Estudo personalizado em andamento: {left} restantes
          <a className="btn" href="#/revisar/personalizado"><Play size={14} aria-hidden="true" />Continuar</a></p>
      )}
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
                <td className="deck-actions">
                  <a className={'btn' + (avail ? '' : ' quiet')} href={`#/revisar/${encodeURIComponent(deck.id)}`}><Play size={14} aria-hidden="true" />Estudar</a>
                  <button className="icon" aria-label={`Estudo personalizado de ${deck.title}`} title="Estudo personalizado" onClick={() => setScope({deckId: deck.id, title: deck.title})}><SlidersHorizontal size={16} /></button>
                  {deck.id !== NO_DECK && <>
                    <button className="icon" aria-label={`Renomear ${deck.title}`} title="Renomear baralho" onClick={() => rename(deck)}><Pencil size={16} /></button>
                    <button className="icon" aria-label={`Apagar ${deck.title}`} title="Apagar baralho" onClick={() => remove(deck, total)}><Trash2 size={16} /></button>
                  </>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="muted hint">{available} {available === 1 ? 'card disponível' : 'cards disponíveis'} agora. Os limites diários valem para todos os baralhos juntos.</p>
      {scope && <CustomStudyDialog scope={scope} cards={cards} decks={decks} reviews={reviews} settings={settings} onClose={() => setScope(null)} />}
      {waiting > 0 && <p className="muted hint">{waiting} {waiting === 1 ? 'card aguardando áudio' : 'cards aguardando áudio'}. Até lá, eles usam a voz do navegador.</p>}
    </section>
  );
}
