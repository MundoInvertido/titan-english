import {useEffect, useMemo, useRef, useState, type MouseEvent} from 'react';
import {ArrowLeft, ChevronDown, Play, Plus, RefreshCw, RotateCcw, Sparkles, Trash2, X} from 'lucide-react';
import {CustomStudyDialog} from './CustomStudy';
import {
  createCard, moveCards, purgeCards, redoAudio, restoreCards, saveCardText, trashCards, type Card, type ReviewLog, type Settings
} from '../data/cards';
import type {Deck} from '../data/decks';
import type {ProvidersDoc} from '../data/providers';
import {generateWithLlm} from '../data/llm';
import {showFromTop, sideScroll} from '../shell/side-scroll';
import {
  deckOf, deckTree, dueLabel, filterCards, groupCounts, manualCard, newCardId, sortCards
} from '../domain/library.mjs';
import {NO_DECK} from '../domain/decks.mjs';
import {Marked} from './Review';
import {CardPlayer} from './CardPlayer';

type Group = {kind: 'all'} | {kind: 'deck'; id: string} | {kind: 'stage'; id: string} | {kind: 'origin'; id: string} | {kind: 'noAudio'} | {kind: 'trash'};
type SortKey = 'front' | 'deck' | 'due' | 'created';
type TreeItem = {id: string; title: string; depth: number};
type Counts = {all: number; trash: number; noAudio: number; decks: Record<string, number>; stage: Record<string, number>; origin: Record<string, number>};

const PAGE = 100;
const STAGE_LABELS: [string, string][] = [['new', 'Novos'], ['due', 'Para hoje'], ['learning', 'Em aprendizagem'], ['scheduled', 'Agendados']];
const ORIGIN_LABELS: [string, string][] = [['text', 'Textos'], ['book', 'Livros'], ['video', 'Vídeos'], ['obsidian', 'Importados do Obsidian'], ['manual', 'Manual']];

const sameGroup = (a: Group, b: Group) => a.kind === b.kind && ('id' in a ? a.id : '') === ('id' in b ? b.id : '');

function groupLabel(g: Group, tree: TreeItem[]): string {
  if (g.kind === 'all') return 'Todos os cards';
  if (g.kind === 'trash') return 'Lixeira';
  if (g.kind === 'noAudio') return 'Sem áudio';
  if (g.kind === 'deck') return tree.find(d => d.id === g.id)?.title ?? 'Baralho';
  if (g.kind === 'stage') return STAGE_LABELS.find(([id]) => id === g.id)?.[1] ?? '';
  return ORIGIN_LABELS.find(([id]) => id === g.id)?.[1] ?? '';
}

function Groups({group, counts, tree, onPick}: {group: Group; counts: Counts; tree: TreeItem[]; onPick: (g: Group) => void}) {
  const item = (g: Group, label: string, n: number, depth = 0) => (
    <li key={g.kind + ('id' in g ? g.id : '')}>
      <button className="lib-group" aria-current={sameGroup(g, group) ? 'true' : undefined} style={depth ? {paddingLeft: 10 + depth * 14} : undefined} onClick={() => onPick(g)}>
        <span>{label}</span><span className="lib-count">{n}</span>
      </button>
    </li>
  );
  return (
    <>
      <h3>Baralhos</h3>
      <ul>
        {item({kind: 'all'}, 'Todos', counts.all)}
        {tree.filter(d => d.id !== NO_DECK || counts.decks[NO_DECK]).map(d => item({kind: 'deck', id: d.id}, d.title, counts.decks[d.id] ?? 0, d.depth))}
      </ul>
      <h3>Situação</h3>
      <ul>{STAGE_LABELS.map(([id, label]) => item({kind: 'stage', id}, label, counts.stage[id] ?? 0))}</ul>
      <h3>Origem</h3>
      <ul>{ORIGIN_LABELS.map(([id, label]) => item({kind: 'origin', id}, label, counts.origin[id] ?? 0))}</ul>
      <h3>Outros</h3>
      <ul>
        {item({kind: 'noAudio'}, 'Sem áudio', counts.noAudio)}
        {item({kind: 'trash'}, 'Lixeira', counts.trash)}
      </ul>
    </>
  );
}

export function Library({cards, decks, providers, reviews, settings}: {cards: Card[]; decks: Deck[]; providers: ProvidersDoc; reviews: ReviewLog[]; settings: Settings}) {
  const [group, setGroup] = useState<Group>({kind: 'all'});
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<{key: SortKey; dir: 1 | -1}>({key: 'created', dir: -1});
  const [limit, setLimit] = useState(PAGE);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const anchor = useRef<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [groupsOpen, setGroupsOpen] = useState(false);
  const [undo, setUndo] = useState<string[] | null>(null);
  const [studyOpen, setStudyOpen] = useState(false);
  const [error, setError] = useState('');

  const tree = useMemo(() => deckTree(decks) as TreeItem[], [decks]);
  const counts = useMemo(() => groupCounts(cards, decks, Date.now()) as Counts, [cards, decks]);
  const list = useMemo(
    () => sortCards(filterCards(cards, decks, group, query, Date.now()), sort.key, sort.dir, decks) as Card[],
    [cards, decks, group, query, sort]
  );
  const titleOf = useMemo(() => new Map(tree.map(d => [d.id, d.title])), [tree]);
  const deckTitle = (c: Card) => titleOf.get(deckOf(c, decks)) ?? '';
  const open = openId ? cards.find(c => c.id === openId) ?? null : null;
  const inTrash = group.kind === 'trash';

  useEffect(() => { setLimit(PAGE); setSelected(new Set()); anchor.current = null; }, [group, query]);
  useEffect(() => {
    if (!undo) return;
    const t = setTimeout(() => setUndo(null), 8000);
    return () => clearTimeout(t);
  }, [undo]);

  async function run(job: () => Promise<void>) {
    setError('');
    try { await job(); } catch (e) { setError((e as Error).message); }
  }
  const trash = (ids: string[]) => run(async () => { await trashCards(ids); setSelected(new Set()); setUndo(ids); });
  const restore = (ids: string[]) => run(async () => { await restoreCards(ids); setSelected(new Set()); setUndo(null); });
  const purge = (ids: string[]) => {
    if (!confirm(`Apagar de vez ${ids.length === 1 ? '1 card' : `${ids.length} cards`}? Isso não pode ser desfeito.`)) return;
    void run(async () => {
      await purgeCards(ids);
      setSelected(new Set());
      if (openId && ids.includes(openId)) setOpenId(null);
    });
  };
  const move = (ids: string[], deckId: string) => run(async () => { await moveCards(ids, deckId); setSelected(new Set()); });

  function pick(g: Group) { setGroup(g); setGroupsOpen(false); }

  function clickRow(e: MouseEvent, card: Card) {
    if (e.shiftKey && anchor.current) {
      const ids = list.map(c => c.id);
      const [a, b] = [ids.indexOf(anchor.current), ids.indexOf(card.id)].sort((x, y) => x - y);
      if (a >= 0) { setSelected(new Set([...selected, ...ids.slice(a, b + 1)])); return; }
    }
    if (e.ctrlKey || e.metaKey) { toggle(card.id); return; }
    anchor.current = card.id;
    setSelected(new Set());
    setCreating(false);
    setOpenId(card.id);
  }
  function toggle(id: string) {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id); else next.add(id);
    anchor.current = id;
    setSelected(next);
  }
  const sortBy = (key: SortKey) => setSort(s => ({key, dir: s.key === key ? (s.dir === 1 ? -1 : 1) : key === 'created' ? -1 : 1}));
  const arrow = (key: SortKey) => sort.key === key ? (sort.dir === 1 ? ' ↑' : ' ↓') : '';
  const ids = [...selected];
  const panelOpen = creating || !!open;

  return (
    <section className="card lib">
      <div className="lib-top">
        <button className="btn quiet lib-groups-toggle" aria-expanded={groupsOpen} onClick={() => setGroupsOpen(!groupsOpen)}>
          {groupLabel(group, tree)}<ChevronDown size={14} aria-hidden="true" />
        </button>
        <input className="lib-search" type="search" aria-label="Buscar cards" placeholder="Buscar em frente, tradução, IPA…" value={query} onChange={e => setQuery(e.target.value)} />
        <button className="btn primary" onClick={() => { setOpenId(null); setCreating(true); }}><Plus size={16} aria-hidden="true" />Novo card</button>
        <button className="btn quiet" disabled={group.kind === 'trash' || !list.length} onClick={() => setStudyOpen(true)}><Play size={16} aria-hidden="true" />Estudar estes cards</button>
      </div>

      {studyOpen && <CustomStudyDialog scope={{deckId: null, title: 'Biblioteca'}} cards={cards} decks={decks} reviews={reviews} settings={settings} fixedIds={list.map(c => c.id)} onClose={() => setStudyOpen(false)} />}
      {error && <p className="notice" role="alert">{error}</p>}
      {undo && (
        <p className="notice lib-undo" role="status">
          {undo.length === 1 ? '1 card foi para a lixeira.' : `${undo.length} cards foram para a lixeira.`}
          <button className="btn quiet" onClick={() => void restore(undo)}><RotateCcw size={14} aria-hidden="true" />Desfazer</button>
        </p>
      )}

      <div className={'lib-body' + (panelOpen ? ' has-panel' : '')}>
        <nav ref={sideScroll} className={'lib-groups' + (groupsOpen ? ' open' : '')} aria-label="Grupos">
          <Groups group={group} counts={counts} tree={tree} onPick={pick} />
        </nav>

        <div className="lib-main">
          {selected.size > 0 && (
            <div className="row lib-bulk">
              <strong>{selected.size === 1 ? '1 selecionado' : `${selected.size} selecionados`}</strong>
              {inTrash ? <>
                <button className="btn quiet" onClick={() => void restore(ids)}><RotateCcw size={14} aria-hidden="true" />Restaurar</button>
                <button className="btn quiet" onClick={() => purge(ids)}><Trash2 size={14} aria-hidden="true" />Apagar de vez</button>
              </> : <>
                <label className="muted">Mover para{' '}
                  <select value="" onChange={e => e.target.value && void move(ids, e.target.value)}>
                    <option value="">baralho…</option>
                    {tree.map(d => <option key={d.id} value={d.id}>{'\u00a0'.repeat(d.depth * 2)}{d.title}</option>)}
                  </select>
                </label>
                <button className="btn quiet" onClick={() => void trash(ids)}><Trash2 size={14} aria-hidden="true" />Lixeira</button>
              </>}
              <button className="icon" aria-label="Limpar seleção" title="Limpar seleção" onClick={() => setSelected(new Set())}><X size={16} /></button>
            </div>
          )}

          {list.length === 0 ? (
            <p className="muted lib-empty">{query.trim() ? `Nenhum card encontrado para "${query.trim()}".` : 'Nenhum card neste grupo.'}</p>
          ) : (
            <div className="deck-table-wrap">
              <table className="deck-table lib-table">
                <thead>
                  <tr>
                    <th className="lib-check"><span className="sr-only">Selecionar</span></th>
                    <th><button className="lib-sort" onClick={() => sortBy('front')}>Frente{arrow('front')}</button></th>
                    <th className="lib-col-deck"><button className="lib-sort" onClick={() => sortBy('deck')}>Baralho{arrow('deck')}</button></th>
                    <th className="lib-col-due"><button className="lib-sort" onClick={() => sortBy('due')}>Próxima{arrow('due')}</button></th>
                  </tr>
                </thead>
                <tbody>
                  {list.slice(0, limit).map(c => (
                    <tr key={c.id} className={(c.id === openId ? 'open ' : '') + (selected.has(c.id) ? 'chosen' : '')} onClick={e => clickRow(e, c)}
                      tabIndex={0} onKeyDown={e => { if (e.key === 'Enter' && e.target === e.currentTarget) { setSelected(new Set()); setCreating(false); setOpenId(c.id); } }}>
                      <td className="lib-check" onClick={e => e.stopPropagation()}>
                        <input type="checkbox" checked={selected.has(c.id)} onChange={() => toggle(c.id)} aria-label={`Selecionar ${c.front.replace(/\*/g, '')}`} />
                      </td>
                      <td className="lib-front"><span><Marked text={c.front} /></span><small className="muted"><Marked text={c.back} /></small></td>
                      <td className="lib-col-deck">{deckTitle(c)}</td>
                      <td className="lib-col-due">{dueLabel(c, Date.now())}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {list.length > limit && <button className="btn quiet lib-more" onClick={() => setLimit(limit + PAGE)}>Mostrar mais ({list.length - limit})</button>}
          <p className="muted hint">{list.length === 1 ? '1 card' : `${list.length} cards`} · Ctrl ou Shift + clique marca vários.</p>
        </div>

        <aside ref={sideScroll} className={'lib-panel' + (panelOpen ? ' open' : '')} aria-label="Card">
          {creating ? (
            <CardPanel key="novo" mode="new" decks={decks} tree={tree} providers={providers}
              defaultDeckId={group.kind === 'deck' ? group.id : NO_DECK}
              onClose={() => setCreating(false)}
              onCreated={id => { setCreating(false); setOpenId(id); }} />
          ) : open ? (
            <CardPanel key={open.id} mode="edit" card={open} decks={decks} tree={tree} providers={providers}
              deckTitle={deckTitle(open)} onClose={() => setOpenId(null)}
              onMove={d => void move([open.id], d)} onTrash={() => void trash([open.id])}
              onRestore={() => void restore([open.id])} onPurge={() => purge([open.id])} />
          ) : (
            <p className="muted lib-panel-empty">Escolha um card na tabela ou crie um novo.</p>
          )}
        </aside>
      </div>
    </section>
  );
}

type Fields = {front: string; expression: string; back: string; ipa: string; pronunciation: string; notes: string};
const FIELD_LABELS: [keyof Fields, string, boolean][] = [
  ['front', 'Frente', true], ['back', 'Tradução', true], ['expression', 'Expressão', false],
  ['ipa', 'IPA', false], ['pronunciation', 'Pronúncia', false], ['notes', 'Dicas', true]
];
const PLACEHOLDERS: Record<keyof Fields, string> = {
  front: 'Frase em inglês (expressão entre ** **)', back: 'Frase em português', expression: 'O que você quer aprender, ex.: plead',
  ipa: 'IPA da frase inteira', pronunciation: 'Como se lê, em letras do português', notes: 'Sons difíceis, ex.: "dessert" soa como _dizârt_'
};
const fieldsOf = (c?: Card): Fields => ({
  front: c?.front ?? '', expression: c?.expression ?? '', back: c?.back ?? '',
  ipa: c?.ipa ?? '', pronunciation: c?.pronunciation ?? '', notes: c?.notes ?? ''
});

type PanelProps = {
  mode: 'edit' | 'new'; card?: Card; decks: Deck[]; tree: TreeItem[]; providers: ProvidersDoc; onClose: () => void;
  deckTitle?: string; defaultDeckId?: string; onCreated?: (id: string) => void;
  onMove?: (deckId: string) => void; onTrash?: () => void; onRestore?: () => void; onPurge?: () => void;
};

function CardPanel(p: PanelProps) {
  const [f, setF] = useState<Fields>(() => fieldsOf(p.card));
  const [deckId, setDeckId] = useState(p.card ? deckOf(p.card, p.decks) : p.defaultDeckId ?? NO_DECK);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const card = p.card;

  async function saveField(key: keyof Fields) {
    if (!card || f[key] === fieldsOf(card)[key]) return;
    setError('');
    try {
      await saveCardText(card.id, key === 'expression' ? {expression: f.expression.trim() || null} : {[key]: f[key]});
      setStatus('Salvo.');
    } catch (e) { setError((e as Error).message); }
  }

  async function fillWithAi() {
    const front = f.front.replace(/\*/g, '').trim();
    setBusy(true); setError(''); setStatus('');
    try {
      const out = await generateWithLlm(f.expression.trim() || front, front, [front], 0, p.providers);
      const it = out.items[0];
      if (!it) throw new Error('A IA não devolveu a tradução. Tente de novo ou preencha à mão.');
      setF(v => ({...v, back: it.pt || v.back, ipa: it.ipa || v.ipa, pronunciation: it.pron || v.pronunciation, notes: it.notes || v.notes}));
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }

  async function create() {
    setBusy(true); setError('');
    try {
      const c = manualCard({...f, deckId}, Date.now(), newCardId()) as Card;
      await createCard(c);
      p.onCreated?.(c.id);
    } catch (e) { setError((e as Error).message); setBusy(false); }
  }

  async function redo() {
    if (!card) return;
    setError('');
    try { await redoAudio(card.id); setStatus('O áudio novo entra na fila da voz.'); } catch (e) { setError((e as Error).message); }
  }

  const isNew = p.mode === 'new';
  return (
    <div className="lib-card" ref={showFromTop}>
      <div className="row lib-card-head">
        <button className="icon lib-back" aria-label="Voltar" title="Voltar" onClick={p.onClose}><ArrowLeft size={18} /></button>
        <h3>{isNew ? 'Novo card' : card?.deleted ? 'Card na lixeira' : 'Card'}</h3>
        <button className="icon lib-close" aria-label="Fechar" title="Fechar" onClick={p.onClose}><X size={16} /></button>
      </div>

      {!isNew && card && !card.deleted && <CardPlayer card={card} title={p.deckTitle || 'Frase do card'} />}
      {f.front.includes('**') && <p className="prep-preview"><Marked text={f.front} /></p>}

      <div className="prep-fields">
        {FIELD_LABELS.map(([key, label, long]) => (
          <label key={key} className="prep-lab"><span>{label}</span>
            {long
              ? <textarea rows={2} value={f[key]} placeholder={PLACEHOLDERS[key]} disabled={!!card?.deleted} onChange={e => setF({...f, [key]: e.target.value})} onBlur={() => void saveField(key)} />
              : <input value={f[key]} placeholder={PLACEHOLDERS[key]} disabled={!!card?.deleted} onChange={e => setF({...f, [key]: e.target.value})} onBlur={() => void saveField(key)} />}
          </label>
        ))}
        <label className="prep-lab"><span>Baralho</span>
          <select className="lib-select" value={deckId} disabled={!!card?.deleted} onChange={e => { setDeckId(e.target.value); if (!isNew) p.onMove?.(e.target.value); }}>
            {p.tree.map(d => <option key={d.id} value={d.id}>{'\u00a0'.repeat(d.depth * 2)}{d.title}</option>)}
          </select>
        </label>
      </div>

      {error && <p className="notice" role="alert">{error}</p>}
      {status && !error && <p className="muted lib-status" role="status">{status}</p>}

      {isNew ? (
        <div className="row lib-card-actions">
          <button className="btn mark" disabled={busy || !f.front.trim()} onClick={() => void fillWithAi()}>
            <Sparkles size={14} aria-hidden="true" />{busy ? 'Preenchendo…' : 'Preencher com IA'}
          </button>
          <button className="btn primary" disabled={busy || !f.front.trim() || !f.back.trim()} onClick={() => void create()}>Salvar card</button>
        </div>
      ) : card?.deleted ? (
        <div className="row lib-card-actions">
          <button className="btn quiet" onClick={p.onRestore}><RotateCcw size={14} aria-hidden="true" />Restaurar</button>
          <button className="btn quiet" onClick={p.onPurge}><Trash2 size={14} aria-hidden="true" />Apagar de vez</button>
        </div>
      ) : (
        <div className="row lib-card-actions">
          <button className="btn quiet" onClick={() => void redo()}><RefreshCw size={14} aria-hidden="true" />Refazer áudio</button>
          <button className="btn quiet" onClick={p.onTrash}><Trash2 size={14} aria-hidden="true" />Lixeira</button>
        </div>
      )}
      {!isNew && card && <p className="muted hint">{card.source || 'Sem origem'} · Próxima revisão: {dueLabel(card, Date.now())}</p>}
    </div>
  );
}
