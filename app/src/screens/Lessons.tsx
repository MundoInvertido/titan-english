import {useEffect, useMemo, useState} from 'react';
import {GraduationCap, Pencil, Trash2} from 'lucide-react';
import {deleteGenerated, renameGenerated, type LessonDoc} from '../data/lessons';
import type {LessonGame} from '../data/lesson-stats';
import {lastOpened} from '../domain/lessons.mjs';
import {entryList} from '../domain/entries.mjs';
import {GamePanel} from './lesson-game-ui';

const STATUS: Record<string, string> = {seen: 'Vista', practiced: 'Praticada'};
const TABS = [['phrasal', 'Phrasal verbs'], ['expression', 'Expressões'], ['say', 'Como se diz'], ['difference', 'Qual a diferença']] as const;
type Tab = (typeof TABS)[number][0];
type Row = {id: string; title: string; subtitle: string; status: string};
const TAB_KEY = 'titan-lessons-tab';

/** Lições antigas, geradas de um texto inteiro. Não nascem mais, mas continuam abrindo. */
function OldLessons({docs}: {docs: LessonDoc[]}) {
  const [error, setError] = useState('');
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
    <div className="prep-group">
      <h2>Lições antigas</h2>
      {error && <p className="error" role="alert">{error}</p>}
      <ul className="text-list">
        {docs.map(d => (
          <li key={d.id}>
            <a className="text-title" href={`#/licoes/${d.id}`}>{d.generated!.title}</a>
            <span className="muted">{d.generated!.points?.length ?? 0} {d.generated!.points?.length === 1 ? 'ponto' : 'pontos'} · {STATUS[d.status ?? 'seen']}</span>
            <button className="icon" aria-label={`Renomear ${d.generated!.title}`} title="Renomear" onClick={() => void rename(d)}><Pencil size={16} /></button>
            <button className="icon" aria-label={`Apagar ${d.generated!.title}`} title="Apagar lição" onClick={() => void remove(d)}><Trash2 size={16} /></button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Lessons (#/licoes): as expressões tiradas dos textos e vídeos, por categoria, com busca. */
export function Lessons({states: docs, game}: {states: LessonDoc[]; game: LessonGame}) {
  const [tab, setTab] = useState<Tab>(() => TABS.find(([t]) => t === localStorage.getItem(TAB_KEY))?.[0] ?? 'phrasal');
  const [query, setQuery] = useState('');
  useEffect(() => { localStorage.setItem(TAB_KEY, tab); }, [tab]);

  const entries = docs.filter(d => d.entry && !d.deleted);
  const old = docs.filter(d => d.generated && !d.deleted).sort((a, b) => (b.openedAt ?? 0) - (a.openedAt ?? 0));
  const practiced = entries.filter(d => d.status === 'practiced').length;
  const lists = useMemo(() => Object.fromEntries(TABS.map(([t]) => [t, entryList(docs, t, query)])) as Record<Tab, Row[]>, [docs, query]);
  const last = docs.find(d => d.id === lastOpened(docs));
  const rows = lists[tab];

  return (
    <section className="card page-card">
      <div className="row deck-head">
        <span className="home-card-label">
          <GraduationCap size={16} aria-hidden="true" />
          <span>{entries.length} {entries.length === 1 ? 'lição' : 'lições'} · {practiced} {practiced === 1 ? 'praticada' : 'praticadas'}</span>
        </span>
        {last && <a className="btn primary" href={`#/licoes/${last.id}`}>Continuar: {last.entry?.phrase ?? last.generated!.title}</a>}
      </div>
      <GamePanel game={game} />

      {entries.length === 0
        ? <p className="muted lesson-empty">Abra um <a href="#/estudar">texto</a> ou um <a href="#/videos">vídeo</a> e toque em Gerar lição. As expressões que você escolher aparecem aqui.</p>
        : (
          <>
            <div className="lib-top lesson-search">
              <input className="lib-search" type="search" aria-label="Buscar lições" placeholder="Buscar em inglês ou português…" value={query} onChange={e => setQuery(e.target.value)} />
            </div>
            <nav className="music-tabs lesson-tabs" aria-label="Categorias">
              {TABS.map(([t, label]) => (
                <button key={t} className={'btn' + (t === tab ? ' primary' : '')} aria-pressed={t === tab} onClick={() => setTab(t)}>{label} ({lists[t].length})</button>
              ))}
            </nav>
            {rows.length > 0
              ? (
                <ul className="text-list lesson-list">
                  {rows.map(r => (
                    <li key={`${r.id}-${r.title}`}>
                      <span className="text-title"><a href={`#/licoes/${r.id}`}>{r.title}</a><small className="muted">{r.subtitle}</small></span>
                      <span className="muted">{STATUS[r.status]}</span>
                    </li>
                  ))}
                </ul>
              )
              : <p className="muted">{query.trim() ? `Nenhuma lição com “${query.trim()}”.`
                : tab === 'difference' ? 'Abra uma lição e toque em Comparar com… para ver a diferença entre duas expressões.'
                : 'Nenhuma lição nesta categoria ainda.'}</p>}
          </>
        )}
      {old.length > 0 && <OldLessons docs={old} />}
    </section>
  );
}
