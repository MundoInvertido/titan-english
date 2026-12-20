import {useMemo} from 'react';
import {Flame, Layers, Play, RefreshCw, Target, Zap, ChevronRight} from 'lucide-react';
import {dashboardStats} from '../domain/dashboard.mjs';
import type {Card, ReviewLog, Settings} from '../data/cards';

export function Home({cards, reviews, settings, lessonDays = []}: {cards: Card[]; reviews: ReviewLog[]; settings: Settings; lessonDays?: string[]}) {
  const s = useMemo(() => dashboardStats(cards, reviews, settings, Date.now(), lessonDays), [cards, reviews, settings, lessonDays]);
  const ready = cards.length > 0;
  return (
    <>
      <div className="home-priority-grid">
        <section className="card home-study">
          <div className="home-card-label"><Play size={16} aria-hidden="true" /><span>Revisão de hoje</span></div>
          <h2>{!ready ? 'Importe seus cards' : s.queue ? `${s.queue} ${s.queue === 1 ? 'card espera' : 'cards esperam'} você` : 'Tudo em dia por hoje'}</h2>
          <p>{!ready ? 'Traga seus cards do Obsidian em Ajustes para começar.' : s.queue ? `${s.reviewDue} para rever e ${s.newDue} ${s.newDue === 1 ? 'novo' : 'novos'}, dentro do limite diário que você definiu.` : 'Volte mais tarde ou estude um texto novo para criar mais cards.'}</p>
          <div className="actions">
            <a className="btn primary" href={ready ? '#/revisar' : '#/importar'}><Play size={17} aria-hidden="true" />{ready ? 'Iniciar revisão' : 'Importar cards'}</a>
            <a className="quiet-link" href="#/ajustes">Ajustar limites <ChevronRight size={15} aria-hidden="true" /></a>
          </div>
        </section>
        <section className="card home-next">
          <div className="home-card-label"><Layers size={16} aria-hidden="true" /><span>Próximas etapas</span></div>
          <h2>Estudar e preparar</h2>
          <p>Leia ou assista, grife o que não conhece e prepare cards com frase e áudio.</p>
          <div className="actions">
            <a className="btn" href="#/estudar"><RefreshCw size={17} aria-hidden="true" />Abrir Estudar</a>
          </div>
        </section>
      </div>
      <div className="metrics">
        <article><span><Layers size={15} aria-hidden="true" /> Cards ativos</span><strong>{s.active}</strong></article>
        <article><span><RefreshCw size={15} aria-hidden="true" /> Revisados hoje</span><strong>{s.reviewedToday}</strong></article>
        <article><span><Flame size={15} aria-hidden="true" /> Constância</span><strong>{s.streak} <small>{s.streak === 1 ? 'dia' : 'dias'}</small></strong></article>
        <article><span><Target size={15} aria-hidden="true" /> Acerto (14 dias)</span><strong>{s.accuracy === null ? '—' : `${s.accuracy}%`}</strong></article>
      </div>
      <p className="muted hint"><Zap size={14} aria-hidden="true" /> A constância conta os dias com revisão ou com prática nas Lessons; o acerto olha os últimos 14 dias de revisão.</p>
    </>
  );
}
