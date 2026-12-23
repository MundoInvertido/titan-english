import {useRef} from 'react';
import {List} from 'lucide-react';
import type {BookInfo} from '../data/texts';

/** Sumário do livro: escolher um item fecha a lista e leva ao parágrafo. */
export function BookToc({toc, part, onPick}: {toc: BookInfo['toc']; part: number; onPick: (part: number, para: number) => void}) {
  const box = useRef<HTMLDetailsElement>(null);
  if (!toc.length) return null;
  // O capítulo aberto: o último item que começa nesta parte ou antes dela, sem contar os subitens do meio.
  let here = -1;
  toc.forEach((it, i) => { if (it.part < part || (it.part === part && it.para === 0)) here = i; });
  return (
    <details className="book-toc" ref={box} onClick={e => e.stopPropagation()}>
      <summary><List size={16} aria-hidden="true" />Sumário</summary>
      <ol>
        {toc.map((it, i) => (
          <li key={i}>
            <button aria-current={i === here ? 'true' : undefined} style={{paddingLeft: 12 + Math.min(it.depth, 4) * 16}}
              onClick={() => { if (box.current) box.current.open = false; onPick(it.part, it.para); }}>{it.title}</button>
          </li>
        ))}
      </ol>
    </details>
  );
}
