import {useEffect, useMemo, useRef, useState} from 'react';
import {Heart, Highlighter, Play, RotateCcw, SkipForward, X} from 'lucide-react';
import {addHighlightTo, loadPartsWithTimes, type Highlight, type LevelId, type TextDoc} from '../data/texts';
import {saveBest, saveOffset, saveTop} from '../data/music';
import type {ProvidersDoc} from '../data/providers';
import {VideoPlayer, type Seek} from './VideoPlayer';
import {buildBlanks, choicesFor, isRight, LEVELS, typedComplete, verseAt, waitHere, wordsIn} from '../domain/lyrics-game.mjs';
import {bonusProgress, drainLife, newScore, scoreAnswer} from '../domain/music-score.mjs';

interface Blank { para: number; start: number; end: number; word: string }
/** `late` = acertou depois de errar a mesma lacuna (conta como palavra que faltou). */
type Status = 'pending' | 'right' | 'wrong' | 'late';
type Mode = 'choice' | 'type';

const LEVEL_KEY = 'titan-music-level';
const MODE_KEY = 'titan-music-mode';
const LIFE_KEY = 'titan-music-life';
const savedLevel = (): LevelId => (LEVELS.some(l => l.id === localStorage.getItem(LEVEL_KEY)) ? localStorage.getItem(LEVEL_KEY) as LevelId : 'medium');
const savedMode = (): Mode => (localStorage.getItem(MODE_KEY) === 'type' ? 'type' : 'choice');
const pct = (right: number, wrong: number) => Math.round(100 * right / Math.max(1, right + wrong));

/** Jogo da letra: o vídeo toca e pausa no fim do verso com lacuna até a resposta (nunca trava o player). */
export function MusicGame({text, highlights, providers, load = loadPartsWithTimes}: {
  text: TextDoc; highlights: Highlight[]; providers: ProvidersDoc;
  /** Carrega partes e tempos crus (a prévia sem login troca por dados locais). */
  load?: typeof loadPartsWithTimes;
}) {
  const [verses, setVerses] = useState<string[] | null>(null);
  const [rawStarts, setRawStarts] = useState<number[] | null>(null);
  const [loadError, setLoadError] = useState('');
  const [level, setLevel] = useState<LevelId>(savedLevel);
  const [mode, setMode] = useState<Mode>(savedMode);
  const [lifeOn, setLifeOn] = useState(() => localStorage.getItem(LIFE_KEY) !== 'off');
  const [score, setScore] = useState(newScore);
  /** Opções já erradas na lacuna ativa (ficam desativadas). */
  const [tried, setTried] = useState<string[]>([]);
  const [gain, setGain] = useState<{n: number; value: number} | null>(null);
  /** Fim de jogo visto: o usuário escolheu seguir treinando. */
  const [overSeen, setOverSeen] = useState(false);
  const [prevTop, setPrevTop] = useState(0);
  const [phase, setPhase] = useState<'setup' | 'playing' | 'result'>('setup');
  const [status, setStatus] = useState<Status[][]>([]);
  const [index, setIndex] = useState(-1);
  /** Último verso que já tocou: lacunas depois dele não contam no resultado. */
  const [reached, setReached] = useState(-1);
  const [waiting, setWaiting] = useState(false);
  const [flash, setFlash] = useState<string>('');
  const [typed, setTyped] = useState('');
  const [offset, setOffset] = useState(text.music?.offset ?? 0);
  const [seek, setSeek] = useState<Seek | null>(null);
  const [pause, setPause] = useState(0);
  const [marked, setMarked] = useState<Record<string, string>>({});
  /** Melhor resultado guardado antes desta partida (o resultado novo chega pelo banco logo depois de salvo). */
  const [prevBest, setPrevBest] = useState<{right: number; wrong: number} | undefined>(undefined);
  const overlay = phase === 'playing' && score.over && !overSeen;
  const now = useRef(0);
  const last = useRef(-1);
  /** Verso que o usuário mandou seguir pelo player sem responder: não pausa de novo. */
  const released = useRef(-1);
  const offsetTimer = useRef(0);
  /** O próprio jogo mandou tocar (resposta dada): não é o usuário seguindo pelo player. */
  const resuming = useRef(false);
  const flashTimer = useRef(0);

  useEffect(() => {
    let alive = true;
    load(text.id, 0).then(r => {
      if (!alive) return;
      setVerses(r.paragraphs[0] ?? []);
      const t = r.times[0];
      setRawStarts(t ? t.map(p => p.t[0]) : null);
    }).catch(e => alive && setLoadError((e as Error).message));
    return () => { alive = false; clearTimeout(offsetTimer.current); clearTimeout(flashTimer.current); };
  }, [text.id, load]);

  const blanks = useMemo<Blank[][]>(() => (verses ? buildBlanks(verses, level, text.id) : []), [verses, level, text.id]);
  /** Lacunas de cada nível nesta letra, para os cartões de nível ("48 palavras de 213"). */
  const perLevel = useMemo(() => Object.fromEntries(LEVELS.map(l => [l.id, verses ? buildBlanks(verses, l.id, text.id).flat().length : 0])), [verses, text.id]);
  const allWords = useMemo(() => (verses ?? []).flatMap(v => wordsIn(v).map(w => w.word)), [verses]);
  const starts = useMemo(() => (rawStarts ?? []).map(s => s + offset), [rawStarts, offset]);
  const live = useRef({blanks, status, starts, waiting, phase});
  live.current = {blanks, status, starts, waiting, phase};

  const pendingIn = (i: number, st = status) => (blanks[i] ?? []).some((_, k) => st[i]?.[k] === 'pending');
  const activeK = index >= 0 ? (blanks[index] ?? []).findIndex((_, k) => status[index]?.[k] === 'pending') : -1;
  const active = activeK >= 0 ? blanks[index][activeK] : null;
  const totals = useMemo(() => {
    let right = 0, wrong = 0, open = 0;
    status.forEach((v, i) => v.forEach(s => { if (s === 'right') right++; else if (s === 'wrong' || s === 'late') wrong++; else if (i <= reached) open++; }));
    return {right, wrong, open};
  }, [status, reached]);

  function start() {
    localStorage.setItem(LEVEL_KEY, level); localStorage.setItem(MODE_KEY, mode); localStorage.setItem(LIFE_KEY, lifeOn ? 'on' : 'off');
    setScore(newScore()); setTried([]); setGain(null); setOverSeen(false); setPrevTop(text.music?.top?.[level] ?? 0);
    setStatus(blanks.map(v => v.map(() => 'pending' as Status)));
    setPrevBest(text.music?.best?.[level]);
    setIndex(-1); setReached(-1); last.current = -1; released.current = -1; setWaiting(false); setMarked({}); setFlash('');
    setPhase('playing');
    setSeek(s => ({start: 0, end: null, loop: false, n: (s?.n ?? 0) + 1}));
  }

  function onTime(sec: number) {
    now.current = sec;
    const {phase: ph, starts: st, waiting: w, blanks: bl, status: ss} = live.current;
    if (ph !== 'playing' || w) return;
    const cur = verseAt(st, sec);
    const prev = last.current;
    const prevPending = prev >= 0 && (bl[prev] ?? []).some((_, k) => ss[prev]?.[k] === 'pending');
    // Fim natural do verso com lacuna (ou acabou de passar dele): pausa e espera a resposta.
    if (waitHere({starts: st, prev, cur, sec, prevPending, released: released.current})) {
      setPause(n => n + 1);
      setWaiting(true);
      return;
    }
    last.current = cur;
    setIndex(cur);
    setReached(r => Math.max(r, cur));
  }

  function resume() {
    resuming.current = true;
    setWaiting(false);
    setSeek(s => ({start: now.current, end: null, loop: false, n: (s?.n ?? 0) + 1}));
  }

  function award(kind: 'right' | 'retry' | 'wrong' | 'skip') {
    setScore(s => {
      const next = scoreAnswer(s, kind);
      if (next.points > s.points) setGain(g => ({n: (g?.n ?? 0) + 1, value: next.points - s.points}));
      return next;
    });
  }

  function mark(k: number, result: Status) {
    setTried([]);
    const next = status.map(v => [...v]);
    next[index][k] = result;
    setStatus(next);
    setTyped('');
    const done = !pendingIn(index, next);
    if (result === 'wrong') {
      setFlash(blanks[index][k].word);
      clearTimeout(flashTimer.current);
      flashTimer.current = window.setTimeout(() => { setFlash(''); if (done && live.current.waiting) resume(); }, 1200);
    } else if (done && waiting) resume();
  }

  function answer(value: string) {
    if (!active || flash || tried.includes(value)) return;
    const ok = isRight(value, active.word);
    if (mode === 'choice' && !ok) { setTried(t => [...t, value]); award('wrong'); return; }
    award(ok ? (tried.length ? 'retry' : 'right') : 'wrong');
    mark(activeK, ok ? (tried.length ? 'late' : 'right') : 'wrong');
  }

  function skip() {
    award('skip');
    mark(activeK, 'wrong');
  }

  // A vida só cai enquanto a música espera uma resposta.
  useEffect(() => {
    if (phase !== 'playing' || !waiting || !lifeOn || score.over) return;
    const id = window.setInterval(() => setScore(s => drainLife(s, 0.25)), 250);
    return () => clearInterval(id);
  }, [phase, waiting, lifeOn, score.over]);

  function repeatVerse() {
    const i = Math.max(0, index);
    setWaiting(false);
    last.current = i;
    released.current = -1;
    setSeek(s => ({start: Math.max(0, (starts[i] ?? 0) - 0.3), end: null, loop: false, n: (s?.n ?? 0) + 1}));
  }

  function changeOffset(value: number) {
    const v = Math.round(value * 20) / 20;
    setOffset(v);
    clearTimeout(offsetTimer.current);
    offsetTimer.current = window.setTimeout(() => { saveOffset(text.id, v).catch(() => {}); }, 600);
  }

  function finish() {
    setPause(n => n + 1);
    setWaiting(false);
    setPhase('result');
    const wrong = totals.wrong + totals.open;
    saveBest(text.id, level, {right: totals.right, wrong}).catch(() => {});
    saveTop(text.id, level, score.points).catch(() => {});
  }

  // Teclas 1–4 escolhem a opção (fora de campos de texto).
  const choices = useMemo(() => (active ? choicesFor(active.word, allWords, `${text.id}|${active.para}|${active.start}`) : []), [active, allWords, text.id]);
  useEffect(() => {
    if (phase !== 'playing' || mode !== 'choice') return;
    const on = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input, textarea')) return;
      const n = Number(e.key);
      if (n >= 1 && n <= choices.length && !overlay) { e.preventDefault(); answer(choices[n - 1]); }
    };
    addEventListener('keydown', on);
    return () => removeEventListener('keydown', on);
  });

  // Vídeo parou depois do último verso: mostra o resultado.
  function onPlayingChange(playing: boolean) {
    // Play no próprio player enquanto o jogo espera: o usuário quer seguir; a lacuna fica para trás.
    if (playing && live.current.waiting && !resuming.current) { released.current = last.current; setWaiting(false); }
    if (playing) resuming.current = false;
    if (!playing && live.current.phase === 'playing' && !live.current.waiting && starts.length && now.current >= starts[starts.length - 1] + 2) finish();
  }

  async function highlight(b: Blank) {
    const key = `${b.para}:${b.start}`;
    try {
      await addHighlightTo(text.id, 0, b.para, b.start, b.end, verses![b.para], highlights, providers);
      setMarked(m => ({...m, [key]: 'Grifado'}));
    } catch (e) {
      const msg = (e as Error).message;
      setMarked(m => ({...m, [key]: msg.includes('já está grifado') ? 'Já grifado' : msg}));
    }
  }

  if (loadError) return <p className="error" role="alert">{loadError}</p>;
  if (!verses) return <p className="muted">Carregando a letra…</p>;
  const video = text.video!;
  const player = <VideoPlayer videoId={video.id} seek={seek} pause={pause} onTime={onTime} onPlayingChange={onPlayingChange} />;

  if (!rawStarts) {
    return (
      <div className="music-game">
        {player}
        <p className="muted">Esta letra não tem tempos, então o jogo não funciona. Você pode estudá-la na aba Estudar ou <a href="#/musicas">colar um LRC numa nova música</a>.</p>
      </div>
    );
  }

  const totalBlanks = blanks.reduce((n, v) => n + v.length, 0);
  const misses = blanks.flatMap((v, i) => v.filter((_, k) => status[i]?.[k] === 'wrong' || status[i]?.[k] === 'late' || (i <= reached && status[i]?.[k] === 'pending')));
  const best = text.music?.best?.[level];
  const top = text.music?.top?.[level];

  return (
    <div className="music-game">
      {player}

      {phase === 'setup' && (
        <>
          <div className="music-levels" role="group" aria-label="Nível">
            {LEVELS.map((l, i) => (
              <button key={l.id} className={`music-level level-${i + 1}` + (level === l.id ? ' selected' : '')} aria-pressed={level === l.id} onClick={() => setLevel(l.id as LevelId)}>
                <strong>{l.label}</strong>
                <span>{perLevel[l.id]} palavras de {allWords.length}</span>
              </button>
            ))}
          </div>
          <div className="music-options" role="group" aria-label="Como responder">
            <button className={'btn' + (mode === 'choice' ? ' primary' : '')} aria-pressed={mode === 'choice'} onClick={() => setMode('choice')}>4 opções</button>
            <button className={'btn' + (mode === 'type' ? ' primary' : '')} aria-pressed={mode === 'type'} onClick={() => setMode('type')}>Digitar</button>
          </div>
          <div className="music-options" role="group" aria-label="Vida">
            <button className={'btn' + (lifeOn ? ' primary' : '')} aria-pressed={lifeOn} onClick={() => setLifeOn(true)}><Heart size={16} aria-hidden="true" />Com vida</button>
            <button className={'btn' + (!lifeOn ? ' primary' : '')} aria-pressed={!lifeOn} onClick={() => setLifeOn(false)}>Sem vida</button>
          </div>
          <p className="muted hint">{lifeOn ? 'A vida cai enquanto a música espera sua resposta e volta um pouco a cada acerto. Se acabar, a partida para de contar pontos.' : 'Sem pressa: a música espera o tempo que for preciso.'}</p>
          {(best || top) && <p className="muted">Neste nível: {top ? `recorde de ${top} pontos` : ''}{top && best ? ' · ' : ''}{best ? `melhor acerto ${pct(best.right, best.wrong)}%` : ''}</p>}
          <div className="row"><button className="btn primary" onClick={start}><Play size={16} aria-hidden="true" />Começar</button></div>
        </>
      )}

      {phase === 'playing' && (
        <>
          {overlay && (
            <div className="music-over" role="alertdialog" aria-labelledby="music-over-title">
              <strong id="music-over-title">Fim de jogo</strong>
              <p>A vida acabou. Você fez {score.points} pontos.</p>
              <div className="row">
                <button className="btn primary" onClick={start}><RotateCcw size={16} aria-hidden="true" />Tentar de novo</button>
                <button className="btn" autoFocus onClick={() => setOverSeen(true)}>Continuar treinando</button>
                <button className="btn quiet" onClick={finish}>Ver resultado</button>
              </div>
            </div>
          )}
          <div className="music-hud">
            <div className="music-scoreboard">
              <span className="music-points" aria-label={`${score.points} pontos`}>{String(score.points).padStart(5, '0')}{gain && <span key={gain.n} className="music-gain" aria-hidden="true">+{gain.value}</span>}</span>
              {lifeOn && (
                <span className={'music-life' + (score.life < 25 ? ' low' : '')} role="meter" aria-label="Vida" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(score.life)}>
                  <Heart size={16} aria-hidden="true" /><span className="music-life-bar"><span style={{width: `${score.life}%`}} /></span>
                </span>
              )}
              <span className="music-bonus" style={{'--fill': `${bonusProgress(score) * 100}%`} as React.CSSProperties} aria-label={`Bônus vezes ${score.multiplier}`} title="Bônus: sobe a cada 5 acertos seguidos">×{score.multiplier}</span>
            </div>
            <div className="music-bar">
              <span className="muted">{index < 0 ? 'A música vai começar…' : `Verso ${index + 1} de ${verses.length}`}{waiting ? ' · esperando sua resposta' : ''}</span>
              <span className="music-score" aria-live="polite"><span className="muted">Lacunas {totalBlanks}</span><span className="ok">✓ {totals.right}</span><span className="bad">✗ {totals.wrong}</span></span>
            </div>
            <div className="music-progress" role="progressbar" aria-label="Progresso da música" aria-valuemin={0} aria-valuemax={verses.length} aria-valuenow={index + 1}>
              <span style={{width: `${100 * (index + 1) / verses.length}%`}} />
            </div>
          </div>
          <ol className="music-lyrics" aria-live="polite" onClick={e => (e.currentTarget.querySelector('.music-inline') as HTMLInputElement | null)?.focus()}>
            {index < 0 && <li className="music-line current muted">♪</li>}
            {[-2, -1, 0, 1, 2].map(d => index + d).filter(i => i >= 0 && i < verses.length).map(i => (
              <li key={i} className={'music-line ' + (i === index ? 'current' : i < index ? 'past' : 'next')}>
                {renderVerse(verses[i], blanks[i] ?? [], status[i] ?? [], i === index ? activeK : -1, i === index && mode === 'type' && active && !flash ? (
                  <input className="music-inline" value={typed} style={{width: `${Math.max(3, active.word.length) + 1}ch`}}
                    onChange={e => { const v = e.target.value.replace(/\s/g, ''); setTyped(v); if (typedComplete(v, active.word)) answer(v); }}
                    onKeyDown={e => { if (e.key === 'Enter' && typed) { e.preventDefault(); answer(typed); } }}
                    aria-label="Palavra que falta" autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false} autoFocus />
                ) : null)}
              </li>
            ))}
          </ol>
          {flash && <p className="error" role="status">A palavra era: <strong>{flash}</strong></p>}
          {active && !flash && (mode === 'choice' ? (
            <div className="music-choices">
              {choices.map((c, i) => <button key={c + i} className={`music-choice choice-${i + 1}`} disabled={tried.includes(c)} onClick={() => answer(c)}><span className="music-key">{i + 1}</span>{c}</button>)}
            </div>
          ) : (
            <p className="muted hint music-type-hint">Digite a palavra direto no verso. Ela é conferida sozinha quando você completa as letras (Enter confere antes).</p>
          ))}
          <div className="music-bar">
            <div className="music-options">
              <button className="btn" onClick={repeatVerse}><RotateCcw size={16} aria-hidden="true" />Repetir verso</button>
              {active && !flash && <button className="btn quiet" onClick={skip}><SkipForward size={16} aria-hidden="true" />Pular</button>}
              <button className="btn quiet" onClick={finish}><X size={16} aria-hidden="true" />Terminar</button>
            </div>
            <div className="music-sync" role="group" aria-label="Sincronia da letra">
              <span className="muted">Letra {offset > 0 ? '+' : ''}{offset.toFixed(2).replace('.', ',')} s</span>
              <button className="btn quiet" onClick={() => changeOffset(offset - 0.5)} title="A letra está atrasada">−0,5 s</button>
              <button className="btn quiet" onClick={() => changeOffset(offset + 0.5)} title="A letra está adiantada">+0,5 s</button>
              <button className="btn quiet" onClick={() => changeOffset(now.current - (rawStarts[Math.max(0, index)] ?? 0))} title="Alinha o verso mostrado com o ponto atual do vídeo">O verso começa agora</button>
            </div>
          </div>
        </>
      )}

      {phase === 'result' && (
        <>
          <div className="music-bar">
            <strong className="music-final">{score.points} pontos</strong>
            <span className="muted">{pct(totals.right, totals.wrong + totals.open)}% de acerto</span>
            <span className="music-score"><span className="ok">✓ {totals.right}</span><span className="bad">✗ {totals.wrong + totals.open}</span></span>
          </div>
          {score.over && <p className="muted">A vida acabou no meio da música: os pontos pararam de contar ali.</p>}
          {score.points > prevTop && prevTop > 0 && <p className="ok">Novo recorde neste nível (antes: {prevTop} pontos).</p>}
          {prevTop > 0 && score.points <= prevTop && <p className="muted">Recorde neste nível: {prevTop} pontos.</p>}
          {prevBest && <p className="muted">Melhor acerto anterior neste nível: {pct(prevBest.right, prevBest.wrong)}%</p>}
          {misses.length > 0 ? (
            <>
              <div className="row deck-head">
                <span className="home-card-label">Palavras que faltaram</span>
                <button className="btn" onClick={async () => { for (const b of misses) if (!marked[`${b.para}:${b.start}`]) await highlight(b); }}><Highlighter size={16} aria-hidden="true" />Grifar todas</button>
              </div>
              <ul className="text-list music-misses">
                {misses.map(b => {
                  const key = `${b.para}:${b.start}`;
                  return (
                    <li key={key}>
                      <span className="text-title"><strong>{b.word}</strong><br /><span className="muted">{verses[b.para]}</span></span>
                      {marked[key] ? <span className="muted">{marked[key]}</span> : <button className="btn" onClick={() => void highlight(b)}><Highlighter size={16} aria-hidden="true" />Grifar</button>}
                    </li>
                  );
                })}
              </ul>
              <p className="muted hint">Os grifos vão para o Preparar, onde viram cards.</p>
            </>
          ) : totals.right ? <p className="muted">Nenhuma palavra errada. Tente um nível acima.</p> : <p className="muted">Você terminou antes da primeira lacuna.</p>}
          <div className="row">
            <button className="btn primary" onClick={start}><RotateCcw size={16} aria-hidden="true" />Jogar de novo</button>
            <button className="btn quiet" onClick={() => setPhase('setup')}>Mudar o nível</button>
          </div>
        </>
      )}
    </div>
  );
}

/** Verso com as lacunas: pendentes como traço (a ativa destacada), respondidas com a palavra em verde ou vermelho. */
function renderVerse(verse: string, blanks: Blank[], status: Status[], activeK: number, slot: React.ReactNode = null) {
  const out: React.ReactNode[] = [];
  let pos = 0;
  blanks.forEach((b, k) => {
    out.push(verse.slice(pos, b.start));
    const s = status[k] ?? 'pending';
    if (k === activeK && slot) { out.push(<span key={k} className="music-blank active typing">{slot}</span>); pos = b.end; return; }
    out.push(<span key={k} className={'music-blank ' + (s === 'pending' ? (k === activeK ? 'active' : '') : s)} aria-label={s === 'pending' ? 'lacuna' : b.word}>{b.word}</span>);
    pos = b.end;
  });
  out.push(verse.slice(pos));
  return out;
}

