import {useRef, useState} from 'react';
import {BookMarked, Plus, Trash2} from 'lucide-react';
import {deleteText, type Highlight, type TextDoc} from '../data/texts';
import {readBook, saveBook} from '../data/books';
import {bookProgress} from '../domain/book.mjs';

/** Estante: os livros em EPUB. `read` e `save` são trocáveis na prévia sem login. */
export function Books({texts, highlights, read = readBook, save = saveBook}: {
  texts: TextDoc[]; highlights: Highlight[]; read?: typeof readBook; save?: typeof saveBook;
}) {
  const books = texts.filter(t => t.book);
  const file = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  async function add(chosen: File | undefined) {
    if (!chosen) return;
    setError(''); setBusy('Abrindo o livro…');
    try {
      const book = await read(chosen);
      const same = books.some(t => t.title === book.title.replace(/\s+/g, ' ').trim() && t.book!.author === book.author);
      if (same && !confirm('Este livro já está na estante. Adicionar de novo?')) return;
      setBusy('Salvando…');
      location.hash = `#/livros/${await save(book)}`;
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(''); }
  }

  async function remove(t: TextDoc) {
    if (!confirm(`Apagar o livro "${t.title}"? Os grifos somem, mas os cards já criados e o baralho continuam.`)) return;
    try { await deleteText(t.id); } catch (e) { setError((e as Error).message); }
  }

  return (
    <section className="card">
      <div className="row deck-head">
        <span className="home-card-label"><BookMarked size={16} aria-hidden="true" /><span>{books.length} {books.length === 1 ? 'livro' : 'livros'}</span></span>
        <button className="btn primary" disabled={Boolean(busy)} onClick={() => file.current?.click()}><Plus size={16} aria-hidden="true" />{busy || 'Adicionar livro'}</button>
        <input ref={file} type="file" hidden accept=".epub,application/epub+zip" aria-label="Arquivo EPUB"
          onChange={e => { const chosen = e.target.files?.[0]; e.target.value = ''; void add(chosen); }} />
      </div>
      {busy && <p className="sr-only" role="status">{busy}</p>}
      {error && <p className="error" role="alert">{error}</p>}
      {!books.length && <p className="muted">Adicione um arquivo EPUB para começar. Livros com proteção (DRM), como muitos da Kindle, não abrem.</p>}
      <ul className="book-shelf">
        {books.map(t => {
          const count = highlights.filter(h => h.textId === t.id).length;
          return (
            <li key={t.id}>
              <a className="book-link" href={`#/livros/${t.id}`}>
                {t.book!.cover
                  ? <img className="book-cover" src={t.book!.cover} alt="" loading="lazy" />
                  : <span className="book-cover book-cover-text" aria-hidden="true">{t.title}</span>}
                <strong>{t.title}</strong>
                {t.book!.author && <span className="muted">{t.book!.author}</span>}
              </a>
              <div className="book-foot">
                <span className="muted">{bookProgress(t.book!.sizes, t.readPos)}% lido · {count} {count === 1 ? 'grifo' : 'grifos'}</span>
                <button className="icon" aria-label={`Apagar ${t.title}`} title="Apagar livro" onClick={() => void remove(t)}><Trash2 size={16} /></button>
              </div>
            </li>
          );
        })}
      </ul>
      <p className="muted hint">O arquivo fica no seu aparelho; só o texto e a capa vão para a sua conta. O que você selecionar vai para o Google Tradutor (ou MyMemory), e o que grifar vai para o provedor de IA escolhido em Ajustes.</p>
    </section>
  );
}
