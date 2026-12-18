// Player oficial do YouTube (IFrame API), carregado uma vez.

export interface YTPlayer {
  playVideo(): void; pauseVideo(): void; seekTo(seconds: number, allowSeekAhead: boolean): void;
  getCurrentTime(): number; getPlayerState(): number; destroy(): void;
}
interface YTNamespace {
  Player: new (el: HTMLElement, opts: {
    videoId: string; width?: string; height?: string;
    playerVars?: Record<string, number | string>;
    events?: {onReady?: () => void; onStateChange?: (e: {data: number}) => void; onError?: (e: {data: number}) => void};
  }) => YTPlayer;
}

/** Estado "tocando" da IFrame API. */
export const YT_PLAYING = 1;

let loading: Promise<YTNamespace> | null = null;

export function loadYouTubeApi(): Promise<YTNamespace> {
  const w = window as unknown as {YT?: YTNamespace & {loaded?: number}; onYouTubeIframeAPIReady?: () => void};
  if (w.YT?.Player && w.YT.loaded) return Promise.resolve(w.YT);
  if (loading) return loading;
  loading = new Promise((resolve, reject) => {
    const previous = w.onYouTubeIframeAPIReady;
    w.onYouTubeIframeAPIReady = () => { previous?.(); resolve(w.YT!); };
    const s = document.createElement('script');
    s.src = 'https://www.youtube.com/iframe_api';
    s.async = true;
    s.onerror = () => { loading = null; s.remove(); reject(new Error('Não consegui carregar o player do YouTube.')); };
    document.head.appendChild(s);
  });
  return loading;
}
