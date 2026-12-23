import {useState} from 'react';
import {BookOpen, Plus, Trash2, Video} from 'lucide-react';
import {createText, deleteText, type Highlight, type TextDoc} from '../data/texts';
import type {ProvidersDoc} from '../data/providers';
import {AddVideo} from './AddVideo';

/** Lista de Estudar: `kind` separa os textos colados (#/estudar) dos vídeos (#/videos). */
export function Study({kind, texts: all, highlights, providers}: {kind: 'text' | 'video'; texts: TextDoc[]; highlights: Highlight[]; providers: ProvidersDoc}) {
  const texts = all.filter(t => Boolean(t.video) === (kind === 'video') && !t.music && !t.book);
  const base = kind === 'video' ? '#/videos' : '#/estudar';
  const [adding, setAdding] = useState<false | 'text' | 'video'>(texts.length === 0 ? kind : false);
  const [title, setTitle] = useState('');
  const [raw, setRaw] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function save() {
    setBusy(true); setError('');
    try {
      const id = await createText(title, raw);
      setTitle(''); setRaw(''); setAdding(false);
      location.hash = `${base}/${id}`;
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }

  async function remove(t: TextDoc) {
    if (!confirm(`Apagar ${kind === 'video' ? 'o vídeo' : 'o texto'} "${t.title}"? Os grifos somem, mas os cards já criados e o baralho continuam.`)) return;
    try { await deleteText(t.id); } catch (e) { setError((e as Error).message); }
  }

  return (
    <section className="card page-card">
      <div className="row deck-head">
        <span className="home-card-label">
          {kind === 'video' ? <Video size={16} aria-hidden="true" /> : <BookOpen size={16} aria-hidden="true" />}
          <span>{texts.length} {kind === 'video' ? (texts.length === 1 ? 'vídeo' : 'vídeos') : (texts.length === 1 ? 'texto' : 'textos')}</span>
        </span>
        {!adding && (
          <button className="btn primary" onClick={() => setAdding(kind)}><Plus size={16} aria-hidden="true" />{kind === 'video' ? 'Novo vídeo' : 'Novo texto'}</button>
        )}
      </div>

      {adding === 'video' && <AddVideo providers={providers} canCancel={texts.length > 0} onCancel={() => setAdding(false)} />}
      {adding === 'text' && (
        <form className="new-text" onSubmit={e => { e.preventDefault(); void save(); }}>
          <label>Título
            <input value={title} onChange={e => setTitle(e.target.value)} placeholder="Ex.: Don't Waste Your Life" />
          </label>
          <label>Texto em inglês
            <textarea rows={10} value={raw} onChange={e => setRaw(e.target.value)} placeholder="Cole o texto aqui. Linhas em branco separam os parágrafos." />
          </label>
          <p className="muted hint">O que você selecionar vai para o Google Tradutor (ou MyMemory), e o que grifar vai para o provedor de IA escolhido em Ajustes. Não use textos pessoais ou sigilosos.</p>
          {error && <p className="error" role="alert">{error}</p>}
          <div className="row">
            <button className="btn primary" type="submit" disabled={busy}>{busy ? 'Salvando…' : 'Salvar texto'}</button>
            {texts.length > 0 && <button className="btn quiet" type="button" onClick={() => { setAdding(false); setError(''); }}>Cancelar</button>}
          </div>
        </form>
      )}

      {!adding && error && <p className="error" role="alert">{error}</p>}
      {!texts.length && !adding && <p className="muted">{kind === 'video' ? 'Adicione o link de um vídeo do YouTube para começar.' : 'Cole seu primeiro texto para começar.'}</p>}
      <ul className="text-list">
        {texts.map(t => (
          <li key={t.id}>
            <a className="text-title" href={`${base}/${t.id}`}>{t.title}</a>
            <span className="muted">{highlights.filter(h => h.textId === t.id).length} grifos</span>
            <a className="btn" href={`${base}/${t.id}`}>Continuar</a>
            <button className="icon" aria-label={`Apagar ${t.title}`} title={kind === 'video' ? 'Apagar vídeo' : 'Apagar texto'} onClick={() => remove(t)}><Trash2 size={16} /></button>
          </li>
        ))}
      </ul>
    </section>
  );
}
