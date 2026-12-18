import {useEffect, useMemo, useRef, useState} from 'react';
import {Mic, Square, Volume2} from 'lucide-react';
import {askFeedback, listen, listenMode, markRemoteDown, markSpeechNoticeSeen, remoteScoring, saveAttempt, speechNoticeSeen, speechSupport, toWav, transcribe, watchAttempts, type Attempt, type Feedback} from '../data/speech';
import {bestAlternative, normalizeWords} from '../domain/speech.mjs';
import type {ProvidersDoc} from '../data/providers';
import type {Card} from '../data/cards';

interface Result {heard: string; score: number; words: {word: string; ok: boolean}[]; extra: string[]}

/** Ouvir, Falar e a nota da fala. Montado com `key={card.id}`: trocar de card desmonta e para tudo. */
export function Speak({card, providers, revealed, hideText, onPlayCard}: {card: Card; providers: ProvidersDoc; revealed: boolean; hideText: boolean; onPlayCard: () => void}) {
  const support = useMemo(speechSupport, []);
  const browserMode = useMemo(listenMode, []);
  const [remote, setRemote] = useState(() => remoteScoring(providers));
  const viaOpenAI = remote;
  const mode = viaOpenAI ? 'record' : browserMode;
  const [phase, setPhase] = useState<'idle' | 'listening' | 'recording' | 'analyzing'>('idle');
  const [result, setResult] = useState<Result | null>(null);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [error, setError] = useState('');
  const [notice] = useState(() => !speechNoticeSeen());
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const control = useRef<{stop: () => void} | null>(null);
  const alive = useRef(true);
  const empty = normalizeWords(card.front).length === 0;
  const blobUrl = useMemo(() => (blob ? URL.createObjectURL(blob) : ''), [blob]);

  useEffect(() => () => { alive.current = false; control.current?.stop(); }, []);
  useEffect(() => () => { if (blobUrl) URL.revokeObjectURL(blobUrl); }, [blobUrl]);
  useEffect(() => (revealed ? watchAttempts(card.id, setAttempts) : undefined), [card.id, revealed]);

  async function explain(audio: Blob, record: boolean) {
    setPhase('analyzing'); setError('');
    try {
      const fb = await askFeedback(providers, await toWav(audio), card);
      if (!alive.current) return;
      setFeedback(fb);
      if (record) saveAttempt(card.id, fb.score, 'ai');
    } catch (e) {
      if (alive.current) setError((e as Error).message || 'Não consegui analisar a fala.');
    } finally {
      if (alive.current) setPhase('idle');
    }
  }

  function start() {
    if (phase === 'listening' || phase === 'recording') { control.current?.stop(); return; }
    if (phase !== 'idle' || empty) return;
    if (!support.recognition && !support.recording) { setError('Este navegador não consegue gravar nem reconhecer a voz.'); return; }
    markSpeechNoticeSeen();
    setError(''); setResult(null); setFeedback(null); setBlob(null); setPhase('listening');
    control.current = listen({
      onDone: heard => {
        if (!alive.current) return;
        control.current = null;
        setPhase('idle');
        setBlob(heard.blob);
        if (viaOpenAI && heard.blob) {
          void scoreWithOpenAI(heard.blob);
        } else if (heard.alternatives.length) {
          const r = bestAlternative(card.front, heard.alternatives) as Result;
          setResult(r);
          saveAttempt(card.id, r.score, 'browser');
        } else if (heard.blob) {
          void explain(heard.blob, true);
        }
      },
      onError: msg => { if (!alive.current) return; control.current = null; setPhase('idle'); setError(msg); }
    }, mode);
  }

  async function scoreWithOpenAI(audio: Blob) {
    setPhase('analyzing');
    try {
      const {text, via} = await transcribe(providers, audio);
      if (!alive.current) return;
      const r = bestAlternative(card.front, [text]) as Result;
      setResult(r);
      saveAttempt(card.id, r.score, via === 'openai' ? 'openai' : 'ai');
    } catch {
      // Nem a OpenAI nem o Gemini transcreveram: o resto da sessão usa o reconhecimento do navegador.
      markRemoteDown();
      if (!alive.current) return;
      if (support.recognition) {
        setRemote(false);
        setError('Não consegui transcrever pela OpenAI nem pelo Gemini. Toque em Falar de novo: agora uso o reconhecimento do navegador.');
      } else {
        setError('Não consegui transcrever pela OpenAI nem pelo Gemini. Tente de novo mais tarde.');
      }
    } finally {
      if (alive.current) setPhase('idle');
    }
  }

  /** Com o reconhecimento do navegador a nota não traz gravação; para a IA é preciso uma segunda fala, só gravada. para a IA é preciso uma segunda fala, só gravada. */
  function recordForAi() {
    if (phase !== 'idle') return;
    setError(''); setPhase('recording');
    control.current = listen({
      onDone: heard => {
        if (!alive.current) return;
        control.current = null;
        setPhase('idle');
        setBlob(heard.blob);
        if (heard.blob) void explain(heard.blob, !result);
      },
      onError: msg => { if (!alive.current) return; control.current = null; setPhase('idle'); setError(msg); }
    }, 'record');
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest('input, textarea, select') || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'f' || e.key === 'F') { e.preventDefault(); start(); }
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  });

  const last = attempts.length ? attempts.reduce((a, b) => (b.at > a.at ? b : a)).score : 0;
  const best = attempts.reduce((m, a) => Math.max(m, a.score), 0);
  const misses = feedback?.words.filter(w => !w.ok) ?? [];

  return (
    <>
      <div className="row">
        <button className="btn quiet" onClick={onPlayCard}>Ouvir</button>
        <button className={`btn quiet${phase === 'listening' || phase === 'recording' ? ' speech-live' : ''}`} onClick={start} disabled={empty || phase === 'analyzing'} aria-pressed={phase === 'listening' || phase === 'recording'} title="Atalho F">
          {phase === 'listening' || phase === 'recording' ? <><Square size={14} aria-hidden="true" />Parar</> : <><Mic size={14} aria-hidden="true" />Falar</>}
        </button>
        {blobUrl && phase === 'idle' && (
          <button className="btn quiet" onClick={() => void new Audio(blobUrl).play().catch(() => {})}><Volume2 size={14} aria-hidden="true" />Ouvir minha voz</button>
        )}
        {phase === 'idle' && !feedback && (blob || (result && mode === 'recognize' && support.recording)) && (
          <button className="btn quiet" onClick={() => (blob ? void explain(blob, !result) : recordForAi())}>Por que errei?</button>
        )}
      </div>

      {notice && (
        <p className="muted speech-note">
          {viaOpenAI
            ? 'Ao tocar em Falar, a sua voz é gravada e enviada à OpenAI (ou ao Gemini, se ela falhar) para a nota.'
            : support.recognition
            ? 'Ao tocar em Falar, a sua voz é enviada ao serviço de reconhecimento do navegador (o Google, no Chrome).'
            : 'Este navegador não reconhece voz: a nota virá do Gemini e usa a cota de IA.'}
        </p>
      )}
      {phase === 'listening' && <p className="muted" role="status">{mode === 'record' ? 'Gravando… leia a frase em voz alta; paro sozinho quando você terminar.' : 'Ouvindo… leia a frase em voz alta.'}</p>}
      {phase === 'recording' && <p className="muted" role="status">Gravando para a IA… leia a frase de novo e toque em Parar.</p>}
      {phase === 'analyzing' && <p className="muted" role="status">{feedback || result || !viaOpenAI ? 'Analisando a sua fala…' : 'Transcrevendo a sua fala…'}</p>}
      {error && <p className="notice" role="alert">{error}</p>}

      {result && (
        <div className="speech-result" aria-live="polite">
          <p className="speech-score">{result.score}%</p>
          {!hideText && (
            <p className="en speech-words">
              {result.words.map((w, i) => <span key={i}><span className={w.ok ? 'speech-ok' : 'speech-miss'}>{w.word}</span>{' '}</span>)}
            </p>
          )}
          {!hideText && <p className="muted">Ouvi: “{result.heard}”</p>}
        </div>
      )}

      {feedback && (
        <div className="speech-result" aria-live="polite">
          <p className="speech-score">{feedback.score}% <small className="muted">pela IA</small></p>
          {feedback.summary && <p>{feedback.summary}</p>}
          {!hideText && misses.length > 0 && (
            <ul className="speech-tips">
              {misses.map((w, i) => (
                <li key={i}><strong>{w.word}</strong>{w.heard && <> · soou “{w.heard}”</>}{w.tip && <> · diga <em>{w.tip}</em></>}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {revealed && attempts.length > 0 && <p className="muted">Última fala: {last}% · melhor: {best}%</p>}
    </>
  );
}
