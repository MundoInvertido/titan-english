import {useEffect, useRef, useState, type PointerEvent} from 'react';
import {Plus, Turtle, Volume2} from 'lucide-react';
import {browserSay} from '../data/browser-voice';
import {phraseAt} from '../domain/speech.mjs';

export interface HearWord {word: string; className?: string; title?: string}

/** Frase da prática em que cada palavra fala ao toque; deslizar por várias fala a expressão inteira. */
export function HearWords({words, className = '', hint = false, disabled = false, onQuiet}: {
  words: string | HearWord[]; className?: string;
  /** Mostra a instrução enquanto nada foi escolhido. */
  hint?: boolean;
  /** Microfone aberto: a voz sairia na gravação. */
  disabled?: boolean;
  /** Cala a voz do leitor ou pausa o vídeo antes de falar. */
  onQuiet?: () => void;
}) {
  const list: HearWord[] = typeof words === 'string' ? words.split(/\s+/).filter(Boolean).map(word => ({word})) : words;
  const plain = list.map(w => w.word);
  const [sel, setSel] = useState<{from: number; to: number} | null>(null);
  const drag = useRef<{from: number; to: number} | null>(null);
  const whole = plain.join(' ');
  useEffect(() => { setSel(null); drag.current = null; }, [whole]);

  const first = sel ? Math.min(sel.from, sel.to) : -1;
  const last = sel ? Math.max(sel.from, sel.to) : -1;
  const phrase = sel ? phraseAt(plain, sel.from, sel.to) : '';

  function say(from: number, to: number, rate = 0.9) {
    const text = phraseAt(plain, from, to);
    if (disabled || !text) return;
    setSel({from, to});
    onQuiet?.();
    browserSay(text, {rate});
  }

  const indexAt = (el: Element | null, box: Element) => {
    const hit = el?.closest<HTMLElement>('[data-word]');
    return hit && box.contains(hit) ? Number(hit.dataset.word) : -1;
  };
  function down(e: PointerEvent<HTMLParagraphElement>) {
    if (disabled || e.button !== 0) return;
    const i = indexAt(e.target as Element, e.currentTarget);
    if (i < 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = {from: i, to: i};
    setSel(drag.current);
  }
  function move(e: PointerEvent<HTMLParagraphElement>) {
    if (!drag.current) return;
    const i = indexAt(document.elementFromPoint(e.clientX, e.clientY), e.currentTarget);
    if (i < 0 || i === drag.current.to) return;
    drag.current = {...drag.current, to: i};
    setSel(drag.current);
  }
  function up() {
    const d = drag.current;
    drag.current = null;
    if (d) say(d.from, d.to);
  }

  return (
    <div className="hear-words">
      <p className={`en ${className}`} onPointerDown={down} onPointerMove={move} onPointerUp={up}
        onPointerCancel={() => { drag.current = null; setSel(null); }}>
        {list.map((w, i) => (
          <span key={i}>
            {/* O toque é tratado no parágrafo; o clique aqui é só o do teclado (detail 0). */}
            <button type="button" data-word={i} disabled={disabled} title={w.title} aria-pressed={i >= first && i <= last}
              className={`speech-word hear-word ${w.className ?? ''}${i >= first && i <= last ? ' is-open' : ''}`}
              onClick={e => { if (e.detail === 0) say(i, i); }}>{w.word}</button>{' '}
          </span>
        ))}
      </p>
      {sel && phrase ? (
        <div className="hear-bar">
          <strong lang="en">{phrase}</strong>
          <button type="button" className="icon" aria-label="Ouvir o trecho" title="Ouvir" disabled={disabled} onClick={() => say(sel.from, sel.to)}><Volume2 size={18} /></button>
          <button type="button" className="icon" aria-label="Ouvir o trecho devagar" title="Devagar" disabled={disabled} onClick={() => say(sel.from, sel.to, 0.5)}><Turtle size={18} /></button>
          <button type="button" className="icon" aria-label="Incluir a próxima palavra" title="Incluir a próxima palavra" disabled={disabled || last >= list.length - 1} onClick={() => say(first, last + 1)}><Plus size={18} /></button>
        </div>
      ) : hint && <p className="muted hear-hint">Toque numa palavra para ouvir. Deslize por várias para ouvir a expressão.</p>}
    </div>
  );
}
