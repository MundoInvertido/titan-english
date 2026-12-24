import {useEffect, useMemo, useRef, useState} from 'react';
import {Mic, RotateCcw, Square, Turtle, Volume2} from 'lucide-react';
import {askFeedback, listen, listenMode, markRemoteDown, markSpeechNoticeSeen, remoteScoring, saveAttempt, speechNoticeSeen, speechSupport, toWav, transcribe, watchAttempts, type Attempt, type Feedback} from '../data/speech';
import {bestAlternative, nearlyPerfect, normalizeWords, scoreBand} from '../domain/speech.mjs';
import {chunks, findLinks} from '../domain/linking.mjs';
import type {ProvidersDoc} from '../data/providers';
import type {Card} from '../data/cards';
import {cardAudio} from '../data/card-audio';
import {browserSay} from '../data/browser-voice';

type Status = 'ok' | 'near' | 'miss';
interface Word {word: string; ok: boolean; status: Status; heard: string}
interface Result {heard: string; score: number; words: Word[]; extra: string[]}

const BARS = 24;

/** Barras que acompanham o volume do microfone. Sem nível (só reconhecimento), ficam baixas e paradas. */
function VoiceBars({levels}: {levels: number[]}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = canvas.current;
    const ctx = c?.getContext('2d');
    if (!c || !ctx) return;
    const ratio = devicePixelRatio || 1;
    const w = c.clientWidth, h = c.clientHeight;
    if (c.width !== w * ratio) { c.width = w * ratio; c.height = h * ratio; }
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = getComputedStyle(c).color;
    const gap = 3, bw = (w - gap * (BARS - 1)) / BARS;
    for (let i = 0; i < BARS; i++) {
      const v = levels[levels.length - BARS + i] ?? 0;
      const bh = Math.max(3, v * h);
      ctx.beginPath();
      ctx.roundRect(i * (bw + gap), (h - bh) / 2, bw, bh, bw / 2);
      ctx.fill();
    }
  }, [levels]);
  return <canvas ref={canvas} className="voice-bars" aria-hidden="true" />;
}

/** Nota em anel, na cor da faixa. */
function ScoreRing({score, label}: {score: number; label?: string}) {
  const r = 40, length = 2 * Math.PI * r;
  return (
    <div className={`score-ring band-${scoreBand(score)}`} role="img" aria-label={`Nota ${score} de 100`}>
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r={r} className="ring-track" />
        <circle cx="50" cy="50" r={r} className="ring-fill" strokeDasharray={`${(score / 100) * length} ${length}`} transform="rotate(-90 50 50)" />
      </svg>
      <span><strong>{score}</strong>{label && <small>{label}</small>}</span>
    </div>
  );
}

/** Bipe curto e vibração ao acertar. */
function cheer() {
  try {
    const ctx = new AudioContext();
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.frequency.value = 880;
    gain.gain.setValueAtTime(0.06, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.12);
    osc.connect(gain).connect(ctx.destination);
    osc.start(); osc.stop(ctx.currentTime + 0.12);
    osc.onended = () => void ctx.close();
  } catch { /* sem áudio: só a vibração */ }
  navigator.vibrate?.(30);
}

function sayWord(text: string, rate: number) {
  cardAudio.stop();
  browserSay(text.replace(/[^\p{L}\p{N}'’\s-]/gu, '').trim(), {rate});
}

/** Texto com *ênfase* e **negrito** simples, como as notas das ligações. */
function Marked({text}: {text: string}) {
  return <>{text.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/).map((part, i) =>
    part.startsWith('**') ? <strong key={i}>{part.slice(2, -2)}</strong> : part.startsWith('*') ? <em key={i}>{part.slice(1, -1)}</em> : part)}</>;
}

const bare = (w: string) => w.replace(/^[^\p{L}\p{N}']+|[^\p{L}\p{N}']+$/gu, '');

/** IPA de cada palavra, quando o IPA do card tem o mesmo número de palavras da frase. */
function ipaWords(ipa: string, count: number): string[] | null {
  const parts = ipa.replace(/^\/|\/$/g, '').replace(/[,.;:!?]/g, '').trim().split(/\s+/).filter(Boolean);
  return parts.length === count ? parts : null;
}

/** Ouvir, Falar e a nota da fala. Montado com `key={card.id}`: trocar de card desmonta e para tudo. */
/** `onScore`: quem usa fora dos cards (prática da lição) recebe a nota e nada vai para o histórico do card. */
export function Speak({card, providers, revealed, hideText, cheer: cheerOn, onScore}: {
  card: Pick<Card, 'id' | 'front' | 'ipa' | 'pronunciation'>; providers: ProvidersDoc; revealed: boolean; hideText: boolean; cheer: boolean;
  onScore?: (score: number) => void;
}) {
  const support = useMemo(speechSupport, []);
  const browserMode = useMemo(listenMode, []);
  const [remote, setRemote] = useState(() => remoteScoring(providers));
  const mode = remote ? 'record' : browserMode;
  const [phase, setPhase] = useState<'idle' | 'listening' | 'recording' | 'analyzing'>('idle');
  const [result, setResult] = useState<Result | null>(null);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [error, setError] = useState('');
  const [notice] = useState(() => !speechNoticeSeen());
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [levels, setLevels] = useState<number[]>([]);
  const [open, setOpen] = useState<number | null>(null);
  const [sessionBest, setSessionBest] = useState(0);
  const control = useRef<{stop: () => void; cancel: () => void} | null>(null);
  const alive = useRef(true);
  const panel = useRef<HTMLDivElement>(null);
  const empty = normalizeWords(card.front).length === 0;
  const blobUrl = useMemo(() => (blob ? URL.createObjectURL(blob) : ''), [blob]);
  const live = phase === 'listening' || phase === 'recording';
  const linking = useMemo(() => findLinks(card.front), [card.front]);
  const joined = useMemo(() => chunks(card.front), [card.front]);

  // Ao trocar de card, solta o microfone na hora: ele não pode ouvir nem segurar o áudio do próximo.
  useEffect(() => () => { alive.current = false; control.current?.cancel(); }, []);
  useEffect(() => () => { if (blobUrl) URL.revokeObjectURL(blobUrl); }, [blobUrl]);
  useEffect(() => (revealed ? watchAttempts(card.id, setAttempts) : undefined), [card.id, revealed]);
  useEffect(() => {
    if (open === null) return;
    const onDown = (e: PointerEvent) => { if (!(e.target as HTMLElement).closest('.word-panel, .speech-word')) setOpen(null); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(null); };
    addEventListener('pointerdown', onDown); addEventListener('keydown', onKey);
    return () => { removeEventListener('pointerdown', onDown); removeEventListener('keydown', onKey); };
  }, [open]);

  function scored(r: Result, method: Attempt['method']) {
    setResult(r);
    setSessionBest(b => Math.max(b, r.score));
    if (onScore) onScore(r.score); else saveAttempt(card.id, r.score, method);
    if (cheerOn && r.score >= 90) cheer();
  }

  async function explain(audio: Blob, record: boolean) {
    setPhase('analyzing'); setError('');
    try {
      const fb = await askFeedback(providers, await toWav(audio), card);
      if (!alive.current) return;
      setFeedback(fb);
      if (record) { if (onScore) onScore(fb.score); else saveAttempt(card.id, fb.score, 'ai'); }
    } catch (e) {
      if (alive.current) setError((e as Error).message || 'Não consegui analisar a fala.');
    } finally {
      if (alive.current) setPhase('idle');
    }
  }

  const onLevel = (level: number) => { if (alive.current) setLevels(l => [...l.slice(-(BARS - 1)), level]); };

  function start() {
    if (live) { control.current?.stop(); return; }
    if (phase !== 'idle' || empty) return;
    if (!support.recognition && !support.recording) { setError('Este navegador não consegue gravar nem reconhecer a voz.'); return; }
    markSpeechNoticeSeen();
    cardAudio.stop(); // o microfone não pode ouvir o áudio do card
    setError(''); setResult(null); setFeedback(null); setBlob(null); setOpen(null); setLevels([]); setPhase('listening');
    control.current = listen({
      onLevel,
      onDone: heard => {
        if (!alive.current) return;
        control.current = null;
        setPhase('idle');
        setBlob(heard.blob);
        if (remote && heard.blob) void scoreRemote(heard.blob);
        else if (heard.alternatives.length) scored(bestAlternative(card.front, heard.alternatives) as Result, 'browser');
        else if (heard.blob) void explain(heard.blob, true);
      },
      onError: msg => { if (!alive.current) return; control.current = null; setPhase('idle'); setError(msg); }
    }, mode);
  }

  async function scoreRemote(audio: Blob) {
    setPhase('analyzing');
    try {
      const {text, via} = await transcribe(providers, audio);
      if (!alive.current) return;
      scored(bestAlternative(card.front, [text]) as Result, via === 'openai' ? 'openai' : 'ai');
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

  /** Com o reconhecimento do navegador a nota não traz gravação; para a IA é preciso uma segunda fala, só gravada. */
  function recordForAi() {
    if (phase !== 'idle') return;
    setError(''); setLevels([]); setPhase('recording');
    control.current = listen({
      onLevel,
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
  const ipa = result ? ipaWords(card.ipa || '', result.words.length) : null;
  const picked = result && open !== null ? result.words[open] : null;
  const aligned = !!result && linking.words.length === result.words.length;
  const after = (i: number) => aligned && linking.links.some(l => l.start <= i && i < l.end);
  const link = aligned && open !== null ? linking.links.find(l => l.start <= open && open <= l.end) ?? null : null;
  const linkText = link ? linking.words.slice(link.start, link.end + 1).map(bare) : [];
  const verdict = result ? (result.score === 100 ? 'Perfeito!' : nearlyPerfect(result.words) ? 'Quase perfeito' : '') : '';

  return (
    <>
      <div className="row">
        <button className={`btn quiet${live ? ' speech-live' : ''}`} onClick={start} disabled={empty || phase === 'analyzing'} aria-pressed={live} title="Atalho F">
          {live ? <><Square size={14} aria-hidden="true" />Parar</>
            : result || feedback ? <><RotateCcw size={14} aria-hidden="true" />Tentar de novo</>
            : <><Mic size={14} aria-hidden="true" />Falar</>}
        </button>
        {blobUrl && phase === 'idle' && (
          <button className="btn quiet" onClick={() => void new Audio(blobUrl).play().catch(() => {})}><Volume2 size={14} aria-hidden="true" />Ouvir minha voz</button>
        )}
        {phase === 'idle' && !feedback && (blob || (result && mode === 'recognize' && support.recording)) && (
          <button className="btn quiet" onClick={() => (blob ? void explain(blob, !result) : recordForAi())}>Por que errei?</button>
        )}
      </div>

      {!hideText && joined.length > 0 && (
        <p className="muted speech-links">
          Junto:{' '}
          {joined.map((c, i) => (
            <span key={i}>
              <button className="speech-chunk" onClick={() => sayWord(c.text, 0.9)} title="Ouvir o trecho">{c.text.split(' ').join('‿')}</button>
              {i < joined.length - 1 && ' · '}
            </span>
          ))}
        </p>
      )}
      {notice && (
        <p className="muted speech-note">
          {remote
            ? 'Ao tocar em Falar, a sua voz é gravada e enviada à OpenAI (ou ao Gemini, se ela falhar) para a nota.'
            : support.recognition
            ? 'Ao tocar em Falar, a sua voz é enviada ao serviço de reconhecimento do navegador (o Google, no Chrome).'
            : 'Este navegador não reconhece voz: a nota virá do Gemini e usa a cota de IA.'}
        </p>
      )}
      {live && (
        <div className="speech-listening" role="status">
          <VoiceBars levels={levels} />
          <span className="muted">{phase === 'recording' ? 'Gravando para a IA… leia a frase de novo.' : mode === 'record' ? 'Gravando… paro sozinho quando você terminar.' : 'Ouvindo… leia a frase em voz alta.'}</span>
        </div>
      )}
      {phase === 'analyzing' && <p className="muted" role="status">{feedback || result || !remote ? 'Analisando a sua fala…' : 'Transcrevendo a sua fala…'}</p>}
      {error && <p className="notice" role="alert">{error}</p>}

      {result && (
        <div className="speech-result" aria-live="polite">
          <div className="speech-head">
            <ScoreRing score={result.score} />
            <div>
              {verdict && <p className="speech-verdict">{verdict}</p>}
              {sessionBest > result.score && <p className="muted">Melhor agora: {sessionBest}%</p>}
            </div>
          </div>
          {!hideText && (
            <p className="en speech-words">
              {result.words.map((w, i) => (
                <span key={i}>
                  <button className={`speech-word speech-${w.status}${open === i ? ' is-open' : ''}`} onClick={() => setOpen(open === i ? null : i)} aria-expanded={open === i}>{w.word}</button>{after(i) ? <span className="speech-tie" aria-hidden="true">‿</span> : ' '}
                </span>
              ))}
            </p>
          )}
          {!hideText && picked && (
            <div className="word-panel" ref={panel}>
              <p><strong>{picked.word.replace(/[^\p{L}\p{N}'’-]/gu, '')}</strong>{ipa && <span className="muted"> /{ipa[open!]}/</span>}</p>
              <p className="muted">
                {picked.status === 'ok' ? 'Certa.' : picked.heard ? <>Soou como: <em>{picked.heard}</em></> : 'Não ouvi esta palavra.'}
              </p>
              <div className="row">
                <button className="btn quiet" onClick={() => sayWord(picked.word, 0.9)}><Volume2 size={14} aria-hidden="true" />Ouvir</button>
                <button className="btn quiet" onClick={() => sayWord(picked.word, 0.5)}><Turtle size={14} aria-hidden="true" />Devagar</button>
              </div>
              {link && (
                <>
                  <p className="speech-link-note"><strong>{linkText.join('‿')}</strong> · <Marked text={link.note} /></p>
                  <div className="row">
                    <button className="btn quiet" onClick={() => sayWord(linkText.join(' '), 0.9)}><Volume2 size={14} aria-hidden="true" />Ouvir o trecho</button>
                    <button className="btn quiet" onClick={() => sayWord(linkText.join(' '), 0.75)}><Turtle size={14} aria-hidden="true" />Trecho devagar</button>
                  </div>
                </>
              )}
            </div>
          )}
          {!hideText && <p className="muted">Ouvi: “{result.heard}”{!picked && ' · toque numa palavra para ver o detalhe'}</p>}
        </div>
      )}

      {feedback && (
        <div className="speech-result" aria-live="polite">
          <div className="speech-head">
            <ScoreRing score={feedback.score} label="IA" />
            {feedback.summary && <p>{feedback.summary}</p>}
          </div>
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
