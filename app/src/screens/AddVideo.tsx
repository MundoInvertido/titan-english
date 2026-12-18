import {useState} from 'react';
import {createVideo, fetchCaptions, FinalError, transcribeCaptions, type Captions} from '../data/videos';
import type {ProvidersDoc} from '../data/providers';
import {parseCaptions, youtubeId} from '../domain/captions.mjs';
import {retry} from '../domain/retry.mjs';

/**
 * Formulário de Vídeos: link do YouTube → legenda (servidor; se falhar, o Gemini transcreve) → texto ajustado pela IA,
 * com colar a transcrição de reserva.
 */
export function AddVideo({providers, canCancel, onCancel}: {providers: ProvidersDoc; canCancel: boolean; onCancel: () => void}) {
  const [link, setLink] = useState('');
  const [title, setTitle] = useState('');
  const [pasting, setPasting] = useState(false);
  const [pasted, setPasted] = useState('');
  const [step, setStep] = useState('');
  const [error, setError] = useState('');

  async function readFile(file: File | undefined) {
    if (file) setPasted(await file.text());
  }

  async function save() {
    setError('');
    const id = youtubeId(link);
    if (!id) { setError('Link do YouTube inválido.'); return; }
    try {
      let lines: {start: number; text: string}[];
      let name = title;
      let info = {id, lang: 'en', kind: 'pasted'};
      if (pasting) {
        lines = parseCaptions(pasted).map(c => ({start: c.start, text: c.text}));
        if (!lines.length) throw new Error('Não achei os tempos na transcrição. Cole o texto de "Mostrar transcrição" do YouTube, ou um .srt ou .vtt.');
      } else {
        setStep('Buscando a legenda no YouTube…');
        let c: Captions;
        try {
          // Cada pedido novo sai da Cloudflare por outro caminho; o YouTube recusa parte deles.
          c = await retry(() => fetchCaptions(id), {times: 4, isFinal: e => e instanceof FinalError,
            onRetry: n => setStep(`O YouTube recusou; tentando de novo (${n} de 4)…`)});
        } catch (e) {
          if (e instanceof FinalError) throw e;
          c = await transcribeCaptions(id, n => setStep(`O YouTube não entregou a legenda. O Gemini está transcrevendo o vídeo, 10 minutos por vez (trecho ${n})…`));
        }
        lines = c.lines;
        name = title.trim() || c.title;
        info = {id, lang: c.lang, kind: c.kind};
      }
      let raw = 0;
      const textId = await createVideo(name, info, lines, providers, (done, total, r) => {
        raw = r;
        setStep(`Ajustando o texto (${done} de ${total} partes prontas)…`);
      });
      if (info.kind === 'gemini') alert('O YouTube não entregou a legenda, então o texto foi transcrito pelo Gemini. Pode haver pequenas diferenças do que foi falado.');
      if (raw) alert(`${raw} ${raw === 1 ? 'parte ficou' : 'partes ficaram'} sem ajuste da IA: o texto aparece como na legenda.`);
      location.hash = `#/videos/${textId}`;
    } catch (e) {
      setError((e as Error).message);
      if (!pasting) setPasting(true);
    } finally { setStep(''); }
  }

  const busy = Boolean(step);
  return (
    <form className="new-text" onSubmit={e => { e.preventDefault(); void save(); }}>
      <label>Link do YouTube
        <input value={link} onChange={e => setLink(e.target.value)} placeholder="https://www.youtube.com/watch?v=…" inputMode="url" />
      </label>
      <label>Título
        <input value={title} onChange={e => setTitle(e.target.value)} placeholder={pasting ? "Ex.: Don't Waste Your Life" : 'Vazio usa o título do YouTube'} />
      </label>
      {pasting && (
        <>
          <label>Transcrição
            <textarea rows={8} value={pasted} onChange={e => setPasted(e.target.value)}
              placeholder={'Cole o texto de "Mostrar transcrição" do YouTube (com os tempos), ou um .srt ou .vtt.'} />
          </label>
          <label>Ou escolha um arquivo .srt ou .vtt
            <input type="file" accept=".srt,.vtt,.txt" onChange={e => void readFile(e.target.files?.[0])} />
          </label>
        </>
      )}
      <p className="muted hint">A legenda vem do YouTube e a IA escolhida em Ajustes só coloca pontuação e divide em frases, sem trocar palavras. Se o YouTube não entregar a legenda, o Gemini transcreve o vídeo.</p>
      {error && <p className="error" role="alert">{error}</p>}
      {step && <p className="muted" role="status">{step}</p>}
      <div className="row">
        <button className="btn primary" type="submit" disabled={busy}>{busy ? 'Adicionando…' : 'Adicionar vídeo'}</button>
        <button className="btn quiet" type="button" disabled={busy} onClick={() => setPasting(p => !p)}>
          {pasting ? 'Buscar a legenda no YouTube' : 'Colar a transcrição'}
        </button>
        {canCancel && <button className="btn quiet" type="button" disabled={busy} onClick={onCancel}>Cancelar</button>}
      </div>
    </form>
  );
}
