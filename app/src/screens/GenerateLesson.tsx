import {useEffect, useRef, useState} from 'react';
import {Sparkles, X} from 'lucide-react';
import type {ParaTimes, TextDoc} from '../data/texts';
import type {ProvidersDoc} from '../data/providers';
import type {LessonDoc, Moment, Point} from '../data/lessons';
import {addToLessons} from '../data/entries';
import {lessonPointsWithLlm} from '../data/llm';
import {placePoint, runPool, validatePoints} from '../domain/lesson-ai.mjs';
import {groupPoints} from '../domain/entries.mjs';
import {chunkLines} from '../domain/video-text.mjs';

const KIND: Record<string, string> = {phrasal: 'Phrasal verb', expression: 'Expressão'};
/** Lições pedidas à IA ao mesmo tempo. */
const PARALLEL = 2;

interface Found { id: string; phrase: string; kind: 'phrasal' | 'expression'; points: Point[] }
type State = {step: 'busy'} | {step: 'done'} | {step: 'error'; message: string};

/** Painel "Gerar lição": a IA aponta expressões da parte aberta; cada uma que a pessoa escolher vira uma lição. */
export function GenerateLesson({text, part, paragraphs, times, providers, lessons, onClose}: {
  text: TextDoc; part: number; paragraphs: string[]; times: (ParaTimes[] | null)[]; providers: ProvidersDoc; lessons: LessonDoc[]; onClose: () => void;
}) {
  const [found, setFound] = useState<Found[] | null>(null);
  const [on, setOn] = useState<Set<string>>(new Set());
  const [states, setStates] = useState<Record<string, State>>({});
  const [error, setError] = useState('');
  const [partial, setPartial] = useState('');
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void (async () => {
      try {
        const chunks = chunkLines(paragraphs, 150) as {from: number; lines: string[]}[];
        const results = await runPool(chunks.map(c => async () => {
          const raw = await lessonPointsWithLlm(c.lines, providers);
          return (validatePoints(raw, c.lines) as Point[]).map(p => ({...p, para: p.para + c.from}));
        }), 3) as ({ok: true; value: Point[]} | {ok: false; error: Error})[];
        const points = results.flatMap(r => (r.ok ? r.value : [])).map(p => placePoint(p, paragraphs[p.para], times, part) as Point);
        const failed = results.find(r => !r.ok) as {error: Error} | undefined;
        if (failed && !points.length) { setError(failed.error.message); return; }
        if (failed) setPartial(`Parte do texto não foi analisada: ${failed.error.message}`);
        setFound(groupPoints(points) as Found[]);
      } catch (e) { setError((e as Error).message); }
    })();
  }, []); // eslint-disable-line

  const momentOf = (p: Point): Moment => ({
    textId: text.id, textTitle: text.title, source: text.book ? 'book' : text.music ? 'music' : text.video ? 'video' : 'text',
    part, para: p.para, offset: p.offset ?? 0, sentence: p.sentence, target: p.target, sense: null,
    ...(text.video ? {videoId: text.video.id} : {}), ...(p.t !== undefined ? {t: p.t, end: p.end ?? null} : {})
  });

  /** Cada lição é gravada assim que fica pronta: fechar o painel ou falhar uma não perde as outras. */
  async function create(items: Found[]) {
    setOn(s => new Set([...s].filter(id => !items.some(f => f.id === id))));
    setStates(s => ({...s, ...Object.fromEntries(items.map(f => [f.id, {step: 'busy'} as State]))}));
    await runPool(items.map(f => async () => {
      const state: State = await addToLessons(f.phrase, f.kind, f.points.map(momentOf), providers)
        .then(() => ({step: 'done'} as const), e => ({step: 'error', message: (e as Error).message} as const));
      setStates(s => ({...s, [f.id]: state}));
    }), PARALLEL);
  }

  const open = found?.filter(f => !states[f.id]) ?? [];
  const chosen = open.filter(f => on.has(f.id));
  const busy = Object.values(states).some(s => s.step === 'busy');
  const has = (id: string) => lessons.some(l => l.id === id && l.entry && !l.deleted);

  return (
    <div className="notice gen-lesson" onClick={e => e.stopPropagation()}>
      <div className="row deck-head">
        <span className="home-card-label"><Sparkles size={16} aria-hidden="true" /><span>Gerar lição</span></span>
        <button className="icon" aria-label="Fechar" title="Fechar" onClick={onClose}><X size={16} /></button>
      </div>
      {!found && !error && <p className="muted" role="status">Procurando phrasal verbs e expressões…</p>}
      {error && <p className="error" role="alert">{error}</p>}
      {found && found.length === 0 && <p className="muted">A IA não encontrou phrasal verbs nem expressões neste trecho.</p>}
      {partial && <p className="muted">{partial}</p>}
      {found && found.length > 0 && (
        <>
          <p>Encontrei {found.length} {found.length === 1 ? 'expressão' : 'expressões'}. Marque as que você quer estudar: cada uma vira uma lição.</p>
          <ul className="gen-points">
            {found.map(f => {
              const s = states[f.id];
              return (
                <li key={f.id}>
                  <label className="prep-check">
                    <input type="checkbox" disabled={Boolean(s)} checked={on.has(f.id)} onChange={e => {
                      const next = new Set(on);
                      if (e.target.checked) next.add(f.id); else next.delete(f.id);
                      setOn(next);
                    }} />
                    <span>
                      <strong>{f.phrase}</strong> <span className="muted">· {KIND[f.kind]}</span><br />
                      <span className="en">{f.points[0].sentence}</span>{f.points.length > 1 && <span className="muted"> · mais {f.points.length - 1} neste texto</span>}<br />
                      <span className="muted">{f.points[0].explanation}</span>
                    </span>
                  </label>
                  {!s && has(f.id) && <p className="muted gen-state">Já tem lição: a frase será somada.</p>}
                  {s && (
                    <p className="muted gen-state" role="status">
                      {s.step === 'busy' ? 'Criando…' : s.step === 'done' ? <a href={`#/licoes/${f.id}`}>Pronta: abrir a lição</a>
                        : <><span className="error">{s.message}</span> <button className="btn quiet" disabled={busy} onClick={() => void create([f])}>Tentar de novo</button></>}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
          {open.length > 0 && (
            <div className="row lesson-actions">
              <button className="btn primary" disabled={!chosen.length || busy} onClick={() => void create(chosen)}>
                {chosen.length > 1 ? `Criar ${chosen.length} lições` : 'Criar 1 lição'}</button>
              {chosen.length < open.length && <button className="btn quiet" onClick={() => setOn(new Set(open.map(f => f.id)))}>Marcar todas</button>}
            </div>
          )}
        </>
      )}
    </div>
  );
}
