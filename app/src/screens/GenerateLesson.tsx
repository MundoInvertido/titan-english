import {useEffect, useRef, useState} from 'react';
import {Sparkles, X} from 'lucide-react';
import type {ParaTimes, TextDoc} from '../data/texts';
import type {ProvidersDoc} from '../data/providers';
import {loadIndex, saveGenerated, type Exercise, type Point} from '../data/lessons';
import {lessonPointsWithLlm} from '../data/llm';
import {blankExercise, placePoint, runPool, validatePoints} from '../domain/lesson-ai.mjs';
import {chunkLines} from '../domain/video-text.mjs';

const KIND: Record<string, string> = {grammar: 'Gramática', phrasal: 'Phrasal verb', expression: 'Expressão', pronunciation: 'Pronúncia'};

/** Painel "Gerar lição": a IA aponta pontos da parte aberta; a pessoa escolhe e salva como lição. */
export function GenerateLesson({text, part, paragraphs, times, providers, onClose}: {
  text: TextDoc; part: number; paragraphs: string[]; times: (ParaTimes[] | null)[]; providers: ProvidersDoc; onClose: () => void;
}) {
  const [points, setPoints] = useState<Point[] | null>(null);
  const [on, setOn] = useState<boolean[]>([]);
  const [error, setError] = useState('');
  const [partial, setPartial] = useState('');
  const [saving, setSaving] = useState(false);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void (async () => {
      try {
        const trail = (await loadIndex().catch(() => null))?.trail ?? [];
        const trailIds = new Set(trail.map(t => t.id));
        const chunks = chunkLines(paragraphs, 150) as {from: number; lines: string[]}[];
        const results = await runPool(chunks.map(c => async () => {
          const raw = await lessonPointsWithLlm(c.lines, trail, providers);
          return (validatePoints(raw, c.lines, trailIds) as Point[]).map(p => ({...p, para: p.para + c.from}));
        }), 3) as ({ok: true; value: Point[]} | {ok: false; error: Error})[];
        const found = results.flatMap(r => (r.ok ? r.value : []))
          .map(p => placePoint(p, paragraphs[p.para], times, part) as Point);
        const failed = results.find(r => !r.ok) as {error: Error} | undefined;
        if (failed && !found.length) { setError(failed.error.message); return; }
        if (failed) setPartial(`Parte do texto não foi analisada: ${failed.error.message}`);
        setPoints(found);
        setOn(found.map(() => true));
      } catch (e) { setError((e as Error).message); }
    })();
  }, []); // eslint-disable-line

  async function save() {
    const chosen = points!.filter((_, i) => on[i]);
    if (!chosen.length) return;
    setSaving(true); setError('');
    try {
      const id = await saveGenerated({
        title: `Lição de ${text.title}`, level: '', kind: 'mine',
        description: `${chosen.length} ${chosen.length === 1 ? 'ponto' : 'pontos'} encontrados em “${text.title}”${text.book ? `, ${text.book.chapters[part]}` : text.partCount > 1 ? `, parte ${part + 1}` : ''}.`,
        examples: [], sources: [], points: chosen,
        exercises: chosen.map(p => blankExercise(p) as Exercise),
        origin: {textId: text.id, part, title: text.title, ...(text.video ? {videoId: text.video.id} : {}), ...(text.book ? {book: true} : {})}
      });
      location.hash = `#/licoes/${id}`;
    } catch (e) { setError((e as Error).message); setSaving(false); }
  }

  const count = on.filter(Boolean).length;
  return (
    <div className="notice gen-lesson" onClick={e => e.stopPropagation()}>
      <div className="row deck-head">
        <span className="home-card-label"><Sparkles size={16} aria-hidden="true" /><span>Gerar lição</span></span>
        <button className="icon" aria-label="Fechar" title="Fechar" onClick={onClose}><X size={16} /></button>
      </div>
      {!points && !error && <p className="muted">Procurando pontos de gramática, phrasal verbs e expressões…</p>}
      {error && <p className="error" role="alert">{error}</p>}
      {points && points.length === 0 && <p className="muted">A IA não encontrou pontos neste trecho.</p>}
      {partial && <p className="muted">{partial}</p>}
      {points && points.length > 0 && (
        <>
          <p>Encontrei {points.length} {points.length === 1 ? 'ponto' : 'pontos'}. Desmarque o que não quiser na lição.</p>
          <ul className="gen-points">
            {points.map((p, i) => (
              <li key={i}>
                <label className="prep-check">
                  <input type="checkbox" checked={on[i]} onChange={e => setOn(on.map((v, k) => (k === i ? e.target.checked : v)))} />
                  <span><strong>{p.title}</strong> <span className="muted">· {KIND[p.kind]}</span><br /><span className="muted">{p.sentence}</span></span>
                </label>
              </li>
            ))}
          </ul>
          <button className="btn primary" disabled={!count || saving} onClick={() => void save()}>{saving ? 'Salvando…' : 'Salvar lição'}</button>
        </>
      )}
    </div>
  );
}
