import {useMemo} from 'react';
import {BookOpen, BookText, Music, PenLine, Play, Video} from 'lucide-react';
import {dashboardCharts, dashboardStats} from '../domain/dashboard.mjs';
import {bookProgress} from '../domain/book.mjs';
import {levelFromXp} from '../domain/music-score.mjs';
import type {Card, ReviewLog, Settings} from '../data/cards';
import type {Highlight, TextDoc} from '../data/texts';
import {prepareGroups} from './Prepare';

interface Day {day: string; count: number}
const dateOf = (day: string) => new Date(day + 'T12:00:00Z');
const short = (day: string) => dateOf(day).toLocaleDateString('pt-BR', {weekday: 'short', timeZone: 'UTC'}).replace('.', '');
const long = (day: string) => dateOf(day).toLocaleDateString('pt-BR', {weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC'});

/** Barras de um dia cada; o valor aparece no maior dia, no último destacado e ao passar o mouse ou focar. */
function Bars({days, unit, strong, tick}: {days: Day[]; unit: [string, string]; strong?: string; tick: (d: Day, i: number) => string}) {
  const max = Math.max(...days.map(d => d.count), 1);
  const top = days.findIndex(d => d.count === max);
  return (
    <ul className="bars">
      {days.map((d, i) => (
        <li key={d.day} tabIndex={0} aria-label={`${long(d.day)}: ${d.count} ${d.count === 1 ? unit[0] : unit[1]}`}
          className={(d.day === strong ? 'now' : '') + (d.count && (i === top || d.day === strong) ? ' named' : '')}>
          <span className="bar-area"><span className="bar" style={{height: `${d.count / max * 100}%`}}><b>{d.count}</b></span></span>
          <small>{tick(d, i)}</small>
        </li>
      ))}
    </ul>
  );
}

/** O último conteúdo aberto primeiro, com o caminho e o avanço de cada tipo. */
function recentOf(t: TextDoc) {
  if (t.book) return {href: `#/livros/${t.id}`, Icon: BookText, info: `Livro, ${bookProgress(t.book.sizes, t.readPos)}% lido`};
  if (t.music) return {href: `#/musicas/${t.id}`, Icon: Music, info: 'Música'};
  if (t.video) return {href: `#/videos/${t.id}`, Icon: Video, info: 'Vídeo'};
  return {href: `#/estudar/${t.id}`, Icon: BookOpen, info: t.partCount > 1 ? `Texto, parte ${t.readPos.part + 1} de ${t.partCount}` : 'Texto'};
}

export function Home({cards, reviews, settings, lessonDays = [], texts, highlights, xp}: {
  cards: Card[]; reviews: ReviewLog[]; settings: Settings; lessonDays?: string[]; texts: TextDoc[]; highlights: Highlight[]; xp: number;
}) {
  const s = useMemo(() => dashboardStats(cards, reviews, settings, Date.now(), lessonDays), [cards, reviews, settings, lessonDays]);
  const charts = useMemo(() => dashboardCharts(cards, reviews, settings) as {history: Day[]; forecast: Day[]; doneToday: number}, [cards, reviews, settings]);
  const toPrepare = useMemo(() => prepareGroups(texts, highlights).reduce((n, g) => n + g.items.length, 0), [texts, highlights]);
  const recent = useMemo(() => texts.filter(t => !t.deleted).sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 4), [texts]);
  const ready = cards.length > 0;
  const level = levelFromXp(xp);
  const today = charts.history.at(-1)!.day;
  const goal = charts.doneToday + s.queue;
  const done = goal ? Math.round(charts.doneToday / goal * 100) : 0;
  const total = charts.history.reduce((n, d) => n + d.count, 0);
  const coming = charts.forecast.reduce((n, d) => n + d.count, 0);

  return (
    <div className="dash">
      <section className="tile dash-today">
        <h1>{!ready ? 'Importe seus cards' : s.queue ? `${s.queue} ${s.queue === 1 ? 'card' : 'cards'} para hoje` : 'Tudo em dia por hoje'}</h1>
        <p>{!ready ? 'Traga seus cards do Obsidian em Ajustes para começar.' : s.queue ? `${s.reviewDue} para rever e ${s.newDue} ${s.newDue === 1 ? 'novo' : 'novos'}, dentro do limite diário que você definiu.` : 'Volte mais tarde ou estude um texto novo para criar mais cards.'}</p>
        {ready && goal > 0 && (
          <div className="dash-goal">
            <div className="dash-meter" role="progressbar" aria-label="Cards de hoje" aria-valuemin={0} aria-valuemax={goal} aria-valuenow={charts.doneToday}><span style={{width: `${done}%`}} /></div>
            <span>{charts.doneToday} de {goal} feitos</span>
          </div>
        )}
        <div className="actions">
          <a className="btn primary" href={ready ? '#/revisar' : '#/importar'}>{ready && <Play size={16} aria-hidden="true" />}{ready ? 'Iniciar revisão' : 'Importar cards'}</a>
          <a className="quiet-link" href="#/ajustes">Ajustar limites</a>
        </div>
      </section>

      <dl className="dash-stats">
        <div className="tile" title="Dias com revisão ou com prática nas Lições"><dt>Dias seguidos</dt><dd>{s.streak}</dd></div>
        <div className="tile" title="Respostas que não foram Muito difícil, nos últimos 14 dias"><dt>Acerto em 14 dias</dt><dd>{s.accuracy === null ? '—' : `${s.accuracy}%`}</dd></div>
        <div className="tile"><dt>Cards ativos</dt><dd>{s.active}</dd></div>
        <div className="tile" title={`${level.into} de ${level.need} XP para o próximo nível`}><dt>Nível dos cards</dt><dd>{level.level}</dd></div>
      </dl>

      <section className="tile dash-history">
        <header><h2>Revisões por dia</h2><span>{total} em 14 dias</span></header>
        {total > 0
          ? <Bars days={charts.history} unit={['revisão', 'revisões']} strong={today} tick={(d, i) => d.day === today ? 'hoje' : i % 2 ? '' : String(dateOf(d.day).getUTCDate())} />
          : <p className="dash-empty">Suas revisões dos últimos 14 dias aparecem aqui.</p>}
      </section>

      <section className="tile dash-forecast">
        <header><h2>Próximos 7 dias</h2><span>{coming} a rever</span></header>
        {coming > 0
          ? <Bars days={charts.forecast} unit={['card a rever', 'cards a rever']} tick={d => short(d.day)} />
          : <p className="dash-empty">Nenhum card agendado para esta semana.</p>}
      </section>

      <section className="tile dash-recent">
        <header><h2>Continuar estudando</h2></header>
        {recent.length ? (
          <ul>
            {recent.map(t => {
              const {href, Icon, info} = recentOf(t);
              return <li key={t.id}><a href={href}><Icon size={18} aria-hidden="true" /><strong>{t.title}</strong><span>{info}</span></a></li>;
            })}
          </ul>
        ) : <p className="dash-empty">Leia ou assista e grife o que não conhece. <a href="#/estudar">Abrir textos</a></p>}
      </section>

      <section className="tile dash-prepare">
        <header><h2>Preparar cards</h2></header>
        <p><strong>{toPrepare}</strong> {toPrepare === 1 ? 'grifo espera virar card' : 'grifos esperam virar cards'}</p>
        <a className="btn" href="#/preparar"><PenLine size={16} aria-hidden="true" />Abrir Preparar</a>
      </section>
    </div>
  );
}
