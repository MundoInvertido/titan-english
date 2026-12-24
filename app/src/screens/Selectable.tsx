import {useEffect, useRef, useState} from 'react';
import {Highlighter} from 'lucide-react';
import {spotIn} from '../domain/quick-translate.mjs';
import {normalizeSelection} from '../domain/texts.mjs';
import {QuickSense, useSense} from './QuickSense';

/** Frase em que se pode selecionar um trecho, ver o sentido dele e grifar. `mark` destaca o alvo (lições geradas). */
export function Selectable({text, mark, onPick}: {text: string; mark?: string; onPick: (start: number, end: number) => Promise<void>}) {
  const box = useRef<HTMLSpanElement>(null);
  const [sel, setSel] = useState<{start: number; end: number} | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    function on() {
      const s = getSelection();
      const el = box.current;
      if (!s || s.isCollapsed || !el || !s.rangeCount) { setSel(null); return; }
      const r = s.getRangeAt(0);
      if (!el.contains(r.startContainer) || !el.contains(r.endContainer)) { setSel(null); return; }
      const pre = document.createRange();
      pre.selectNodeContents(el);
      pre.setEnd(r.startContainer, r.startOffset);
      const start = pre.toString().length;
      setSel({start, end: start + r.toString().length});
      setMsg('');
    }
    document.addEventListener('selectionchange', on);
    return () => document.removeEventListener('selectionchange', on);
  }, []);

  const norm = sel && normalizeSelection(text, sel.start, sel.end);
  const quick = useSense(norm ? spotIn(text, norm.start, norm.end) : null);

  const at = mark ? text.toLowerCase().indexOf(mark.toLowerCase()) : -1;
  return (
    <>
      <span ref={box} className="lesson-sentence">
        {at < 0 ? text : <>{text.slice(0, at)}<strong className="lesson-target">{text.slice(at, at + mark!.length)}</strong>{text.slice(at + mark!.length)}</>}
      </span>
      {sel && (
        <button className="btn quiet lesson-mark" disabled={busy} onMouseDown={e => e.preventDefault()} onClick={async () => {
          setBusy(true);
          try { await onPick(sel.start, sel.end); setMsg('Grifado. Está no Preparar.'); getSelection()?.removeAllRanges(); setSel(null); }
          catch (e) { setMsg((e as Error).message); }
          finally { setBusy(false); }
        }}><Highlighter size={16} aria-hidden="true" />Grifar</button>
      )}
      {sel && quick && <span className="lesson-quick"><QuickSense quick={quick} /></span>}
      {msg && <span className="muted lesson-msg" role="status">{msg}</span>}
    </>
  );
}
