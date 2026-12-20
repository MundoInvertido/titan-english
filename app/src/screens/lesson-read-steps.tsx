import {useMemo} from 'react';
import {Volume2} from 'lucide-react';
import type {Example, PhrasalItem, Point, VerbItem} from '../data/lessons';
import {browserSay} from '../data/browser-voice';
import {parseMarkdown} from '../domain/markdown.mjs';
import {MarkdownView} from './MarkdownView';

const Listen = ({text, label = 'Ouvir a frase'}: {text: string; label?: string}) => (
  <button className="icon" aria-label={label} title={label} onClick={() => browserSay(text)}><Volume2 size={16} /></button>
);

/** Um pedaço da explicação. `extra`: a explicação em português, recolhida. */
export function ReadSection({title, md, extra}: {title: string; md: string; extra?: React.ReactNode}) {
  const blocks = useMemo(() => parseMarkdown(md), [md]);
  return (
    <div className="lesson-read">
      <h3>{title}</h3>
      <MarkdownView blocks={blocks} />
      {extra}
    </div>
  );
}

/** Um pedaço da tabela de verbos ou de phrasal verbs. */
export function ReadItems({items, phrasal}: {items: (PhrasalItem | VerbItem)[]; phrasal: boolean}) {
  return (
    <div className="lesson-read">
      <h3>{phrasal ? 'Phrasal verbs' : 'Verbos'}</h3>
      <div className="md-table">
        <table className="lesson-items">
          <thead>{phrasal
            ? <tr><th>Phrasal verb</th><th>Significado</th><th><span className="sr-only">Ouvir</span></th></tr>
            : <tr><th>Verbo</th><th>Passado</th><th>Particípio</th><th>Significado</th><th><span className="sr-only">Ouvir</span></th></tr>}</thead>
          <tbody>
            {items.map((raw, k) => {
              if (phrasal) {
                const it = raw as PhrasalItem;
                return <tr key={k}><td><strong>{it.phrase}</strong></td><td>{it.meaning}</td><td className="lesson-item-actions"><Listen text={it.phrase} label={`Ouvir ${it.phrase}`} /></td></tr>;
              }
              const v = raw as VerbItem;
              return <tr key={k}><td><strong>{v.verb}</strong></td><td>{v.past}</td><td>{v.pp}</td><td>{v.meaning}</td><td className="lesson-item-actions"><Listen text={`${v.verb}, ${v.past}, ${v.pp}`} label={`Ouvir ${v.verb}`} /></td></tr>;
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** Frases de exemplo para ler e ouvir antes de praticar com elas. */
export function ReadExamples({examples}: {examples: Pick<Example, 'en' | 'pt'>[]}) {
  return (
    <div className="lesson-read">
      <h3>Exemplos</h3>
      <p className="muted">Leia e ouça. Em seguida você pratica com estas frases.</p>
      <ul className="lesson-examples">
        {examples.map((ex, k) => (
          <li key={k}>
            <p className="en">{ex.en} <Listen text={ex.en} /></p>
            {ex.pt && <p className="muted">{ex.pt}</p>}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Um ponto de uma lição gerada do meu conteúdo. */
export function ReadPoint({point: p}: {point: Point}) {
  const at = p.sentence.toLowerCase().indexOf(p.target.toLowerCase());
  return (
    <div className="lesson-read">
      <h3>{p.title}</h3>
      <p className="en">
        {at < 0 ? p.sentence : <>{p.sentence.slice(0, at)}<strong className="lesson-target">{p.sentence.slice(at, at + p.target.length)}</strong>{p.sentence.slice(at + p.target.length)}</>}
        {' '}<Listen text={p.sentence} />
      </p>
      <p>{p.explanation}</p>
      {p.pattern && <p className="muted">{p.pattern}</p>}
    </div>
  );
}
