import {useEffect, useRef, useState} from 'react';
import {ExternalLink, Plus, RefreshCw, Sparkles, Trash2, X} from 'lucide-react';
import type {Example, Highlight, TextDoc} from '../data/texts';
import {retranslate} from '../data/texts';
import {createCards, dismissHighlight, videoMomentOf} from '../data/prepare';
import {generateWithLlm} from '../data/llm';
import {addBookSentence, clueOf, ensureReadestDeck, prepareReadest} from '../data/readest';
import {isReadestTextId, readestGroups} from '../domain/readest.mjs';
import {ImportReadest} from './ImportReadest';
import {Marked} from './Review';
import type {ProvidersDoc} from '../data/providers';
import {ensureLessonsDeck, type Deck} from '../data/decks';
import {lessonGroups} from '../domain/lesson-highlights.mjs';
import {isPending, markExpression, sentenceOf} from '../domain/prepare.mjs';

interface Row { en: string; pt: string; pron: string; ipa: string; notes: string; on: boolean; auto: boolean; from?: 'book' | 'ai' }

const reversoUrl = (t: string) => `https://context.reverso.net/translation/english-portuguese/${encodeURIComponent(t)}`;

const exampleRow = (e: Example, on: boolean): Row =>
  ({en: e.en, pt: e.pt, pron: e.pron ?? '', ipa: e.ipa ?? '', notes: e.notes ?? '', on, auto: true, from: e.book ? 'book' : 'ai'});

/** Destaque do Readest: as frases já vêm completas; se a IA falhou, sobra o que veio do livro para preencher à mão. */
const readestRows = (h: Highlight): Row[] => {
  if (h.examples.length) return h.examples.map((e, i) => exampleRow(e, i === 0));
  const en = h.passage ? h.text : h.context;
  return [{en, pt: h.quick ?? '', pron: '', ipa: '', notes: '', on: true, auto: true, from: en ? 'book' : undefined}];
};

/** Destaque do Readest: recolhido até a pessoa abrir, e só então a IA é chamada. */
function ReadestItem(props: {h: Highlight; text: TextDoc; providers: ProvidersDoc; decks: Deck[]}) {
  const {h, providers} = props;
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');
  const waiting = h.status === 'new' || h.status === 'pending';
  const show = () => {
    setOpen(true);
    // "pending" sem pedido em andamento: a página foi fechada no meio.
    if (waiting) void prepareReadest(h, providers).catch(e => { setOpen(false); setError((e as Error).message); });
  };
  if (open && !waiting) return <Item {...props} />;
  return (
    <article className="prep-item prep-closed">
      <button className="prep-open" onClick={show} disabled={open}>
        <span>{h.text}</span>
        {h.quick && <small className="muted">{h.quick}</small>}
      </button>
      {open ? <span className="muted" role="status">Preparando…</span> : <button className="btn quiet" onClick={show}>Preparar</button>}
      <button className="icon" title="Descartar" aria-label={`Descartar ${h.text}`} onClick={() => void dismissHighlight(h.id).catch(e => setError((e as Error).message))}><X size={16} /></button>
      {error && <p className="error" role="alert">{error}</p>}
    </article>
  );
}

function Item({h, text, providers, decks}: {h: Highlight; text: TextDoc; providers: ProvidersDoc; decks: Deck[]}) {
  const readest = isReadestTextId(h.textId);
  const [own, setOwn] = useState('');
  const [rows, setRows] = useState<Row[]>(() => readest ? readestRows(h) : [
    {en: sentenceOf(h.context, h.text), pt: h.translation || h.quick || '', pron: '', ipa: '', notes: '', on: true, auto: true},
    ...h.examples.map(e => ({en: e.en, pt: e.pt, pron: e.pron ?? '', ipa: e.ipa ?? '', notes: '', on: false, auto: true}))
  ]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const tried = useRef(false);
  const patch = (i: number, p: Partial<Row>) => setRows(rows.map((r, k) => k === i ? {...r, ...p} : r));
  const chosen = rows.filter(r => r.on);

  const incomplete = (r: Row) => !!r.en.trim() && (!r.pron.trim() || !r.ipa.trim() || !r.notes.trim() || (r.auto && !r.pt.includes('**')));

  /** Gerar frases: completa as frases incompletas e, com `newCount`, cria frases novas, tudo num pedido só. */
  async function generate(newCount: number) {
    const idx = rows.map((_, i) => i).filter(i => incomplete(rows[i]));
    if (!idx.length && !newCount) return;
    setAiBusy(true); setError('');
    try {
      const sent = idx.map(i => rows[i].en);
      const out = await generateWithLlm(h.text, h.context, sent, newCount, providers, readest ? clueOf(h) : null);
      setRows(cur => [
        ...cur.map((r, i) => {
          const k = idx.indexOf(i);
          if (k < 0 || r.en !== sent[k]) return r;
          const a = out.items[k];
          return {...r, pron: a.pron || r.pron, ipa: a.ipa || r.ipa, notes: a.notes || r.notes, pt: r.auto && a.pt ? a.pt : r.pt};
        }),
        ...out.examples.map(f => ({en: f.en, pt: f.pt, pron: f.pron, ipa: f.ipa, notes: f.notes, on: true, auto: false, from: 'ai' as const}))
      ]);
    } catch (e) { setError((e as Error).message); }
    finally { setAiBusy(false); }
  }

  // Abriu um grifo com frases incompletas: completa sozinho, uma vez, sem frases novas.
  useEffect(() => {
    if (readest || h.status !== 'done' || tried.current) return;
    tried.current = true;
    void generate(0);
  }, [h.status]); // eslint-disable-line

  /** Frase colada do livro: a IA traduz e ela vira a primeira. */
  async function useOwn() {
    setAiBusy(true); setError('');
    try {
      const e = await addBookSentence(h, own, providers);
      setRows(cur => [exampleRow(e, true), ...cur.filter(r => r.en.trim())]);
      setOwn('');
    } catch (e) { setError((e as Error).message); }
    finally { setAiBusy(false); }
  }

  async function create() {
    setBusy(true); setError('');
    try {
      // Grifo de lição: o baralho Lessons só nasce quando o primeiro card é criado.
      const deckId = text.deckId || await (readest ? ensureReadestDeck(h, decks) : ensureLessonsDeck(decks));
      await createCards(h, chosen, deckId, text.title, await videoMomentOf(h, text).catch(() => null), readest ? '' : text.book && (text.book.chapters[h.part] ?? ''));
    }
    catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }

  return (
    <article className="prep-item">
      <header className="row prep-head">
        <h3>{h.text}</h3>
        {!h.passage && <a className="btn quiet" href={reversoUrl(h.text)} target="_blank" rel="noreferrer"><ExternalLink size={14} aria-hidden="true" />Context Reverso</a>}
        <button className="icon" title="Descartar" aria-label={`Descartar ${h.text}`} onClick={() => void dismissHighlight(h.id).catch(e => setError((e as Error).message))}><X size={16} /></button>
      </header>

      {h.status === 'pending' && <p className="muted">Buscando o sentido e os exemplos…</p>}
      {h.status === 'error' && <p className="error" role="alert">{h.error || 'Não consegui traduzir.'} Você pode preencher à mão.</p>}
      {h.status === 'error' && (
        <button className="btn quiet" onClick={() => void (readest ? prepareReadest(h, providers) : retranslate(h, providers)).catch(e => setError((e as Error).message))}><RefreshCw size={14} aria-hidden="true" />Buscar de novo</button>
      )}

      {readest && h.quick && <p className="muted">Sua nota: {h.quick}</p>}
      {readest && !h.passage && !rows.some(r => r.from === 'book') && (
        <form className="prep-own" onSubmit={e => { e.preventDefault(); void useOwn(); }}>
          <label className="prep-lab"><span>Frase do livro</span><input value={own} onChange={e => setOwn(e.target.value)} placeholder="Opcional: cole a frase onde você grifou" /></label>
          <button className="btn quiet" type="submit" disabled={aiBusy || !own.trim()}>Usar esta frase</button>
        </form>
      )}

      <ul className="prep-rows">
        {rows.map((r, i) => (
          <li key={i} className={r.on ? 'on' : ''}>
            <label className="prep-check"><input type="checkbox" checked={r.on} onChange={e => patch(i, {on: e.target.checked})} aria-label="Criar card com esta frase" /></label>
            <div className="prep-fields">
              {r.from && readest && <span className={r.from === 'book' ? 'tag tag-ok' : 'tag'}>{r.from === 'book' ? 'Frase do livro' : 'Frase criada pela IA'}</span>}
              {!h.passage && <p className="prep-preview"><Marked text={markExpression(r.en, h.text)} /></p>}
              <label className="prep-lab"><span>Inglês</span>{h.passage
                ? <textarea rows={4} value={r.en} onChange={e => patch(i, {en: e.target.value})} placeholder="Trecho em inglês" />
                : <input value={r.en} onChange={e => patch(i, {en: e.target.value})} placeholder="Frase em inglês" />}</label>
              <label className="prep-lab"><span>IPA</span><input value={r.ipa} onChange={e => patch(i, {ipa: e.target.value})} placeholder="IPA da frase inteira" /></label>
              <label className="prep-lab"><span>Pronúncia</span><input value={r.pron} onChange={e => patch(i, {pron: e.target.value})} placeholder="Como se lê, em letras do português" /></label>
              <label className="prep-lab"><span>Dicas</span><textarea rows={2} value={r.notes} onChange={e => patch(i, {notes: e.target.value})} placeholder='Sons difíceis, ex.: "dessert" soa como _dizârt_' /></label>
              <label className="prep-lab"><span>Português</span><textarea rows={h.passage ? 4 : 2} value={r.pt} onChange={e => patch(i, {pt: e.target.value, auto: false})} placeholder="Frase em português (expressão entre ** **)" /></label>
              {r.pt.includes('**') && <p className="prep-preview pt"><Marked text={r.pt} /></p>}
            </div>
            {(readest ? i > 0 : i >= 1 + h.examples.length) && <button className="icon" aria-label="Remover frase" onClick={() => setRows(rows.filter((_, k) => k !== i))}><Trash2 size={16} /></button>}
          </li>
        ))}
      </ul>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="row">
        <button className="btn quiet" onClick={() => setRows([...rows, {en: '', pt: '', pron: '', ipa: '', notes: '', on: true, auto: false}])}><Plus size={14} aria-hidden="true" />Adicionar frase</button>
        {!h.passage && <button className="btn quiet" disabled={aiBusy} onClick={() => void generate(5)}>
          <Sparkles size={14} aria-hidden="true" />{aiBusy ? 'Gerando…' : 'Gerar frases'}</button>}
        <button className="btn primary" disabled={busy || chosen.length === 0} onClick={() => void create()}>
          {chosen.length === 1 ? 'Criar 1 card' : `Criar ${chosen.length} cards`}</button>
      </div>
    </article>
  );
}

/** Grifos que ainda não viraram cards, por texto, Readest e lições. */
export const prepareGroups = (texts: TextDoc[], highlights: Highlight[], lessonsDeck = '') => [
  ...texts
    .map(t => ({text: t, items: highlights.filter(h => h.textId === t.id && isPending(h)).sort((a, b) => a.createdAt - b.createdAt)}))
    .filter(g => g.items.length),
  ...(readestGroups(highlights) as {text: TextDoc; items: Highlight[]}[]),
  ...(lessonGroups(highlights, lessonsDeck) as {text: TextDoc; items: Highlight[]}[])
];

export function Prepare({texts, highlights, providers, decks}: {texts: TextDoc[]; highlights: Highlight[]; providers: ProvidersDoc; decks: Deck[]}) {
  const lessonsDeck = decks.find(d => d.kind === 'lessons' && !d.deleted)?.id ?? '';
  const groups = prepareGroups(texts, highlights, lessonsDeck);
  const total = groups.reduce((n, g) => n + g.items.length, 0);

  return (
    <section className="card page-card">
      <div className="row deck-head">
        <span className="home-card-label"><span>{total} {total === 1 ? 'grifo para preparar' : 'grifos para preparar'}</span></span>
        <ImportReadest />
      </div>
      {total === 0 && <p className="muted">Nada para preparar. Grife expressões em <a href="#/estudar">Estudar</a> ou importe seus destaques do Readest, e eles aparecem aqui.</p>}
      {groups.map(g => (
        <div key={g.text.id} className="prep-group">
          <h2>{g.text.title}</h2>
          {g.items.map(h => {
            const Row = isReadestTextId(h.textId) ? ReadestItem : Item;
            return <Row key={h.id} h={h} text={g.text} providers={providers} decks={decks} />;
          })}
        </div>
      ))}
    </section>
  );
}
