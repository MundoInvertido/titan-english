import {useEffect, useState} from 'react';
import {Clock} from 'lucide-react';
import {activeMs, clockLabel} from '../domain/study-progress.mjs';
import {recordStudyTime, studyTime, type TimeBucket} from '../data/study-time';

/** Estudados, faltam e tempo gasto. O relógio corre só com a tela à vista e em uso. */
export function StudyProgress({done, left, bucket, cardId, scopeIds}: {done: number; left: number; bucket: TimeBucket; cardId: string; scopeIds: string[]}) {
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
        <span className="study-progress-time" title="Tempo gasto neste aparelho">
          <Clock size={15} aria-hidden="true" /><span className="sr-only">Tempo gasto: </span>{clockLabel(studyTime(bucket, scopeIds))}</span>
      </div>
      <div className="music-progress" role="progressbar" aria-label="Cards estudados" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done}>
        <span style={{width: `${total ? done / total * 100 : 0}%`}} /></div>
    </div>
  );
}
