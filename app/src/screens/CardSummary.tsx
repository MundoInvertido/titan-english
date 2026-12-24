import {Flame} from 'lucide-react';
import type {CardStats} from '../data/card-stats';
import {levelFromXp} from '../domain/music-score.mjs';
import {durationLabel} from '../domain/study-progress.mjs';
import {dayLabel} from './lesson-game-ui';

/** Fim do estudo: cards, tempo e, fora do Só treinar, XP de hoje e nível. */
export function CardSummary({count, ms, stats, today, streak, party}: {count: number; ms: number; stats: CardStats | null; today: string; streak: number; party: boolean}) {
  const lv = stats && levelFromXp(stats.xp);
  return (
    <div className="music-summary card-summary">
      {party && <div className="music-confetti" aria-hidden="true">{Array.from({length: 24}, (_, n) => <i key={n} style={{'--i': n} as React.CSSProperties} />)}</div>}
      <dl className="music-stats">
        <div><dt>{count === 1 ? 'Card estudado' : 'Cards estudados'}</dt><dd>{count}</dd></div>
        <div><dt>Tempo</dt><dd>{durationLabel(ms)}</dd></div>
        {stats && lv && <>
          <div><dt>XP de hoje</dt><dd>{stats.days[today] ?? 0}</dd></div>
          <div><dt>Nível</dt><dd>{lv.level}</dd></div>
        </>}
      </dl>
      {lv && (
        <div className="music-xp">
          <div className="music-xp-bar" role="progressbar" aria-label="Nível dos cards" aria-valuemin={0} aria-valuemax={lv.need} aria-valuenow={lv.into}>
            <span style={{width: `${100 * lv.into / lv.need}%`}} /></div>
          <span className="muted hint">
            {streak > 0 && <><span className="lesson-streak on"><Flame size={16} aria-hidden="true" />{dayLabel(streak)}</span> · </>}
            {lv.need - lv.into} XP para o nível {lv.level + 1}</span>
        </div>
      )}
    </div>
  );
}
