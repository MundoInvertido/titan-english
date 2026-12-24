import {useEffect, useMemo, useRef, useState} from 'react';
import {Highlighter, Maximize2, Mic, MicOff, Minimize2, RotateCcw, Star, X} from 'lucide-react';
import {SenseOf} from './QuickSense';
import {spotIn} from '../domain/quick-translate.mjs';
import {addHighlightTo, type Highlight, type TextDoc} from '../data/texts';
import type {ProvidersDoc} from '../data/providers';
import {listenContinuous} from '../data/speech';
import {heardIn, karaokeAverage, scoreVerse, verseWindows} from '../domain/karaoke.mjs';
import {rank} from '../domain/music-score.mjs';
import {VideoPlayer, type Seek} from './VideoPlayer';

type Word = {word: string; status: 'ok' | 'near' | 'miss'};
type Scored = {score: number; words: Word[]; missed: {start: number; end: number; word: string}[]};
interface Segment { from: number; to: number; text: string }

/** Verso cantado: cada palavra na cor do resultado (certa, quase, faltou), como no Falar. */
const sungVerse = (r: Scored) => r.words.map((w, k) => <span key={k}>{k ? ' ' : ''}<span className={`speech-${w.status}`}>{w.word}</span></span>);

/**
 * Karaokê com nota: o vídeo toca do começo sem pausas, o microfone fica ouvindo e cada verso ganha nota
 * (comparação do Falar) quando passa a janela dele. No fim, a média e as palavras que faltaram para grifar.
 */
export function MusicKaraoke({text, verses, starts, highlights, providers, onExit}: {
  text: TextDoc; verses: string[]; starts: number[]; highlights: Highlight[]; providers: ProvidersDoc; onExit: () => void;
}) {
  const [phase, setPhase] = useState<'singing' | 'result'>('singing');
  /** Nota por verso: undefined = ainda não avaliado; null = verso sem palavras. */
  const [scores, setScores] = useState<(Scored | null | undefined)[]>(() => verses.map(() => undefined));
  const [index, setIndex] = useState(-1);
  const [micOn, setMicOn] = useState(false);
  const [micError, setMicError] = useState('');
  const [live, setLive] = useState('');
  const [seek, setSeek] = useState<Seek | null>(null);
  const [pause, setPause] = useState(0);
  const [fullscreen, setFullscreen] = useState(false);
  const [marked, setMarked] = useState<Record<string, string>>({});
  const now = useRef(0);
  const segments = useRef(new Map<string, Segment>());
  const mic = useRef<{stop: () => void} | null>(null);
  const windows = useMemo(() => verseWindows(starts), [starts]);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;

  const scoreAt = (i: number) => scoreVerse(verses[i], heardIn([...segments.current.values()], windows[i])) as Scored | null;

  useEffect(() => {
    const m = listenContinuous({
      onResult: (key, said, final) => {
        const seg = segments.current.get(key);
        // O primeiro pedaço chega um pouco depois de a voz começar.
        if (seg) { seg.to = now.current; seg.text = said; } else segments.current.set(key, {from: now.current - 0.5, to: now.current, text: said});
        setLive(final ? '' : said);
      },
      onState: setMicOn,
      onError: setMicError
    });
    if (!m) setMicError('Este navegador não reconhece a voz. Use o Chrome ou o Edge para cantar com nota.');
    mic.current = m;
    setSeek({start: 0, end: null, loop: false, n: 1});
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const fs = () => setFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', fs);
    return () => {
      m?.stop();
      document.body.style.overflow = prev;
      document.removeEventListener('fullscreenchange', fs);
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  function onTime(sec: number) {
    if (phaseRef.current !== 'singing') return;
    now.current = sec;
    let i = -1;
    while (i + 1 < starts.length && starts[i + 1] <= sec) i++;
    setIndex(i);
    setScores(prev => {
      if (!prev.some((s, k) => s === undefined && windows[k].to <= sec)) return prev;
      return prev.map((s, k) => (s === undefined && windows[k].to <= sec ? scoreAt(k) : s));
    });
    if (sec >= windows[windows.length - 1].to) finish();
  }

  function onPlayingChange(playing: boolean) {
    if (!playing && phaseRef.current === 'singing' && now.current >= starts[starts.length - 1] + 2) finish();
  }

  function finish() {
    if (phaseRef.current !== 'singing') return;
    phaseRef.current = 'result';
    mic.current?.stop();
    setPause(n => n + 1);
    // Versos já começados e ainda sem nota entram com o que foi ouvido até aqui; os que não tocaram ficam de fora.
    setScores(prev => prev.map((s, k) => (s === undefined && starts[k] <= now.current ? scoreAt(k) : s)));
    setPhase('result');
  }

  function toggleFullscreen() {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else document.documentElement.requestFullscreen?.().catch(() => {});
  }

  async function highlight(para: number, m: {start: number; end: number}) {
    const key = `${para}:${m.start}`;
    try {
      await addHighlightTo(text.id, 0, para, m.start, m.end, verses[para], highlights, providers);
      setMarked(x => ({...x, [key]: 'Grifado'}));
    } catch (e) {
      const msg = (e as Error).message;
      setMarked(x => ({...x, [key]: msg.includes('já está grifado') ? 'Já grifado' : msg}));
    }
  }

  const done = scores.map(s => (s ? s.score : null));
  const avg = karaokeAverage(done);
  const scoredCount = scores.filter(s => s).length;
  const player = <VideoPlayer videoId={text.video!.id} seek={seek} pause={pause} onTime={onTime} onPlayingChange={onPlayingChange} />;

  if (phase === 'result') {
    const grade = rank(avg / 100);
    const toTrain = scores.map((s, i) => ({s, i})).filter((x): x is {s: Scored; i: number} => !!x.s && x.s.score < 80);
    return (
      <div className="music-game">
        <div className="music-summary">
          <div className={`music-grade grade-${grade.grade}`} aria-label={`Nota ${grade.grade}`}>{grade.grade}</div>
          <div className="music-stars" aria-label={`${grade.stars} de 3 estrelas`}>
            {[1, 2, 3].map(n => <Star key={n} size={26} className={n <= grade.stars ? 'on' : ''} aria-hidden="true" />)}
          </div>
          <dl className="music-stats">
            <div><dt>Nota média</dt><dd>{avg}</dd></div>
            <div><dt>Versos cantados</dt><dd>{scoredCount}</dd></div>
            <div><dt>Versos 80+</dt><dd>{scores.filter(s => s && s.score >= 80).length}</dd></div>
          </dl>
        </div>
        {!scoredCount && <p className="muted">Nenhum verso chegou a ser avaliado.</p>}
        {toTrain.length > 0 && (
          <>
            <span className="home-card-label">Versos para treinar</span>
            <ul className="text-list music-misses">
              {toTrain.map(({s, i}) => (
                <li key={i} className="music-karaoke-miss">
                  <span className="text-title">{sungVerse(s)} <span className="muted">· {s.score}</span></span>
                  {s.missed.length > 0 && (
                    <span className="music-karaoke-words">
                      {s.missed.map(m => {
                        const key = `${i}:${m.start}`;
                        return marked[key]
                          ? <span key={key} className="muted">{m.word}: {marked[key]}<SenseOf spot={spotIn(verses[i], m.start, m.end)} /></span>
                          : <button key={key} className="btn" onClick={() => void highlight(i, m)}><Highlighter size={16} aria-hidden="true" />{m.word}</button>;
                      })}
                    </span>
                  )}
                </li>
              ))}
            </ul>
            <p className="muted hint">Toque numa palavra para grifá-la. Os grifos vão para o Preparar, onde viram cards.</p>
          </>
        )}
        {scoredCount > 0 && !toTrain.length && <p className="muted">Todos os versos com 80 ou mais. Muito bem!</p>}
        <div className="row">
          <button className="btn primary" onClick={onExit}><RotateCcw size={16} aria-hidden="true" />Voltar</button>
        </div>
      </div>
    );
  }

  return (
    <div className="music-game stage music-karaoke">
      <div className="music-hud">
        <div className="music-scoreboard">
          <span className="music-points" aria-label={`Nota média ${avg}`}>{scoredCount ? avg : '—'}</span>
          <span className="muted">nota média</span>
          <span className={'music-mic' + (micOn ? ' on' : '')} role="status">
            {micOn ? <Mic size={16} aria-hidden="true" /> : <MicOff size={16} aria-hidden="true" />}{micOn ? 'Ouvindo' : 'Microfone parado'}
          </span>
        </div>
        <div className="music-bar">
          <span className="muted">{index < 0 ? 'A música vai começar… cante junto!' : `Verso ${index + 1} de ${verses.length}`}</span>
        </div>
        <div className="music-progress" role="progressbar" aria-label="Progresso da música" aria-valuemin={0} aria-valuemax={verses.length} aria-valuenow={index + 1}>
          <span style={{width: `${100 * (index + 1) / verses.length}%`}} />
        </div>
      </div>
      {player}
      {micError && <p className="error" role="alert">{micError}</p>}
      <ol className="music-lyrics" aria-live="polite">
        {index < 0 && <li className="music-line current muted">♪</li>}
        {[-2, -1, 0, 1, 2].map(d => index + d).filter(i => i >= 0 && i < verses.length).map(i => {
          const s = scores[i];
          return (
            <li key={i} className={'music-line ' + (i === index ? 'current' : i < index ? 'past' : 'next')}>
              {s ? <>{sungVerse(s)} <span className={'music-verse-score ' + (s.score >= 80 ? 'good' : s.score >= 60 ? 'mid' : 'low')}>{s.score}</span></> : verses[i]}
            </li>
          );
        })}
      </ol>
      <p className="muted music-live" aria-hidden="true">{live ? `“${live}”` : ' '}</p>
      <div className="music-controls" role="toolbar" aria-label="Controles do karaokê">
        <span className="grow" />
        {document.fullscreenEnabled && (
          <button className="music-ctl icon" onClick={toggleFullscreen} aria-label={fullscreen ? 'Sair da tela cheia' : 'Tela cheia'} title={fullscreen ? 'Sair da tela cheia' : 'Tela cheia'}>
            {fullscreen ? <Minimize2 size={18} aria-hidden="true" /> : <Maximize2 size={18} aria-hidden="true" />}<span className="short" aria-hidden="true">Tela</span>
          </button>
        )}
        <button className="music-ctl exit" onClick={finish}><X size={18} aria-hidden="true" /><span>Terminar</span></button>
      </div>
    </div>
  );
}
