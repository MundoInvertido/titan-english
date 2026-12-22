// Sessão do estudo personalizado: fica só neste aparelho (localStorage).
import {useEffect, useState} from 'react';
import {parseSession} from '../domain/custom-study.mjs';

export interface CustomSession {
  id: string; title: string; scope: string | null; kind: string; train: boolean;
  cardIds: string[]; answered: string[]; createdAt: number;
}

const KEY = 'titan.customStudy';
const EVENT = 'titan-custom-study';

export function loadSession(): CustomSession | null {
  try { return parseSession(localStorage.getItem(KEY)) as CustomSession | null; } catch { return null; }
}

export function saveSession(session: CustomSession): void {
  localStorage.setItem(KEY, JSON.stringify(session));
  dispatchEvent(new Event(EVENT));
}

export function clearSession(): void {
  localStorage.removeItem(KEY);
  dispatchEvent(new Event(EVENT));
}

/** Sessão atual, atualizada quando esta ou outra aba muda. */
export function useCustomSession(): CustomSession | null {
  const [session, setSession] = useState(loadSession);
  useEffect(() => {
    const update = () => setSession(loadSession());
    const onStorage = (e: StorageEvent) => { if (e.key === KEY || e.key === null) update(); };
    addEventListener(EVENT, update);
    addEventListener('storage', onStorage);
    return () => { removeEventListener(EVENT, update); removeEventListener('storage', onStorage); };
  }, []);
  return session;
}
