import {StrictMode, useEffect, useState} from 'react';
import {createRoot} from 'react-dom/client';
import '@fontsource/literata/400.css';
import '@fontsource/literata/600.css';
import '@fontsource/instrument-sans/400.css';
import '@fontsource/instrument-sans/600.css';
import './styles.css';
import {Shell, Soon, useRoute} from './shell/Shell';
import {SyncBadge} from './shell/SyncBadge';
import {AuthGate} from './auth/AuthGate';
import {DEFAULT_SETTINGS, repairConflicts, watchCards, watchRecentReviews, watchSettings, type Card, type ReviewLog, type Settings} from './data/cards';
import {Review} from './screens/Review';
import {SettingsScreen} from './screens/Settings';
import {ImportScreen} from './screens/Import';
import type {User} from 'firebase/auth';

const MONTH = 30 * 86400000;

function Workspace({user}: {user: User}) {
  const route = useRoute();
  const [cards, setCards] = useState<Card[]>([]);
  const [reviews, setReviews] = useState<ReviewLog[]>([]);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);

  useEffect(() => {
    const stops = [watchCards(setCards), watchRecentReviews(14, setReviews), watchSettings(setSettings)];
    return () => stops.forEach(stop => stop());
  }, []);

  // Corrige o agendamento se outro aparelho respondeu depois (uma vez por mudança de revisões).
  useEffect(() => { if (cards.length && reviews.length) repairConflicts(cards, reviews).catch(() => {}); }, [reviews]); // eslint-disable-line

  useEffect(() => {
    if (settings.theme === 'system') document.documentElement.removeAttribute('data-theme');
    else document.documentElement.dataset.theme = settings.theme;
  }, [settings.theme]);

  const needsBackup = cards.length > 0 && Date.now() - settings.lastBackupAt > MONTH;

  return (
    <Shell route={route} status={<SyncBadge />}>
      {needsBackup && route !== 'ajustes' && <p className="notice">Faça um backup. <a href="#/ajustes">Abrir Ajustes</a></p>}
      {route === 'estudar' && <Soon title="Estudar" />}
      {route === 'preparar' && <Soon title="Preparar" />}
      {route === 'biblioteca' && <Soon title="Biblioteca" />}
      {route === 'revisar' && <Review cards={cards} reviews={reviews} settings={settings} />}
      {route === 'ajustes' && <SettingsScreen user={user} settings={settings} cards={cards} />}
      {route === 'importar' && <ImportScreen cards={cards} />}
    </Shell>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode><AuthGate>{user => <Workspace user={user} />}</AuthGate></StrictMode>
);
