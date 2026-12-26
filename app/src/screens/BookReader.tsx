import '@fontsource/literata/latin-400.css';
import '@fontsource/literata/latin-400-italic.css';
import '@fontsource/literata/latin-700.css';
import '@fontsource/instrument-sans/latin-400.css';
import '@fontsource/instrument-sans/latin-400-italic.css';
import '@fontsource/instrument-sans/latin-700.css';
import '@fontsource/outfit/latin-400.css';
import '@fontsource/outfit/latin-600.css';
import {useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode} from 'react';
import {ALargeSmall, ArrowLeft, ChevronLeft, ChevronRight, Copy, Highlighter, List, MessageCircleQuestion, Mic, TextSelect, Pause, Play, Search, Settings2, SkipBack, SkipForward, Sparkles, Video, Volume2, X} from 'lucide-react';
import {addHighlightTo, removeHighlight, saveReadPos, type Highlight, type ParaFormat, type ReadPos, type TextDoc} from '../data/texts';
import {loadBookParts} from '../data/books';
import type {ProvidersDoc} from '../data/providers';
import type {LessonDoc} from '../data/lessons';
import type {questionWithLlm} from '../data/llm';
import {ReaderPlayer, openaiVoiceReady, type PlayerState, type Pos} from '../data/reader-audio';
import {voiceConfig} from '../data/voice';
import {styledSegments} from '../domain/book.mjs';
import {spotIn} from '../domain/quick-translate.mjs';
import {bookIndex, fractionOf, pageLayout, placeAt, readPrefs, swipeOf, tapZone} from '../domain/reader.mjs';
import {nextPos, prevPos, firstPos, progressOf, sentenceAt, splitSentences} from '../domain/sentences.mjs';
import {BookPanel, type Tab} from './BookPanel';
import {BookSettings} from './BookSettings';
import {GenerateLesson} from './GenerateLesson';
import {HearVideos} from './HearVideos';
import {HighlightDetails} from './HighlightDetails';
import {QuickSense, useSense} from './QuickSense';
import {offsetAt, rangeIn, readSelection, type Pending} from './reader-dom';
import {useTextPractice} from './TextPractice';

export type Prefs = ReturnType<typeof readPrefs>;
type Sentence = {start: number; end: number; text: string};
/** De onde a página é derivada: um ponto do capítulo, ou o fim dele (ao voltar do capítulo seguinte). */
type Anchor = {para: number; offset?: number} | 'end';
type Box = {top: number; bottom: number; left: number; right: number};
type Sheet = 'look' | 'voice' | 'practice' | 'lesson';

const PREFS = 'titan.bookReader';
const RATES = [0.8, 1, 1.2];
const TAG = {h1: 'h2', h2: 'h3', h3: 'h4', quote: 'blockquote', li: 'p'} as const;
const NO_FORMAT: ParaFormat[] = [];

/** Pinta um trecho pela API de destaque do CSS; sem ela, só não destaca. */
function paint(name: string, range: Range | null) {
  const reg = (globalThis.CSS as unknown as {highlights?: Map<string, unknown>})?.highlights;
  const HL = (globalThis as unknown as {Highlight?: new (r: Range) => unknown}).Highlight;
  reg?.delete(name);
  if (range && reg && HL) reg.set(name, new HL(range));
}

/** Caixa de um trecho; o último retângulo, porque o começo pode cair no fim da linha anterior. */
const lastRect = (range: Range | null) => (range ? [...range.getClientRects()].at(-1) : undefined);

/** Janela junto ao trecho: embaixo dele se couber; senão, em cima. */
function Pop({box, label, children}: {box: Box; label: string; children: ReactNode}) {
  const below = innerHeight - box.bottom, under = below >= 280 || below >= box.top;
  const half = Math.min(400, innerWidth - 24) / 2;
  const x = Math.min(Math.max((box.left + box.right) / 2, half + 12), innerWidth - half - 12);
  const style: CSSProperties = {left: x, width: half * 2, ...(under ? {top: box.bottom + 10, maxHeight: below - 22} : {bottom: innerHeight - box.top + 10, maxHeight: box.top - 22})};
  return <div className="bk-pop" role="dialog" aria-label={label} style={style}>{children}</div>;
}

/** Leitor de livros em tela cheia, em páginas ou rolagem. As funções opcionais são trocáveis na prévia sem login. */
export function BookReader({text, highlights, providers, lessons = [], load = loadBookParts, savePos = saveReadPos, addMark = addHighlightTo, ask}: {
  text: TextDoc; highlights: Highlight[]; providers: ProvidersDoc; lessons?: LessonDoc[];
  load?: typeof loadBookParts; savePos?: typeof saveReadPos; addMark?: typeof addHighlightTo; ask?: typeof questionWithLlm;
}) {
  const book = text.book!;
  const stage = useRef<HTMLDivElement>(null);
  const view = useRef<HTMLDivElement>(null);
  const flow = useRef<HTMLDivElement>(null);

  const [prefs, setPrefs] = useState<Prefs>(() => readPrefs(localStorage.getItem(PREFS), localStorage.getItem('titan.readerFont')));
  const changePrefs = (change: Partial<Prefs>) => { const next = {...prefs, ...change}; setPrefs(next); localStorage.setItem(PREFS, JSON.stringify(next)); };
  const paged = prefs.mode === 'pages';

  const [content, setContent] = useState<{paragraphs: string[][]; formats: ParaFormat[][]} | null>(null);
  const parts = content?.paragraphs ?? null;
  const [message, setMessage] = useState('');
  useEffect(() => {
    let alive = true;
    load(text.id).then(r => { if (alive) setContent(r); }, e => { if (alive) setMessage((e as Error).message); });
    return () => { alive = false; };
  }, [text.id, load]);
  const lastPart = Math.max(0, (parts?.length ?? 1) - 1);
  const index = useMemo(() => bookIndex(parts ?? []), [parts]);

  const [part, setPart] = useState(text.readPos?.part ?? 0);
  const anchor = useRef<Anchor>({para: text.readPos?.para ?? 0, offset: text.readPos?.offset});
  const [here, setHere] = useState<ReadPos>({part, para: text.readPos?.para ?? 0, offset: text.readPos?.offset ?? 0});
  const [jump, setJump] = useState(0);
  const [page, setPage] = useState(0);
  const [pages, setPages] = useState(1);
  const [slide, setSlide] = useState(false);
  const [bottom, setBottom] = useState(false);

  const [chrome, setChrome] = useState(true);
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [drawer, setDrawer] = useState<Tab | null>(null);
  const [query, setQuery] = useState('');
  const [found, setFound] = useState<{part: number; para: number; start: number; end: number} | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [crossed, setCrossed] = useState(false);
  const [pressing, setPressing] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [box, setBox] = useState<Box | null>(null);
  const [scrolled, setScrolled] = useState(0);
  const [hearing, setHearing] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [drag, setDrag] = useState<number | null>(null);

  // ---- Medidas da página
  const [size, setSize] = useState({width: 0, height: 0});
  useLayoutEffect(() => {
    const el = stage.current!;
    const fit = () => setSize(s => (s.width === el.clientWidth && s.height === el.clientHeight ? s : {width: el.clientWidth, height: el.clientHeight}));
    const seen = new ResizeObserver(fit);
    fit();
    seen.observe(el);
    return () => seen.disconnect();
  }, []);
  const [fontTick, setFontTick] = useState(0);
  useEffect(() => {
    const on = () => setFontTick(n => n + 1);
    document.fonts?.addEventListener('loadingdone', on);
    return () => document.fonts?.removeEventListener('loadingdone', on);
  }, []);
  const layout = useMemo(() => pageLayout({...size, fontPx: prefs.size * 16, margin: prefs.margin, paged}), [size, prefs.size, prefs.margin, paged]);
  const step = layout.width + layout.gap;

  const paraEl = (para: number) => flow.current?.querySelector<HTMLElement>(`[data-para="${para}"]`) ?? null;
  const pointRect = (para: number, offset = 0) => {
    const el = paraEl(para);
    return (el && offset > 0 ? lastRect(rangeIn(el, offset, offset + 1)) : undefined) ?? el?.getClientRects()[0];
  };
  /** Página em que um ponto do capítulo cai. Tudo é medido em relação ao texto, então vale também durante a virada. */
  const pageAt = (rect: DOMRect | undefined) => (rect && flow.current ? Math.max(0, Math.floor((rect.left - flow.current.getBoundingClientRect().left + 2) / step)) : 0);

  /** O primeiro ponto à vista na página `p` (ou na posição atual da rolagem). */
  function firstShown(p: number): {para: number; offset: number} {
    const els = [...(flow.current?.querySelectorAll<HTMLElement>('[data-para]') ?? [])];
    if (!els.length || !view.current) return {para: 0, offset: 0};
    const from = paged ? flow.current!.getBoundingClientRect().left + p * step : view.current.getBoundingClientRect().top;
    const shown = (r: DOMRect | undefined) => !!r && (paged ? r.left >= from - 2 : r.bottom > from + 2);
    const search = (count: number, ok: (i: number) => boolean) => {
      let lo = 0, hi = count - 1;
      while (lo < hi) { const mid = (lo + hi) >> 1; if (ok(mid)) hi = mid; else lo = mid + 1; }
      return lo;
    };
    const para = search(els.length, i => shown([...els[i].getClientRects()].at(-1)));
    const el = els[para], first = el.getClientRects()[0];
    if (paged ? shown(first) : first && first.top >= from - 2) return {para, offset: 0};
    const length = el.textContent?.length ?? 0;
    return {para, offset: length ? search(length, i => shown(lastRect(rangeIn(el, i, i + 1)))) : 0};
  }

  // Põe a leitura no lugar sempre que o texto muda de forma: capítulo, letra, tamanho da tela, grifo.
  const mine = useMemo(() => highlights.filter(h => h.textId === text.id), [highlights, text.id]);
  useLayoutEffect(() => {
    const v = view.current, f = flow.current;
    if (!parts || !v || !f || !size.width) return;
    const to = anchor.current;
    setSlide(false);
    if (paged) {
      v.scrollTop = 0;
      const last = [...(f.lastElementChild?.getClientRects() ?? [])].at(-1);
      const count = pageAt(last) + 1;
      const p = to === 'end' ? count - 1 : Math.min(count - 1, pageAt(pointRect(to.para, to.offset)));
      setPages(count);
      setPage(p);
      setBottom(p === count - 1);
      if (to === 'end') anchor.current = firstShown(p);
    } else {
      if (to === 'end') v.scrollTop = v.scrollHeight;
      else if (!to.para && !to.offset) v.scrollTop = 0;
      else v.scrollTop += (pointRect(to.para, to.offset)?.top ?? 0) - v.getBoundingClientRect().top;
      setBottom(v.scrollTop + v.clientHeight >= v.scrollHeight - 8);
      if (to === 'end') anchor.current = firstShown(0);
    }
    setHere({part, offset: 0, ...(anchor.current as Exclude<Anchor, 'end'>)});
  }, [parts, part, jump, layout, size, prefs, fontTick, mine]); // eslint-disable-line

  // ---- Ir de um lugar a outro
  function quiet() {
    getSelection()?.removeAllRanges();
    setPending(null); setCrossed(false); setOpenId(null); setFound(null); setMessage('');
  }
  function open(n: number, to: Anchor) {
    anchor.current = to;
    if (n === part) setJump(j => j + 1); else setPart(n);
  }
  /** Sumário, grifos, busca e barra de progresso: param a voz, como nos textos. */
  function goTo(n: number, to: Anchor) { quiet(); stopVoice(); setDrawer(null); open(n, to); }

  function showPage(p: number) {
    setSlide(true);
    setPage(p);
    setBottom(p === pages - 1);
    const first = firstShown(p);
    anchor.current = first;
    setHere({part, ...first});
  }

  function turn(dir: 1 | -1) {
    if (!parts) return;
    quiet(); setChrome(false);
    const v = view.current!;
    if (paged ? (dir > 0 ? page < pages - 1 : page > 0) : (dir > 0 ? !bottom : v.scrollTop > 4)) {
      if (paged) showPage(page + dir);
      else v.scrollBy({top: dir * v.clientHeight * 0.9, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'});
    } else if (dir > 0 && part < lastPart) open(part + 1, {para: 0});
    else if (dir < 0 && part > 0) open(part - 1, 'end');
  }

  const scrollTimer = useRef<number | undefined>(undefined);
  function onScroll() {
    if (paged) return;
    const v = view.current!;
    setBottom(v.scrollTop + v.clientHeight >= v.scrollHeight - 8);
    if (openId || pending) setScrolled(n => n + 1);
    clearTimeout(scrollTimer.current);
    scrollTimer.current = window.setTimeout(() => {
      const first = firstShown(0);
      anchor.current = first;
      setHere({part, ...first});
    }, 150);
  }
  useEffect(() => () => clearTimeout(scrollTimer.current), [part, paged]);

  // ---- Posição gravada: 1 s depois de parar, e na hora ao sair.
  const ended = !!parts && part === lastPart && bottom;
  const key = (p: ReadPos) => `${p.part}:${p.para}:${p.offset ?? 0}`;
  const saved = useRef(key(here));
  const unsaved = useRef<ReadPos | null>(null);
  const flushPos = useRef(() => {});
  flushPos.current = () => {
    const pos = unsaved.current;
    unsaved.current = null;
    if (!pos || key(pos) === saved.current) return;
    saved.current = key(pos);
    void Promise.resolve().then(() => savePos(text.id, pos)).catch(() => {});
  };
  useEffect(() => {
    if (!parts) return;
    const last = (parts[part]?.length ?? 1) - 1;
    // Fim do livro: vale o último parágrafo, para a estante chegar a 100%.
    unsaved.current = ended && here.para < last ? {part, para: last, offset: 0} : here;
    const timer = setTimeout(() => flushPos.current(), 1000);
    return () => clearTimeout(timer);
  }, [here, ended, parts]); // eslint-disable-line
  useEffect(() => {
    const on = () => flushPos.current();
    addEventListener('pagehide', on);
    document.addEventListener('visibilitychange', on);
    return () => { removeEventListener('pagehide', on); document.removeEventListener('visibilitychange', on); on(); };
  }, []);

  // ---- Voz e prática (o mesmo player dos textos)
  const sents = useMemo<Sentence[][][]>(() => parts?.map(pt => pt.map(p => splitSentences(p))) ?? [], [parts]);
  const counts = useMemo(() => sents.map(pt => pt.map(p => p.length)), [sents]);
  const [playing, setPlaying] = useState<PlayerState>('stopped');
  const [speaking, setSpeaking] = useState<Pos | null>(null);
  const [notice, setNotice] = useState('');
  const [rate, setRate] = useState(() => Number(localStorage.getItem('titan.readerRate')) || 1);
  const [openai, setOpenai] = useState(() => localStorage.getItem('titan.readerOpenAI') === '1');
  const canOpenai = openaiVoiceReady(providers);
  const player = useRef<ReaderPlayer | null>(null);
  const sentsRef = useRef(sents);
  sentsRef.current = sents;

  /** A primeira frase que começa nesta página; se nenhuma começa, a que está nela. */
  function firstSentence(): Pos | null {
    const list = sents[part]?.[here.para] ?? [];
    const i = sentenceAt(list, here.offset ?? 0);
    if (i < 0) return firstPos(counts, part, here.para) as Pos | null;
    const at = {part, para: here.para, sent: i};
    if (list[i].start >= (here.offset ?? 0)) return at;
    const next = nextPos(counts, at) as Pos | null;
    const start = next && next.part === part ? pointRect(next.para, sents[part][next.para][next.sent].start) : undefined;
    const visible = start && (paged ? pageAt(start) === page : start.top < view.current!.getBoundingClientRect().bottom);
    return visible ? next : at;
  }

  const practice = useTextPractice({text, sents, parts, providers, highlights, player, speaking, playing, firstVisible: firstSentence, ask});
  const sentenceEnd = useRef(practice.onSentenceEnd);
  sentenceEnd.current = practice.onSentenceEnd;
  useEffect(() => {
    const pl = new ReaderPlayer({
      counts: [],
      text: pos => sentsRef.current[pos.part]?.[pos.para]?.[pos.sent]?.text ?? '',
      onSentence: setSpeaking, onState: setPlaying, onNotice: setNotice,
      onSentenceEnd: pos => sentenceEnd.current(pos)
    });
    player.current = pl;
    return () => { pl.stop(); player.current = null; };
  }, []);
  useEffect(() => { player.current?.setCounts(counts); }, [counts]);
  useEffect(() => { player.current?.setRate(rate); localStorage.setItem('titan.readerRate', String(rate)); }, [rate]);
  useEffect(() => {
    localStorage.setItem('titan.readerOpenAI', openai ? '1' : '0');
    player.current?.setOpenAI(openai && canOpenai ? voiceConfig(providers, 'openai') : null);
  }, [openai, canOpenai, providers]);

  // O exercício abre no lugar do painel que o chamou.
  const practicing = Boolean(practice.panel);
  const fromSheet = useRef(false);
  useEffect(() => {
    if (practicing) { fromSheet.current = sheet === 'practice'; setSheet(null); setOpenId(null); }
    // Fechou o exercício sem seguir a leitura: volta a escolher a frase.
    else if (fromSheet.current) { fromSheet.current = false; if (playing === 'stopped') setSheet('practice'); }
  }, [practicing]); // eslint-disable-line

  // Praticar: a frase escolhida com um toque (ou pelas setas do painel).
  const [chosen, setChosen] = useState<Pos | null>(null);
  const choosing = sheet === 'practice';
  const startOf = (p: Pos) => sents[p.part]?.[p.para]?.[p.sent]?.start ?? 0;
  const chosenText = chosen ? sents[chosen.part]?.[chosen.para]?.[chosen.sent]?.text ?? '' : '';
  function inView(p: Pos) {
    if (p.part !== part || !view.current) return false;
    const rect = pointRect(p.para, startOf(p));
    if (paged) return pageAt(rect) === page;
    const v = view.current.getBoundingClientRect();
    return !!rect && rect.top >= v.top - 2 && rect.bottom <= v.bottom;
  }
  function choose(to: Pos | null) {
    if (!to) return;
    if (playing === 'playing') player.current?.pause();
    setChosen(to);
  }
  function chooseStep(move: typeof nextPos) {
    const to = chosen && move(counts, chosen) as Pos | null;
    if (!to) return;
    choose(to);
    if (!inView(to)) open(to.part, {para: to.para, offset: startOf(to)});
  }
  // Ao abrir o painel ou mudar de página, vale a primeira frase à vista.
  useEffect(() => { if (choosing && !(chosen && inView(chosen))) setChosen(firstSentence()); }, [choosing, here]); // eslint-disable-line
  useEffect(() => { if (choosing && speaking && playing === 'playing') setChosen(speaking); }, [choosing, speaking, playing]);
  useEffect(() => {
    const s = (choosing || practicing) && chosen?.part === part ? sents[part]?.[chosen.para]?.[chosen.sent] : null;
    const el = s ? paraEl(chosen!.para) : null;
    paint('chosen', el && s ? rangeIn(el, s.start, s.end) : null);
    return () => paint('chosen', null);
  }, [choosing, practicing, chosen, part, sents, mine]);

  const active = playing !== 'stopped';
  const prog = speaking ? progressOf(counts, speaking) : null;
  const stopVoice = () => { practice.close(); player.current?.stop(); };
  function listen(from = firstSentence()) {
    setNotice('');
    practice.close(); practice.rearm();
    if (from) player.current?.play(from);
  }
  const stepVoice = (move: typeof nextPos) => { const to = speaking && move(counts, speaking); if (to) { practice.close(); player.current?.play(to as Pos); } };

  // A voz leva a página junto.
  useEffect(() => {
    if (!speaking || !parts) return;
    const start = sents[speaking.part]?.[speaking.para]?.[speaking.sent]?.start ?? 0;
    if (speaking.part !== part) { open(speaking.part, {para: speaking.para, offset: start}); return; }
    const rect = pointRect(speaking.para, start);
    if (paged) { const p = pageAt(rect); if (p !== page) showPage(p); }
    else if (rect && view.current) {
      const v = view.current.getBoundingClientRect();
      if (rect.top < v.top || rect.bottom > v.bottom - 40) view.current.scrollBy({top: rect.top - v.top - v.height / 4, behavior: 'smooth'});
    }
  }, [speaking]); // eslint-disable-line
  useEffect(() => {
    const s = speaking?.part === part ? sents[part]?.[speaking.para]?.[speaking.sent] : null;
    const el = s ? paraEl(speaking!.para) : null;
    paint('speaking', el && s ? rangeIn(el, s.start, s.end) : null);
    return () => paint('speaking', null);
  }, [speaking, part, sents, mine]);
  useEffect(() => {
    const el = found?.part === part ? paraEl(found.para) : null;
    paint('found', el && found ? rangeIn(el, found.start, found.end) : null);
    return () => paint('found', null);
  }, [found, part, mine]);

  // ---- Seleção e grifos
  useEffect(() => {
    const on = () => {
      if (!flow.current) return;
      const r = readSelection(flow.current);
      setPending(r.pending ?? null);
      setCrossed(!!r.crossed);
      if (r.pending || r.crossed) setOpenId(null);
    };
    const up = () => setPressing(false);
    document.addEventListener('selectionchange', on);
    addEventListener('pointerup', up);
    addEventListener('pointercancel', up);
    return () => { document.removeEventListener('selectionchange', on); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); };
  }, []);
  const source = pending && parts?.[part]?.[pending.para];
  const quick = useSense(pending && source ? spotIn(source, pending.start, pending.end) : null);
  const opened = mine.find(h => h.id === openId);
  const popping = !pressing && (pending || crossed || opened);
  useLayoutEffect(() => {
    if (!popping) { setBox(null); return; }
    const sel = getSelection();
    const rects = opened ? [...(flow.current?.querySelectorAll(`[data-hl="${opened.id}"]`) ?? [])].flatMap(m => [...m.getClientRects()])
      : sel?.rangeCount ? [...sel.getRangeAt(0).getClientRects()] : [];
    if (!rects.length) { setBox(null); return; }
    setBox({top: Math.min(...rects.map(r => r.top)), bottom: Math.max(...rects.map(r => r.bottom)), left: Math.min(...rects.map(r => r.left)), right: Math.max(...rects.map(r => r.right))});
  }, [Boolean(popping), pending, opened, page, part, jump, layout, scrolled]); // eslint-disable-line

  async function mark() {
    if (!pending || !parts) return;
    setMessage('');
    try {
      const id = await addMark(text.id, part, pending.para, pending.start, pending.end, parts[part][pending.para], highlights, providers);
      getSelection()?.removeAllRanges();
      setPending(null); setOpenId(id);
    } catch (e) { setMessage((e as Error).message); }
  }
  /** Estende a seleção à frase toda, sem precisar arrastar. */
  function wholeSentence() {
    const at = pendingSentence(), el = at && paraEl(at.para), s = at && sents[part][at.para][at.sent];
    const range = el && s ? rangeIn(el, s.start, s.end) : null;
    if (range) { getSelection()?.removeAllRanges(); getSelection()?.addRange(range); }
  }
  const pendingSentence = (): Pos | null => {
    const sent = pending ? sentenceAt(sents[part]?.[pending.para] ?? [], pending.start) : -1;
    return sent < 0 ? null : {part, para: pending!.para, sent};
  };
  function hear(phrase: string) {
    if (!navigator.onLine) { setMessage('Ouvir em vídeos precisa de internet.'); return; }
    player.current?.pause();
    setHearing(phrase);
  }

  // ---- Toque, gesto, roda e teclado
  const covered = Boolean(hearing) || practicing;
  const floating = Boolean(pending || crossed || opened || sheet);
  const press = useRef({x: 0, y: 0, busy: false, selecting: false, swiped: false});
  const clickTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => clearTimeout(clickTimer.current), []);
  function onPointerDown(e: React.PointerEvent) {
    press.current = {x: e.clientX, y: e.clientY, busy: floating, selecting: Boolean(pending || crossed || opened), swiped: false};
    setPressing(true);
  }
  function onPointerUp(e: React.PointerEvent) {
    if (e.pointerType !== 'touch' || !paged || getSelection()?.isCollapsed === false) return;
    const dir = swipeOf(e.clientX - press.current.x, e.clientY - press.current.y);
    if (!dir) return;
    press.current.swiped = true;
    turn(dir === 'next' ? 1 : -1);
  }
  function onClick(e: React.MouseEvent) {
    clearTimeout(clickTimer.current);
    if (press.current.swiped || e.detail > 1 || getSelection()?.isCollapsed === false) return;
    const target = e.target as HTMLElement;
    if (choosing && !press.current.selecting && target.closest('[data-para]')) {
      const hit = offsetAt(e.clientX, e.clientY);
      const para = Number(hit?.para.dataset.para);
      const sent = hit ? sentenceAt(sents[part]?.[para] ?? [], hit.offset) : -1;
      if (sent >= 0) choose({part, para, sent});
      return;
    }
    const hl = target.closest<HTMLElement>('[data-hl]')?.dataset.hl;
    if (hl) { setSheet(null); setOpenId(hl); return; }
    if (press.current.busy) { quiet(); if (!(choosing && press.current.selecting)) setSheet(null); return; }
    const {left, width} = stage.current!.getBoundingClientRect();
    const zone = tapZone(e.clientX - left, width);
    const act = () => {
      if (getSelection()?.isCollapsed === false) return;
      if (zone === 'menu') setChrome(c => !c); else turn(zone === 'next' ? 1 : -1);
    };
    // Mouse sobre o texto: espera o duplo clique, que seleciona a palavra.
    if ((e.nativeEvent as PointerEvent).pointerType === 'mouse' && target.closest('[data-para]')) clickTimer.current = window.setTimeout(act, 220);
    else act();
  }
  const wheelAt = useRef(0);
  function onWheel(e: React.WheelEvent) {
    if (!paged || e.ctrlKey || Math.abs(e.deltaY) + Math.abs(e.deltaX) < 8) return;
    const now = Date.now();
    if (now - wheelAt.current < 350) return;
    wheelAt.current = now;
    turn((Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) > 0 ? 1 : -1);
  }
  const onKey = useRef<(e: KeyboardEvent) => void>(() => {});
  onKey.current = e => {
    if (covered || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Escape') {
      if (drawer) setDrawer(null);
      else if (floating) { quiet(); setSheet(null); }
      else setChrome(c => !c);
      return;
    }
    const target = e.target as HTMLElement;
    if (drawer || (sheet && !choosing) || target.closest('input, textarea, select') || (e.key === ' ' && target.closest('button, a'))) return;
    if (e.shiftKey && e.key !== ' ') return; // Shift + setas ajusta a seleção.
    const dir = ['ArrowRight', 'PageDown'].includes(e.key) || (e.key === ' ' && !e.shiftKey) ? 1 : ['ArrowLeft', 'PageUp'].includes(e.key) || e.key === ' ' ? -1 : 0;
    if (!dir) {
      if (!paged && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); view.current?.scrollBy({top: e.key === 'ArrowDown' ? 60 : -60}); }
      return;
    }
    e.preventDefault();
    turn(dir);
  };
  useEffect(() => {
    const on = (e: KeyboardEvent) => onKey.current(e);
    addEventListener('keydown', on);
    return () => removeEventListener('keydown', on);
  }, []);

  // ---- O que aparece
  const paragraphs = parts?.[part] ?? [];
  const formats = content?.formats[part] ?? NO_FORMAT;
  const formatOf = useMemo(() => new Map(formats.map(f => [f.para, f])), [formats]);
  const fraction = ended ? 1 : fractionOf(index, here);
  const percent = (f: number) => `${f >= 1 ? 100 : Math.min(99, Math.floor(f * 100))}%`;
  const target = drag === null ? null : placeAt(index, drag / 1000);
  const chapter = book.chapters[target?.part ?? part] ?? '';
  const left = pages - 1 - page;
  const remaining = !paged ? '' : left > 0 ? `${left} ${left === 1 ? 'página' : 'páginas'} até o fim do capítulo` : 'Última página do capítulo';
  function commitDrag() { if (target) { setDrag(null); goTo(target.part, target); } }
  const made = lessons.filter(l => !l.deleted && (l.generated?.origin?.textId === text.id || Object.values(l.entry?.moments ?? {}).some(m => m.textId === text.id)))
    .map(l => ({id: l.id, title: l.entry?.phrase ?? l.generated!.title})).sort((a, b) => a.title.localeCompare(b.title, 'pt-BR'));
  const toggleSheet = (s: Sheet) => { quiet(); setSheet(now => (now === s ? null : s)); };
  const openDrawer = (tab: Tab) => { quiet(); setSheet(null); setDrawer(tab); };
  const bars = chrome || Boolean(sheet);

  // O texto só é redesenhado quando muda; arrastar a barra ou abrir um painel não refaz o capítulo.
  const body = useMemo(() => paragraphs.map((p, i) => {
    const format = formatOf.get(i);
    const Tag = format?.kind ? TAG[format.kind] : 'p';
    return (
      <Tag key={`${part}:${i}`} data-para={i} className={'bk-para' + (format?.kind ? ` bk-${format.kind}` : '')}>
        {styledSegments(p, mine.filter(h => h.part === part && h.para === i), format?.marks).map((s, k) => {
          const words = s.strong ? <strong>{s.em ? <em>{s.text}</em> : s.text}</strong> : s.em ? <em>{s.text}</em> : s.text;
          return s.highlightId
            ? <mark key={k} data-hl={s.highlightId} className={'hl ' + (s.highlightId === openId ? 'on' : '')}>{words}</mark>
            : <span key={k}>{words}</span>;
        })}
      </Tag>
    );
  }), [paragraphs, formatOf, mine, part, openId]);

  return (
    <div className={'bk' + (bars ? ' bars' : '')} data-paper={prefs.paper} data-mode={prefs.mode} ref={stage}>
      <div className="bk-view" ref={view} tabIndex={-1} onScroll={onScroll} onPointerDown={onPointerDown} onPointerUp={onPointerUp} onClick={onClick} onWheel={onWheel}>
        <div className="bk-window" style={{width: layout.width + 16}}><div className="bk-flow" ref={flow} lang="en" data-face={prefs.font} data-align={prefs.align}
          style={{width: layout.width, columnCount: paged ? layout.columns : undefined, columnGap: layout.gap, fontSize: `${prefs.size}rem`, lineHeight: prefs.line,
            transform: paged ? `translate3d(${-page * step}px, 0, 0)` : undefined, transition: slide ? undefined : 'none'}}>
          {body}
        </div></div>
        {!paged && parts && (
          <div className="row bk-chapters" onClick={e => e.stopPropagation()}>
            <button className="btn quiet" disabled={part === 0} onClick={() => goTo(part - 1, {para: 0})}>Capítulo anterior</button>
            <button className="btn quiet" disabled={part >= lastPart} onClick={() => goTo(part + 1, {para: 0})}>Próximo capítulo</button>
          </div>
        )}
      </div>
      {!parts && <p className="muted bk-loading" role="status">{message ? '' : 'Abrindo o livro…'}</p>}

      <p className="bk-running bk-running-top" aria-hidden="true">{book.chapters[part]}</p>
      <p className="bk-running bk-running-foot" aria-hidden="true"><span>{remaining}</span><span>{percent(fraction)}</span></p>

      <div className="bk-bar bk-top">
        <a className="icon" href="#/livros" aria-label="Voltar aos livros" title="Voltar aos livros"><ArrowLeft size={20} /></a>
        <h1>{text.title}</h1>
        <button className="icon" aria-label="Buscar no livro" title="Buscar no livro" disabled={!parts} onClick={() => openDrawer('search')}><Search size={19} /></button>
        <button className="icon" aria-label="Sumário" title="Sumário" disabled={!parts} onClick={() => openDrawer('toc')}><List size={20} /></button>
        <button className="icon" aria-label="Grifos" title="Grifos" disabled={!parts} onClick={() => openDrawer('marks')}><Highlighter size={19} /></button>
        <button className="icon" aria-label="Lições" title="Lições" aria-expanded={sheet === 'lesson'} disabled={!parts} onClick={() => toggleSheet('lesson')}><Sparkles size={19} /></button>
        <button className="icon" aria-label="Aparência" title="Aparência" aria-expanded={sheet === 'look'} onClick={() => toggleSheet('look')}><ALargeSmall size={22} /></button>
      </div>

      {paged && parts && (
        <>
          <button className="icon bk-side bk-prev" aria-label="Página anterior" title="Página anterior" disabled={!part && !page} onClick={() => turn(-1)}><ChevronLeft size={24} /></button>
          <button className="icon bk-side bk-next" aria-label="Próxima página" title="Próxima página" disabled={ended} onClick={() => turn(1)}><ChevronRight size={24} /></button>
        </>
      )}

      <div className="bk-bar bk-foot">
        {active && (
          <div className="bk-voice">
            <span className="muted">{prog ? `Frase ${prog.index} de ${prog.total}` : 'Preparando…'}</span>
            <button className="icon" aria-label="Frase anterior" title="Frase anterior" onClick={() => stepVoice(prevPos)}><SkipBack size={18} /></button>
            {playing === 'playing'
              ? <button className="icon on" aria-label="Pausar" title="Pausar" onClick={() => player.current?.pause()}><Pause size={20} /></button>
              : <button className="icon on" aria-label="Continuar" title="Continuar" onClick={practice.resume}><Play size={20} /></button>}
            <button className="icon" aria-label="Próxima frase" title="Próxima frase" onClick={() => stepVoice(nextPos)}><SkipForward size={18} /></button>
            <button className="icon" aria-label="Parar" title="Parar" onClick={stopVoice}><X size={18} /></button>
          </div>
        )}
        <div className="bk-progress">
          <span className="bk-where"><span>{chapter}</span><span>{percent(target ? drag! / 1000 : fraction)}{remaining && !target && <span className="bk-remaining"> · {remaining}</span>}</span></span>
          <input type="range" min={0} max={1000} disabled={!parts} value={drag ?? Math.round(fraction * 1000)} aria-label="Posição no livro" aria-valuetext={`${percent(target ? drag! / 1000 : fraction)}, ${chapter}`}
            onChange={e => setDrag(Number(e.target.value))} onPointerUp={commitDrag} onKeyUp={commitDrag} onBlur={commitDrag} />
          <button className={'icon' + (active ? ' on' : '')} disabled={!parts} aria-pressed={active} aria-label={active ? 'Parar de ouvir' : 'Ouvir o livro'} title={active ? 'Parar de ouvir' : 'Ouvir o livro'}
            onClick={() => (active ? stopVoice() : listen())}><Volume2 size={20} /></button>
          <button className="icon" aria-label="Ajustes da voz" title="Ajustes da voz" aria-expanded={sheet === 'voice'} disabled={!parts} onClick={() => toggleSheet('voice')}><Settings2 size={19} /></button>
          <button className="btn mark bk-practice" title="Repetir frases e responder perguntas" aria-expanded={sheet === 'practice'} disabled={!parts} onClick={() => toggleSheet('practice')}><Mic size={18} aria-hidden="true" />Praticar</button>
        </div>
      </div>

      {sheet === 'look' && <div className="bk-sheet" role="dialog" aria-label="Aparência"><BookSettings prefs={prefs} onChange={changePrefs} /></div>}
      {sheet === 'voice' && (
        <div className="bk-sheet low" role="dialog" aria-label="Ajustes da voz">
          <div className="bk-setting">
            <span className="muted">Velocidade</span>
            <div className="listen-rates" role="group" aria-label="Velocidade">
              {RATES.map(r => <button key={r} className={r === rate ? 'on' : ''} aria-pressed={r === rate} onClick={() => setRate(r)}>{String(r).replace('.', ',')}×</button>)}
            </div>
          </div>
          {canOpenai && <label className="prep-check"><input type="checkbox" checked={openai} onChange={e => { setNotice(''); setOpenai(e.target.checked); }} />Voz da OpenAI</label>}
        </div>
      )}
      {sheet === 'practice' && (
        <div className="bk-sheet low" role="dialog" aria-label="Praticar">
          <div className="bk-practice-head"><h2>Toque na frase que quer praticar</h2><button className="icon" aria-label="Fechar" title="Fechar" onClick={() => setSheet(null)}><X size={18} /></button></div>
          <div className="bk-chosen">
            <button className="icon" aria-label="Escolher a frase anterior" title="Frase anterior" onClick={() => chooseStep(prevPos)}><ChevronLeft size={20} /></button>
            <p lang="en" aria-live="polite">{chosenText}</p>
            <button className="icon" aria-label="Escolher a próxima frase" title="Próxima frase" onClick={() => chooseStep(nextPos)}><ChevronRight size={20} /></button>
          </div>
          <div className="bk-practice-go">
            <button className="btn primary" disabled={!chosen} onClick={() => chosen && practice.openHere('repeat', chosen)}><Mic size={16} aria-hidden="true" />Repetir</button>
            <button className="btn primary" disabled={!chosen} title="A IA faz uma pergunta sobre o parágrafo desta frase" onClick={() => chosen && practice.openHere('ask', chosen)}><MessageCircleQuestion size={16} aria-hidden="true" />Responder</button>
          </div>
          <label className="bk-setting">
            <span className="muted">Pausar ao ouvir</span>
            <select className="lib-select" value={practice.mode} onChange={e => practice.setMode(e.target.value as typeof practice.mode)}>
              <option value="off">Desligado</option>
              <option value="every">Em cada frase</option>
              <option value="paragraphs">Perguntas por parágrafo</option>
            </select>
          </label>
        </div>
      )}
      {sheet === 'lesson' && (
        <div className="bk-sheet wide" role="dialog" aria-label="Lições">
          {generating
            ? <GenerateLesson key={part} text={text} part={part} paragraphs={paragraphs} times={[]} providers={providers} lessons={lessons} onClose={() => setGenerating(false)} />
            : <button className="btn primary" disabled={!paragraphs.length} onClick={() => setGenerating(true)}><Sparkles size={16} aria-hidden="true" />Gerar lição deste capítulo</button>}
          <p className="muted">{made.length ? `Lições deste livro (${made.length})` : 'Nenhuma lição deste livro ainda.'}</p>
          {made.length > 0 && <ul className="bk-lessons">{made.map(l => <li key={l.id}><a href={`#/licoes/${l.id}`}>{l.title}</a></li>)}</ul>}
        </div>
      )}
      {drawer && parts && (
        <BookPanel tab={drawer} onTab={setDrawer} onClose={() => setDrawer(null)} book={book} parts={parts} at={here} marks={mine} query={query} onQuery={setQuery}
          onPlace={(n, para) => goTo(n, {para})}
          onMark={h => { goTo(h.part, {para: h.para, offset: h.start}); setOpenId(h.id); }}
          onHit={h => { goTo(h.part, {para: h.para, offset: h.start}); setFound(h); }} />
      )}

      {popping && box && (opened ? (
        <Pop box={box} label="Significado do grifo">
          <HighlightDetails open={opened} providers={providers} onHear={hear} onRemove={() => { void removeHighlight(opened.id); setOpenId(null); }} />
        </Pop>
      ) : (
        <Pop box={box} label="Trecho selecionado">
          {crossed && !pending ? <p>Selecione dentro de um único parágrafo.</p> : pending && (
            <div onMouseDown={e => e.preventDefault()}>
              {quick && <QuickSense quick={quick} quote={false} />}
              <div className="bk-actions">
                <button className="btn primary" onClick={() => void mark()}><Highlighter size={16} aria-hidden="true" />Grifar</button>
                {pending.text.length < (sents[part]?.[pending.para]?.[pendingSentence()?.sent ?? 0]?.text.length ?? 0) - 1 && <button className="btn quiet" onClick={wholeSentence}><TextSelect size={16} aria-hidden="true" />Frase inteira</button>}
                <button className="btn quiet" onClick={() => { const at = pendingSentence(); quiet(); if (at) listen(at); }}><Volume2 size={16} aria-hidden="true" />Ouvir daqui</button>
                <button className="btn quiet" onClick={() => { const at = pendingSentence(); quiet(); if (at) practice.openHere('repeat', at); }}><Mic size={16} aria-hidden="true" />Repetir</button>
                <button className="btn quiet" onClick={() => { const at = pendingSentence(); quiet(); if (at) practice.openHere('ask', at); }}><MessageCircleQuestion size={16} aria-hidden="true" />Responder</button>
                <button className="btn quiet" onClick={() => hear(pending.text)}><Video size={16} aria-hidden="true" />Ouvir em vídeos</button>
                {quick?.translation && <button className="btn quiet" onClick={() => void navigator.clipboard.writeText(quick.translation).catch(() => setMessage('Não consegui copiar.'))}><Copy size={16} aria-hidden="true" />Copiar tradução</button>}
              </div>
            </div>
          )}
        </Pop>
      ))}
      {(message || notice) && <div className="bk-toast"><p className="error" role="alert">{message || notice}</p><button className="icon" aria-label="Fechar aviso" onClick={() => { setMessage(''); setNotice(''); }}><X size={16} /></button></div>}
      {practice.panel}
      {hearing && <HearVideos query={hearing} onClose={() => setHearing(null)} />}
    </div>
  );
}
