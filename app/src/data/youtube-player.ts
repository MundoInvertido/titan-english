// Player oficial do YouTube (IFrame API), carregado uma vez.

export interface YTPlayer {
  playVideo(): void; pauseVideo(): void; seekTo(seconds: number, allowSeekAhead: boolean): void;
  getCurrentTime(): number; setPlaybackRate(rate: number): void; getDuration(): number; getPlayerState(): number; destroy(): void;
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

/**
 * Duração do vídeo (s), lida com um player escondido que é desfeito em seguida; null se não der em `timeoutMs`
 * (sem internet, vídeo bloqueado para incorporar, etc.).
 */
export async function videoDuration(videoId: string, timeoutMs = 8000): Promise<number | null> {
  let YT: YTNamespace;
  try { YT = await loadYouTubeApi(); } catch { return null; }
  const box = document.createElement('div');
  box.setAttribute('aria-hidden', 'true');
  box.style.cssText = 'position:fixed;left:-9999px;top:0;width:200px;height:120px;pointer-events:none;';
  const el = document.createElement('div');
  box.appendChild(el);
  document.body.appendChild(box);
  let player: YTPlayer | null = null;
  try {
    return await new Promise<number | null>(resolve => {
      const give = setTimeout(() => resolve(null), timeoutMs);
      const done = (v: number | null) => { clearTimeout(give); resolve(v); };
      player = new YT.Player(el, {
        videoId, width: '200', height: '120', playerVars: {autoplay: 0, controls: 0},
        events: {
          onReady: () => {
            const t0 = Date.now();
            const look = () => {
              const d = player?.getDuration() ?? 0;
              if (d > 0) done(d);
              else if (Date.now() - t0 < timeoutMs) setTimeout(look, 200);
            };
            look();
          },
          onError: () => done(null),
        },
      });
    });
  } finally {
    try { (player as YTPlayer | null)?.destroy(); } catch { /* já saiu */ }
    box.remove();
  }
}
