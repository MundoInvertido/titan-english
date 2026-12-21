import {useEffect, useId, useRef, useState} from 'react';
import {Mic, Square, X} from 'lucide-react';
import {ACCENTS, queryOf, captionSegments, captionText, sayTarget, fetchMessage} from '../domain/youglish.mjs';
import {bestAlternative, scoreBand} from '../domain/speech.mjs';
import {listen, speechSupport} from '../data/speech';
import {loadYouglish, readAccent, saveAccent, type YGWidget} from '../data/youglish';

type Word = {word: string; status: 'ok' | 'near' | 'miss'};
type Result = {score: number; words: Word[]};
// Título 4 + velocidade 16 + controles 64. A busca fica com o leitor e a legenda é a nossa, acima do vídeo.
// Sem altura fixa: com ela o YouGlish rola por dentro e o vídeo some.
const COMPONENTS = 84;

export function Ring({score}: {score: number}) {
  const r = 40, length = 2 * Math.PI * r;
  return (
    <div className={`score-ring band-${scoreBand(score)}`} role="img" aria-label={`Nota ${score} de 100`}>
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r={r} className="ring-track" />
        <circle cx="50" cy="50" r={r} className="ring-fill" strokeDasharray={`${(score / 100) * length} ${length}`} transform="rotate(-90 50 50)" />
      </svg>
      <span><strong>{score}</strong></span>
    </div>
  );
}

/** Painel com os vídeos do YouGlish da expressão e um Falar para repetir. Não grava nada. */
export function HearVideos({query, onClose}: {query: string; onClose: () => void}) {
  const q = queryOf(query);
  const uid = useId().replace(/:/g, '');
  const boxId = `yg-${uid}`;
  const widget = useRef<YGWidget | null>(null);
  const host = useRef<HTMLDivElement>(null);
  const stopListen = useRef<(() => void) | null>(null);
  const [accent, setAccent] = useState(readAccent);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [error, setError] = useState('');
  const [empty, setEmpty] = useState('');
  const [caption, setCaption] = useState('');
  const [mode, setMode] = useState<'caption' | 'expression'>('caption');
  const [listening, setListening] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [sayError, setSayError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const accentRef = useRef(accent);

  useEffect(() => {
    let alive = true;
    setStatus('loading'); setError('');
    loadYouglish().then(YG => {
      if (!alive || widget.current || !host.current) return;
      // O widget troca o próprio elemento; criado fora do React para não brigar com a renderização.
      const el = document.createElement('div');
      el.id = boxId;
      host.current.replaceChildren(el);
      widget.current = new YG.Widget(boxId, {
        components: COMPONENTS, autoStart: 1,
        events: {
          onFetchDone: e => { if (alive) { setEmpty(fetchMessage(e.totalResult)); setStatus('ready'); } },
          onCaptionChange: e => { if (alive) setCaption(e.caption); },
          onVideoChange: () => { if (alive) setResult(null); },
          onError: () => { if (alive) { setError('O YouGlish não conseguiu tocar este vídeo.'); setStatus('error'); } }
        }
      });
      widget.current.fetch(q, 'english', accentRef.current || undefined);
    }).catch(e => { if (alive) { setError((e as Error).message); setStatus('error'); } });
    return () => {
      alive = false;
      stopListen.current?.();
      try { widget.current?.close(); } catch { /* widget já fechado */ }
      widget.current = null;
      host.current?.replaceChildren();
    };
  }, [boxId, q, attempt]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [onClose]);

  function changeAccent(id: string) {
    setAccent(id); accentRef.current = id; saveAccent(id);
    setCaption(''); setResult(null); setEmpty('');
    widget.current?.fetch(q, 'english', id || undefined);
  }

  function say() {
    if (listening) { stopListen.current?.(); return; }
    if (!speechSupport().recognition) { setSayError('Este navegador não reconhece a voz.'); return; }
    const target = sayTarget(mode, captionText(caption), q);
    widget.current?.pause();
    setSayError(''); setResult(null); setListening(true);
    const ctl = listen({
      onDone: heard => {
        stopListen.current = null; setListening(false);
        if (heard.alternatives.length) setResult(bestAlternative(target, heard.alternatives) as Result);
        else setSayError('Não ouvi nada. Tente de novo mais perto do microfone.');
      },
      onError: msg => { stopListen.current = null; setListening(false); setSayError(msg); }
    }, 'recognize');
    stopListen.current = ctl.stop;
  }

  const titleId = `${boxId}-title`;
  return (
    <>
      <button className="backdrop hear-backdrop" aria-label="Fechar" onClick={onClose} />
      <div className="card hear-sheet" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <div className="hear-head">
          <h2 id={titleId}>{q}</h2>
          <label className="hear-accent">
            <span className="muted">Sotaque</span>
            <select value={accent} onChange={e => changeAccent(e.target.value)}>
              {ACCENTS.map(a => <option key={a.id} value={a.id}>{a.label}</option>)}
            </select>
          </label>
          <button className="icon" aria-label="Fechar" title="Fechar" onClick={onClose}><X size={18} /></button>
        </div>
        <p className="muted hear-credit"><a href="https://youglish.com" target="_blank" rel="noreferrer">Powered by YouGlish.com</a></p>

        {status === 'loading' && <p className="muted">Carregando vídeos…</p>}
        {status === 'error' && (
          <div className="row">
            <p className="error" role="alert">{error}</p>
            <button className="btn" onClick={() => setAttempt(n => n + 1)}>Tentar de novo</button>
          </div>
        )}
        {empty && <p className="muted" role="status">{empty}</p>}
        {status === 'ready' && !empty && (
          <div className="hear-say">
            {caption && (
              <p className="en hear-caption">{captionSegments(caption).map((s, i) => s.query ? <strong key={i}>{s.text}</strong> : <span key={i}>{s.text}</span>)}</p>
            )}
            <div className="row">
              <button className="btn primary" onClick={say} aria-pressed={listening}>
                {listening ? <><Square size={16} aria-hidden="true" />Parar</> : <><Mic size={16} aria-hidden="true" />Falar</>}
              </button>
              <button className="btn quiet" aria-pressed={mode === 'expression'} onClick={() => { setMode(m => m === 'caption' ? 'expression' : 'caption'); setResult(null); }}>Só a expressão</button>
              {listening && <span className="muted" role="status">Ouvindo…</span>}
            </div>
            {sayError && <p className="error" role="alert">{sayError}</p>}
            {result && (
              <div className="hear-result">
                <Ring score={result.score} />
                <p className="en speech-words">{result.words.map((w, i) => <span key={i}><span className={`speech-word speech-${w.status}`}>{w.word}</span>{' '}</span>)}</p>
              </div>
            )}
          </div>
        )}

        <div ref={host} className="hear-widget" hidden={status === 'error' || !!empty} />
      </div>
    </>
  );
}
