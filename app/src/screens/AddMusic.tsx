import {useState} from 'react';
import {Search} from 'lucide-react';
import {searchLyrics, type LrclibItem} from '../data/lrclib';
import {createMusic} from '../data/music';
import {videoTitle} from '../data/videos';
import {youtubeId} from '../domain/captions.mjs';
import {cleanVideoTitle} from '../domain/lyrics.mjs';

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;

/** Nova música: link do YouTube → letra no LRCLIB (escolher uma) ou colar a letra. Sem IA. */
export function AddMusic({canCancel, onCancel}: {canCancel: boolean; onCancel: () => void}) {
  const [link, setLink] = useState('');
  const [q, setQ] = useState('');
  const [results, setResults] = useState<LrclibItem[] | null>(null);
  const [pasting, setPasting] = useState(false);
  const [artist, setArtist] = useState('');
  const [track, setTrack] = useState('');
  const [lyrics, setLyrics] = useState('');
  const [step, setStep] = useState('');
  const [error, setError] = useState('');
  const busy = Boolean(step);

  async function search(query = q) {
    setError('');
    if (!youtubeId(link)) { setError('Cole primeiro o link do clipe no YouTube.'); return; }
    let text = query.trim();
    try {
      if (!text) {
        setStep('Lendo o título do vídeo…');
        text = cleanVideoTitle(await videoTitle(youtubeId(link)!));
        setQ(text);
        if (!text) { setError('Não consegui ler o título do vídeo. Escreva artista e música na busca.'); return; }
      }
      setStep('Buscando a letra…');
      setResults(await searchLyrics(text));
    } catch (e) { setError((e as Error).message); }
    finally { setStep(''); }
  }

  async function create(input: Parameters<typeof createMusic>[0]) {
    setError(''); setStep('Criando a música…');
    try {
      const id = await createMusic(input);
      location.hash = `#/musicas/${id}`;
    } catch (e) { setError((e as Error).message); setStep(''); }
  }

  function pick(r: LrclibItem) {
    const id = youtubeId(link);
    if (!id) { setError('Link do YouTube inválido.'); return; }
    void create({title: `${r.artistName} – ${r.trackName}`, videoId: id, artist: r.artistName, track: r.trackName,
      lrclibId: r.id, lyrics: r.syncedLyrics || r.plainLyrics || '', kind: 'lrclib'});
  }

  function savePasted() {
    const id = youtubeId(link);
    if (!id) { setError('Link do YouTube inválido.'); return; }
    if (!track.trim()) { setError('Escreva o nome da música.'); return; }
    void create({title: artist.trim() ? `${artist.trim()} – ${track.trim()}` : track.trim(), videoId: id,
      artist, track, lyrics, kind: 'pasted'});
  }

  return (
    <div className="new-text">
      <label>Link do YouTube
        <input value={link} onChange={e => { setLink(e.target.value); setResults(null); setQ(''); }}
          onBlur={() => { if (youtubeId(link) && !q && !results && !pasting) void search(''); }}
          placeholder="https://www.youtube.com/watch?v=…" inputMode="url" />
      </label>

      {!pasting && (
        <form className="row music-search" onSubmit={e => { e.preventDefault(); void search(); }}>
          <label className="grow">Buscar a letra
            <input value={q} onChange={e => setQ(e.target.value)} placeholder="Vazio usa o título do vídeo" />
          </label>
          <button className="btn" type="submit" disabled={busy}><Search size={16} aria-hidden="true" />Buscar letra</button>
        </form>
      )}

      {!pasting && results && !results.length && <p className="muted">Nenhuma letra encontrada. Mude a busca ou cole a letra.</p>}
      {!pasting && results && results.length > 0 && (
        <ul className="text-list music-results">
          {results.map(r => (
            <li key={r.id}>
              <button className="music-result" disabled={busy} onClick={() => pick(r)}>
                <span className="text-title">{r.artistName} – {r.trackName}</span>
                <span className="muted">{r.duration ? mmss(r.duration) : ''}</span>
                <span className={'tag' + (r.syncedLyrics ? ' tag-ok' : '')}>{r.syncedLyrics ? 'com tempo' : 'sem tempo'}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {pasting && (
        <form onSubmit={e => { e.preventDefault(); savePasted(); }} className="new-text">
          <div className="row">
            <label className="grow">Artista<input value={artist} onChange={e => setArtist(e.target.value)} /></label>
            <label className="grow">Música<input value={track} onChange={e => setTrack(e.target.value)} /></label>
          </div>
          <label>Letra
            <textarea rows={10} value={lyrics} onChange={e => setLyrics(e.target.value)}
              placeholder={'Cole a letra. Com tempos no formato LRC ([00:12.34] verso) dá para jogar; sem tempos, só estudar.'} />
          </label>
          <button className="btn primary" type="submit" disabled={busy}>Salvar música</button>
        </form>
      )}

      <p className="muted hint">A letra vem do LRCLIB e fica guardada só na sua conta. Nenhuma IA é usada para criar a música.</p>
      {error && <p className="error" role="alert">{error}</p>}
      {step && <p className="muted" role="status">{step}</p>}
      <div className="row">
        <button className="btn quiet" type="button" disabled={busy} onClick={() => setPasting(p => !p)}>
          {pasting ? 'Buscar a letra no LRCLIB' : 'Colar a letra'}
        </button>
        {canCancel && <button className="btn quiet" type="button" disabled={busy} onClick={onCancel}>Cancelar</button>}
      </div>
    </div>
  );
}
