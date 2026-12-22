import {useEffect, useMemo, useRef, useState} from 'react';
import {CUSTOM_KINDS, customCandidates, newSession, sessionNext} from '../domain/custom-study.mjs';
import {loadSession, saveSession} from '../data/custom-study';
import type {Card, ReviewLog, Settings} from '../data/cards';
import type {Deck} from '../data/decks';

type Kind = keyof typeof CUSTOM_KINDS;
type State = 'new' | 'due' | 'all';

const KIND_LABELS: [Kind, string][] = [
  ['moreNew', 'Mais cards novos'],
  ['moreReview', 'Mais revisões'],
  ['forgotten', 'Esquecidos'],
  ['ahead', 'Adiantar'],
  ['byState', 'Por situação']
];
const LIBRARY = {def: 200, min: 1, max: 500};

const clampTo = (n: number, r: {def: number; min: number; max: number}) => (Number.isFinite(n) ? Math.min(r.max, Math.max(r.min, Math.round(n))) : r.def);
const cardsLabel = (n: number) => (n === 1 ? '1 card' : `${n} cards`);

export interface CustomScope {deckId: string | null; title: string}

/** Janela que monta o estudo personalizado. Montada só enquanto está aberta. */
export function CustomStudyDialog(p: {
  scope: CustomScope; cards: Card[]; decks: Deck[]; reviews: ReviewLog[]; settings: Settings;
  fixedIds?: string[]; onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [kind, setKind] = useState<Kind>('moreNew');
  const [values, setValues] = useState<Record<Kind, number>>(() =>
    Object.fromEntries(KIND_LABELS.map(([k]) => [k, CUSTOM_KINDS[k].def])) as Record<Kind, number>);
  const [state, setState] = useState<State>('new');
  const [libraryCount, setLibraryCount] = useState(LIBRARY.def);
  const [train, setTrain] = useState(false);
  const library = p.fixedIds !== undefined;

  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal(); }, []);

  const ctx = useMemo(() => ({
    cards: p.cards, decks: p.decks, reviews: p.reviews,
    options: {newLimit: p.settings.newLimit, reviewLimit: p.settings.reviewLimit}, now: Date.now(), deckId: p.scope.deckId
  }), [p.cards, p.decks, p.reviews, p.settings.newLimit, p.settings.reviewLimit, p.scope.deckId]);
  const params = {[CUSTOM_KINDS[kind].field]: values[kind], state};
  // "Todos" só embaralha ao começar; aqui a ordem fixa evita a contagem pular.
  const count = useMemo(() => library
    ? Math.min(p.fixedIds!.length, clampTo(libraryCount, LIBRARY))
    : (customCandidates(kind, params, {...ctx, random: () => 0}) as string[]).length,
  [library, p.fixedIds, libraryCount, kind, values, state, ctx]); // eslint-disable-line

  // Fecha e avisa a tela na hora: o evento close do <dialog> pode não chegar.
  function close() { ref.current?.close(); p.onClose(); }

  function start() {
    const cardIds: string[] = library
      ? p.fixedIds!.slice(0, clampTo(libraryCount, LIBRARY))
      : customCandidates(kind, params, ctx) as string[];
    if (!cardIds.length) return;
    const current = loadSession();
    if (current) {
      const left = sessionNext(current, p.cards, Date.now()).remaining as number;
      if (left > 0 && !confirm(`Trocar a sessão atual (${left} restantes)?`)) return;
    }
    saveSession(newSession({
      title: library ? 'Biblioteca' : p.scope.title,
      scope: library ? 'biblioteca' : p.scope.deckId,
      kind: library ? 'library' : kind, train, cardIds
    }, Date.now(), crypto.randomUUID()));
    close();
    location.hash = '#/revisar/personalizado';
  }

  const range = CUSTOM_KINDS[kind];
  const setValue = (n: number) => setValues({...values, [kind]: n});
  const numberField = (label: string, value: number, r: {min: number; max: number}, onChange: (n: number) => void, hint?: string) => (
    <label className="field">{label}{hint && <span className="muted"> ({hint})</span>}
      <input type="number" inputMode="numeric" min={r.min} max={r.max} value={Number.isFinite(value) ? value : ''}
        onChange={e => onChange(e.target.valueAsNumber)} />
    </label>
  );

  return (
    <dialog ref={ref} className="cs-dialog" aria-labelledby="cs-title" onClose={p.onClose} onCancel={e => { e.preventDefault(); close(); }}
      onClick={e => { if (e.target === ref.current) close(); }}>
      <form method="dialog" onSubmit={e => { e.preventDefault(); start(); }}>
        <h3 id="cs-title">Estudo personalizado · {library ? 'Biblioteca' : p.scope.title}</h3>

        {library ? (
          <>
            <p className="muted">{cardsLabel(p.fixedIds!.length)} da Biblioteca, na ordem da lista.</p>
            {numberField('Quantos cards', libraryCount, LIBRARY, setLibraryCount)}
          </>
        ) : (
          <>
            <fieldset className="cs-kinds">
              <legend className="sr-only">Tipo de estudo</legend>
              {KIND_LABELS.map(([k, label]) => (
                <label key={k} className="cs-kind">
                  <input type="radio" name="cs-kind" checked={kind === k} onChange={() => setKind(k)} />{label}
                </label>
              ))}
            </fieldset>
            {kind === 'forgotten' && numberField('Últimos dias', values[kind], range, setValue, 'até 14')}
            {kind === 'ahead' && <>
              {numberField('Próximos dias', values[kind], range, setValue)}
              <p className="muted hint">Revisar antes da hora fixa menos. Use em véspera de prova, não todo dia.</p>
            </>}
            {kind === 'byState' && (
              <label className="field">Situação
                <select value={state} onChange={e => setState(e.target.value as State)}>
                  <option value="new">Novos</option>
                  <option value="due">Vencidos</option>
                  <option value="all">Todos</option>
                </select>
              </label>
            )}
            {range.field === 'count' && numberField('Quantos cards', values[kind], range, setValue)}
          </>
        )}

        <label className="row cs-train">
          <input type="checkbox" checked={train} onChange={e => setTrain(e.target.checked)} /> Só treinar (não mudar o agendamento)
        </label>
        <p className="cs-count" role="status">{cardsLabel(count)} nesta sessão</p>

        <div className="row cs-actions">
          <button type="button" className="btn quiet" onClick={close}>Cancelar</button>
          <button type="submit" className="btn primary" disabled={!count}>Começar</button>
        </div>
      </form>
    </dialog>
  );
}
