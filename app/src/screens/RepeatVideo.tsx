import {useEffect, useId, useRef, useState} from 'react';
import {Highlighter, Mic, Play, Snail, Square, X} from 'lucide-react';
import type {ProvidersDoc} from '../data/providers';
import {listen, remoteScoring, speechSupport, transcribe} from '../data/speech';
import {bestAlternative, compareSpeech} from '../domain/speech.mjs';
import {stopBrowserVoice} from '../data/browser-voice';
import {Ring} from './HearVideos';
import {HearWords} from './HearWords';

type Scored = {score: number; words: {word: string; status: 'ok' | 'near' | 'miss'; heard: string}[]};

/** Painel "Repita": o usuário repete a frase do vídeo (ou do texto) em voz alta e recebe nota por palavra. Não grava nada. */
export function RepeatVideo({sentence, providers, source = 'video', onReplay, onContinue, onClose, onHighlight, onQuiet}: {
  sentence: string; providers: ProvidersDoc;
  source?: 'video' | 'text';
  onReplay: (rate: number) => void;
  /** Vai para a próxima frase. */
  onContinue: () => void;
  /** Sai do painel e deixa o vídeo (ou a leitura) seguir. */
  onClose: () => void;
  onHighlight: () => Promise<void>;
  /** O microfone vai abrir ou uma palavra vai tocar: cala a voz do leitor ou pausa o vídeo. */
  onQuiet?: () => void;
}) {
  const [result, setResult] = useState<Scored | null>(null);
  const [listening, setListening] = useState(false);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [marked, setMarked] = useState(false);
  const stopListen = useRef<(() => void) | null>(null);
  const titleId = useId();
  // No texto, a voz do leitor sairia no microfone: sem ouvir de novo enquanto ele grava.
  const canReplay = source === 'video' || !listening;
  // A palavra avulsa cala antes de a frase, o vídeo ou a leitura voltar.
  const hushed = <A extends unknown[]>(fn: (...a: A) => void) => (...a: A) => { stopBrowserVoice(); fn(...a); };
  const replay = hushed(onReplay), next = hushed(onContinue), leave = hushed(onClose);
  const cbs = useRef({replay, next, leave, canReplay});
  cbs.current = {replay, next, leave, canReplay};

  useEffect(() => { setResult(null); setError(''); setMarked(false); }, [sentence]);

  // Enter = próxima frase, R = ouvir de novo, Esc = fechar (fora de campos de texto e sem modificadores).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement).closest('input, textarea, select')) return;
      if (e.key === 'Enter') { e.preventDefault(); cbs.current.next(); }
      else if (e.key === 'Escape') { e.preventDefault(); cbs.current.leave(); }
      else if (e.key === 'r' || e.key === 'R') { e.preventDefault(); if (cbs.current.canReplay) cbs.current.replay(1); }
    };
    addEventListener('keydown', onKey);
    return () => { removeEventListener('keydown', onKey); stopListen.current?.(); };
  }, []);

  function speak() {
    if (listening) { stopListen.current?.(); return; }
    const remote = remoteScoring(providers);
    if (!remote && !speechSupport().recognition) { setError('Este navegador não reconhece a voz.'); return; }
    setError(''); setResult(null); setListening(true);
    stopBrowserVoice();
    onQuiet?.();
    const ctl = listen({
      onDone: async heard => {
        stopListen.current = null; setListening(false);
        if (remote && heard.blob) {
          setBusy('Conferindo…');
          try { setResult(compareSpeech(sentence, (await transcribe(providers, heard.blob)).text) as Scored); }
          catch (e) { setError((e as Error).message); }
          finally { setBusy(''); }
          return;
        }
        if (heard.alternatives.length) setResult(bestAlternative(sentence, heard.alternatives) as Scored);
        else setError('Não ouvi nada. Tente de novo mais perto do microfone.');
      },
      onError: msg => { stopListen.current = null; setListening(false); setError(msg); }
    }, remote ? 'record' : 'recognize');
    stopListen.current = ctl.stop;
  }

  async function highlight() {
    setError('');
    try { await onHighlight(); setMarked(true); } catch (e) { setError((e as Error).message); }
  }

  return (
    <div className="card answer-panel" role="dialog" aria-labelledby={titleId} onClick={e => e.stopPropagation()}>
      <div className="answer-head">
        <h3 id={titleId}>Repita</h3>
        <button className="icon" aria-label={source === 'text' ? 'Fechar e continuar a leitura' : 'Fechar e continuar o vídeo'} title="Fechar (Esc)" onClick={leave}><X size={18} /></button>
      </div>
      <HearWords words={sentence} className="answer-q" hint disabled={listening} onQuiet={onQuiet} />
      <div className="row repeat-actions">
        <button className="btn quiet" onClick={() => replay(1)} disabled={!canReplay} title="Tecla R"><Play size={16} aria-hidden="true" />Ouvir de novo</button>
        <button className="btn quiet" onClick={() => replay(0.75)} disabled={!canReplay}><Snail size={16} aria-hidden="true" />Devagar</button>
        <button className="btn primary" onClick={speak} aria-pressed={listening} disabled={Boolean(busy)}>
          {listening ? <><Square size={16} aria-hidden="true" />Parar</> : <><Mic size={16} aria-hidden="true" />Falar</>}
        </button>
        {listening && <span className="muted" role="status">Ouvindo…</span>}
      </div>
      {result && (
        <div className="hear-result">
          <Ring score={result.score} />
          <HearWords className="speech-words" disabled={listening} onQuiet={onQuiet}
            words={result.words.map(w => ({word: w.word, className: `speech-${w.status}`, title: w.heard ? `Soou como "${w.heard}"` : undefined}))} />        </div>
      )}
      {busy && <p className="muted" role="status">{busy}</p>}
      {error && <p className="error" role="alert">{error}</p>}
      <div className="row repeat-actions">
        <button className="btn quiet" onClick={() => void highlight()} disabled={marked}><Highlighter size={16} aria-hidden="true" />{marked ? 'Grifada ✓' : 'Grifar a frase'}</button>
        <button className="btn primary" onClick={next} title="Ir para a próxima frase (Enter)">Continuar</button>
      </div>
    </div>
  );
}
