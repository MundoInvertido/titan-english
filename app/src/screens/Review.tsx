import {withSlashes} from '../domain/prepare.mjs';
import {useEffect, useMemo, useRef, useState, type ReactNode} from 'react';
import {answerCard, loadAudio, prefetchAudio, saveCardText, saveSettings, type AnswerKey, type Card, type ReviewLog, type Settings} from '../data/cards';
import {deckQueue, NO_DECK_TITLE, NO_DECK} from '../domain/decks.mjs';
import {moveCard, type Deck} from '../data/decks';
import {reviewPreviews, intervalLabel} from '../domain/scheduler.mjs';
import type {ProvidersDoc} from '../data/providers';
import {Speak} from './Speak';
import {Lightbulb, Sparkles, Video} from 'lucide-react';
import {VideoPlayer} from './VideoPlayer';
import {tipsWithLlm} from '../data/llm';

interface Preview {key: AnswerKey; label: string; intervalMs: number}

/** Card de vídeo: toca a frase no vídeo original (de 1 s antes até cerca de 10 s depois). */
function CardVideo({video}: {video: {id: string; t: number}}) {
  const [open, setOpen] = useState(false);
  // Pedido fixo: a Revisão redesenha a cada 30 s e um pedido novo faria o vídeo voltar ao começo.
  const [seek] = useState(() => ({start: Math.max(0, video.t - 1), end: video.t + 10, loop: false, n: 1}));
  if (!open) return (
    <p><button className="btn quiet" disabled={!navigator.onLine} title={navigator.onLine ? undefined : 'Precisa de internet'} onClick={() => setOpen(true)}>
      <Video size={16} aria-hidden="true" />Ouvir no vídeo</button></p>
  );
  return <div className="card-video"><VideoPlayer videoId={video.id} seek={seek} stopAtEnd /></div>;
}

/** Converte **negrito** e _itálico_ em elementos, sem HTML bruto. */
export function Marked({text}: {text: string}): ReactNode {
  return text.split(/(\*\*[^*]+\*\*|(?<![\w])_[^_\n]+_(?![\w]))/g).map((part, i) =>
    part.startsWith('**') && part.endsWith('**') ? <strong key={i}>{part.slice(2, -2)}</strong>
      : part.length > 2 && part.startsWith('_') && part.endsWith('_') ? <em key={i}>{part.slice(1, -1)}</em> : part);
}

/** Dicas no verso; sem dicas, um botão pede à IA e grava no card (pronúncia e IPA só se faltarem). */
function CardTips({card, providers}: {card: Card; providers: ProvidersDoc}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function generate() {
    setBusy(true); setError('');
    try {
      const t = await tipsWithLlm(card.front, card.back, providers);
      await saveCardText(card.id, {
        notes: t.notes,
        ...(!card.pronunciation?.trim() && t.pron ? {pronunciation: t.pron} : {}),
        ...(!card.ipa?.trim() && t.ipa ? {ipa: withSlashes(t.ipa)} : {})
      });
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }
  if (card.notes?.trim()) return (
    <aside className="card-tips" aria-label="Dicas de pronúncia">
      <span className="card-tips-label"><Lightbulb size={15} aria-hidden="true" />Dicas de pronúncia</span>
      <p><Marked text={card.notes} /></p>
    </aside>
  );
  return (
    <div className="card-tips-empty">
      <button className="btn quiet" disabled={busy} onClick={() => void generate()}>
        <Sparkles size={14} aria-hidden="true" />{busy ? 'Gerando dicas…' : 'Gerar dicas de pronúncia'}</button>
      {error && <p className="error" role="alert">{error}</p>}
    </div>
  );
}

const plain = (text: string) => text.replace(/\*\*/g, '').replace(/\s+/g, ' ').trim();

let current: HTMLAudioElement | null = null;
export async function playCard(card: Card, rate = 1): Promise<void> {
  current?.pause();
  speechSynthesis.cancel();
  if (card.audio) {
    const mp3 = await loadAudio(card.id).catch(() => null);
    if (mp3) { current = new Audio(`data:audio/mpeg;base64,${mp3}`); current.playbackRate = rate < 1 ? 0.7 : 1; await current.play().catch(() => speak(card, rate)); return; }
  }
  speak(card, rate);
}
function speak(card: Card, rate = 1) {
  const u = new SpeechSynthesisUtterance(plain(card.front));
  u.lang = 'en-US'; u.rate = rate < 1 ? 0.6 : 0.9;
  speechSynthesis.speak(u);
}

export function Review({cards, reviews, settings, decks, deckId, providers}: {cards: Card[]; reviews: ReviewLog[]; settings: Settings; decks: Deck[]; deckId: string | null; providers: ProvidersDoc}) {
  const deckTitle = deckId === null ? 'Todos os baralhos' : deckId === NO_DECK ? NO_DECK_TITLE : decks.find(d => d.id === deckId && !d.deleted)?.title;
  const [now, setNow] = useState(Date.now());
  const [shownId, setShownId] = useState<string | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [error, setError] = useState('');
  const busy = useRef(false);
  const options = useMemo(() => ({newLimit: settings.newLimit, reviewLimit: settings.reviewLimit}), [settings.newLimit, settings.reviewLimit]);

  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 30000); return () => clearInterval(t); }, []);
  const queue: Card[] = useMemo(() => deckQueue(cards, deckId, decks, reviews, options, now), [cards, deckId, decks, reviews, options, now]);
  const card = queue.find(c => c.id === shownId) ?? queue[0];
  // Guarda no aparelho os áudios dos próximos 30 cards com áudio, para revisar sem internet.
  const nextAudioIds = queue.filter(c => c.audio).slice(0, 30).map(c => c.id).join(',');
  useEffect(() => { if (nextAudioIds) void prefetchAudio(nextAudioIds.split(',')); }, [nextAudioIds]);

  useEffect(() => { if (card && card.id !== shownId) { setShownId(card.id); setRevealed(false); } }, [card, shownId]);
  useEffect(() => { if (card && settings.onlyListen && !revealed) playCard(card); }, [card?.id, settings.onlyListen]); // eslint-disable-line

  const previews: Preview[] = useMemo(() => (card ? reviewPreviews(card, options, now) as unknown as Preview[] : []), [card, options, now]);

  async function answer(key: AnswerKey) {
    if (!card || busy.current) return;
    busy.current = true; setError('');
    try { await answerCard(card, key, options); setRevealed(false); setShownId(null); }
    catch (e) { setError((e as Error).message); }
    finally { busy.current = false; }
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest('input, textarea, select')) return;
      if (e.key === ' ' && card && !revealed) { e.preventDefault(); setRevealed(true); return; }
      const index = '12345'.indexOf(e.key);
      if (revealed && index >= 0) answer(previews[index].key);
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  });

  if (!card) {
    const upcoming = cards.filter(c => !c.deleted && c.srs).map(c => Date.parse(String(c.srs!.due))).filter(t => t > now).sort((a, b) => a - b)[0];
    return (
      <>
        <p className="muted"><a className="quiet-link" href="#/revisar">← Baralhos</a>{deckTitle ? ` · ${deckTitle}` : ''}</p>
        <h2>Nada para revisar agora</h2>
        <p className="muted">{upcoming ? `A próxima revisão é ${new Date(upcoming).toLocaleString('pt-BR', {dateStyle: 'short', timeStyle: 'short'})}.` : 'Importe seus cards em Ajustes ou grife algo na etapa Estudar.'}</p>
      </>
    );
  }

  return (
    <>
      <div className="row" style={{justifyContent: 'space-between', marginBottom: 24}}>
        <span className="muted"><a className="quiet-link" href="#/revisar">← Baralhos</a>{deckTitle ? ` · ${deckTitle}` : ''} · {queue.length} para hoje</span>
        <label className="row muted" style={{gap: 6}}>
          <input type="checkbox" checked={settings.onlyListen} onChange={e => saveSettings({onlyListen: e.target.checked})} /> Só ouvir
        </label>
      </div>

      {settings.onlyListen && !revealed
        ? <p className="muted">Ouça e tente entender a frase.</p>
        : <p className="en"><Marked text={card.front} /></p>}
      <Speak key={card.id} card={card} providers={providers} revealed={revealed} hideText={settings.onlyListen && !revealed} onPlayCard={rate => playCard(card, rate)} cheer={settings.speechCheer} />

      {!revealed ? (
        <div style={{marginTop: 32}}><button className="btn primary" onClick={() => setRevealed(true)}>Mostrar resposta</button></div>
      ) : (
        <>
          <hr />
          {settings.onlyListen && <p className="en"><Marked text={card.front} /></p>}
          {card.ipa && <p className="muted">{withSlashes(card.ipa)}</p>}
          {card.pronunciation && <p className="muted" style={{whiteSpace: 'pre-line'}}><Marked text={card.pronunciation} /></p>}
          <p className="pt"><Marked text={card.back} /></p>
          <CardTips key={card.id} card={card} providers={providers} />
          {card.video && <CardVideo key={`${card.id}-video`} video={card.video} />}
          {card.source && <p className="muted">Origem: {card.source}</p>}
          <label className="muted deck-move">Baralho{' '}
            <select value={decks.some(d => d.id === card.deckId && !d.deleted) ? card.deckId : NO_DECK} onChange={e => moveCard(card.id, e.target.value).catch(err => setError((err as Error).message))}>
              {decks.filter(d => !d.deleted).map(d => <option key={d.id} value={d.id}>{d.title}</option>)}
              <option value={NO_DECK}>{NO_DECK_TITLE}</option>
            </select>
          </label>
          <div className="answers" role="group" aria-label="Como foi?">
            {previews.map((p, i) => (
              <button key={p.key} className="btn" onClick={() => answer(p.key)} title={`Atalho ${i + 1}`}>
                {p.label}<small>{intervalLabel(p.intervalMs)}</small>
              </button>
            ))}
          </div>
        </>
      )}
      {error && <p className="notice" role="alert">{error}</p>}
    </>
  );
}
