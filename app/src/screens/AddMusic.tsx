import {useRef, useState} from 'react';
import {Captions as CaptionsIcon, Check, Search} from 'lucide-react';
import {searchLyrics, type LrclibItem} from '../data/lrclib';
import {createMusic} from '../data/music';
import {fetchCaptions, videoTitle} from '../data/videos';
import {videoDuration} from '../data/youtube-player';
import {youtubeId} from '../domain/captions.mjs';
import {captionsToLrc, cleanVideoTitle, isLrc, matchByDuration, parseLrc} from '../domain/lyrics.mjs';

const mmss = (s: number) => { const t = Math.round(s); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };
/** Diferença da letra para o vídeo: "igual", "+4 s", "−12 s". */
const diff = (d: number) => (Math.round(d) === 0 ? 'igual' : `${d > 0 ? '+' : '−'}${Math.abs(Math.round(d))} s`);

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
  const [duration, setDuration] = useState<number | null>(null);
  /** Letra (LRC) tirada da legenda manual em inglês do próprio vídeo: a sincronia exata do clipe. */
  const [captionLrc, setCaptionLrc] = useState('');
  /** Duração do vídeo por id, lida uma vez (o player escondido leva alguns segundos). */
  const durations = useRef(new Map<string, Promise<number | null>>());
  const busy = Boolean(step);
  const suggested = results ? matchByDuration(results, duration) as LrclibItem | null : null;

  function durationOf(id: string) {
    let p = durations.current.get(id);
    if (!p) { p = videoDuration(id); durations.current.set(id, p); }
    return p;
  }

  async function search(query = q) {
    setError('');
    if (!youtubeId(link)) { setError('Cole primeiro o link do clipe no YouTube.'); return; }
    let text = query.trim();
    const vid = youtubeId(link)!;
    const lengthP = durationOf(vid);
    const captionsP = fetchCaptions(vid)
      .then(c => (c.kind === 'manual' ? captionsToLrc(c.lines) : ''))
      .catch(() => '');
    try {
      if (!text) {
        setStep('Lendo o título do vídeo…');
        text = cleanVideoTitle(await videoTitle(youtubeId(link)!));
        setQ(text);
        if (!text) { setError('Não consegui ler o título do vídeo. Escreva artista e música na busca.'); return; }
      }
      setStep('Buscando a letra, a legenda e a duração do vídeo…');
      const [secs, found, lrc] = await Promise.all([lengthP, searchLyrics(text), captionsP]);
      setDuration(secs);
      setCaptionLrc(parseLrc(lrc).length >= 4 ? lrc : '');
      setResults(secs ? await searchLyrics(text, secs) : found);
    } catch (e) { setError((e as Error).message); }
    finally { setStep(''); }
  }

  async function create(input: Parameters<typeof createMusic>[0]) {
    setError(''); setStep('Criando a música…');
    try {
      const id = await createMusic(input);
      // Letra do LRCLIB ou LRC colado: os tempos podem vir deslocados do clipe, então abre em Ajustar versos.
      const check = input.kind === 'lrclib' ? parseLrc(input.lyrics).length > 0 : input.kind === 'pasted' && isLrc(input.lyrics);
      location.hash = `#/musicas/${id}${check ? '/ajustar' : ''}`;
    } catch (e) { setError((e as Error).message); setStep(''); }
  }

  function pick(r: LrclibItem) {
    const id = youtubeId(link);
    if (!id) { setError('Link do YouTube inválido.'); return; }
    void create({title: `${r.artistName} – ${r.trackName}`, videoId: id, artist: r.artistName, track: r.trackName,
      lrclibId: r.id, lyrics: r.syncedLyrics || r.plainLyrics || '', kind: 'lrclib'});
  }

  function pickCaptions() {
    const id = youtubeId(link);
    if (!id) { setError('Link do YouTube inválido.'); return; }
    // O título do vídeo vem como "Artista - Música" ou "Música - Artista": fica como está, sem adivinhar o artista.
    const name = (q.trim() || 'Música').replace(/\s+-\s+/g, ' – ');
    void create({title: name, videoId: id, artist: '', track: name, lyrics: captionLrc, kind: 'captions'});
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
        <input value={link} onChange={e => { setLink(e.target.value); setResults(null); setQ(''); setDuration(null); setCaptionLrc(''); }}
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
      {!pasting && captionLrc && (
        <div className="music-suggested">
          <span className="tag tag-ok"><CaptionsIcon size={14} aria-hidden="true" />Legenda do próprio vídeo</span>
          <strong>Sincronia exata com este clipe</strong>
          <span className="muted">O vídeo tem legenda em inglês feita à mão: a letra vem dela, com os tempos do próprio clipe ({parseLrc(captionLrc).length} versos). Funciona mesmo quando a versão do clipe é diferente da do álbum.</span>
          <div className="row">
            <button className="btn primary" disabled={busy} onClick={pickCaptions}>Usar a legenda do vídeo</button>
          </div>
        </div>
      )}
      {!pasting && suggested && (
        <div className="music-suggested">
          <span className="tag tag-ok"><Check size={14} aria-hidden="true" />{captionLrc ? 'Ou: letra do LRCLIB com a mesma duração' : 'Combina com o vídeo'}</span>
          <strong>{suggested.artistName} – {suggested.trackName}</strong>
          <span className="muted">Vídeo {mmss(duration!)} · letra {mmss(suggested.duration)}, com tempo. Depois de criar, você confere e ajusta os versos antes de jogar.</span>
          <div className="row">
            <button className={'btn' + (captionLrc ? '' : ' primary')} disabled={busy} onClick={() => pick(suggested)}>Usar esta letra</button>
          </div>
        </div>
      )}
      {!pasting && results && results.length > 0 && (
        <>
        <p className="muted hint">{suggested ? 'Ou escolha outra versão:' : duration ? `Vídeo de ${mmss(duration)}; nenhuma letra com tempo tem duração parecida. As mais próximas vêm primeiro.` : 'Escolha a letra:'}</p>
        <ul className="text-list music-results">
          {results.filter(r => r !== suggested).map(r => (
            <li key={r.id}>
              <button className="music-result" disabled={busy} onClick={() => pick(r)}>
                <span className="text-title">{r.artistName} – {r.trackName}</span>
                <span className="muted">{r.duration ? mmss(r.duration) : ''}{duration && r.duration ? ` (${diff(r.duration - duration)})` : ''}</span>
                <span className={'tag' + (r.syncedLyrics ? ' tag-ok' : '')}>{r.syncedLyrics ? 'com tempo' : 'sem tempo'}</span>
              </button>
            </li>
          ))}
        </ul>
        </>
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
