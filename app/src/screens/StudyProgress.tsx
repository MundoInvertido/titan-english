import {useEffect, useState} from 'react';
import {Clock, Flame, Trophy, Volume2, VolumeX} from 'lucide-react';
import {marksFor} from '../domain/card-game.mjs';
import {activeMs, clockLabel} from '../domain/study-progress.mjs';
import {dayLabel} from './lesson-game-ui';
import {recordStudyTime, studyTime, type TimeBucket} from '../data/study-time';

export interface Toast {text: string; big: boolean; n: number}

/** Barra com etapas, estudados, faltam, dias seguidos, nível e tempo gasto. O relógio corre só com a tela à vista e em uso. */
export function StudyProgress({done, left, bucket, cardId, scopeIds, reached, streak, level, toast, sound, onSound}: {
  done: number; left: number; bucket: TimeBucket; cardId: string; scopeIds: string[];
  /** Ponto mais alto da barra (0 a 1): as etapas até ele ficam acesas. */
  reached: number; streak: number; level: number | null; toast: Toast | null; sound: boolean; onSound: () => void;
}) {
  const {slot, key} = bucket;
  const [, redraw] = useState(0);
  useEffect(() => {
    let last = Date.now(), activity = last, visible = !document.hidden;
    const count = () => {
      const now = Date.now();
      recordStudyTime({slot, key}, cardId, activeMs(last, now, activity, visible));
      last = now;
    };
    const onActivity = () => { count(); activity = Date.now(); };
    const onVisibility = () => { count(); visible = !document.hidden; activity = Date.now(); };
    const timer = setInterval(() => { count(); redraw(n => n + 1); }, 1000);
    const events = ['pointerdown', 'keydown', 'wheel', 'touchmove'];
    events.forEach(e => addEventListener(e, onActivity, {passive: true}));
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      count();
      clearInterval(timer);
      events.forEach(e => removeEventListener(e, onActivity));
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [slot, key, cardId]);

  const total = done + left;
  return (
    <div className="study-progress">
      <div className="study-progress-row">
        <span><strong>{done}</strong> {done === 1 ? 'estudado' : 'estudados'}</span>
        <span><strong>{left}</strong> {left === 1 ? 'falta' : 'faltam'}</span>
        {streak > 0 && <span className="lesson-streak on" title={dayLabel(streak)}><Flame size={15} aria-hidden="true" />{streak} {streak === 1 ? 'dia' : 'dias'}</span>}
        {level !== null && <span>Nível <strong>{level}</strong></span>}
        <span className="study-progress-time" title="Tempo gasto neste aparelho">
          <Clock size={15} aria-hidden="true" /><span className="sr-only">Tempo gasto: </span>{clockLabel(studyTime(bucket, scopeIds))}
          <button className="icon" aria-pressed={sound} aria-label={sound ? 'Desligar o som' : 'Ligar o som'} title="Som" onClick={onSound}>
            {sound ? <Volume2 size={16} /> : <VolumeX size={16} />}</button></span>
      </div>
      <div className="study-bar" role="progressbar" aria-label="Cards estudados" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done}>
        <div className="music-xp-bar"><span style={{width: `${total ? done / total * 100 : 0}%`}} /></div>
        {marksFor(total).map(m => <i key={m.at} className={reached >= m.at ? 'on' : ''} style={{left: `${m.at * 100}%`}} />)}
        <Trophy size={20} aria-hidden="true" />
      </div>
      <div className="music-toast-slot" aria-live="polite">
        {toast && <span key={toast.n} className={`music-toast ${toast.big ? 'cheer' : 'perfect'}`}>{toast.text}</span>}
      </div>
    </div>
  );
}
