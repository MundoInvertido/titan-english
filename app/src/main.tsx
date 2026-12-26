import {StrictMode, useEffect, useMemo, useRef, useState} from 'react';
import {createRoot} from 'react-dom/client';
import '@fontsource/instrument-sans/latin-400.css';
import '@fontsource/instrument-sans/latin-500.css';
import '@fontsource/instrument-sans/latin-600.css';
import '@fontsource/instrument-sans/latin-700.css';
import '@fontsource/literata/latin-400.css';
import '@fontsource/literata/latin-500.css';
import '@fontsource/literata/latin-600.css';
import '@fontsource/literata/latin-700.css';
import './styles.css';
import {Shell, Soon, useRoute} from './shell/Shell';
import {SyncBadge} from './shell/SyncBadge';
import {AuthGate, confirmSignOut} from './auth/AuthGate';
import {DEFAULT_SETTINGS, repairConflicts, saveSettings, watchCards, watchRecentReviews, watchSettings, type Card, type ReviewLog, type Settings} from './data/cards';
import {Home} from './screens/Home';
import {Decks} from './screens/Decks';
import {Study} from './screens/Study';
import {Prepare} from './screens/Prepare';
import {startAudioQueue} from './data/audio-queue';
import {Voice} from './screens/Voice';
import {Providers} from './screens/Providers';
import {Reader} from './screens/Reader';
import {Books} from './screens/Books';
import {BookReader} from './screens/BookReader';
import {Music} from './screens/Music';
import {MusicPage} from './screens/MusicPage';
import {Lessons} from './screens/Lessons';
import {LessonPage} from './screens/LessonPage';
import {EntryPage} from './screens/EntryPage';
import {watchLessons, type LessonDoc} from './data/lessons';
import {watchLessonStats, EMPTY_LESSON_STATS, type LessonStats} from './data/lesson-stats';
import {watchCardStats, type CardStats} from './data/card-stats';
import {normalizeSrsOptions, studyDay} from './domain/scheduler.mjs';
import {activeDays} from './domain/lesson-game.mjs';
import {Review} from './screens/Review';
import {Library} from './screens/Library';
import {SettingsScreen} from './screens/Settings';
import {ImportScreen} from './screens/Import';
import {migrateDecks, watchDecks, type Deck} from './data/decks';
import {watchProviders, DEFAULT_PROVIDERS, type ProvidersDoc} from './data/providers';
import {watchTexts, watchHighlights, type TextDoc, type Highlight} from './data/texts';
import type {User} from 'firebase/auth';

const MONTH = 30 * 86400000;

function Workspace({user}: {user: User}) {
  const {route, param} = useRoute();
  const [cards, setCards] = useState<Card[]>([]);
  const [reviews, setReviews] = useState<ReviewLog[]>([]);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [decks, setDecks] = useState<Deck[] | null>(null);
  const [texts, setTexts] = useState<TextDoc[]>([]);
  const [highlights, setHighlights] = useState<Highlight[]>([]);
  const [providers, setProviders] = useState<ProvidersDoc>(DEFAULT_PROVIDERS);
  const [lessons, setLessons] = useState<LessonDoc[] | null>(null);
  const [lessonStats, setLessonStats] = useState<LessonStats>(EMPTY_LESSON_STATS);
  const [cardStats, setCardStats] = useState<CardStats | null>(null);
  const migrated = useRef('');
  const live = useRef({cards, providers, settings, ready: false});
  // A fila só começa depois que os Ajustes e os provedores chegam do banco: antes disso o uso do dia está vazio.
  live.current = {cards, providers, settings, ready: settings !== DEFAULT_SETTINGS && providers !== DEFAULT_PROVIDERS};
  useEffect(() => startAudioQueue(() => live.current), []);

  useEffect(() => {
    const stops = [watchCards(setCards), watchDecks(setDecks), watchTexts(setTexts), watchHighlights(setHighlights), watchProviders(setProviders), watchRecentReviews(14, setReviews), watchSettings(setSettings), watchLessons(setLessons), watchLessonStats(setLessonStats), watchCardStats(setCardStats)];
    return () => stops.forEach(stop => stop());
  }, []);

  // Corrige o agendamento se outro aparelho respondeu depois (uma vez por mudança de revisões).
  useEffect(() => { if (cards.length && reviews.length) repairConflicts(cards, reviews).catch(() => {}); }, [reviews]); // eslint-disable-line

  // Liga cards sem baralho ao baralho da sua nota (idempotente; ids determinísticos servem a todos os aparelhos).
  useEffect(() => {
    if (!decks) return;
    const pending = cards.filter(c => !c.deleted && !c.deckId).map(c => c.id).sort().join(',');
    if (!pending || migrated.current === pending) return;
    migrated.current = pending;
    migrateDecks(cards, decks).catch(() => { migrated.current = ''; });
  }, [cards, decks]);

  useEffect(() => {
    if (settings.theme === 'system') document.documentElement.removeAttribute('data-theme');
    else document.documentElement.dataset.theme = settings.theme;
  }, [settings.theme]);

  const dark = settings.theme === 'dark' || (settings.theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  const toggleTheme = () => saveSettings({theme: dark ? 'light' : 'dark'});
  // Dia de estudo (respeita o Início do dia) e dias que contam na ofensiva: revisão ou XP nas Lessons.
  const today = studyDay(Date.now(), normalizeSrsOptions(settings).dayStartHour);
  const lessonDays = useMemo(() => activeDays(lessonStats.days) as string[], [lessonStats.days]);
  const game = {stats: lessonStats, today, studyDays: [...reviews.map(r => r.day), ...lessonDays]};
  const needsBackup = cards.length > 0 && Date.now() - settings.lastBackupAt > MONTH;

  // O livro ocupa a tela inteira, sem o menu nem o cabeçalho.
  const reading = route === 'livros' && param ? texts.find(t => t.id === param && t.book) : undefined;
  if (reading) return <BookReader key={reading.id} text={reading} highlights={highlights} providers={providers} lessons={lessons ?? []} />;

  return (
    <Shell route={route} inside={!!param} email={user.email ?? ''} dark={dark} onToggleTheme={toggleTheme} onSignOut={() => void confirmSignOut()} status={<SyncBadge />}>
      {needsBackup && route !== 'ajustes' && <p className="notice">Faça um backup. <a href="#/ajustes">Abrir Ajustes</a></p>}
      {route === 'inicio' && <Home cards={cards} reviews={reviews} settings={settings} lessonDays={lessonDays} texts={texts} highlights={highlights} xp={cardStats?.xp ?? 0} />}
      {(route === 'estudar' || route === 'videos') && !param && <Study key={route} kind={route === 'videos' ? 'video' : 'text'} texts={texts} highlights={highlights} providers={providers} />}
      {(route === 'estudar' || route === 'videos') && param && (() => {
        const text = texts.find(t => t.id === param);
        const back = route === 'videos' ? <a href="#/videos">Voltar aos vídeos</a> : <a href="#/estudar">Voltar aos textos</a>;
        return text ? <Reader key={text.id} text={text} highlights={highlights} providers={providers} lessons={lessons ?? []} /> : <section className="card page-card"><p className="muted">{route === 'videos' ? 'Vídeo não encontrado.' : 'Texto não encontrado.'} {back}</p></section>;
      })()}
      {route === 'livros' && !param && <Books texts={texts} highlights={highlights} />}
      {route === 'livros' && param && <section className="card page-card"><p className="muted">Livro não encontrado. <a href="#/livros">Voltar aos livros</a></p></section>}
      {route === 'musicas' && !param && <Music texts={texts} highlights={highlights} />}
      {route === 'musicas' && param && (() => {
        const text = texts.find(t => t.id === param && t.music);
        const tab = /\/estudar$/.test(location.hash) ? 'study' : /\/ajustar$/.test(location.hash) ? 'sync' : 'play';
        return text ? <MusicPage key={text.id} text={text} tab={tab} highlights={highlights} providers={providers} lessons={lessons ?? []} /> : <section className="card page-card"><p className="muted">Música não encontrada. <a href="#/musicas">Voltar às músicas</a></p></section>;
      })()}
      {route === 'licoes' && !param && <Lessons states={lessons ?? []} game={game} />}
      {route === 'licoes' && param && (() => {
        const doc = lessons?.find(l => l.id === param && !l.deleted);
        if (doc?.entry) return <EntryPage key={param} doc={doc} entry={doc.entry} lessons={lessons!} texts={texts} highlights={highlights} providers={providers} game={game} />;
        if (doc?.generated) return <LessonPage key={param} state={doc} lesson={doc.generated} highlights={highlights} providers={providers} game={game} />;
        return <section className="card page-card"><p className="muted">{lessons ? <>Esta lição não existe mais. <a href="#/licoes">Voltar às lições</a></> : 'Carregando a lição…'}</p></section>;
      })()}
      {route === 'preparar' && <Prepare texts={texts} highlights={highlights} providers={providers} decks={decks ?? []} />}
      {route === 'biblioteca' && <Library cards={cards} decks={decks ?? []} providers={providers} reviews={reviews} settings={settings} />}
      {route === 'revisar' && !param && <Decks decks={decks ?? []} cards={cards} reviews={reviews} settings={settings} />}
      {route === 'revisar' && param && <section className="card page-card review-page"><Review cards={cards} reviews={reviews} settings={settings} decks={decks ?? []} deckId={param === 'todos' || param === 'personalizado' ? null : param} providers={providers} custom={param === 'personalizado'} stats={cardStats} studyDays={game.studyDays} /></section>}
      {route === 'ajustes' && <section className="card page-card"><SettingsScreen user={user} settings={settings} cards={cards} /></section>}
      {route === 'ajustes' && <section className="card page-card"><Providers key={providers.updatedAt ? 'salvo' : 'vazio'} providers={providers} /><Voice key={providers.voice ? 'voz' : 'sem-voz'} providers={providers} settings={settings} /></section>}
      {route === 'importar' && <section className="card page-card"><ImportScreen cards={cards} /></section>}
    </Shell>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode><AuthGate>{user => <Workspace user={user} />}</AuthGate></StrictMode>
);
