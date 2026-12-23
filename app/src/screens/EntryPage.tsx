import {useEffect, useMemo, useState} from 'react';
import {GitCompare, PenLine, Play, RefreshCw, Trash2, Video, Volume2} from 'lucide-react';
import {markSeen, savePractice, type Entry, type Lesson, type LessonDoc, type Moment} from '../data/lessons';
import {compareEntry, deleteEntry, redoEntry} from '../data/entries';
import {addHighlightTo, addLessonHighlight, entryHighlightId, loadParts, sendEntryToPrepare, type Highlight, type TextDoc} from '../data/texts';
import type {ProvidersDoc} from '../data/providers';
import {addLessonXp, type LessonGame} from '../data/lesson-stats';
import {browserSay} from '../data/browser-voice';
import {basePhrase, differenceId, entryLesson} from '../domain/entries.mjs';
import {sessionXp} from '../domain/lesson-game.mjs';
import {isPending} from '../domain/prepare.mjs';
import {HearVideos} from './HearVideos';
import {LessonPractice, SKILLS, SKILL_LABEL} from './LessonPractice';
import {Selectable} from './Selectable';
import {VideoPlayer, type Seek} from './VideoPlayer';

const CATEGORY = {phrasal: 'Phrasal verb', expression: 'Expressão', difference: 'Qual a diferença'};
const STATUS = {seen: 'Vista', practiced: 'Praticada'};

const Say = ({text}: {text: string}) => (
  <button className="icon" aria-label="Ouvir a frase" title="Ouvir a frase" onClick={() => browserSay(text)}><Volume2 size={16} /></button>
);

const textLink = (m: Moment) => m.source === 'music' ? `#/musicas/${m.textId}/estudar` : `#/${m.source === 'video' ? 'videos' : 'estudar'}/${m.textId}`;

/** Lição de uma expressão ou de uma diferença (#/licoes/expr-… e #/licoes/dif-…). */
export function EntryPage({doc, entry, lessons, texts, highlights, providers, game}: {
  doc: LessonDoc; entry: Entry; lessons: LessonDoc[]; texts: TextDoc[]; highlights: Highlight[]; providers: ProvidersDoc; game: LessonGame;
}) {
  const {id} = doc;
  const [practicing, setPracticing] = useState(false);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [hearing, setHearing] = useState(false);
  const [clip, setClip] = useState<{videoId: string; seek: Seek} | null>(null);
  const difference = entry.category === 'difference';
  const similar = entry.similar.filter(s => basePhrase(s) !== basePhrase(entry.phrase));
  // Só muda ao refazer: salvar o resultado não pode recomeçar a sessão.
  const lesson = useMemo(() => entryLesson(id, entry) as Lesson, [id, entry.rev]); // eslint-disable-line
  const moments = Object.entries(entry.moments);
  const usedSenses = new Set(moments.map(([, m]) => m.sense));
  // Posição de cada frase na lição, para o grifo; `rev` separa as frases de antes de refazer.
  const firstIndex = entry.senses.map((_, s) => entry.senses.slice(0, s).reduce((n, x) => n + x.examples.length, 0));
  const exampleIndex = (sense: number, k: number) => 1000 * (entry.rev + 1) + firstIndex[sense] + k;
  const cards = highlights.find(h => h.id === entryHighlightId(id) && !h.dismissed);
  const alive = (lessonId: string) => lessons.some(l => l.id === lessonId && l.entry && !l.deleted);

  useEffect(() => { markSeen(id, doc).catch(() => {}); }, [id]); // eslint-disable-line

  async function run(label: string, job: () => Promise<unknown>) {
    setBusy(label); setError('');
    try { await job(); } catch (e) { setError((e as Error).message); } finally { setBusy(''); }
  }

  async function markMoment(m: Moment, start: number, end: number) {
    const paragraph = (await loadParts(m.textId))[m.part]?.[m.para] ?? '';
    const at = paragraph.startsWith(m.sentence, m.offset) ? m.offset : paragraph.indexOf(m.sentence);
    if (at < 0) throw new Error('A frase não está mais no texto de origem.');
    await addHighlightTo(m.textId, m.part, m.para, at + start, at + end, paragraph, highlights, providers);
  }

  const redo = () => {
    if (confirm('Refazer troca a explicação e as frases da IA. Suas frases e seu progresso ficam.')) void run('redo', async () => { await redoEntry(doc, providers); setPracticing(false); });
  };
  const remove = () => {
    if (confirm('Apagar esta lição? Os grifos e cards criados a partir dela continuam.')) void run('delete', async () => { await deleteEntry(id); location.hash = '#/licoes'; });
  };
  const compare = (other: string) => run(other, async () => {
    const next = await compareEntry(doc, other, providers);
    // Quem saiu da lição enquanto a IA respondia fica onde está.
    if (location.hash === `#/licoes/${id}`) location.hash = `#/licoes/${next}`;
  });

  const whole = (
    <>
      <div className="prep-group">
        <h2>Resposta rápida</h2>
        <p className="entry-answer">{entry.answer}</p>
      </div>

      {moments.length > 0 && (
        <div className="prep-group">
          <h2>No seu conteúdo</h2>
          {clip && <div className="video-dock lesson-video"><VideoPlayer videoId={clip.videoId} seek={clip.seek} stopAtEnd /></div>}
          <ul className="lesson-examples">
            {moments.map(([key, m]) => {
              const exists = texts.some(t => t.id === m.textId);
              const sense = m.sense !== null ? entry.senses[m.sense] : undefined;
              return (
                <li key={key}>
                  <p className="en">
                    {exists
                      ? <Selectable text={m.sentence} mark={m.target} onPick={(s, e) => markMoment(m, s, e)} />
                      : m.sentence}
                    {' '}<Say text={m.sentence} />
                  </p>
                  <p className="row lesson-actions">
                    {exists && m.videoId && m.t !== undefined && (
                      <button className="btn quiet" onClick={() => setClip(c => ({videoId: m.videoId!, seek: {start: Math.max(0, m.t! - 0.5), end: m.end ?? null, loop: false, n: (c?.seek.n ?? 0) + 1}}))}>
                        <Play size={16} aria-hidden="true" />Ouvir no vídeo</button>
                    )}
                    {sense && (
                      <button className="btn quiet" onClick={() => document.getElementById(`sentido-${m.sense}`)?.scrollIntoView({block: 'start'})}>
                        Sentido {m.sense! + 1}: {sense.title}</button>
                    )}
                    <span className="muted">De {exists ? <a href={textLink(m)}>{m.textTitle}</a> : m.textTitle}</span>
                  </p>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <div className="prep-group">
        <h2>{difference ? 'Quando usar cada um' : entry.senses.length === 1 ? 'Sentido' : `${entry.senses.length} sentidos`}</h2>
        <p className="muted">Selecione um trecho de uma frase para grifar.</p>
        {entry.senses.map((s, i) => (
          <section key={i} id={`sentido-${i}`} className="entry-sense">
            <h3>{difference ? s.title : `${i + 1}. ${s.title}`}{usedSenses.has(i) && <span className="entry-tag">No seu conteúdo</span>}</h3>
            {s.note && <p className="muted">{s.note}</p>}
            <ul className="lesson-examples">
              {s.examples.map((e, k) => (
                <li key={`${entry.rev}-${k}`}>
                  <p className="en">
                    <Selectable text={e.en} mark={e.target} onPick={(a, b) => addLessonHighlight(id, entry.phrase, exampleIndex(i, k), e.en, a, b, highlights, providers).then(() => {})} />
                    {' '}<Say text={e.en} />
                  </p>
                  <p className="muted">{e.pt}</p>
                  {e.note && <p className="entry-note">{e.note}</p>}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      {!difference && similar.length > 0 && (
        <div className="prep-group">
          <h2>Parecidas</h2>
          <p className="row lesson-actions">
            {similar.map(other => {
              const dif = differenceId(entry.phrase, other);
              return alive(dif)
                ? <a key={other} className="btn quiet" href={`#/licoes/${dif}`}><GitCompare size={16} aria-hidden="true" />Diferença de {other}</a>
                : <button key={other} className="btn quiet" disabled={Boolean(busy)} onClick={() => void compare(other)}>
                    <GitCompare size={16} aria-hidden="true" />{busy === other ? 'Comparando…' : `Comparar com ${other}`}</button>;
            })}
          </p>
        </div>
      )}
    </>
  );

  return (
    <section className="card page-card lesson-page">
      <p className="muted"><a className="quiet-link" href="#/licoes">← Lessons</a>
        {entry.from && alive(entry.from) && <> · Veio de <a href={`#/licoes/${entry.from}`}>{lessons.find(l => l.id === entry.from)!.entry!.phrase}</a></>}</p>
      <h2 className="entry-title">{entry.phrase}</h2>
      <div className="row deck-head">
        <span className="muted">{CATEGORY[entry.category]} · {STATUS[doc.status ?? 'seen']}</span>
        <span className="row lesson-actions">
          {!difference && (!cards
            ? <button className="btn" disabled={Boolean(busy)} onClick={() => void run('cards', () => sendEntryToPrepare(id, entry))}><PenLine size={16} aria-hidden="true" />Criar cards</button>
            : isPending(cards) ? <a className="btn" href="#/preparar"><PenLine size={16} aria-hidden="true" />Ver no Preparar</a> : <span className="muted">Cards criados</span>)}
          {!practicing && <button className="btn primary" onClick={() => setPracticing(true)}>Praticar</button>}
        </span>
      </div>
      {doc.skills && Object.keys(doc.skills).length > 0 && (
        <p className="muted lesson-best">Melhor: {SKILLS.filter(k => doc.skills![k]).map(k => `${SKILL_LABEL[k]} ${doc.skills![k]!.right}/${doc.skills![k]!.total}`).join(' · ')}</p>
      )}
      {error && <p className="error" role="alert">{error}</p>}

      {practicing && (
        <div className="prep-group">
          <h2>Praticar</h2>
          <LessonPractice key={entry.rev} lesson={lesson} providers={providers} game={game} onDone={(right, total, skills) => {
            savePractice(id, right, total, doc, skills).catch(() => {});
            addLessonXp(sessionXp(right, total), game.today).catch(() => {});
          }} />
          <p><button className="btn quiet" onClick={() => setPracticing(false)}>Fechar exercícios</button></p>
        </div>
      )}
      {practicing ? <details className="lesson-whole"><summary>Ver a lição inteira</summary>{whole}</details> : whole}

      <p className="row lesson-actions lesson-foot">
        {!difference && <button className="btn quiet" onClick={() => setHearing(true)}><Video size={16} aria-hidden="true" />Ver em vídeos</button>}
        <button className="btn quiet" disabled={Boolean(busy)} onClick={redo}><RefreshCw size={16} aria-hidden="true" />{busy === 'redo' ? 'Refazendo…' : 'Refazer lição'}</button>
        <button className="btn quiet" disabled={Boolean(busy)} onClick={remove}><Trash2 size={16} aria-hidden="true" />Apagar</button>
      </p>
      {hearing && <HearVideos query={entry.phrase} onClose={() => setHearing(false)} />}
    </section>
  );
}
