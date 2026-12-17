import {useEffect, useRef, useState} from 'react';
import {ExternalLink, PenLine, Plus, RefreshCw, Sparkles, Trash2, X} from 'lucide-react';
import type {Highlight, TextDoc} from '../data/texts';
import {retranslate} from '../data/texts';
import {createCards, dismissHighlight} from '../data/prepare';
import {annotateWithLlm, moreExamplesWithLlm} from '../data/llm';
import {Marked} from './Review';
import type {ProvidersDoc} from '../data/providers';
import {isPending, markExpression, sentenceOf} from '../domain/prepare.mjs';

interface Row { en: string; pt: string; pron: string; ipa: string; on: boolean; auto: boolean }

const reversoUrl = (t: string) => `https://context.reverso.net/translation/english-portuguese/${encodeURIComponent(t)}`;

function Item({h, text, providers}: {h: Highlight; text: TextDoc; providers: ProvidersDoc}) {
  const [rows, setRows] = useState<Row[]>(() => [
    {en: sentenceOf(h.context, h.text), pt: h.translation || h.quick || '', pron: '', ipa: '', on: true, auto: true},
    ...h.examples.map(e => ({en: e.en, pt: e.pt, pron: e.pron ?? '', ipa: e.ipa ?? '', on: false, auto: true}))
  ]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [aiBusy, setAiBusy] = useState('');
  const tried = useRef(false);
  const patch = (i: number, p: Partial<Row>) => setRows(rows.map((r, k) => k === i ? {...r, ...p} : r));
  const chosen = rows.filter(r => r.on);

  /** Tradução e pronúncia da frase inteira. Sem `all`, só das frases que ainda não têm pronúncia. */
  async function annotate(all = false) {
    const idx = rows.map((r, i) => i).filter(i => rows[i].en.trim() && (all || !rows[i].pron.trim() || !rows[i].ipa.trim() || (rows[i].auto && !rows[i].pt.includes('**'))));
    if (!idx.length) return;
    setAiBusy('pron'); setError('');
    try {
      const sent = idx.map(i => rows[i].en);
      const out = await annotateWithLlm(h.text, sent, providers);
      setRows(cur => cur.map((r, i) => {
        const k = idx.indexOf(i);
        if (k < 0 || r.en !== sent[k]) return r;
        return {...r, pron: out[k].pron || r.pron, ipa: out[k].ipa || r.ipa, pt: r.auto && out[k].pt ? out[k].pt : r.pt};
      }));
    } catch (e) { setError((e as Error).message); }
    finally { setAiBusy(''); }
  }

  // Abriu um grifo com frases sem IPA ou pronúncia: pede sozinho, uma vez.
  useEffect(() => {
    if (h.status !== 'done' || tried.current) return;
    tried.current = true;
    void annotate();
  }, [h.status]); // eslint-disable-line

  async function more() {
    setAiBusy('more'); setError('');
    try {
      const fresh = await moreExamplesWithLlm(h.text, h.context, rows.map(r => r.en).filter(Boolean), providers);
      setRows(cur => [...cur, ...fresh.map(f => ({en: f.en, pt: f.pt, pron: f.pron, ipa: f.ipa, on: true, auto: false}))]);
    } catch (e) { setError((e as Error).message); }
    finally { setAiBusy(''); }
  }

  async function create() {
    setBusy(true); setError('');
    try { await createCards(h, chosen, text.deckId, text.title); }
    catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }

  return (
    <article className="prep-item">
      <header className="row prep-head">
        <h3>{h.text}</h3>
        <a className="btn quiet" href={reversoUrl(h.text)} target="_blank" rel="noreferrer"><ExternalLink size={14} aria-hidden="true" />Context Reverso</a>
        <button className="icon" title="Descartar" aria-label={`Descartar ${h.text}`} onClick={() => void dismissHighlight(h.id).catch(e => setError((e as Error).message))}><X size={16} /></button>
      </header>

      {h.status === 'pending' && <p className="muted">Buscando o sentido e os exemplos…</p>}
      {h.status === 'error' && <p className="error" role="alert">{h.error || 'Não consegui traduzir.'} Você pode preencher à mão.</p>}
      {h.status === 'error' && (
        <button className="btn quiet" onClick={() => void retranslate(h, providers)}><RefreshCw size={14} aria-hidden="true" />Buscar de novo</button>
      )}

      <div className="prep-pron">
        <button className="btn quiet" disabled={aiBusy !== ''} onClick={() => void annotate(rows.every(r => (r.pron.trim() && r.ipa.trim() && !(r.auto && !r.pt.includes('**'))) || !r.en.trim()))}>
          <Sparkles size={14} aria-hidden="true" />{aiBusy === 'pron' ? 'Gerando…' : 'Gerar IPA, pronúncia e destaque com IA'}</button>
      </div>

      <ul className="prep-rows">
        {rows.map((r, i) => (
          <li key={i} className={r.on ? 'on' : ''}>
            <label className="prep-check"><input type="checkbox" checked={r.on} onChange={e => patch(i, {on: e.target.checked})} aria-label="Criar card com esta frase" /></label>
            <div className="prep-fields">
              <p className="prep-preview"><Marked text={markExpression(r.en, h.text)} /></p>
              <label className="prep-lab"><span>Inglês</span><input value={r.en} onChange={e => patch(i, {en: e.target.value})} placeholder="Frase em inglês" /></label>
              <label className="prep-lab"><span>IPA</span><input value={r.ipa} onChange={e => patch(i, {ipa: e.target.value})} placeholder="IPA da frase inteira" /></label>
              <label className="prep-lab"><span>Pronúncia</span><input value={r.pron} onChange={e => patch(i, {pron: e.target.value})} placeholder="Como se lê, em letras do português" /></label>
              <label className="prep-lab"><span>Português</span><textarea rows={2} value={r.pt} onChange={e => patch(i, {pt: e.target.value, auto: false})} placeholder="Frase em português (expressão entre ** **)" /></label>
              {r.pt.includes('**') && <p className="prep-preview pt"><Marked text={r.pt} /></p>}
            </div>
            {(i >= 1 + h.examples.length) && <button className="icon" aria-label="Remover frase" onClick={() => setRows(rows.filter((_, k) => k !== i))}><Trash2 size={16} /></button>}
          </li>
        ))}
      </ul>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="row">
        <button className="btn quiet" onClick={() => setRows([...rows, {en: '', pt: '', pron: '', ipa: '', on: true, auto: false}])}><Plus size={14} aria-hidden="true" />Adicionar frase</button>
        <button className="btn quiet" disabled={aiBusy !== ''} onClick={() => void more()}>
          <Sparkles size={14} aria-hidden="true" />{aiBusy === 'more' ? 'Gerando…' : 'Gerar mais frases com IA'}</button>
        <button className="btn primary" disabled={busy || chosen.length === 0} onClick={() => void create()}>
          {chosen.length === 1 ? 'Criar 1 card' : `Criar ${chosen.length} cards`}</button>
      </div>
    </article>
  );
}

export function Prepare({texts, highlights, providers}: {texts: TextDoc[]; highlights: Highlight[]; providers: ProvidersDoc}) {
  const groups = texts
    .map(t => ({text: t, items: highlights.filter(h => h.textId === t.id && isPending(h)).sort((a, b) => a.createdAt - b.createdAt)}))
    .filter(g => g.items.length);
  const total = groups.reduce((n, g) => n + g.items.length, 0);

  return (
    <section className="card page-card">
      <div className="row deck-head">
        <span className="home-card-label"><PenLine size={16} aria-hidden="true" /><span>{total} {total === 1 ? 'grifo para preparar' : 'grifos para preparar'}</span></span>
      </div>
      {total === 0 && <p className="muted">Nada para preparar. Grife expressões em <a href="#/estudar">Estudar</a> e elas aparecem aqui.</p>}
      {groups.map(g => (
        <div key={g.text.id} className="prep-group">
          <h2>{g.text.title}</h2>
          {g.items.map(h => <Item key={h.id} h={h} text={g.text} providers={providers} />)}
        </div>
      ))}
    </section>
  );
}
