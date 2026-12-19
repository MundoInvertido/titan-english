import type {ProvidersDoc} from '../data/providers';
import type {Highlight, TextDoc} from '../data/texts';

/** Página da música (Task 5 completa): abas Jogar e Estudar. */
export function MusicPage({text}: {text: TextDoc; tab: 'play' | 'study'; highlights: Highlight[]; providers: ProvidersDoc}) {
  return <section className="card page-card"><p className="muted">{text.title}: em construção.</p></section>;
}
