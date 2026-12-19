import {useEffect, useState} from 'react';
import {Music as MusicIcon, Plus, Trash2} from 'lucide-react';
import {deleteText, type Highlight, type TextDoc} from '../data/texts';
import {watchMusicXp} from '../data/music';
import {levelFromXp} from '../domain/music-score.mjs';
import {LEVELS} from '../domain/lyrics-game.mjs';
import {AddMusic} from './AddMusic';

/** Melhor resultado guardado, no nível mais difícil já jogado: "Difícil 85%". */
function bestLabel(t: TextDoc): string {
  const best = t.music?.best;
  if (!best) return '';
  const lv = [...LEVELS].reverse().find(l => best[l.id as keyof typeof best]);
  if (!lv) return '';
  const s = best[lv.id as keyof typeof best]!;
  return `${lv.label} ${Math.round(100 * s.right / Math.max(1, s.right + s.wrong))}%`;
}

/** Lista de Music (#/musicas). */
export function Music({texts: all, highlights}: {texts: TextDoc[]; highlights: Highlight[]}) {
  const songs = all.filter(t => t.music);
  const [adding, setAdding] = useState(songs.length === 0);
  const [error, setError] = useState('');
  const [xp, setXp] = useState(0);
  useEffect(() => watchMusicXp(setXp), []);
  const lv = levelFromXp(xp);

  async function remove(t: TextDoc) {
    if (!confirm(`Apagar a música "${t.title}"? Os grifos somem, mas os cards já criados e o baralho continuam.`)) return;
    try { await deleteText(t.id); } catch (e) { setError((e as Error).message); }
  }

  return (
    <section className="card page-card">
      <div className="row deck-head">
        <span className="home-card-label">
          <MusicIcon size={16} aria-hidden="true" />
          <span>{songs.length} {songs.length === 1 ? 'música' : 'músicas'}</span>
        </span>
        {!adding && <button className="btn primary" onClick={() => setAdding(true)}><Plus size={16} aria-hidden="true" />Nova música</button>}
      </div>

      {xp > 0 && (
        <div className="music-xp compact">
          <div className="row"><strong>Nível {lv.level}</strong><span className="muted">{xp} XP · faltam {lv.need - lv.into} para o nível {lv.level + 1}</span></div>
          <div className="music-xp-bar" role="progressbar" aria-label="XP até o próximo nível" aria-valuemin={0} aria-valuemax={lv.need} aria-valuenow={lv.into}><span style={{width: `${100 * lv.into / lv.need}%`}} /></div>
        </div>
      )}
      {adding && <AddMusic canCancel={songs.length > 0} onCancel={() => setAdding(false)} />}
      {error && <p className="error" role="alert">{error}</p>}
      {!songs.length && !adding && <p className="muted">Adicione o link de um clipe do YouTube para começar.</p>}
      <ul className="text-list">
        {songs.map(t => (
          <li key={t.id}>
            <a className="text-title" href={`#/musicas/${t.id}`}>{t.title}</a>
            <span className="muted">{bestLabel(t) || `${highlights.filter(h => h.textId === t.id).length} grifos`}</span>
            <a className="btn" href={`#/musicas/${t.id}`}>Jogar</a>
            <button className="icon" aria-label={`Apagar ${t.title}`} title="Apagar música" onClick={() => remove(t)}><Trash2 size={16} /></button>
          </li>
        ))}
      </ul>
    </section>
  );
}
