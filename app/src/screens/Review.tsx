import {withSlashes} from '../domain/prepare.mjs';
import {useEffect, useMemo, useRef, useState, type ReactNode} from 'react';
import {answerCard, prefetchAudio, saveCardText, saveSettings, type AnswerKey, type Card, type ReviewLog, type Settings} from '../data/cards';
import {deckQueue, NO_DECK_TITLE, NO_DECK} from '../domain/decks.mjs';
import {moveCard, type Deck} from '../data/decks';
import {reviewPreviews, intervalLabel, studyDay} from '../domain/scheduler.mjs';
import type {ProvidersDoc} from '../data/providers';
import {Speak} from './Speak';
import {Lightbulb, RefreshCw, SlidersHorizontal, Sparkles, Video} from 'lucide-react';
import {markAnswered, scopeCards, sessionNext, trainAnswer} from '../domain/custom-study.mjs';
import {clearSession, loadSession, saveSession, useCustomSession, type CustomSession} from '../data/custom-study';
import {CustomStudyDialog} from './CustomStudy';
import {VideoPlayer} from './VideoPlayer';
import {explainCardWithLlm, tipsWithLlm} from '../data/llm';
import {explainLabel, explainTarget} from '../domain/explain.mjs';
import {cardAudio} from '../data/card-audio';
import {CardPlayer} from './CardPlayer';
import {StudyProgress} from './StudyProgress';
import {dayProgress, durationLabel, sessionProgress} from '../domain/study-progress.mjs';
import {studyTime, type TimeBucket} from '../data/study-time';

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

/** Explicação do sentido e do uso; a IA gera uma vez e ela fica no card. Refazer que falha mantém a anterior. */
function CardExplain({card, providers}: {card: Card; providers: ProvidersDoc}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const target = explainTarget(card);
  const x = card.explanation;
  async function generate() {
    setBusy(true); setError('');
    try { await saveCardText(card.id, {explanation: await explainCardWithLlm(target, card.front, card.back, providers)}); }
    catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }
  if (!x) return (
    <div className="card-tips-empty">
      <button className="btn quiet" disabled={busy} onClick={() => void generate()}>
        <Sparkles size={14} aria-hidden="true" />{busy ? 'Explicando…' : explainLabel(target)}</button>
      {error && <p className="error" role="alert">{error}</p>}
    </div>
  );
  return (
    <aside className="card-tips card-explain" aria-label="Explicação">
      <div className="row card-explain-head">
        <span className="card-tips-label"><Sparkles size={15} aria-hidden="true" />Explicação</span>
        <button className="btn quiet" disabled={busy} onClick={() => void generate()}>
          <RefreshCw size={14} aria-hidden="true" />{busy ? 'Explicando…' : 'Refazer'}</button>
      </div>
      <p><strong>Sentido nesta frase:</strong> <Marked text={x.meaning} /></p>
      {x.usage && <p><strong>Quando usar:</strong> <Marked text={x.usage} /></p>}
      {x.examples.length > 0 && <>
        <p><strong>Exemplos:</strong></p>
        <ul>{x.examples.map((e, i) => <li key={i}><span lang="en"><Marked text={e.en} /></span><br /><span className="muted"><Marked text={e.pt} /></span></li>)}</ul>
      </>}
      {x.caution && <p><strong>Cuidado:</strong> <Marked text={x.caution} /></p>}
      {error && <p className="error" role="alert">{error}</p>}
    </aside>
  );
}

/** Próximos cards da sessão ainda não respondidos, na ordem dela (para guardar os áudios). */
function sessionUpcoming(s: CustomSession, cards: Card[]): Card[] {
  const live = new Map(cards.filter(c => !c.deleted).map(c => [c.id, c]));
  const done = new Set(s.answered);
  return s.cardIds.filter(id => !done.has(id)).map(id => live.get(id)).filter((c): c is Card => !!c);
}

const studiedLabel = (count: number, ms: number) =>
  `${count === 1 ? '1 card estudado' : `${count} cards estudados`}${ms >= 1000 ? ` em ${durationLabel(ms)}` : ''}`;

interface SessionStep {card: Card | null; remaining: number; waitUntil: number | null}

export function Review({cards, reviews, settings, decks, deckId, providers, custom = false}: {cards: Card[]; reviews: ReviewLog[]; settings: Settings; decks: Deck[]; deckId: string | null; providers: ProvidersDoc; custom?: boolean}) {
  const session = useCustomSession();
  const deckTitle = custom ? `Estudo personalizado · ${session?.title ?? ''}`
    : deckId === null ? 'Todos os baralhos' : deckId === NO_DECK ? NO_DECK_TITLE : decks.find(d => d.id === deckId && !d.deleted)?.title;
  const [now, setNow] = useState(Date.now());
  const [shownId, setShownId] = useState<string | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [error, setError] = useState('');
  const [dialog, setDialog] = useState(false);
  const [finished, setFinished] = useState<{count: number; ms: number} | null>(null);
  const busy = useRef(false);
  const options = useMemo(() => ({newLimit: settings.newLimit, reviewLimit: settings.reviewLimit}), [settings.newLimit, settings.reviewLimit]);

  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 30000); return () => clearInterval(t); }, []);
  const queue: Card[] = useMemo(() => (custom ? [] : deckQueue(cards, deckId, decks, reviews, options, now)), [custom, cards, deckId, decks, reviews, options, now]);
  const step: SessionStep | null = useMemo(() => (custom && session ? sessionNext(session, cards, now) as SessionStep : null), [custom, session, cards, now]);
  const card = custom ? step?.card ?? undefined : queue.find(c => c.id === shownId) ?? queue[0];
  const today = studyDay(now);
  const scopeIds: string[] = useMemo(() => (custom ? session?.cardIds ?? [] : (scopeCards(cards, decks, deckId) as Card[]).map(c => c.id)), [custom, session, cards, decks, deckId]);
  const progress = useMemo(() => (custom
    ? session ? sessionProgress(session, cards, step?.remaining ?? 0) : {done: 0, left: 0}
    : dayProgress(scopeIds, reviews, queue, today)), [custom, session, cards, step, scopeIds, reviews, queue, today]);
  const bucket: TimeBucket = custom ? {slot: 'custom', key: session?.id ?? ''} : {slot: 'day', key: today};
  // Sessão terminada: guarda quantos foram estudados e apaga. Espera os cards carregarem para não apagar cedo.
  useEffect(() => {
    if (custom && session && cards.length && step?.remaining === 0) {
      setFinished({count: session.answered.length, ms: studyTime({slot: 'custom', key: session.id}, session.cardIds)});
      clearSession();
    }
  }, [custom, session, cards.length, step?.remaining]);
  // Guarda no aparelho os áudios dos próximos 30 cards com áudio, para revisar sem internet.
  const upcomingCards = custom && session ? sessionUpcoming(session, cards) : queue;
  const nextAudioIds = upcomingCards.filter(c => c.audio).slice(0, 30).map(c => c.id).join(',');
  useEffect(() => { if (nextAudioIds) void prefetchAudio(nextAudioIds.split(',')); }, [nextAudioIds]);

  useEffect(() => { if (card && card.id !== shownId) { setShownId(card.id); setRevealed(false); } }, [card, shownId]);
  // Toca sozinho ao abrir o card (Ajustes desliga); no Só ouvir, sempre. Ao sair da Revisão, para.
  useEffect(() => { if (card && (settings.autoPlay || settings.onlyListen) && !revealed) void cardAudio.play(card); }, [card?.id, settings.onlyListen]); // eslint-disable-line
  useEffect(() => () => cardAudio.stop(), []);

  const previews: Preview[] = useMemo(() => (card ? reviewPreviews(card, options, now) as unknown as Preview[] : []), [card, options, now]);

  async function answer(key: AnswerKey) {
    if (!card || busy.current) return;
    busy.current = true; setError('');
    try {
      await answerCard(card, key, options, Date.now(), custom);
      if (custom) { const s = loadSession(); if (s) saveSession(markAnswered(s, card.id) as CustomSession); }
      setRevealed(false); setShownId(null);
    }
    catch (e) { setError((e as Error).message); }
    finally { busy.current = false; }
  }

  /** Só treinar: nada vai para o banco. */
  function train(right: boolean) {
    const s = loadSession();
    if (!card || !s) return;
    saveSession(trainAnswer(s, card.id, right) as CustomSession);
    setRevealed(false); setShownId(null);
  }

  function endSession() {
    if (confirm('Encerrar o estudo personalizado?')) clearSession();
  }

  const training = custom && !!session?.train;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest('input, textarea, select, dialog')) return;
      if (e.key === ' ' && card && !revealed) { e.preventDefault(); setRevealed(true); return; }
      if (!revealed) return;
      if (training) { if (e.key === '1') train(false); else if (e.key === '2') train(true); return; }
      const index = '12345'.indexOf(e.key);
      if (index >= 0) answer(previews[index].key);
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  });

  const back = <a className="quiet-link" href="#/revisar">← Baralhos</a>;
  if (custom && !card) {
    if (finished !== null || !session) return (
      <>
        <p className="muted">{back}</p>
        <h2>{finished !== null ? `Sessão concluída: ${studiedLabel(finished.count, finished.ms)}` : 'Nenhum estudo personalizado em andamento.'}</h2>
      </>
    );
    const minutes = step?.waitUntil ? Math.max(1, Math.ceil((step.waitUntil - now) / 60000)) : 0;
    return (
      <>
        <p className="muted">{back} · {deckTitle}</p>
        <h2>{step && step.remaining > 0 ? `Volta em ${minutes} min` : 'Carregando…'}</h2>
        {progress.done + progress.left > 0 && <p>{studiedLabel(progress.done, studyTime(bucket, scopeIds))} · {progress.left} {progress.left === 1 ? 'falta' : 'faltam'}</p>}
        <p className="muted">Os cards que você acabou de aprender voltam quando vencer o passo de aprendizado.</p>
        <button className="btn quiet" onClick={endSession}>Encerrar</button>
      </>
    );
  }

  if (!card) {
    const upcoming = cards.filter(c => !c.deleted && c.srs).map(c => Date.parse(String(c.srs!.due))).filter(t => t > now).sort((a, b) => a - b)[0];
    return (
      <>
        <p className="muted"><a className="quiet-link" href="#/revisar">← Baralhos</a>{deckTitle ? ` · ${deckTitle}` : ''}</p>
        <h2>Nada para revisar agora</h2>
        {progress.done > 0 && <p>Hoje: {studiedLabel(progress.done, studyTime(bucket, scopeIds))}.</p>}
        <p className="muted">{upcoming ? `A próxima revisão é ${new Date(upcoming).toLocaleString('pt-BR', {dateStyle: 'short', timeStyle: 'short'})}.` : 'Importe seus cards em Ajustes ou grife algo na etapa Estudar.'}</p>
        {cards.length > 0 && <button className="btn primary" onClick={() => setDialog(true)}><SlidersHorizontal size={16} aria-hidden="true" />Estudo personalizado</button>}
        {dialog && <CustomStudyDialog scope={{deckId, title: deckTitle ?? 'Baralho'}} cards={cards} decks={decks} reviews={reviews} settings={settings} onClose={() => setDialog(false)} />}
      </>
    );
  }

  return (
    <>
      <div className="row" style={{justifyContent: 'space-between', marginBottom: 12}}>
        <span className="muted">{back}{deckTitle ? ` · ${deckTitle}` : ''}
          {training && <span className="cs-tag">Só treinar</span>}</span>
        <span className="row" style={{gap: 12}}>
          <label className="row muted" style={{gap: 6}}>
            <input type="checkbox" checked={settings.onlyListen} onChange={e => saveSettings({onlyListen: e.target.checked})} /> Só ouvir
          </label>
          {custom && <button className="btn quiet" onClick={endSession}>Encerrar</button>}
        </span>
      </div>

      <StudyProgress done={progress.done} left={progress.left} bucket={bucket} cardId={card.id} scopeIds={scopeIds} />

      {settings.onlyListen && !revealed
        ? <p className="muted">Ouça e tente entender a frase.</p>
        : <p className="en"><Marked text={card.front} /></p>}
      <CardPlayer card={card} title={settings.onlyListen && !revealed ? 'Ouça a frase' : deckTitle ?? 'Frase do card'} />
      <Speak key={card.id} card={card} providers={providers} revealed={revealed} hideText={settings.onlyListen && !revealed} cheer={settings.speechCheer} />

      {!revealed ? (
        <div style={{marginTop: 32}}><button className="btn primary" onClick={() => setRevealed(true)}>Mostrar resposta</button></div>
      ) : (
        <>
          <hr />
          {settings.onlyListen && <p className="en"><Marked text={card.front} /></p>}
          {card.ipa && <p className="muted">{withSlashes(card.ipa)}</p>}
          {card.pronunciation && <p className="muted" style={{whiteSpace: 'pre-line'}}><Marked text={card.pronunciation} /></p>}
          <p className="pt"><Marked text={card.back} /></p>
          <CardExplain key={`${card.id}-explain`} card={card} providers={providers} />
          <CardTips key={card.id} card={card} providers={providers} />
          {card.video && <CardVideo key={`${card.id}-video`} video={card.video} />}
          {card.source && <p className="muted">Origem: {card.source}</p>}
          <label className="muted deck-move">Baralho{' '}
            <select value={decks.some(d => d.id === card.deckId && !d.deleted) ? card.deckId : NO_DECK} onChange={e => moveCard(card.id, e.target.value).catch(err => setError((err as Error).message))}>
              {decks.filter(d => !d.deleted).map(d => <option key={d.id} value={d.id}>{d.title}</option>)}
              <option value={NO_DECK}>{NO_DECK_TITLE}</option>
            </select>
          </label>
          {training ? (
            <div className="answers cs-train-answers" role="group" aria-label="Como foi?">
              <button className="btn" onClick={() => train(false)} title="Atalho 1">Errei<small>volta daqui a pouco</small></button>
              <button className="btn" onClick={() => train(true)} title="Atalho 2">Acertei<small>sai da sessão</small></button>
            </div>
          ) : <div className="answers" role="group" aria-label="Como foi?">
            {previews.map((p, i) => (
              <button key={p.key} className="btn" onClick={() => answer(p.key)} title={`Atalho ${i + 1}`}>
                {p.label}<small>{intervalLabel(p.intervalMs)}</small>
              </button>
            ))}
          </div>}
        </>
      )}
      {error && <p className="notice" role="alert">{error}</p>}
    </>
  );
}
