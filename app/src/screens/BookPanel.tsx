import {useDeferredValue, useEffect, useMemo, useRef, useState} from 'react';
import {X} from 'lucide-react';
import type {BookInfo, Highlight} from '../data/texts';
import {foldText, searchBook, tocAt} from '../domain/reader.mjs';

export type Tab = 'toc' | 'marks' | 'search';
type Hit = ReturnType<typeof searchBook>[number];
const TABS = [['toc', 'Sumário'], ['marks', 'Grifos'], ['search', 'Buscar']] as const;
const LIMIT = 200;

/** Painel lateral do livro: sumário, grifos e busca. Escolher um item fecha o painel e leva ao trecho. */
export function BookPanel({tab, onTab, onClose, book, parts, at, marks, query, onQuery, onPlace, onMark, onHit}: {
  tab: Tab; onTab: (tab: Tab) => void; onClose: () => void; book: BookInfo; parts: string[][]; at: {part: number; para: number}; marks: Highlight[];
  query: string; onQuery: (q: string) => void;
  onPlace: (part: number, para: number) => void; onMark: (h: Highlight) => void; onHit: (hit: Hit) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const here = tocAt(book.toc, at.part, at.para);
  const sorted = useMemo(() => [...marks].sort((a, b) => a.part - b.part || a.para - b.para || a.start - b.start), [marks]);
  const later = useDeferredValue(query);
  const folded = useMemo(() => (tab === 'search' ? parts.map(p => p.map(foldText)) : null), [tab === 'search', parts]);
  const hits = useMemo(() => (folded ? searchBook(parts, folded, later, LIMIT) : []), [folded, later, parts]);
  const chapter = (n: number) => book.chapters[n] ?? '';
  const [returnTo] = useState(() => document.activeElement as HTMLElement | null);

  useEffect(() => () => returnTo?.focus?.({preventScroll: true}), [returnTo]);
  useEffect(() => {
    if (tab === 'search') box.current?.querySelector('input')?.focus();
    else {
      box.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.focus({preventScroll: true});
      box.current?.querySelector('[aria-current]')?.scrollIntoView({block: 'center'});
    }
  }, [tab]);

  return (
    <>
      <button className="bk-shade" aria-label="Fechar painel" tabIndex={-1} onClick={onClose} />
      <div className="bk-drawer" role="dialog" aria-label="Navegar no livro" ref={box}>
        <div className="bk-drawer-head">
          <div className="listen-rates" role="tablist" aria-label="Navegar no livro">
            {TABS.map(([id, name]) => <button key={id} role="tab" aria-selected={tab === id} className={tab === id ? 'on' : ''} onClick={() => onTab(id)}>{name}{id === 'marks' && marks.length ? ` (${marks.length})` : ''}</button>)}
          </div>
          <button className="icon" aria-label="Fechar" title="Fechar" onClick={onClose}><X size={18} /></button>
        </div>
        {tab === 'search' && <input className="bk-search" type="search" value={query} onChange={e => onQuery(e.target.value)} placeholder="Palavra ou expressão" aria-label="Buscar no livro" />}
        <div className="bk-drawer-body">
          {tab === 'toc' && (
            <ol className="bk-list">
              {book.toc.map((it, i) => (
                <li key={i}><button aria-current={i === here ? 'true' : undefined} style={{paddingLeft: 12 + Math.min(it.depth, 4) * 16}} onClick={() => onPlace(it.part, it.para)}>{it.title}</button></li>
              ))}
            </ol>
          )}
          {tab === 'toc' && !book.toc.length && <p className="muted">Este livro não tem sumário.</p>}
          {tab === 'marks' && !sorted.length && <p className="muted">Nada grifado ainda. Selecione uma palavra ou expressão e toque em Grifar.</p>}
          {tab === 'marks' && (
            <ul className="bk-list">
              {sorted.map(h => (
                <li key={h.id}><button onClick={() => onMark(h)}>
                  <strong>{h.text}</strong>
                  <span className="muted">{h.status === 'done' ? h.translation : h.quick || (h.status === 'pending' ? 'traduzindo' : 'sem tradução')}</span>
                  <small className="muted">{chapter(h.part)}</small>
                </button></li>
              ))}
            </ul>
          )}
          {tab === 'search' && (
            <>
              {later.trim().length >= 2 && <p className="muted" role="status">{!hits.length ? 'Nada encontrado neste livro.' : hits.length === LIMIT ? `Os primeiros ${LIMIT} resultados` : `${hits.length} ${hits.length === 1 ? 'resultado' : 'resultados'}`}</p>}
              <ul className="bk-list">
                {hits.map(h => (
                  <li key={`${h.part}:${h.para}:${h.start}`}><button onClick={() => onHit(h)}>
                    <span>{h.before}<strong>{h.hit}</strong>{h.after}</span>
                    <small className="muted">{chapter(h.part)}</small>
                  </button></li>
                ))}
              </ul>
            </>
          )}
        </div>
      </div>
    </>
  );
}
