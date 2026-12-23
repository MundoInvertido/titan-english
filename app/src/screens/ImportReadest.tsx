import {useRef, useState, type ChangeEvent} from 'react';
import {FileUp} from 'lucide-react';
import {importReadest, knownReadestIds, type ReadestBook, type ReadestItem} from '../data/readest';
import {parseReadest, planImport} from '../domain/readest.mjs';

const COLORS: Record<string, string> = {violet: 'Violeta', yellow: 'Amarelo', red: 'Vermelho', green: 'Verde', blue: 'Azul'};

/** Importar do Readest: lê o arquivo, mostra o que é novo e grava só o que a pessoa marcar. */
export function ImportReadest() {
  const input = useRef<HTMLInputElement>(null);
  const [found, setFound] = useState<{book: ReadestBook; fresh: ReadestItem[]; known: number} | null>(null);
  const [chosen, setChosen] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');

  async function open(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ''; // permite escolher o mesmo arquivo de novo
    if (!file) return;
    setBusy(true); setError(''); setDone(''); setFound(null);
    try {
      const {book, items} = parseReadest(await file.text()) as {book: ReadestBook; items: ReadestItem[]};
      const plan = planImport(items, book.hash, await knownReadestIds(book.hash)) as {fresh: ReadestItem[]; known: number};
      if (!plan.fresh.length) { setDone(`Nenhum destaque novo em “${book.title}”: ${plan.known === 1 ? 'o único do arquivo já entrou' : `os ${plan.known} do arquivo já entraram`}.`); return; }
      setFound({book, ...plan});
      setChosen(new Set(plan.fresh.filter(i => i.on).map(i => i.id)));
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }

  async function save() {
    if (!found) return;
    setBusy(true); setError('');
    try {
      const n = await importReadest(found.book, found.fresh.filter(i => chosen.has(i.id)));
      setDone(n === 1 ? '1 destaque importado.' : `${n} destaques importados.`);
      setFound(null);
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }

  const toggle = (id: string) => setChosen(cur => {
    const next = new Set(cur);
    if (!next.delete(id)) next.add(id);
    return next;
  });
  const all = !!found && chosen.size === found.fresh.length;

  return (
    <>
      <button className="btn" disabled={busy} onClick={() => input.current?.click()}><FileUp size={16} aria-hidden="true" />{busy && !found ? 'Lendo…' : 'Importar do Readest'}</button>
      <input ref={input} type="file" accept=".json,.md" hidden onChange={e => void open(e)} aria-label="Arquivo de destaques do Readest (.json ou .md)" />
      {(found || error || done) && (
        <div className="readest-panel">
          {found && (
            <>
              <h2>{found.book.title}</h2>
              <p className="muted">{found.fresh.length} {found.fresh.length === 1 ? 'novo' : 'novos'}, {found.known} já {found.known === 1 ? 'importado' : 'importados'}. O que ficar desmarcado aparece de novo na próxima importação.</p>
              {found.fresh.every(i => !i.color) && <p className="muted">Este arquivo não traz as cores dos destaques. Com o .json, os de cor violeta já vêm marcados.</p>}
              <button className="link" onClick={() => setChosen(new Set(all ? [] : found.fresh.map(i => i.id)))}>{all ? 'Desmarcar todos' : 'Marcar todos'}</button>
              <ul className="readest-list">
                {found.fresh.map(i => (
                  <li key={i.id}>
                    <label>
                      <input type="checkbox" checked={chosen.has(i.id)} onChange={() => toggle(i.id)} />
                      <span>{i.text}{i.note && <small className="muted">{i.note}</small>}</span>
                      {i.color && <span className="tag">{COLORS[i.color] ?? 'Outra cor'}</span>}
                    </label>
                  </li>
                ))}
              </ul>
              <div className="row">
                <button className="btn primary" disabled={busy || !chosen.size} onClick={() => void save()}>{busy ? 'Importando…' : `Importar ${chosen.size} ${chosen.size === 1 ? 'destaque' : 'destaques'}`}</button>
                <button className="btn quiet" disabled={busy} onClick={() => { setFound(null); setError(''); }}>Cancelar</button>
              </div>
            </>
          )}
          {error && <p className="error" role="alert">{error}</p>}
          {done && <p role="status">{done}</p>}
        </div>
      )}
    </>
  );
}
