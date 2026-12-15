import {useEffect, useState} from 'react';
import {watchSync} from '../data/cards';

export function SyncBadge() {
  const [pending, setPending] = useState(false);
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const unsub = watchSync(setPending);
    const on = () => setOnline(true), off = () => setOnline(false);
    addEventListener('online', on); addEventListener('offline', off);
    return () => { unsub(); removeEventListener('online', on); removeEventListener('offline', off); };
  }, []);
  const saved = pending || !online;
  return <span className="sync" data-state={saved ? 'pending' : 'ok'} role="status">{saved ? 'Salvo neste aparelho' : 'Sincronizado'}</span>;
}
