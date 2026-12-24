import {useEffect, useId, useRef, useState} from 'react';
import {Check, Mic, Play, RotateCcw, Square, Volume2, X} from 'lucide-react';
import type {TextDoc} from '../data/texts';
import type {ProvidersDoc} from '../data/providers';
import {correctAnswerWithLlm, type Correction} from '../data/llm';
import {createAnswerCard} from '../data/answer';
import {listen, remoteScoring, speechSupport, transcribe} from '../data/speech';
import {browserSay, stopBrowserVoice} from '../data/browser-voice';
import {HearWords} from './HearWords';
import {changedWords} from '../domain/answer.mjs';

export type AnswerQuestion = {en: string; pt?: string; t: number} | {pending: true; t: number};

/** Painel "Sua vez": o usuário responde em inglês (fala ou texto) e a IA mostra como um nativo diria. */
export function AnswerVideo({text, question, error: questionError = '', providers, source = 'video', chapter, onReplay, onContinue, onClose = onContinue, onQuiet, correct = correctAnswerWithLlm, saveCard = createAnswerCard}: {
  text: TextDoc; question: AnswerQuestion; error?: string; providers: ProvidersDoc;
  source?: 'video' | 'text';
  /** Só nos livros: o capítulo da pergunta, para a origem do card. */
  chapter?: string;
  onReplay: () => void; onContinue: () => void;
  /** X e Esc; sem ela, o mesmo que Continuar. */
  onClose?: () => void;
  /** No texto, a voz do leitor precisa calar: o microfone vai abrir ou a correção vai ser lida. */
  onQuiet?: () => void;
  /** Trocáveis na prévia sem login. */
  correct?: typeof correctAnswerWithLlm; saveCard?: typeof createAnswerCard;
}) {
  const [answer, setAnswer] = useState('');
  const [intent, setIntent] = useState('');
  const [result, setResult] = useState<{answer: string; c: Correction} | null>(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [listening, setListening] = useState(false);
  const [saved, setSaved] = useState(false);
  const stopListen = useRef<(() => void) | null>(null);
  const titleId = useId();
  const onText = source === 'text';
  const ready = !('pending' in question);
  const q = ready ? question as {en: string; pt?: string; t: number} : null;

  // O leitor redesenha com frequência (nova função a cada vez): o Esc lê a mais recente por ref, e o microfone
  // só fecha quando o painel sai da tela.
  const closeRef = useRef(onClose);
  closeRef.current = () => { stopBrowserVoice(); onClose(); };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') closeRef.current(); };
    addEventListener('keydown', onKey);
    return () => { removeEventListener('keydown', onKey); stopListen.current?.(); };
  }, []);

  // Pergunta nova: começa do zero.
  useEffect(() => { setAnswer(''); setIntent(''); setResult(null); setError(''); setSaved(false); }, [q?.en]);

  function speak() {
    if (listening) { stopListen.current?.(); return; }
    const remote = remoteScoring(providers);
    if (!remote && !speechSupport().recognition) { setError('Este navegador não reconhece a voz. Digite a resposta.'); return; }
    setError(''); setListening(true);
    onQuiet?.();
    const ctl = listen({
      onDone: async heard => {
        stopListen.current = null; setListening(false);
        let said = heard.alternatives[0] ?? '';
        if (remote && heard.blob) {
          setBusy('Transcrevendo…');
          try { said = (await transcribe(providers, heard.blob)).text; } catch (e) { setError((e as Error).message); }
          finally { setBusy(''); }
        }
        if (said.trim()) setAnswer(a => (a.trim() ? `${a.trim()} ${said.trim()}` : said.trim()));
        else setError('Não entendi. Tente de novo mais perto do microfone.');
      },
      onError: msg => { stopListen.current = null; setListening(false); setError(msg); }
    }, remote ? 'record' : 'recognize');
    stopListen.current = ctl.stop;
  }

  async function check() {
    if (!q || !answer.trim()) return;
    setError(''); setBusy('Corrigindo…'); setSaved(false);
    try {
      const c = await correct({question: q.en, answer: answer.trim(), intent, title: text.title, kind: source}, providers);
      setResult({answer: answer.trim(), c});
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(''); }
  }

  async function makeCard() {
    if (!q || !result) return;
    setError(''); setBusy('Criando o card…');
    try {
      await saveCard({textId: text.id, title: text.title, deckId: text.deckId, question: q.en, answer: result.answer,
        correction: result.c, ...(text.video ? {video: {id: text.video.id, t: q.t}} : {}), chapter, now: Date.now()});
      setSaved(true);
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(''); }
  }

  return (
    <div className="card answer-panel" role="dialog" aria-labelledby={titleId} onClick={e => e.stopPropagation()}>
      <div className="answer-head">
        <h3 id={titleId}>Sua vez</h3>
        <button className="icon" aria-label={onText ? 'Fechar e continuar a leitura' : 'Fechar e continuar o vídeo'} title="Fechar" onClick={() => { stopBrowserVoice(); onClose(); }}><X size={18} /></button>
      </div>
      {!q && !questionError && <p className="muted" role="status">Criando uma pergunta sobre o {onText ? 'parágrafo' : 'trecho'}…</p>}
      {questionError && <p className="error" role="alert">{questionError}</p>}
      {questionError && onText && <div className="row"><button className="btn primary" onClick={() => { stopBrowserVoice(); onContinue(); }}>Continuar</button></div>}
      {q && (
        <>
          <div className="answer-question">
            <HearWords words={q.en} className="answer-q" disabled={listening} onQuiet={onQuiet} />
            {q.pt && <p className="muted">{q.pt}</p>}
            <button className="btn quiet" onClick={() => { stopBrowserVoice(); onReplay(); }} disabled={onText && listening}><Play size={16} aria-hidden="true" />{onText ? 'Ouvir o trecho' : 'Ouvir no vídeo'}</button>
          </div>
          {!result && (
            <form className="answer-form" onSubmit={e => { e.preventDefault(); void check(); }}>
              <label>Sua resposta em inglês
                <textarea rows={2} value={answer} onChange={e => setAnswer(e.target.value)} placeholder="Fale ou digite" />
              </label>
              <label><span>O que você queria dizer <span className="muted">(português, opcional)</span></span>
                <input value={intent} onChange={e => setIntent(e.target.value)} />
              </label>
              <div className="row">
                <button type="button" className="btn" onClick={speak} aria-pressed={listening} disabled={Boolean(busy)}>
                  {listening ? <><Square size={16} aria-hidden="true" />Parar</> : <><Mic size={16} aria-hidden="true" />Falar</>}
                </button>
                <button type="submit" className="btn primary" disabled={!answer.trim() || Boolean(busy) || listening}>Corrigir</button>
                {listening && <span className="muted" role="status">Ouvindo…</span>}
              </div>
            </form>
          )}
          {result && (
            <div className="answer-result">
              <p className="muted">Você disse</p>
              <p className="en">{result.answer}</p>
              {result.c.ok ? (
                <p className="answer-ok"><Check size={16} aria-hidden="true" />Está natural.</p>
              ) : (
                <>
                  <p className="muted">Um nativo diria</p>
                  <HearWords className="answer-natural" onQuiet={onQuiet}
                    words={changedWords(result.answer, result.c.natural).map(w => ({word: w.word, className: w.changed ? 'is-changed' : ''}))} />
                  {result.c.changes.length > 0 && (
                    <ul className="answer-changes">
                      {result.c.changes.map((ch, i) => (
                        <li key={i}>{ch.from && <><s>{ch.from}</s> → </>}<strong>{ch.to}</strong>{ch.why && <span className="muted"> — {ch.why}</span>}</li>
                      ))}
                    </ul>
                  )}
                </>
              )}
              {result.c.pt && <p className="muted">{result.c.pt}</p>}
              <div className="row">
                <button className="btn quiet" onClick={() => { onQuiet?.(); browserSay(result.c.natural); }}><Volume2 size={16} aria-hidden="true" />Ouvir</button>
                <button className="btn quiet" onClick={() => { setResult(null); setSaved(false); }}><RotateCcw size={16} aria-hidden="true" />Tentar de novo</button>
                <button className="btn" onClick={makeCard} disabled={saved || Boolean(busy) || !result.c.pt}>{saved ? 'Card criado ✓' : 'Criar card'}</button>
                <button className="btn primary" onClick={() => { stopBrowserVoice(); onContinue(); }}>{onText ? 'Continuar' : 'Continuar o vídeo'}</button>
              </div>
            </div>
          )}
        </>
      )}
      {busy && <p className="muted" role="status">{busy}</p>}
      {error && <p className="error" role="alert">{error}</p>}
    </div>
  );
}
