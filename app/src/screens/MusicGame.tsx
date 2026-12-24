import {useEffect, useMemo, useRef, useState} from 'react';
import {Flame, Headphones, Heart, Mic, Highlighter, Maximize2, Minimize2, Play, RotateCcw, SkipForward, Star, Timer, Volume2, VolumeX, X} from 'lucide-react';
import {addHighlightTo, loadPartsWithTimes, type Highlight, type LevelId, type TextDoc} from '../data/texts';
import {addMusicXp, saveBest, saveOffset, saveTop, watchMusicXp} from '../data/music';
import {sfx} from './music-sfx';
import type {ProvidersDoc} from '../data/providers';
import {SenseOf} from './QuickSense';
import {spotIn} from '../domain/quick-translate.mjs';
import {VideoPlayer, type Seek} from './VideoPlayer';
import {MusicKaraoke} from './MusicKaraoke';
import {buildBlanks, choicesFor, isRight, LEVELS, typedComplete, verseAt, waitHere, wordsIn} from '../domain/lyrics-game.mjs';
import {bonusProgress, cheer, drainLife, levelFromXp, newScore, perfectVerse, rank, scoreAnswer} from '../domain/music-score.mjs';

interface Blank { para: number; start: number; end: number; word: string }
/** `late` = acertou depois de errar a mesma lacuna (conta como palavra que faltou). */
type Status = 'pending' | 'right' | 'wrong' | 'late';
/** `sing` = karaokê com nota (sem lacunas). */
type Mode = 'choice' | 'type' | 'sing';

const LEVEL_KEY = 'titan-music-level';
const MODE_KEY = 'titan-music-mode';
const LIFE_KEY = 'titan-music-life';
const SOUND_KEY = 'titan-music-sound';
const savedLevel = (): LevelId => (LEVELS.some(l => l.id === localStorage.getItem(LEVEL_KEY)) ? localStorage.getItem(LEVEL_KEY) as LevelId : 'medium');
const savedMode = (): Mode => { const m = localStorage.getItem(MODE_KEY); return m === 'type' || m === 'sing' ? m : 'choice'; };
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
  const [syncOpen, setSyncOpen] = useState(false);
  const [soundOn, setSoundOn] = useState(() => localStorage.getItem(SOUND_KEY) !== 'off');
  /** Recado rápido no meio da tela: incentivo, bônus, verso perfeito. */
  const [toast, setToast] = useState<{n: number; text: string; kind: 'cheer' | 'bonus' | 'perfect'} | null>(null);
  const [xp, setXp] = useState(0);
  /** XP antes de somar esta partida (para mostrar quanto subiu e se passou de nível). */
  const [xpBefore, setXpBefore] = useState<number | null>(null);
  const scoreRef = useRef(score);
  const [fullscreen, setFullscreen] = useState(false);
  const [phase, setPhase] = useState<'setup' | 'playing' | 'result'>('setup');
  /** Karaokê aberto (cada partida nova remonta com outro número). */
  const [karaoke, setKaraoke] = useState(0);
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
  /** Ao repetir o verso i, a música volta um pouco antes dele: até chegar em i, nada muda na tela nem pausa. */
  const floor = useRef(-1);
  /** O próprio jogo mandou tocar (resposta dada): não é o usuário seguindo pelo player. */
  const resuming = useRef(false);
  const flashTimer = useRef(0);
  /** Campo da palavra no modo Digitar: os comandos não tiram o foco dele. */
  const typing = useRef<HTMLInputElement>(null);
  /** No modo Digitar, apertar um comando não tira o foco do campo (o teclado do celular fica aberto). */
  const keepTyping = (e: React.MouseEvent) => { if (mode === 'type' && typing.current) e.preventDefault(); };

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
    if (mode === 'sing') {
      if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
      setKaraoke(k => k + 1);
      return;
    }
    scoreRef.current = newScore(); setScore(scoreRef.current); setToast(null); setXpBefore(null); setTried([]); setGain(null); setOverSeen(false); setPrevTop(text.music?.top?.[level] ?? 0);
    setStatus(blanks.map(v => v.map(() => 'pending' as Status)));
    setPrevBest(text.music?.best?.[level]);
    setIndex(-1); setReached(-1); last.current = -1; released.current = -1; floor.current = -1; setWaiting(false); setMarked({}); setFlash('');
    setPhase('playing');
    setSyncOpen(false);
    if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
    setSeek(s => ({start: 0, end: null, loop: false, n: (s?.n ?? 0) + 1}));
  }

  function onTime(sec: number) {
    now.current = sec;
    const {phase: ph, starts: st, waiting: w, blanks: bl, status: ss} = live.current;
    if (ph !== 'playing' || w) return;
    const cur = verseAt(st, sec);
    if (cur < floor.current) return;
    floor.current = -1;
    const prev = last.current;
    const prevPending = prev >= 0 && (bl[prev] ?? []).some((_, k) => ss[prev]?.[k] === 'pending');
    // Verso com lacuna: deixa a música entrar um pouco no seguinte (a última palavra costuma vazar), depois pausa.
    const act = waitHere({starts: st, prev, cur, sec, prevPending, released: released.current});
    if (act === 'hold') return;
    if (act === 'wait') {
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

  function play(name: keyof typeof sfx) { if (soundOn) sfx[name](); }
  function say(text: string, kind: 'cheer' | 'bonus' | 'perfect') { setToast(t => ({n: (t?.n ?? 0) + 1, text, kind})); }
  function commit(next: typeof score) {
    const cur = scoreRef.current;
    if (next.points > cur.points) setGain(g => ({n: (g?.n ?? 0) + 1, value: next.points - cur.points}));
    scoreRef.current = next;
    setScore(next);
  }

  function award(kind: 'right' | 'retry' | 'wrong' | 'skip') {
    const cur = scoreRef.current;
    const next = scoreAnswer(cur, kind);
    commit(next);
    if (cur.over) { play(kind === 'right' || kind === 'retry' ? 'right' : 'wrong'); return; }
    if (kind === 'right' && next.multiplier > cur.multiplier) { play('bonus'); say(`Bônus ×${next.multiplier}!`, 'bonus'); }
    else if (kind === 'right' || kind === 'retry') { play('right'); const c = kind === 'right' && cheer(next.streak); if (c) say(c, 'cheer'); }
    else play('wrong');
  }

  function mark(k: number, result: Status) {
    setTried([]);
    const next = status.map(v => [...v]);
    next[index][k] = result;
    setStatus(next);
    setTyped('');
    const done = !pendingIn(index, next);
    if (done && result === 'right' && (blanks[index] ?? []).length && next[index].every(x => x === 'right') && !scoreRef.current.over) {
      commit(perfectVerse(scoreRef.current));
      play('perfect');
      say(`Verso perfeito! +20`, 'perfect');
    }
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

  // Durante a partida o jogo ocupa a tela (palco): sem rolagem da página por trás; ao sair, deixa a tela cheia.
  useEffect(() => {
    if (phase !== 'playing') return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    };
  }, [phase]);
  useEffect(() => {
    const on = () => setFullscreen(!!document.fullscreenElement);
    on();
    document.addEventListener('fullscreenchange', on);
    return () => document.removeEventListener('fullscreenchange', on);
  }, []);
  useEffect(() => watchMusicXp(setXp), []);
  useEffect(() => { if (score.over && phase === 'playing') play('over'); }, [score.over]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 1400);
    return () => clearTimeout(id);
  }, [toast]);

  function toggleFullscreen() {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else document.documentElement.requestFullscreen?.().catch(() => {});
  }

  // A vida só cai enquanto a música espera uma resposta.
  useEffect(() => {
    if (phase !== 'playing' || !waiting || !lifeOn || score.over) return;
    const id = window.setInterval(() => setScore(s => { const n = drainLife(s, 0.25); scoreRef.current = n; return n; }), 250);
    return () => clearInterval(id);
  }, [phase, waiting, lifeOn, score.over]);

  function repeatVerse() {
    const i = Math.max(0, index);
    setWaiting(false);
    last.current = i;
    floor.current = i;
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
    setXpBefore(xp);
    addMusicXp(score.points).catch(() => {});
    if (score.points > prevTop && prevTop > 0) play('record');
  }

  // Teclas 1–4 escolhem a opção e R repete o verso (fora de campos de texto).
  const choices = useMemo(() => (active ? choicesFor(active.word, allWords, `${text.id}|${active.para}|${active.start}`) : []), [active, allWords, text.id]);
  useEffect(() => {
    if (phase !== 'playing') return;
    const on = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input, textarea') || e.ctrlKey || e.metaKey || e.altKey) return;
      // Digitar com o foco fora do campo (depois de clicar no vídeo, por exemplo): a letra vai para o campo.
      if (mode === 'type' && typing.current && !overlay && e.key.length === 1) { typing.current.focus({preventScroll: true}); return; }
      if (e.key === 'r' || e.key === 'R') { if (!overlay) { e.preventDefault(); repeatVerse(); } return; }
      if (mode !== 'choice') return;
      const n = Number(e.key);
      if (n >= 1 && n <= choices.length && !overlay) { e.preventDefault(); answer(choices[n - 1]); }
    };
    addEventListener('keydown', on);
    return () => removeEventListener('keydown', on);
  });

  // Clicar no vídeo (outra origem) leva o foco para o player: no modo Digitar, ele volta para o campo.
  useEffect(() => {
    if (phase !== 'playing' || mode !== 'type') return;
    const on = () => setTimeout(() => { if (document.activeElement?.tagName === 'IFRAME') typing.current?.focus({preventScroll: true}); }, 0);
    addEventListener('blur', on);
    return () => removeEventListener('blur', on);
  }, [phase, mode]);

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

  if (karaoke) return <MusicKaraoke key={karaoke} text={text} verses={verses} starts={starts} highlights={highlights} providers={providers} onExit={() => setKaraoke(0)} />;

  const totalBlanks = blanks.reduce((n, v) => n + v.length, 0);
  const misses = blanks.flatMap((v, i) => v.filter((_, k) => status[i]?.[k] === 'wrong' || status[i]?.[k] === 'late' || (i <= reached && status[i]?.[k] === 'pending')));
  const best = text.music?.best?.[level];
  const top = text.music?.top?.[level];
  const accuracy = pct(totals.right, totals.wrong + totals.open);
  const grade = rank(accuracy / 100);
  const xpNow = xpBefore === null ? xp : Math.max(xp, xpBefore + score.points);
  const lv = levelFromXp(xpNow);
  const leveled = xpBefore !== null && score.points > 0 && levelFromXp(xpBefore).level < lv.level;
  const celebrate = phase === 'result' && ((score.points > prevTop && prevTop > 0) || grade.grade === 'S' || leveled);

  return (
    <div className={'music-game' + (phase === 'playing' ? ' stage' : '')}>
      {player}

      {phase === 'setup' && (
        <>
          {mode !== 'sing' && <div className="music-levels" role="group" aria-label="Nível">
            {LEVELS.map((l, i) => (
              <button key={l.id} className={`music-level level-${i + 1}` + (level === l.id ? ' selected' : '')} aria-pressed={level === l.id} onClick={() => setLevel(l.id as LevelId)}>
                <strong>{l.label}</strong>
                <span>{perLevel[l.id]} palavras de {allWords.length}</span>
              </button>
            ))}
          </div>}
          <div className="music-options" role="group" aria-label="Como jogar">
            <button className={'btn' + (mode === 'choice' ? ' primary' : '')} aria-pressed={mode === 'choice'} onClick={() => setMode('choice')}>4 opções</button>
            <button className={'btn' + (mode === 'type' ? ' primary' : '')} aria-pressed={mode === 'type'} onClick={() => setMode('type')}>Digitar</button>
            <button className={'btn' + (mode === 'sing' ? ' primary' : '')} aria-pressed={mode === 'sing'} onClick={() => setMode('sing')}><Mic size={16} aria-hidden="true" />Cantar</button>
          </div>
          {mode === 'sing' ? <>
          <p className="muted">Karaokê: a música toca do começo sem parar e o microfone ouve você cantando. Cada verso ganha nota quando termina, e no fim aparecem as palavras para treinar.</p>
          <p className="music-headphones"><Headphones size={16} aria-hidden="true" />Use fone de ouvido: pelo alto-falante, o microfone ouve a própria música e a nota não vale.</p>
          </> : <>
          <div className="music-options" role="group" aria-label="Vida">
            <button className={'btn' + (lifeOn ? ' primary' : '')} aria-pressed={lifeOn} onClick={() => setLifeOn(true)}><Heart size={16} aria-hidden="true" />Com vida</button>
            <button className={'btn' + (!lifeOn ? ' primary' : '')} aria-pressed={!lifeOn} onClick={() => setLifeOn(false)}>Sem vida</button>
          </div>
          <p className="muted hint">{lifeOn ? 'A vida cai enquanto a música espera sua resposta e volta um pouco a cada acerto. Se acabar, a partida para de contar pontos.' : 'Sem pressa: a música espera o tempo que for preciso.'}</p>
          {(best || top) && <p className="muted">Neste nível: {top ? `recorde de ${top} pontos` : ''}{top && best ? ' · ' : ''}{best ? `melhor acerto ${pct(best.right, best.wrong)}%` : ''}</p>}
          </>}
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
              {score.streak >= 3 && !score.over && <span key={score.streak} className="music-combo" title="Acertos seguidos"><Flame size={16} aria-hidden="true" />{score.streak}</span>}
              <span className="music-bonus" style={{'--fill': `${bonusProgress(score) * 100}%`} as React.CSSProperties} aria-label={`Bônus vezes ${score.multiplier}`} title="Bônus: sobe a cada 5 acertos seguidos">×{score.multiplier}</span>
            </div>
            <div className="music-bar">
              <span className="muted">{index < 0 ? 'A música vai começar…' : `Verso ${index + 1} de ${verses.length}`}{waiting ? ' · esperando sua resposta' : ''}</span>
            {waiting && <span className="music-hint">Não ouviu? {mode === 'choice' ? <><kbd>R</kbd> repete o verso</> : <>Repetir verso, na barra</>}</span>}
              <span className="music-score" aria-live="polite"><span className="muted">Lacunas {totalBlanks}</span><span className="ok">✓ {totals.right}</span><span className="bad">✗ {totals.wrong}</span></span>
            </div>
            <div className="music-progress" role="progressbar" aria-label="Progresso da música" aria-valuemin={0} aria-valuemax={verses.length} aria-valuenow={index + 1}>
              <span style={{width: `${100 * (index + 1) / verses.length}%`}} />
            </div>
          </div>
          <div className="music-toast-slot" aria-live="polite">{toast && <span key={toast.n} className={`music-toast ${toast.kind}`}>{toast.text}</span>}</div>
          <ol className="music-lyrics" aria-live="polite" onClick={e => (e.currentTarget.querySelector('.music-inline') as HTMLInputElement | null)?.focus()}>
            {index < 0 && <li className="music-line current muted">♪</li>}
            {[-2, -1, 0, 1, 2].map(d => index + d).filter(i => i >= 0 && i < verses.length).map(i => (
              <li key={i} className={'music-line ' + (i === index ? 'current' : i < index ? 'past' : 'next')}>
                {renderVerse(verses[i], blanks[i] ?? [], status[i] ?? [], i === index ? activeK : -1, i === index && mode === 'type' && active && !flash ? (
                  <input ref={typing} className="music-inline" value={typed} style={{width: `${Math.max(3, active.word.length) + 1}ch`}}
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
          {syncOpen && (
            <div className="music-sync" role="group" aria-label="Sincronia da letra" onMouseDown={keepTyping}>
              <span className="muted">Letra {offset > 0 ? '+' : ''}{offset.toFixed(2).replace('.', ',')} s</span>
              <button className="music-ctl" onClick={() => changeOffset(offset - 0.5)} aria-label="Adiantar a letra meio segundo">−0,5 s</button>
              <button className="music-ctl" onClick={() => changeOffset(offset + 0.5)} aria-label="Atrasar a letra meio segundo">+0,5 s</button>
              <button className="music-ctl" onClick={() => changeOffset(now.current - (rawStarts[Math.max(0, index)] ?? 0))}>O verso começa agora</button>
            </div>
          )}
          <div className="music-controls" role="toolbar" aria-label="Controles do jogo" onMouseDown={keepTyping}>
            <button className="music-ctl" onClick={repeatVerse}><RotateCcw size={18} aria-hidden="true" /><span>Repetir<span className="long"> verso</span></span></button>
            <button className="music-ctl" onClick={skip} disabled={!active || !!flash}><SkipForward size={18} aria-hidden="true" /><span>Pular</span></button>
            <button className={'music-ctl' + (syncOpen ? ' on' : '')} aria-expanded={syncOpen} onClick={() => setSyncOpen(o => !o)}><Timer size={18} aria-hidden="true" /><span>Sincronia</span></button>
            <span className="grow" />
            <button className="music-ctl icon" onClick={() => { const v = !soundOn; setSoundOn(v); localStorage.setItem(SOUND_KEY, v ? 'on' : 'off'); }} aria-label={soundOn ? 'Desligar os sons' : 'Ligar os sons'} title={soundOn ? 'Desligar os sons' : 'Ligar os sons'}>
              {soundOn ? <Volume2 size={18} aria-hidden="true" /> : <VolumeX size={18} aria-hidden="true" />}<span className="short" aria-hidden="true">Som</span>
            </button>
            {document.fullscreenEnabled && (
              <button className="music-ctl icon" onClick={toggleFullscreen} aria-label={fullscreen ? 'Sair da tela cheia' : 'Tela cheia'} title={fullscreen ? 'Sair da tela cheia' : 'Tela cheia'}>
                {fullscreen ? <Minimize2 size={18} aria-hidden="true" /> : <Maximize2 size={18} aria-hidden="true" />}<span className="short" aria-hidden="true">Tela</span>
              </button>
            )}
            <button className="music-ctl exit" onClick={finish}><X size={18} aria-hidden="true" /><span>Sair</span></button>
          </div>
        </>
      )}

      {phase === 'result' && (
        <>
          <div className={'music-summary' + (celebrate ? ' party' : '')}>
            {celebrate && <div className="music-confetti" aria-hidden="true">{Array.from({length: 24}, (_, n) => <i key={n} style={{'--i': n} as React.CSSProperties} />)}</div>}
            <div className={`music-grade grade-${grade.grade}`} aria-label={`Nota ${grade.grade}`}>{grade.grade}</div>
            <div className="music-stars" aria-label={`${grade.stars} de 3 estrelas`}>
              {[1, 2, 3].map(n => <Star key={n} size={26} className={n <= grade.stars ? 'on' : ''} aria-hidden="true" />)}
            </div>
            <dl className="music-stats">
              <div><dt>Pontos</dt><dd>{score.points}</dd></div>
              <div><dt>Acerto</dt><dd>{accuracy}%</dd></div>
              <div><dt>Maior sequência</dt><dd>{score.maxStreak}</dd></div>
              <div><dt>Versos perfeitos</dt><dd>{score.perfect}</dd></div>
            </dl>
            <div className="music-xp">
              <div className="row"><strong>Nível {lv.level}</strong><span className="muted">+{score.points} XP{leveled ? ` · subiu para o nível ${lv.level}!` : ''}</span></div>
              <div className="music-xp-bar" role="progressbar" aria-label="XP até o próximo nível" aria-valuemin={0} aria-valuemax={lv.need} aria-valuenow={lv.into}><span style={{width: `${100 * lv.into / lv.need}%`}} /></div>
              <span className="muted hint">{lv.need - lv.into} XP para o nível {lv.level + 1}</span>
            </div>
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
                      <span className="text-title"><strong>{b.word}</strong><br /><span className="muted">{verses[b.para]}</span>{marked[key] && <SenseOf spot={spotIn(verses[b.para], b.start, b.end)} />}</span>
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

