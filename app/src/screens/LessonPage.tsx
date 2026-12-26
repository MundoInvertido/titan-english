import {useEffect, useRef, useState} from 'react';
import {Play, Video, Volume2} from 'lucide-react';
import {markSeen, savePractice, type Lesson, type LessonDoc, type Point} from '../data/lessons';
import {addHighlightTo, loadParts, type Highlight} from '../data/texts';
import type {ProvidersDoc} from '../data/providers';
import {browserSay} from '../data/browser-voice';
import {Selectable} from './Selectable';
import {LessonPractice, SKILLS, SKILL_LABEL, canPractice} from './LessonPractice';
import {addLessonXp, type LessonGame} from '../data/lesson-stats';
import {sessionXp} from '../domain/lesson-game.mjs';
import {HearVideos} from './HearVideos';
import {VideoPlayer, type Seek} from './VideoPlayer';

const POINT_KIND: Record<string, string> = {grammar: 'Gramática', phrasal: 'Phrasal verb', expression: 'Expressão', pronunciation: 'Pronúncia'};
const STATUS: Record<string, string> = {seen: 'Vista', practiced: 'Praticada'};

/** Lição antiga, gerada de um texto inteiro (#/licoes/mine-…). As novas abrem na EntryPage. */
export function LessonPage({state, lesson, highlights, providers, game}: {state: LessonDoc; lesson: Lesson; highlights: Highlight[]; providers: ProvidersDoc; game: LessonGame}) {
  const {id} = state;
  const [practicing, setPracticing] = useState(false);
  const [hearing, setHearing] = useState<string | null>(null);
  const [seek, setSeek] = useState<Seek | null>(null);
  const parts = useRef<Promise<string[][]> | null>(null);
  const video = lesson.origin?.videoId;

  useEffect(() => { markSeen(id, state).catch(() => {}); }, [id]); // eslint-disable-line

  async function markPoint(p: Point, start: number, end: number) {
    const o = lesson.origin!;
    parts.current ??= loadParts(o.textId);
    const paragraph = (await parts.current)[o.part]?.[p.para];
    if (!paragraph) throw new Error('O texto de origem não foi encontrado.');
    const base = p.offset ?? paragraph.indexOf(p.sentence);
    if (base < 0) throw new Error('A frase não está mais no texto de origem.');
    await addHighlightTo(o.textId, o.part, p.para, base + start, base + end, paragraph, highlights, providers);
  }

  const whole = (
    <>
      {lesson.points && lesson.points.length > 0 && (
        <div className="prep-group">
          <h2>Pontos</h2>
          {video && <div className="video-dock lesson-video"><VideoPlayer videoId={video} seek={seek} stopAtEnd /></div>}
          <ul className="lesson-points">
            {lesson.points.map((p, k) => (
              <li key={k}>
                <p className="lesson-point-head"><strong>{p.title}</strong> <span className="muted">· {POINT_KIND[p.kind]}</span></p>
                <p><Selectable text={p.sentence} mark={p.target} onPick={(s, e) => markPoint(p, s, e)} /></p>
                <p>{p.explanation}</p>
                {p.pattern && <p className="muted">{p.pattern}</p>}
                <p className="row lesson-actions">
                  <button className="icon" aria-label="Ouvir a frase" title="Ouvir a frase" onClick={() => browserSay(p.sentence)}><Volume2 size={16} /></button>
                  {video && p.t !== undefined && (
                    <button className="btn quiet" onClick={() => setSeek(n => ({start: Math.max(0, p.t! - 0.5), end: p.end ?? null, loop: false, n: (n?.n ?? 0) + 1}))}>
                      <Play size={16} aria-hidden="true" />Ouvir no vídeo</button>
                  )}
                  <button className="icon" aria-label={`Ver "${p.target}" em vídeos`} title="Ver em vídeos" onClick={() => setHearing(p.target)}><Video size={16} /></button>
                </p>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );

  return (
    <section className="card page-card lesson-page">
      <p className="muted"><a className="quiet-link" href="#/licoes">← Lições</a></p>
      <h2 className="entry-title">{lesson.title}</h2>
      <div className="row deck-head">
        <span className="home-card-label"><span>Lição antiga · {STATUS[state.status ?? 'seen']}</span></span>
        {!practicing && canPractice(lesson) && <button className="btn primary" onClick={() => setPracticing(true)}>Praticar</button>}
      </div>
      {state.skills && Object.keys(state.skills).length > 0 && (
        <p className="muted lesson-best">Melhor: {SKILLS.filter(k => state.skills![k]).map(k => `${SKILL_LABEL[k]} ${state.skills![k]!.right}/${state.skills![k]!.total}`).join(' · ')}</p>
      )}
      {lesson.description && <p>{lesson.description}</p>}
      {lesson.origin && <p className="muted">De <a href={`#/${video ? 'videos' : 'estudar'}/${lesson.origin.textId}`}>{lesson.origin.title}</a></p>}

      {practicing && (
        <div className="prep-group">
          <h2>Praticar</h2>
          <LessonPractice lesson={lesson} providers={providers} game={game} onDone={(r, t, sk) => {
            savePractice(id, r, t, state, sk).catch(() => {});
            addLessonXp(sessionXp(r, t), game.today).catch(() => {});
          }} />
          <p><button className="btn quiet" onClick={() => setPracticing(false)}>Fechar exercícios</button></p>
        </div>
      )}
      {practicing ? <details className="lesson-whole"><summary>Ver a lição inteira</summary>{whole}</details> : whole}
      {hearing && <HearVideos query={hearing} onClose={() => setHearing(null)} />}
    </section>
  );
}
