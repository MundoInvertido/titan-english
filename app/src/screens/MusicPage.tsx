import type {ProvidersDoc} from '../data/providers';
import type {Highlight, TextDoc} from '../data/texts';
import {MusicGame} from './MusicGame';
import {MusicSync} from './MusicSync';
import {Reader} from './Reader';
import type {LessonDoc} from '../data/lessons';

/** Página da música: abas Jogar (#/musicas/<id>), Estudar (…/estudar) e Ajustar versos (…/ajustar). */
export function MusicPage({text, tab, highlights, providers, lessons}: {text: TextDoc; tab: 'play' | 'study' | 'sync'; highlights: Highlight[]; providers: ProvidersDoc; lessons: LessonDoc[]}) {
  const base = `#/musicas/${text.id}`;
  return (
    <>
      <nav className="music-tabs" aria-label="Modo">
        <a className={'btn' + (tab === 'play' ? ' primary' : '')} aria-current={tab === 'play' ? 'page' : undefined} href={base}>Jogar</a>
        <a className={'btn' + (tab === 'study' ? ' primary' : '')} aria-current={tab === 'study' ? 'page' : undefined} href={`${base}/estudar`}>Estudar</a>
        <a className={'btn' + (tab === 'sync' ? ' primary' : '')} aria-current={tab === 'sync' ? 'page' : undefined} href={`${base}/ajustar`}>Ajustar versos</a>
      </nav>
      {tab === 'sync'
        ? <section className="card page-card"><p className="muted"><a className="quiet-link" href="#/musicas">← Músicas</a></p><h2 className="reader-title">{text.title}</h2><MusicSync text={text} /></section>
        : tab === 'play'
        ? <section className="card page-card"><p className="muted"><a className="quiet-link" href="#/musicas">← Músicas</a></p><h2 className="reader-title">{text.title}</h2><MusicGame text={text} highlights={highlights} providers={providers} /></section>
        : <Reader text={text} highlights={highlights} providers={providers} lessons={lessons} />}
    </>
  );
}
