import {useEffect, useMemo, useState} from 'react';
import {Pause, Play, RotateCcw} from 'lucide-react';
import type {Card} from '../data/cards';
import {phraseSegments} from '../domain/dashboard.mjs';
import {cardAudio, CARD_RATES, savedCardRate, type CardAudioState} from '../data/card-audio';

/** Player do áudio do card: a faixa é a própria frase, um trecho por palavra, com a expressão em marca-texto. */
export function CardPlayer({card, title}: {card: Card; title: string}) {
  const [state, setState] = useState<CardAudioState>(cardAudio.current);
  const [rate, setRate] = useState(savedCardRate);
  useEffect(() => cardAudio.subscribe(setState), []);

  const mine = cardAudio.cardId === card.id;
  const status = mine ? state.status : 'idle';
  const progress = mine ? state.progress : 0;
  const source = mine ? state.source : null;
  const playing = status === 'playing' || status === 'loading';
  const label = status === 'loading' ? 'Carregando…' : source === 'ai' ? 'Voz de IA' : source === 'browser' ? 'Voz do navegador' : card.audio ? 'Voz de IA' : 'Voz do navegador';

  const words = useMemo(() => phraseSegments(card.front) as {size: number; mark: boolean}[], [card.front]);
  const letters = words.reduce((n, w) => n + w.size, 0) || 1;
  let before = 0;

  return (
    <div className={'card-player' + (playing ? ' playing' : '')} role="group" aria-label={`Áudio: ${title}`}>
      <button className="icon listen-play" aria-label={playing ? 'Pausar' : 'Ouvir'} title={playing ? 'Pausar' : 'Ouvir'} onClick={() => cardAudio.toggle(card)}>
        {playing ? <Pause size={22} fill="currentColor" strokeWidth={0} /> : <Play size={22} fill="currentColor" strokeWidth={0} />}
      </button>
      <div className="phrase-track" aria-hidden="true">
        {words.map((w, i) => {
          const filled = Math.min(1, Math.max(0, (progress * letters - before) / w.size));
          before += w.size;
          return <span key={i} className={w.mark ? 'mark' : ''} style={{flexGrow: w.size}}><i style={{transform: `scaleX(${filled})`}} /></span>;
        })}
      </div>
      <button className="icon" aria-label="Ouvir do começo" title="Ouvir do começo" onClick={() => void cardAudio.play(card)}><RotateCcw size={18} /></button>
      <div className="card-player-foot">
        <span className="card-player-voice">{label}</span>
        <div className="listen-rates" role="group" aria-label="Velocidade">
          {CARD_RATES.map(r => (
            <button key={r} className={r === rate ? 'on' : ''} aria-pressed={r === rate} onClick={() => { setRate(r); cardAudio.setRate(r); }}>{String(r).replace('.', ',')}×</button>
          ))}
        </div>
        {mine && state.error && <span className="error" role="alert">{state.error}</span>}
      </div>
    </div>
  );
}
