import type {ProvidersDoc} from '../data/providers';
import type {Highlight, TextDoc} from '../data/texts';
import {MusicGame} from './MusicGame';
import {Reader} from './Reader';
import type {LessonDoc} from '../data/lessons';

/** Página da música: abas Jogar (#/musicas/<id>) e Estudar (#/musicas/<id>/estudar). */
export function MusicPage({text, tab, highlights, providers, lessons}: {text: TextDoc; tab: 'play' | 'study'; highlights: Highlight[]; providers: ProvidersDoc; lessons: LessonDoc[]}) {
  const base = `#/musicas/${text.id}`;
  return (
    <>
      <nav className="music-tabs" aria-label="Modo">
        <a className={'btn' + (tab === 'play' ? ' primary' : '')} aria-current={tab === 'play' ? 'page' : undefined} href={base}>Jogar</a>
        <a className={'btn' + (tab === 'study' ? ' primary' : '')} aria-current={tab === 'study' ? 'page' : undefined} href={`${base}/estudar`}>Estudar</a>
      </nav>
      {tab === 'play'
        ? <section className="card page-card"><p className="muted"><a className="quiet-link" href="#/musicas">← Music</a> · {text.title}</p><MusicGame text={text} highlights={highlights} providers={providers} /></section>
        : <Reader text={text} highlights={highlights} providers={providers} lessons={lessons} />}
    </>
  );
}
