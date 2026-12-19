import {useEffect, useState} from 'react';
import {Pause, Play, RotateCcw, Volume2} from 'lucide-react';
import type {Card} from '../data/cards';
import {cardAudio, CARD_RATES, savedCardRate, type CardAudioState} from '../data/card-audio';

/** Player do áudio do card, no mesmo estilo do Ouvir do Estudar: play/pausa, recomeçar, progresso e velocidade. */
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

  return (
    <div className="card-player">
      <div className="listen-now">
        <span className="listen-art" aria-hidden="true"><Volume2 size={20} /></span>
        <div className="listen-title">
          <strong>{title}</strong>
          <span>{label}</span>
        </div>
        <button className="icon" aria-label="Ouvir do começo" title="Ouvir do começo" onClick={() => void cardAudio.play(card)}><RotateCcw size={18} /></button>
        <button className="icon listen-play" aria-label={playing ? 'Pausar' : 'Ouvir'} title={playing ? 'Pausar' : 'Ouvir'} onClick={() => cardAudio.toggle(card)}>
          {playing ? <Pause size={20} /> : <Play size={20} />}
        </button>
        <span className="listen-progress" style={{width: `${Math.round(progress * 100)}%`}} />
      </div>
      <div className="card-player-foot">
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
