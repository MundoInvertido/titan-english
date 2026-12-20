import {useEffect, useMemo, useState} from 'react';
import {GraduationCap, Pencil, Trash2} from 'lucide-react';
import {deleteGenerated, loadIndex, renameGenerated, type LessonDoc, type LessonIndex} from '../data/lessons';
import {lastOpened, listView} from '../domain/lessons.mjs';
import {flattenTrack, PATH_TRACKS} from '../domain/lesson-game.mjs';
import type {LessonGame} from '../data/lesson-stats';
import {GamePanel, LessonPath} from './lesson-game-ui';

type ViewLesson = {id: string; title: string; level: string; status: 'new' | 'seen' | 'practiced'};
type ViewTrack = {id: string; title: string; groups: {title: string; lessons: ViewLesson[]}[]};

const STATUS: Record<string, string> = {new: 'Nova', seen: 'Vista', practiced: 'Praticada'};
const TRACK_KEY = 'titan-lessons-track';

interface Credits { sources: {name: string; url?: string; license: string}[]; notes: string[]; licenses: {name: string; text: string}[] }

function CreditsView() {
  const [data, setData] = useState<Credits | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    fetch(`${import.meta.env.BASE_URL}lessons/credits.json`).then(r => r.ok ? r.json() : Promise.reject()).then(setData)
      .catch(() => setError('Não foi possível abrir as fontes.'));
  }, []);
  if (error) return <p className="error" role="alert">{error}</p>;
  if (!data) return <p className="muted">Carregando as fontes…</p>;
  return (
    <div className="lesson-credits">
      <ul>{data.sources.map(s => <li key={s.name}>{s.url ? <a href={s.url} target="_blank" rel="noreferrer">{s.name}</a> : s.name} · {s.license}</li>)}</ul>
      {data.notes.map(n => <p key={n} className="muted">{n}</p>)}
      {data.licenses.map(l => <details key={l.name}><summary>Licença: {l.name}</summary><pre>{l.text}</pre></details>)}
    </div>
  );
}

/** Lista de Lessons (#/licoes): trilha por trilha e as lições geradas dos textos e vídeos. */
export function Lessons({states: docs, game}: {states: LessonDoc[]; game: LessonGame}) {
  const [index, setIndex] = useState<LessonIndex | null>(null);
  const [error, setError] = useState('');
  const [track, setTrack] = useState(() => localStorage.getItem(TRACK_KEY) || 'levels');
  const [credits, setCredits] = useState(false);
  const states = useMemo(() => Object.fromEntries(docs.map(d => [d.id, d])), [docs]);
  const mine = docs.filter(d => d.generated && !d.deleted).sort((a, b) => (b.openedAt ?? 0) - (a.openedAt ?? 0));

  function load() {
    setError('');
    loadIndex().then(setIndex).catch(e => setError((e as Error).message));
  }
  useEffect(load, []);
  useEffect(() => { localStorage.setItem(TRACK_KEY, track); }, [track]);

  const view = useMemo(() => (index ? listView(index, states) as ViewTrack[] : []), [index, states]);
  const all = view.flatMap(t => t.groups.flatMap(g => g.lessons));
  const seen = all.filter(l => l.status !== 'new').length;
  const practiced = all.filter(l => l.status === 'practiced').length;
  const last = lastOpened(Object.fromEntries(docs.filter(d => !d.deleted).map(d => [d.id, d])));
  const lastTitle = last ? (all.find(l => l.id === last)?.title ?? states[last]?.generated?.title) : undefined;
  const current = view.find(t => t.id === track) ?? view[0];

  async function rename(d: LessonDoc) {
    const title = prompt('Novo nome da lição:', d.generated!.title)?.replace(/\s+/g, ' ').trim();
    if (!title || title === d.generated!.title) return;
    try { await renameGenerated(d.id, title); } catch (e) { setError((e as Error).message); }
  }
  async function remove(d: LessonDoc) {
    if (!confirm(`Apagar a lição "${d.generated!.title}"? Os grifos e cards criados a partir dela continuam.`)) return;
    try { await deleteGenerated(d.id); } catch (e) { setError((e as Error).message); }
  }

  return (
    <section className="card page-card">
      <div className="row deck-head">
        <span className="home-card-label">
          <GraduationCap size={16} aria-hidden="true" />
          <span>{index ? `${all.length} lições · ${seen} ${seen === 1 ? 'vista' : 'vistas'} · ${practiced} ${practiced === 1 ? 'praticada' : 'praticadas'}` : 'Lessons'}</span>
        </span>
        {lastTitle && <a className="btn primary" href={`#/licoes/${last}`}>Continuar: {lastTitle}</a>}
      </div>
      <GamePanel game={game} />
      {error && <p className="error" role="alert">{error} <button className="btn" onClick={load}>Tentar de novo</button></p>}
      {!index && !error && <p className="muted">Carregando as lições…</p>}

      {mine.length > 0 && (
        <div className="prep-group">
          <h2>Das minhas leituras e vídeos</h2>
          <ul className="text-list">
            {mine.map(d => (
              <li key={d.id}>
                <a className="text-title" href={`#/licoes/${d.id}`}>{d.generated!.title}</a>
                <span className="muted">{d.generated!.points?.length ?? 0} pontos · {STATUS[d.status ?? 'seen']}</span>
                <button className="icon" aria-label={`Renomear ${d.generated!.title}`} title="Renomear" onClick={() => void rename(d)}><Pencil size={16} /></button>
                <button className="icon" aria-label={`Apagar ${d.generated!.title}`} title="Apagar lição" onClick={() => void remove(d)}><Trash2 size={16} /></button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {index && !mine.length && <p className="muted">Em <a href="#/estudar">Textos</a> ou <a href="#/videos">Vídeos</a>, toque em Gerar lição para criar uma lição com o que aparece no texto.</p>}

      {current && (
        <>
          <nav className="music-tabs lesson-tracks" aria-label="Trilhas">
            {view.map(t => (
              <button key={t.id} className={'btn' + (t.id === current.id ? ' primary' : '')} aria-pressed={t.id === current.id} onClick={() => setTrack(t.id)}>{t.title}</button>
            ))}
          </nav>
          {PATH_TRACKS.includes(current.id)
            ? <LessonPath track={current.id} lessons={flattenTrack(current)} start={game.stats.start[current.id] ?? 0} />
            : current.groups.map(g => (
            <div key={g.title} className="prep-group">
              <h2>{g.title}</h2>
              <ul className="text-list">
                {g.lessons.map(l => (
                  <li key={l.id} className={'lesson-row ' + l.status}>
                    <a className="text-title" href={`#/licoes/${l.id}`}>{l.title}</a>
                    <span className="muted">{STATUS[l.status]}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </>
      )}

      {index && (
        <p className="lesson-foot">
          <button className="btn quiet" aria-expanded={credits} onClick={() => setCredits(!credits)}>Fontes e licenças</button>
        </p>
      )}
      {credits && <CreditsView />}
    </section>
  );
}
