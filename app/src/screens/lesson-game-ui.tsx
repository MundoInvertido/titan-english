import {Check, Flame, Lock, Play} from 'lucide-react';
import {setLessonGoal, setTrackStart, type LessonGame} from '../data/lesson-stats';
import {GOALS, goalProgress, pathView, streakDays} from '../domain/lesson-game.mjs';
import {levelFromXp} from '../domain/music-score.mjs';

type PathLesson = {id: string; title: string; group: string; status: 'new' | 'seen' | 'practiced'};
type PathNode = PathLesson & {index: number; state: 'done' | 'current' | 'open' | 'locked'};
const STATUS: Record<string, string> = {new: 'Nova', seen: 'Vista', practiced: 'Praticada'};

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

/** Caminho de uma trilha: um nó por lição, em ordem, com trava leve. */
export function LessonPath({track, lessons, start}: {track: string; lessons: PathLesson[]; start: number}) {
  const nodes = pathView(lessons, start) as PathNode[];
  const groups: {title: string; nodes: PathNode[]}[] = [];
  for (const n of nodes) {
    if (groups.at(-1)?.title !== n.group) groups.push({title: n.group, nodes: []});
    groups.at(-1)!.nodes.push(n);
  }
  function unlock(n: PathNode) {
    if (!confirm(`Liberar o caminho até "${n.title}"? As lições antes dela ficam abertas.`)) return;
    void setTrackStart(track, n.index);
    location.hash = `#/licoes/${n.id}`;
  }
  const body = (n: PathNode) => (
    <>
      <span className="lesson-dot" aria-hidden="true">
        {n.state === 'done' ? <Check size={20} /> : n.state === 'current' ? <Play size={18} /> : n.state === 'locked' ? <Lock size={16} /> : n.index + 1}
      </span>
      <span className="lesson-node-text">
        <span className="lesson-node-title">{n.title}</span>
        <span className="muted">{n.state === 'locked' ? 'Trancada · Começar daqui' : n.state === 'current' ? 'Próxima' : STATUS[n.status]}</span>
      </span>
    </>
  );
  return (
    <>
      {groups.map(g => (
        <div key={g.title} className="prep-group">
          <h2>{g.title}</h2>
          <ol className="lesson-path">
            {g.nodes.map(n => (
              <li key={n.id} className={`lesson-node ${n.state}`}>
                {n.state === 'locked'
                  ? <button className="lesson-node-link" onClick={() => unlock(n)}>{body(n)}</button>
                  : <a className="lesson-node-link" href={`#/licoes/${n.id}`} aria-current={n.state === 'current' ? 'step' : undefined}>{body(n)}</a>}
              </li>
            ))}
          </ol>
        </div>
      ))}
    </>
  );
}
