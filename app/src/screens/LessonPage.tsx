import {useEffect, useMemo, useRef, useState} from 'react';
import {ExternalLink, Highlighter, Play, Sparkles, Video, Volume2} from 'lucide-react';
import {loadLesson, markSeen, savePractice, savePtExplanation, type Lesson, type LessonDoc, type PhrasalItem, type Point, type VerbItem} from '../data/lessons';
import {addHighlightTo, addLessonHighlight, loadParts, type Highlight} from '../data/texts';
import {explainLessonWithLlm} from '../data/llm';
import type {ProvidersDoc} from '../data/providers';
import {browserSay} from '../data/browser-voice';
import {parseMarkdown} from '../domain/markdown.mjs';
import {MarkdownView} from './MarkdownView';
import {LessonPractice, SKILLS, SKILL_LABEL, canGuide, canPractice, type PracticeMode} from './LessonPractice';
import {addLessonXp, type LessonGame} from '../data/lesson-stats';
import {sessionXp} from '../domain/lesson-game.mjs';
import {HearVideos} from './HearVideos';
import {VideoPlayer, type Seek} from './VideoPlayer';

const KIND: Record<string, string> = {
  grammar: 'Gramática', reading: 'Leitura', phrasal: 'Phrasal verbs', irregular: 'Verbos irregulares', reference: 'Referência', mine: 'Do meu conteúdo'
};
const POINT_KIND: Record<string, string> = {grammar: 'Gramática', phrasal: 'Phrasal verb', expression: 'Expressão', pronunciation: 'Pronúncia'};
const STATUS: Record<string, string> = {seen: 'Vista', practiced: 'Praticada'};

/** Frase em que se pode selecionar um trecho e grifar. `mark` destaca o alvo (lições geradas). */
function Selectable({text, mark, onPick}: {text: string; mark?: string; onPick: (start: number, end: number) => Promise<void>}) {
  const box = useRef<HTMLSpanElement>(null);
  const [sel, setSel] = useState<{start: number; end: number} | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    function on() {
      const s = getSelection();
      const el = box.current;
      if (!s || s.isCollapsed || !el || !s.rangeCount) { setSel(null); return; }
      const r = s.getRangeAt(0);
      if (!el.contains(r.startContainer) || !el.contains(r.endContainer)) { setSel(null); return; }
      const pre = document.createRange();
      pre.selectNodeContents(el);
      pre.setEnd(r.startContainer, r.startOffset);
      const start = pre.toString().length;
      setSel({start, end: start + r.toString().length});
      setMsg('');
    }
    document.addEventListener('selectionchange', on);
    return () => document.removeEventListener('selectionchange', on);
  }, []);

  const at = mark ? text.toLowerCase().indexOf(mark.toLowerCase()) : -1;
  return (
    <>
      <span ref={box} className="lesson-sentence">
        {at < 0 ? text : <>{text.slice(0, at)}<strong className="lesson-target">{text.slice(at, at + mark!.length)}</strong>{text.slice(at + mark!.length)}</>}
      </span>
      {sel && (
        <button className="btn quiet lesson-mark" disabled={busy} onMouseDown={e => e.preventDefault()} onClick={async () => {
          setBusy(true);
          try { await onPick(sel.start, sel.end); setMsg('Grifado. Está no Preparar.'); getSelection()?.removeAllRanges(); setSel(null); }
          catch (e) { setMsg((e as Error).message); }
          finally { setBusy(false); }
        }}><Highlighter size={16} aria-hidden="true" />Grifar</button>
      )}
      {msg && <span className="muted lesson-msg" role="status">{msg}</span>}
    </>
  );
}

/** Durante a sessão, a lição inteira fica recolhida em "Ver a lição inteira"; fora dela, aparece normal. */
function Whole({open, children}: {open: boolean; children: React.ReactNode}) {
  return open ? <>{children}</> : <details className="lesson-whole"><summary>Ver a lição inteira</summary>{children}</details>;
}

const tatoebaLink = (ref: string) => ref.startsWith('tatoeba:') ? `https://tatoeba.org/pt-br/sentences/show/${ref.slice(8)}` : '';

/** Página de uma lição (#/licoes/<id>). */
export function LessonPage({id, states, highlights, providers, game}: {id: string; states: LessonDoc[]; highlights: Highlight[]; providers: ProvidersDoc; game: LessonGame}) {
  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [error, setError] = useState('');
  const [practice, setPractice] = useState<PracticeMode | null>(null);
  const [explaining, setExplaining] = useState(false);
  const [explainError, setExplainError] = useState('');
  const [hearing, setHearing] = useState<string | null>(null);
  const [seek, setSeek] = useState<Seek | null>(null);
  const state = states.find(d => d.id === id);
  const marked = useRef(false);
  const parts = useRef<Promise<string[][]> | null>(null);

  function load() {
    setError('');
    loadLesson(id, states).then(l => {
      setLesson(l);
      if (!marked.current) { marked.current = true; markSeen(id, state).catch(() => {}); }
    }).catch(e => setError((e as Error).message));
  }
  // Lição gerada chega pelo Firestore: tenta de novo quando os estados mudam.
  useEffect(load, [id, lesson ? 0 : states.length]); // eslint-disable-line

  const intro = useMemo(() => (lesson?.intro ? parseMarkdown(lesson.intro) : []), [lesson?.intro]);
  const pt = useMemo(() => (state?.ptExplanation ? parseMarkdown(state.ptExplanation) : []), [state?.ptExplanation]);

  async function explain() {
    if (!lesson?.intro) return;
    setExplaining(true); setExplainError('');
    try { await savePtExplanation(id, await explainLessonWithLlm(lesson.title, lesson.intro, providers)); }
    catch (e) { setExplainError((e as Error).message); }
    finally { setExplaining(false); }
  }

  async function markPoint(p: Point, start: number, end: number) {
    const o = lesson!.origin!;
    parts.current ??= loadParts(o.textId);
    const paragraph = (await parts.current)[o.part]?.[p.para];
    if (!paragraph) throw new Error('O texto de origem não foi encontrado.');
    const base = p.offset ?? paragraph.indexOf(p.sentence);
    if (base < 0) throw new Error('A frase não está mais no texto de origem.');
    await addHighlightTo(o.textId, o.part, p.para, base + start, base + end, paragraph, highlights, providers);
  }

  if (error) {
    return (
      <section className="card page-card">
        <p className="muted"><a className="quiet-link" href="#/licoes">← Lessons</a></p>
        <p className="error" role="alert">{error}</p>
        <button className="btn" onClick={load}>Tentar de novo</button>
      </section>
    );
  }
  if (!lesson) return <section className="card page-card"><p className="muted"><a className="quiet-link" href="#/licoes">← Lessons</a></p><p className="muted">Carregando a lição…</p></section>;

  const phrasal = lesson.kind === 'phrasal';
  const items = lesson.items ?? [];
  const video = lesson.origin?.videoId;
  const guided = canGuide(lesson);
  const ptNote = pt.length > 0
    ? <details className="lesson-pt"><summary>Explicação em português</summary><div className="notice"><MarkdownView blocks={pt} /></div></details>
    : lesson.intro
      ? <p><button className="btn quiet" disabled={explaining} onClick={() => void explain()}><Sparkles size={16} aria-hidden="true" />{explaining ? 'Explicando…' : 'Explicar em português'}</button>{explainError && <span className="error" role="alert"> {explainError}</span>}</p>
      : null;

  return (
    <section className="card page-card lesson-page">
      <p className="muted"><a className="quiet-link" href="#/licoes">← Lessons</a> · {lesson.title}</p>
      <div className="row deck-head">
        <span className="home-card-label"><span>{KIND[lesson.kind] ?? lesson.kind}{lesson.level ? ` · ${lesson.level}` : ''}{state?.status ? ` · ${STATUS[state.status]}` : ''}</span></span>
        {!practice && (guided
          ? <span className="row lesson-actions">
              <button className="btn" onClick={() => setPractice('practice')}>Só praticar</button>
              <button className="btn primary" onClick={() => setPractice('guided')}>Começar a lição</button>
            </span>
          : canPractice(lesson) && <button className="btn primary" onClick={() => setPractice('practice')}>Praticar</button>)}
      </div>
      {state?.skills && Object.keys(state.skills).length > 0 && (
        <p className="muted lesson-best">Melhor: {SKILLS.filter(k => state.skills![k]).map(k => `${SKILL_LABEL[k]} ${state.skills![k]!.right}/${state.skills![k]!.total}`).join(' · ')}</p>
      )}
      {lesson.description && <p>{lesson.description}</p>}
      {lesson.origin && <p className="muted">De <a href={`#/${lesson.origin.book ? 'livros' : video ? 'videos' : 'estudar'}/${lesson.origin.textId}`}>{lesson.origin.title}</a></p>}

      {practice && (
        <div className="prep-group">
          <h2>{practice === 'guided' ? 'Lição' : 'Praticar'}</h2>
          <LessonPractice key={practice} mode={practice} readExtra={ptNote} lesson={lesson} providers={providers} game={game} onDone={(r, t, sk) => {
            savePractice(id, r, t, state, sk).catch(() => {});
            addLessonXp(sessionXp(r, t), game.today).catch(() => {});
          }} />
          <p><button className="btn quiet" onClick={() => setPractice(null)}>{practice === 'guided' ? 'Sair da lição' : 'Fechar exercícios'}</button></p>
        </div>
      )}

      <Whole open={!practice}>

      {lesson.intro && (
        <div className="prep-group">
          <h2>Explicação</h2>
          {pt.length > 0
            ? <div className="notice"><MarkdownView blocks={pt} /></div>
            : <p><button className="btn quiet" disabled={explaining} onClick={() => void explain()}><Sparkles size={16} aria-hidden="true" />{explaining ? 'Explicando…' : 'Explicar em português'}</button></p>}
          {explainError && <p className="error" role="alert">{explainError}</p>}
          <MarkdownView blocks={intro} />
        </div>
      )}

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
                  {p.trailId && <a className="quiet-link" href={`#/licoes/${p.trailId}`}>Lição relacionada</a>}
                </p>
              </li>
            ))}
          </ul>
        </div>
      )}

      {items.length > 0 && (
        <div className="prep-group">
          <h2>{phrasal ? 'Phrasal verbs' : 'Verbos'}</h2>
          <div className="md-table">
            <table className="lesson-items">
              <thead>{phrasal
                ? <tr><th>Phrasal verb</th><th>Significado</th><th><span className="sr-only">Ações</span></th></tr>
                : <tr><th>Verbo</th><th>Passado</th><th>Particípio</th><th>Significado</th><th><span className="sr-only">Ações</span></th></tr>}</thead>
              <tbody>
                {items.map((raw, k) => {
                  const word = phrasal ? (raw as PhrasalItem).phrase : (raw as VerbItem).verb;
                  const actions = (
                    <td className="lesson-item-actions">
                      <button className="icon" aria-label={`Ouvir ${word}`} title="Ouvir" onClick={() => browserSay(phrasal ? word : `${word}, ${(raw as VerbItem).past}, ${(raw as VerbItem).pp}`)}><Volume2 size={16} /></button>
                      <button className="icon" aria-label={`Ver "${word}" em vídeos`} title="Ver em vídeos" onClick={() => setHearing(word)}><Video size={16} /></button>
                    </td>
                  );
                  if (phrasal) {
                    const it = raw as PhrasalItem;
                    return <tr key={k}><td><strong>{it.phrase}</strong>{it.register ? <span className="muted"> · {it.register}</span> : null}</td><td>{it.meaning}</td>{actions}</tr>;
                  }
                  const v = raw as VerbItem;
                  return <tr key={k}><td><strong>{v.verb}</strong></td><td>{v.past}</td><td>{v.pp}</td><td>{v.meaning}</td>{actions}</tr>;
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {lesson.examples.length > 0 && (
        <div className="prep-group">
          <h2>Exemplos</h2>
          <p className="muted">Selecione um trecho de uma frase para grifar.</p>
          <ul className="lesson-examples">
            {lesson.examples.map((ex, k) => (
              <li key={k}>
                <p>
                  <Selectable text={ex.en} onPick={(s, e) => addLessonHighlight(id, lesson.title, k, ex.en, s, e, highlights, providers).then(() => {})} />
                  <button className="icon" aria-label="Ouvir a frase" title="Ouvir a frase" onClick={() => browserSay(ex.en)}><Volume2 size={16} /></button>
                  {tatoebaLink(ex.ref) && <a className="icon" href={tatoebaLink(ex.ref)} target="_blank" rel="noreferrer" aria-label="Frase no Tatoeba" title="Frase no Tatoeba"><ExternalLink size={14} /></a>}
                </p>
                <p className="muted">{ex.pt}</p>
              </li>
            ))}
          </ul>
        </div>
      )}

      </Whole>

      {lesson.sources.length > 0 && (
        <p className="muted lesson-foot">Fontes: {lesson.sources.map((s, k) => (
          <span key={s.name}>{k > 0 ? ' · ' : ''}{s.url ? <a href={s.url} target="_blank" rel="noreferrer">{s.name}</a> : s.name} ({s.license})</span>
        ))}</p>
      )}
      {hearing && <HearVideos query={hearing} onClose={() => setHearing(null)} />}
    </section>
  );
}
