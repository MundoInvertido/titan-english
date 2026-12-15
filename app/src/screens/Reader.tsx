import {useEffect, useMemo, useRef, useState} from 'react';
import {ExternalLink, Highlighter, RefreshCw, Trash2} from 'lucide-react';
import {addHighlightTo, loadParts, removeHighlight, retranslate, saveReadPos, type Highlight, type TextDoc} from '../data/texts';
import {segmentsOf, normalizeSelection} from '../domain/texts.mjs';

interface Pending {para: number; start: number; end: number; text: string}

const googleUrl = (t: string) => `https://translate.google.com/?sl=en&tl=pt&op=translate&text=${encodeURIComponent(t)}`;
const reversoUrl = (t: string) => `https://context.reverso.net/translation/english-portuguese/${encodeURIComponent(t)}`;

/** Lê a seleção atual; só vale se começa e termina no mesmo parágrafo do leitor. */
function readSelection(root: HTMLElement): {pending?: Pending; crossed?: boolean} {
  const sel = getSelection();
  if (!sel || sel.isCollapsed || !sel.rangeCount) return {};
  const range = sel.getRangeAt(0);
  const paraOf = (n: Node) => (n.nodeType === 1 ? (n as Element) : n.parentElement)?.closest<HTMLElement>('[data-para]') ?? null;
  const a = paraOf(range.startContainer), b = paraOf(range.endContainer);
  if (!a || !b || !root.contains(a) || !root.contains(b)) return {};
  if (a !== b) return {crossed: true};
  const before = document.createRange();
  before.selectNodeContents(a);
  before.setEnd(range.startContainer, range.startOffset);
  const start = before.toString().length;
  const end = start + range.toString().length;
  const paragraph = a.textContent ?? '';
  const norm = normalizeSelection(paragraph, start, end);
  return norm ? {pending: {para: Number(a.dataset.para), start: norm.start, end: norm.end, text: norm.text}} : {};
}

export function Reader({text, highlights, load = loadParts}: {text: TextDoc; highlights: Highlight[]; load?: (textId: string) => Promise<string[][]>}) {
  const [parts, setParts] = useState<string[][] | null>(null);
  const [part, setPart] = useState(text.readPos?.part ?? 0);
  const [pending, setPending] = useState<Pending | null>(null);
  const [crossed, setCrossed] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const root = useRef<HTMLDivElement>(null);
  const restored = useRef(false);
  const lastPos = useRef('');
  const mine = useMemo(() => highlights.filter(h => h.textId === text.id), [highlights, text.id]);

  useEffect(() => { let alive = true; load(text.id).then(p => alive && setParts(p)).catch(e => setMessage((e as Error).message)); return () => { alive = false; }; }, [text.id, load]);

  // Retoma de onde parou, uma vez, quando as partes chegam.
  useEffect(() => {
    if (!parts || restored.current) return;
    restored.current = true;
    const target = root.current?.querySelector(`[data-para="${text.readPos?.para ?? 0}"]`);
    if (target && (text.readPos?.para ?? 0) > 0) target.scrollIntoView({block: 'start'});
  }, [parts, text.readPos]);

  // Seleção do usuário → botão Grifar.
  useEffect(() => {
    const on = () => {
      if (!root.current) return;
      const r = readSelection(root.current);
      setPending(r.pending ?? null);
      setCrossed(!!r.crossed);
    };
    document.addEventListener('selectionchange', on);
    return () => document.removeEventListener('selectionchange', on);
  }, []);

  // Posição de leitura: o primeiro parágrafo visível, salvo a cada 1,5 s no máximo.
  useEffect(() => {
    let timer: number | undefined;
    const on = () => {
      if (timer) return;
      timer = window.setTimeout(() => {
        timer = undefined;
        const first = [...(root.current?.querySelectorAll<HTMLElement>('[data-para]') ?? [])].find(p => p.getBoundingClientRect().bottom > 80);
        if (!first) return;
        const key = `${part}:${first.dataset.para}`;
        if (key === lastPos.current) return;
        lastPos.current = key;
        void saveReadPos(text.id, {part, para: Number(first.dataset.para)}).catch(() => {});
      }, 1500);
    };
    addEventListener('scroll', on, {passive: true});
    return () => { removeEventListener('scroll', on); if (timer) clearTimeout(timer); };
  }, [text.id, part]);

  async function mark() {
    if (!pending || !parts) return;
    setMessage('');
    try {
      const id = await addHighlightTo(text.id, part, pending.para, pending.start, pending.end, parts[part][pending.para], highlights);
      getSelection()?.removeAllRanges();
      setPending(null); setOpenId(id);
    } catch (e) { setMessage((e as Error).message); }
  }

  const open = mine.find(h => h.id === openId);
  const paragraphs = parts?.[part] ?? [];

  return (
    <div className="reader">
      <div className="reader-text" ref={root}>
        <p className="muted"><a className="quiet-link" href="#/estudar">← Textos</a> · {text.title}{(parts?.length ?? 0) > 1 ? ` · parte ${part + 1} de ${parts!.length}` : ''}</p>
        {!parts && !message && <p className="muted">Carregando o texto…</p>}
        {paragraphs.map((p, i) => (
          <p key={i} data-para={i} className="para">
            {segmentsOf(p, mine.filter(h => h.part === part && h.para === i)).map((s, k) => s.highlightId
              ? <mark key={k} className={'hl ' + (s.highlightId === openId ? 'on' : '')} onClick={() => setOpenId(s.highlightId!)}>{s.text}</mark>
              : <span key={k}>{s.text}</span>)}
          </p>
        ))}
        {parts && parts.length > 1 && (
          <div className="row">
            <button className="btn quiet" disabled={part === 0} onClick={() => { setPart(part - 1); scrollTo(0, 0); }}>Parte anterior</button>
            <button className="btn quiet" disabled={part >= parts.length - 1} onClick={() => { setPart(part + 1); scrollTo(0, 0); }}>Próxima parte</button>
          </div>
        )}
      </div>

      <aside className="reader-side">
        {open ? (
          <div className="card hl-panel">
            <h2>{open.text}</h2>
            {open.status === 'pending' && <p className="muted">Traduzindo…</p>}
            {open.status === 'error' && (
              <>
                <p className="error" role="alert">{open.error || 'Não consegui traduzir.'}</p>
                <button className="btn" onClick={() => void retranslate(open)}><RefreshCw size={14} aria-hidden="true" />Traduzir de novo</button>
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
              <button className="btn quiet" onClick={() => { void removeHighlight(open.id); setOpenId(null); }}><Trash2 size={14} aria-hidden="true" />Remover grifo</button>
            </div>
          </div>
        ) : <p className="muted">Selecione uma palavra ou expressão no texto e toque em Grifar. A tradução e os exemplos aparecem aqui.</p>}

        <div className="card">
          <h3>Grifos deste texto ({mine.length})</h3>
          {!mine.length && <p className="muted">Nada grifado ainda.</p>}
          <ul className="hl-list">
            {mine.sort((a, b) => a.part - b.part || a.para - b.para || a.start - b.start).map(h => (
              <li key={h.id}><button className="link" onClick={() => { setPart(h.part); setOpenId(h.id); }}>{h.text}</button>{h.status !== 'done' && <span className="muted"> · {h.status === 'pending' ? 'traduzindo' : 'sem tradução'}</span>}</li>
            ))}
          </ul>
        </div>
      </aside>

      {(pending || crossed || message) && (
        <div className="grifar-bar" role="status">
          {pending && <><span className="grifar-text">“{pending.text}”</span><button className="btn primary" onMouseDown={e => e.preventDefault()} onClick={() => void mark()}><Highlighter size={16} aria-hidden="true" />Grifar</button></>}
          {!pending && crossed && <span>Selecione dentro de um único parágrafo.</span>}
          {message && <span className="error">{message}</span>}
        </div>
      )}
    </div>
  );
}
