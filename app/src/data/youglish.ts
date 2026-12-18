import {accentOrDefault} from '../domain/youglish.mjs';

const SCRIPT_URL = 'https://youglish.com/public/emb/widget.js';
const ACCENT_KEY = 'titan-yg-accent';

export interface YGWidget {
  fetch(q: string, lang: string, accent?: string): void;
  play(): void; pause(): void; replay(): void; next(): void; previous(): void; close(): void;
}

export interface YGEvents {
  onFetchDone?(e: {totalResult: number}): void;
  onCaptionChange?(e: {caption: string}): void;
  onVideoChange?(e: {video: string}): void;
  onError?(e: {code: number}): void;
}

export interface YGWidgetOptions {width?: number; height?: number; components?: number; autoStart?: number; events?: YGEvents}
export interface YGNamespace {Widget: new (id: string, opts: YGWidgetOptions) => YGWidget}

type YGWindow = Window & {YG?: YGNamespace; onYouglishAPIReady?: () => void};

let loading: Promise<YGNamespace> | null = null;

/** Carrega o script do YouGlish uma vez; se falhar ou passar do prazo, a próxima chamada tenta de novo. */
export function loadYouglish(timeoutMs = 15000): Promise<YGNamespace> {
  const w = window as YGWindow;
  if (w.YG?.Widget) return Promise.resolve(w.YG);
  if (loading) return loading;
  loading = new Promise<YGNamespace>((resolve, reject) => {
    const script = document.createElement('script');
    const fail = () => {
      clearTimeout(timer);
      script.remove();
      loading = null;
      reject(new Error('Não consegui carregar o YouGlish. Confira a internet.'));
    };
    const timer = setTimeout(fail, timeoutMs);
    w.onYouglishAPIReady = () => {
      clearTimeout(timer);
      if (w.YG?.Widget) resolve(w.YG); else fail();
    };
    script.src = SCRIPT_URL;
    script.async = true;
    script.onerror = fail;
    document.head.appendChild(script);
  });
  return loading;
}

export const readAccent = (): string => accentOrDefault(localStorage.getItem(ACCENT_KEY));
export const saveAccent = (id: string): void => localStorage.setItem(ACCENT_KEY, accentOrDefault(id));
