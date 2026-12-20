import {useEffect, useRef, useState} from 'react';
import {Check, Hand, Play, RotateCcw, Square} from 'lucide-react';
import type {TextDoc} from '../data/texts';
import {loadVerseTimes, restoreVerseTimes, saveVerseTimes} from '../data/music';
import {markVerse, nudgeVerse, shiftAll} from '../domain/verse-sync.mjs';
import {VideoPlayer, type Seek} from './VideoPlayer';

/** 75.25 → "1:15,3" */
const clock = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0').replace('.', ',')}`;
const same = (a: number[] | null, b: number[] | null) => !!a && !!b && a.length === b.length && a.every((x, i) => x === b[i]);

/**
 * Aba Ajustar versos (#/musicas/<id>/ajustar): mover a letra toda e depois corrigir o começo de cada verso,
 * à mão ou marcando enquanto a música toca. Grava os tempos na própria música. Fora do jogo.
 */
export function MusicSync({text}: {text: TextDoc}) {
  const [verses, setVerses] = useState<string[] | null>(null);
  const [starts, setStarts] = useState<number[] | null>(null);
  /** Começos como estão gravados (com o ajuste geral), para saber se há mudança a salvar. */
  const [saved, setSaved] = useState<number[] | null>(null);
  const [hasOriginal, setHasOriginal] = useState(false);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [seek, setSeek] = useState<Seek | null>(null);
  const [pause, setPause] = useState(0);
  const [cur, setCur] = useState(-1);
  /** Modo Marcar tocando: verso que o próximo toque marca (null = desligado). */
  const [tap, setTap] = useState<number | null>(null);
  const now = useRef(0);
  const list = useRef<HTMLOListElement>(null);
  const live = useRef({starts, tap});
  live.current = {starts, tap};

  async function load(offset: number) {
    const r = await loadVerseTimes(text.id);
    const s = r.starts ? shiftAll(r.starts, offset) : null;
    setVerses(r.paragraphs); setStarts(s); setSaved(s); setHasOriginal(r.hasOriginal);
  }

  useEffect(() => {
    load(text.music?.offset ?? 0).catch(e => setError((e as Error).message));
  }, [text.id]); // eslint-disable-line react-hooks/exhaustive-deps

  function onTime(sec: number) {
    now.current = sec;
    const s = live.current.starts;
    if (!s) return;
    let i = -1;
    while (i + 1 < s.length && s[i + 1] <= sec) i++;
    setCur(i);
  }

  // Mantém o verso tocando visível dentro da lista (sem rolar a página).
  useEffect(() => {
    const box = list.current;
    const row = box?.children[Math.max(0, tap ?? cur)] as HTMLElement | undefined;
    if (box && row) box.scrollTop = row.offsetTop - box.clientHeight / 2 + row.clientHeight / 2;
  }, [cur, tap]);

  function playFrom(i: number, lead = 1) {
    if (!starts) return;
    setSeek(s => ({start: Math.max(0, starts[i] - lead), end: null, loop: false, n: (s?.n ?? 0) + 1}));
  }

  function mark() {
    const {starts: s, tap: k} = live.current;
    if (!s || k === null) return;
    setStarts(markVerse(s, k, now.current));
    setNote('');
    setTap(k + 1 < s.length ? k + 1 : null);
  }

  function startTap() {
    const k = Math.max(0, cur);
    setTap(k); setNote('');
    playFrom(k, 3);
  }

  function stopTap() { setTap(null); setPause(n => n + 1); }

  useEffect(() => {
    if (tap === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.key === ' ') { e.preventDefault(); mark(); }
      else if (e.key === 'Escape') stopTap();
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [tap]); // eslint-disable-line react-hooks/exhaustive-deps

  function change(next: number[]) { setStarts(next); setNote(''); }

  async function save(thenPlay = false) {
    if (!verses || !starts) return;
    setBusy(true); setError('');
    try {
      if (!same(starts, saved)) await saveVerseTimes(text.id, verses, starts);
      setSaved(starts); setHasOriginal(true); setNote('Tempos salvos. O jogo e a leitura já usam os novos tempos.');
      if (thenPlay) location.hash = `#/musicas/${text.id}`;
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }

  async function restore() {
    if (!confirm('Voltar aos tempos originais da letra? Os ajustes feitos aqui serão perdidos.')) return;
    setBusy(true); setError('');
    try { await restoreVerseTimes(text.id); await load(0); setNote('Tempos originais de volta.'); }
    catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }

  if (error && !verses) return <p className="error" role="alert">{error}</p>;
  if (!verses) return <p className="muted">Carregando a letra…</p>;
  const player = <VideoPlayer videoId={text.video!.id} seek={seek} pause={pause} onTime={onTime} />;
  if (!starts) {
    return (
      <div className="music-game">
        {player}
        <p className="muted">Esta letra não tem tempos, então não há o que ajustar. Para jogar, crie a música de novo com uma letra do LRCLIB ou um LRC colado.</p>
      </div>
    );
  }
  const dirty = !same(starts, saved);

  return (
    <div className="music-game music-sync-page">
      {player}
      <p className="muted">
        Toque o começo da música. Se a letra aparece antes ou depois da voz, use Mover tudo.
        Depois corrija os versos que ainda ficarem fora, com −0,1 / +0,1 ou marcando enquanto a música toca.
      </p>

      <div className="music-sync" role="group" aria-label="Mover a letra toda">
        <span className="muted">Mover tudo</span>
        <button className="music-ctl" disabled={busy} onClick={() => change(shiftAll(starts, -0.5))} aria-label="Adiantar a letra toda meio segundo">−0,5 s</button>
        <button className="music-ctl" disabled={busy} onClick={() => change(shiftAll(starts, 0.5))} aria-label="Atrasar a letra toda meio segundo">+0,5 s</button>
        {tap === null
          ? <button className="music-ctl" disabled={busy} onClick={startTap}><Hand size={16} aria-hidden="true" />Marcar tocando</button>
          : <button className="music-ctl" onClick={stopTap}><Square size={16} aria-hidden="true" />Parar de marcar</button>}
      </div>

      {tap !== null && (
        <button className="music-tap" onClick={mark}>
          <span>Toque (ou aperte espaço) quando começar:</span>
          <strong>{verses[tap]}</strong>
        </button>
      )}

      <ol className="music-verses" ref={list}>
        {verses.map((v, i) => (
          <li key={i} className={(i === cur ? 'current' : '') + (i === tap ? ' target' : '')}>
            <button className="music-ctl icon" onClick={() => playFrom(i)} aria-label={`Tocar a partir do verso ${i + 1}`}><Play size={16} aria-hidden="true" /></button>
            <span className="music-verse-time">{clock(starts[i])}</span>
            <span className="music-verse-text">{v}</span>
            <button className="music-ctl" disabled={busy} onClick={() => change(nudgeVerse(starts, i, -0.1))} aria-label={`Adiantar o verso ${i + 1}`}>−0,1</button>
            <button className="music-ctl" disabled={busy} onClick={() => change(nudgeVerse(starts, i, 0.1))} aria-label={`Atrasar o verso ${i + 1}`}>+0,1</button>
          </li>
        ))}
      </ol>

      {error && <p className="error" role="alert">{error}</p>}
      {note && <p className="muted" role="status">{note}</p>}
      {dirty && !note && <p className="muted" role="status">Há ajustes ainda não salvos.</p>}
      <div className="row">
        <button className="btn primary" disabled={busy} onClick={() => save(true)}><Check size={16} aria-hidden="true" />{dirty ? 'Salvar e jogar' : 'Está certo, jogar'}</button>
        <button className="btn" disabled={busy || !dirty} onClick={() => save()}>Salvar</button>
        {(hasOriginal || dirty) && (
          <button className="btn quiet" disabled={busy} onClick={dirty && !hasOriginal ? () => change(saved!) : restore}>
            <RotateCcw size={16} aria-hidden="true" />{dirty && !hasOriginal ? 'Desfazer' : 'Voltar ao original'}
          </button>
        )}
      </div>
    </div>
  );
}
