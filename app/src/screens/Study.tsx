import {useState} from 'react';
import {BookOpen, Plus, Trash2, Video} from 'lucide-react';
import {createText, deleteText, type Highlight, type TextDoc} from '../data/texts';
import type {ProvidersDoc} from '../data/providers';
import {AddVideo} from './AddVideo';

export function Study({texts, highlights, providers}: {texts: TextDoc[]; highlights: Highlight[]; providers: ProvidersDoc}) {
  const [adding, setAdding] = useState<false | 'text' | 'video'>(texts.length === 0 ? 'text' : false);
  const [title, setTitle] = useState('');
  const [raw, setRaw] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function save() {
    setBusy(true); setError('');
    try {
      const id = await createText(title, raw);
      setTitle(''); setRaw(''); setAdding(false);
      location.hash = `#/estudar/${id}`;
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }

  async function remove(t: TextDoc) {
    if (!confirm(`Apagar o texto "${t.title}"? Os grifos somem, mas os cards já criados e o baralho continuam.`)) return;
    try { await deleteText(t.id); } catch (e) { setError((e as Error).message); }
  }

  return (
    <section className="card page-card">
      <div className="row deck-head">
        <span className="home-card-label"><BookOpen size={16} aria-hidden="true" /><span>{texts.length} {texts.length === 1 ? 'texto' : 'textos'}</span></span>
        {!adding && (
          <div className="row">
            <button className="btn primary" onClick={() => setAdding('text')}><Plus size={16} aria-hidden="true" />Novo texto</button>
            <button className="btn" onClick={() => setAdding('video')}><Video size={16} aria-hidden="true" />Novo vídeo</button>
          </div>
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
            <button className="btn quiet" type="button" onClick={() => { setAdding('video'); setError(''); }}><Video size={16} aria-hidden="true" />Vídeo</button>
            {texts.length > 0 && <button className="btn quiet" type="button" onClick={() => { setAdding(false); setError(''); }}>Cancelar</button>}
          </div>
        </form>
      )}

      {!adding && error && <p className="error" role="alert">{error}</p>}
      {!texts.length && !adding && <p className="muted">Cole seu primeiro texto ou adicione um vídeo para começar.</p>}
      <ul className="text-list">
        {texts.map(t => (
          <li key={t.id}>
            <a className="text-title" href={`#/estudar/${t.id}`}>{t.video && <Video size={16} aria-label="Vídeo" />} {t.title}</a>
            <span className="muted">{highlights.filter(h => h.textId === t.id).length} grifos</span>
            <a className="btn" href={`#/estudar/${t.id}`}>Continuar</a>
            <button className="icon" aria-label={`Apagar ${t.title}`} title="Apagar texto" onClick={() => remove(t)}><Trash2 size={16} /></button>
          </li>
        ))}
      </ul>
    </section>
  );
}
