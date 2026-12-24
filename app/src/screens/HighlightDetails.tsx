import {ExternalLink, RefreshCw, Trash2, Video} from 'lucide-react';
import {retranslate, type Highlight} from '../data/texts';
import type {ProvidersDoc} from '../data/providers';

const googleUrl = (t: string) => `https://translate.google.com/?sl=en&tl=pt&op=translate&text=${encodeURIComponent(t)}`;
const reversoUrl = (t: string) => `https://context.reverso.net/translation/english-portuguese/${encodeURIComponent(t)}`;

/** Significado do grifo: tradução, exemplos e atalhos. */
export function HighlightDetails({open, providers, onHear, onRemove}: {open: Highlight; providers: ProvidersDoc; onHear: (text: string) => void; onRemove: () => void}) {
  return (
    <>
      <h2>{open.text}</h2>
      {open.status !== 'done' && open.quick && <p className="hl-translation">{open.quick}</p>}
      {open.status === 'pending' && <p className="muted">Buscando o sentido e os exemplos…</p>}
      {open.status === 'error' && (
        <>
          <p className="error" role="alert">{open.error || 'Não consegui traduzir.'}</p>
          <button className="btn" onClick={() => void retranslate(open, providers)}><RefreshCw size={14} aria-hidden="true" />Traduzir de novo</button>
        </>
      )}
      {open.status === 'done' && (
        <>
          <p className="hl-translation">{open.translation}</p>
          <ul className="hl-examples">{open.examples.map((e, i) => <li key={i}><span>{e.en}</span><span className="muted">{e.pt}</span></li>)}</ul>
        </>
      )}
      <div className="row hl-links">
        <a className="btn quiet" href={googleUrl(open.text)} target="_blank" rel="noreferrer"><ExternalLink size={14} aria-hidden="true" />Google Tradutor</a>
        <a className="btn quiet" href={reversoUrl(open.text)} target="_blank" rel="noreferrer"><ExternalLink size={14} aria-hidden="true" />Context Reverso</a>
        <button className="btn quiet" onClick={() => onHear(open.text)}><Video size={14} aria-hidden="true" />Ouvir em vídeos</button>
        <button className="btn quiet" onClick={onRemove}><Trash2 size={14} aria-hidden="true" />Remover grifo</button>
      </div>
    </>
  );
}
