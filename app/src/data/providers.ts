import {doc, onSnapshot, setDoc, type Unsubscribe} from 'firebase/firestore';
import {db, currentUid} from '../firebase';
import {acked} from './texts';

export interface ProviderConfig {key?: string; baseUrl?: string; model?: string}
export interface ProvidersDoc {llm: string; configs: Record<string, ProviderConfig>; updatedAt: number}
export const DEFAULT_PROVIDERS: ProvidersDoc = {llm: 'firebase', configs: {}, updatedAt: 0};

// Chaves ficam sincronizadas no banco (só o dono lê) e não entram no backup baixado.
const providersDoc = () => doc(db, `users/${currentUid()}/settings`, 'providers');

export const watchProviders = (cb: (p: ProvidersDoc) => void): Unsubscribe =>
  onSnapshot(providersDoc(), snap => cb({...DEFAULT_PROVIDERS, ...(snap.data() as Partial<ProvidersDoc> | undefined)}));

/** Grava a configuração de um provedor e o escolhe para a IA. */
export function saveProvider(current: ProvidersDoc, id: string, config: ProviderConfig): Promise<void | void> {
  const configs = {...current.configs, [id]: {key: config.key?.trim() ?? '', baseUrl: config.baseUrl?.trim() ?? '', model: config.model?.trim() ?? ''}};
  return acked(setDoc(providersDoc(), {llm: id, configs, updatedAt: Date.now()}));
}

export const clearKeys = (): Promise<void | void> => acked(setDoc(providersDoc(), {...DEFAULT_PROVIDERS, updatedAt: Date.now()}));
