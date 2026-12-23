import {Flame} from 'lucide-react';
import {setLessonGoal, type LessonGame} from '../data/lesson-stats';
import {GOALS, goalProgress, streakDays} from '../domain/lesson-game.mjs';
import {levelFromXp} from '../domain/music-score.mjs';

/** Barra da meta de hoje (reaproveita a barra de XP do Music). */
export function GoalBar({xp, goal}: {xp: number; goal: number}) {
  return (
    <div className="music-xp-bar" role="progressbar" aria-label="Meta de hoje" aria-valuemin={0} aria-valuemax={goal} aria-valuenow={Math.min(xp, goal)}>
      <span style={{width: `${Math.min(100, (100 * xp) / goal)}%`}} />
    </div>
  );
}

export const dayLabel = (n: number) => `${n} ${n === 1 ? 'dia seguido' : 'dias seguidos'}`;

/** Topo das Lessons: meta do dia, ofensiva e nível. */
export function GamePanel({game}: {game: LessonGame}) {
  const g = goalProgress(game.stats.days, game.today, game.stats.goal);
  const streak = streakDays(game.studyDays, game.today);
  const lv = levelFromXp(game.stats.xp);
  return (
    <div className="music-xp compact lesson-game">
      <div className="row">
        <strong>{g.done ? 'Meta de hoje cumprida' : 'Meta de hoje'}</strong>
        <span className="muted">{g.xp}/{g.goal} XP</span>
      </div>
      <GoalBar xp={g.xp} goal={g.goal} />
      <div className="row lesson-game-foot">
        <span className={'lesson-streak' + (streak ? ' on' : '')}><Flame size={16} aria-hidden="true" />{dayLabel(streak)}</span>
        <span className="muted">Nível {lv.level} · {game.stats.xp} XP</span>
        <label className="lesson-goal">
          <span className="muted">Meta</span>
          <select value={g.goal} onChange={e => void setLessonGoal(Number(e.target.value))}>
            {GOALS.map(n => <option key={n} value={n}>{n} XP</option>)}
          </select>
        </label>
      </div>
    </div>
  );
}
