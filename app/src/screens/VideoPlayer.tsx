import {useEffect, useRef, useState} from 'react';
import {loadYouTubeApi, YT_PLAYING, type YTPlayer} from '../data/youtube-player';

/** Pedido ao player: tocar de `start` até `end` (null = sem fim), em laço ou não. `n` muda a cada pedido. */
export interface Seek { start: number; end: number | null; loop: boolean; n: number; /** Velocidade (padrão 1). */ rate?: number }

/**
 * Player do YouTube. `seek` pula e toca; com `loop`, volta ao início ao chegar em `end`; sem laço, pausa em `end`
 * só quando `stopAtEnd` (usado no card). `onTime` recebe o segundo atual enquanto toca.
 */
export function VideoPlayer({videoId, seek, stopAtEnd = false, pause = 0, onPlayingChange, onTime, className = ''}: {
  videoId: string; seek: Seek | null; stopAtEnd?: boolean; pause?: number;
  onPlayingChange?: (playing: boolean) => void; onTime?: (sec: number) => void; className?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const player = useRef<YTPlayer | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [online, setOnline] = useState(navigator.onLine);
  const cbs = useRef({onPlayingChange, onTime});
  cbs.current = {onPlayingChange, onTime};
  const range = useRef<Seek | null>(null);

  useEffect(() => {
    const on = () => setOnline(navigator.onLine);
    addEventListener('online', on); addEventListener('offline', on);
    return () => { removeEventListener('online', on); removeEventListener('offline', on); };
  }, []);

  useEffect(() => {
    if (!online || !box.current) return;
    let alive = true;
    const el = document.createElement('div');
    box.current.appendChild(el);
    loadYouTubeApi().then(YT => {
      if (!alive) return;
      player.current = new YT.Player(el, {
        videoId, width: '100%', height: '100%',
        playerVars: {playsinline: 1, rel: 0, modestbranding: 1, cc_load_policy: 0},
        events: {
          onReady: () => alive && setReady(true),
          onStateChange: e => cbs.current.onPlayingChange?.(e.data === YT_PLAYING),
          onError: () => alive && setError('O YouTube não deixou tocar este vídeo aqui.'),
        },
      });
    }).catch(e => alive && setError((e as Error).message));
    return () => { alive = false; setReady(false); player.current?.destroy(); player.current = null; el.remove(); };
  }, [videoId, online]);

  // Pular e tocar o trecho pedido.
  useEffect(() => {
    range.current = seek;
    if (!ready || !seek || !player.current) return;
    player.current.setPlaybackRate(seek.rate ?? 1);
    player.current.seekTo(seek.start, true);
    player.current.playVideo();
  }, [seek, ready]);

  useEffect(() => { if (pause && ready) player.current?.pauseVideo(); }, [pause, ready]);

  // Laço e fim do trecho; avisa o segundo atual.
  useEffect(() => {
    if (!ready) return;
    const id = setInterval(() => {
      const p = player.current;
      if (!p || p.getPlayerState() !== YT_PLAYING) return;
      const now = p.getCurrentTime();
      cbs.current.onTime?.(now);
      const r = range.current;
      if (!r || r.end === null || now < r.end) return;
      if (r.loop) p.seekTo(r.start, true);
      else if (stopAtEnd) { p.pauseVideo(); range.current = null; }
    }, 250);
    return () => clearInterval(id);
  }, [ready, stopAtEnd]);

  if (!online) return <div className={'video-box video-off ' + className}><p className="muted">Sem internet: o vídeo volta quando conectar.</p></div>;
  return (
    <div className={'video-box ' + className}>
      <div ref={box} className="video-frame" />
      {error && <p className="error" role="alert">{error}</p>}
    </div>
  );
}
