import {useEffect, useMemo, useRef, useState} from 'react';
import {ChevronLeft, ChevronRight, Copy, GraduationCap, Sparkles, ExternalLink, Highlighter, MessageCircleQuestion, Mic, Lock, LockOpen, Pause, Play, RefreshCw, Repeat, Settings2, SkipBack, SkipForward, Trash2, Video, Volume2, X} from 'lucide-react';
import {addHighlightTo, loadParts, loadPartsWithTimes, removeHighlight, retranslate, saveReadPos, type Highlight, type ParaFormat, type ParaTimes, type TextDoc} from '../data/texts';
import {sentenceAtTime, sentenceRange} from '../domain/video-text.mjs';
import {VideoPlayer, type Seek} from './VideoPlayer';
import {normalizeSelection} from '../domain/texts.mjs';
import {styledSegments} from '../domain/book.mjs';
import {loadBookParts} from '../data/books';
import {BookToc} from './BookToc';
import {quickTranslate} from '../domain/quick-translate.mjs';
import type {ProvidersDoc} from '../data/providers';
import {splitSentences, sentenceAt, firstPos, nextPos, prevPos, progressOf} from '../domain/sentences.mjs';
import {ReaderPlayer, openaiVoiceReady, type PlayerState, type Pos} from '../data/reader-audio';
import {voiceConfig} from '../data/voice';
import {HearVideos} from './HearVideos';
import {GenerateLesson} from './GenerateLesson';
import {AnswerVideo, type AnswerQuestion} from './AnswerVideo';
import {stopsFor, readStopMode, replayTick, dueStop, nextStop, stopKey, contextBefore} from '../domain/answer.mjs';
import {RepeatVideo} from './RepeatVideo';
import {useTextPractice} from './TextPractice';
import {questionWithLlm} from '../data/llm';
import {showFromTop, sideScroll} from '../shell/side-scroll';
import type {LessonDoc} from '../data/lessons';

const RATES = [0.8, 1, 1.2];
/** Tamanhos da letra nos livros (rem). */
const FONTS = [0.95, 1.05, 1.2, 1.35, 1.5];
const BOOK_TAG = {h1: 'h2', h2: 'h3', h3: 'h4', quote: 'blockquote', li: 'p'} as const;
type Sentence = {start: number; end: number; text: string};

/** Range sobre o trecho [start, end) do texto de um parágrafo do leitor (atravessa spans e grifos). */
function rangeIn(el: HTMLElement, start: number, end: number): Range | null {
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  let at = 0, began = false;
  for (let n = walker.nextNode() as Text | null; n; n = walker.nextNode() as Text | null) {
    const len = n.data.length;
    if (!began && start <= at + len) { range.setStart(n, start - at); began = true; }
    if (began && end <= at + len) { range.setEnd(n, end - at); return range; }
    at += len;
  }
  return null;
}

/** Offset, no texto do parágrafo, do ponto tocado; null se o navegador não sabe dizer. */
function offsetAt(x: number, y: number): {para: HTMLElement; offset: number} | null {
  const d = document as Document & {caretPositionFromPoint?: (x: number, y: number) => {offsetNode: Node; offset: number} | null};
  const cp = d.caretPositionFromPoint?.(x, y);
  const cr = cp ? null : document.caretRangeFromPoint?.(x, y);
  const node = cp?.offsetNode ?? cr?.startContainer;
  const off = cp?.offset ?? cr?.startOffset;
  if (!node || off === undefined) return null;
  const para = (node.nodeType === 1 ? node as Element : node.parentElement)?.closest<HTMLElement>('[data-para]');
  if (!para) return null;
  const before = document.createRange();
  before.selectNodeContents(para);
  before.setEnd(node, off);
  return {para, offset: before.toString().length};
}

interface Pending {para: number; start: number; end: number; text: string}
interface Quick {text: string; translation: string; source: string; error: string}

const quickCache = new Map<string, {translation: string; source: string}>();

const googleUrl = (t: string) => `https://translate.google.com/?sl=en&tl=pt&op=translate&text=${encodeURIComponent(t)}`;
const reversoUrl = (t: string) => `https://context.reverso.net/translation/english-portuguese/${encodeURIComponent(t)}`;

/** Lê a seleção atual; só vale se começa e termina no mesmo parágrafo do leitor. */
function readSelection(root: HTMLElement): {pending?: Pending; crossed?: boolean} {
  const sel = getSelection();
  if (!sel || sel.isCollapsed || !sel.rangeCount) return {};
  const range = sel.getRangeAt(0);
  const paraOf = (n: Node) => (n.nodeType === 1 ? (n as Element) : n.parentElement)?.closest<HTMLElement>('[data-para]') ?? null;
  const a = paraOf(range.startContainer), b = paraOf(range.endContainer);
  if (!a || !b || !root.contains(a) || !root.contains(b)) return {};
  if (a !== b) return {crossed: true};
  const before = document.createRange();
  before.selectNodeContents(a);
  before.setEnd(range.startContainer, range.startOffset);
  const start = before.toString().length;
  const end = start + range.toString().length;
  const paragraph = a.textContent ?? '';
  const norm = normalizeSelection(paragraph, start, end);
  return norm ? {pending: {para: Number(a.dataset.para), start: norm.start, end: norm.end, text: norm.text}} : {};
}

export function Reader({text, highlights, providers, lessons = [], load = loadParts, loadBook = loadBookParts, ask}: {text: TextDoc; highlights: Highlight[]; providers: ProvidersDoc; lessons?: LessonDoc[]; load?: (textId: string) => Promise<string[][]>; loadBook?: typeof loadBookParts; ask?: typeof questionWithLlm}) {
  const [generating, setGenerating] = useState(false);
  const made = lessons.filter(l => !l.deleted && (l.generated?.origin?.textId === text.id || Object.values(l.entry?.moments ?? {}).some(m => m.textId === text.id)))
    .map(l => ({id: l.id, title: l.entry?.phrase ?? l.generated!.title})).sort((a, b) => a.title.localeCompare(b.title, 'pt-BR'));
  const [parts, setParts] = useState<string[][] | null>(null);
  const [times, setTimes] = useState<(ParaTimes[] | null)[]>([]);
  const [formats, setFormats] = useState<ParaFormat[][]>([]);
  const [seek, setSeek] = useState<Seek | null>(null);
  const [looping, setLooping] = useState(false);
  const [videoPlaying, setVideoPlaying] = useState(false);
  const [pauseVideo, setPauseVideo] = useState(0);
  const videoNow = useRef(0);
  /** Responder ao vídeo: parar nas perguntas (lembrado), pergunta aberta no painel e as já vistas nesta sessão. */
  const [stopMode, setStopMode] = useState(() => readStopMode(localStorage.getItem('titan-answer-stop')));
  /** Repetir frase (shadowing): a frase aberta no painel Repita. */
  const [repeating, setRepeating] = useState<{text: string; part: number; para: number; index: number; t: number; end: number | null} | null>(null);
  const [asking, setAsking] = useState<{q: AnswerQuestion; error: string; end: number | null} | null>(null);
  const askedStops = useRef(new Set<string>());
  const replayEnd = useRef<{start: number; end: number; armed: boolean} | null>(null);
  /** Continuar no painel Repita: a próxima frase, que toca sozinha e abre o painel de novo no fim. */
  const nextRepeat = useRef<ReturnType<typeof nextStop>>(null);
  const jumpTimer = useRef<number | undefined>(undefined);
  const [part, setPart] = useState(text.readPos?.part ?? 0);
  const [pending, setPending] = useState<Pending | null>(null);
  const [crossed, setCrossed] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [hearing, setHearing] = useState<string | null>(null);
  const [quick, setQuick] = useState<Quick | null>(null);
  const [locked, setLocked] = useState<Quick | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const restored = useRef(false);
  const lastPos = useRef('');
  const mine = useMemo(() => highlights.filter(h => h.textId === text.id), [highlights, text.id]);
  const sents = useMemo<Sentence[][][]>(() => parts?.map(pt => pt.map(p => splitSentences(p))) ?? [], [parts]);
  const [playing, setPlaying] = useState<PlayerState>('stopped');
  const [speaking, setSpeaking] = useState<Pos | null>(null);
  const [notice, setNotice] = useState('');
  const [rate, setRate] = useState(() => Number(localStorage.getItem('titan.readerRate')) || 1);
  const [openai, setOpenai] = useState(() => localStorage.getItem('titan.readerOpenAI') === '1');
  const canOpenai = openaiVoiceReady(providers);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [font, setFont] = useState(() => { const i = FONTS.indexOf(Number(localStorage.getItem('titan.readerFont'))); return i < 0 ? 1 : i; });
  const changeFont = (i: number) => { setFont(i); localStorage.setItem('titan.readerFont', String(FONTS[i])); };
  const player = useRef<ReaderPlayer | null>(null);
  const sentsRef = useRef(sents);
  sentsRef.current = sents;

  /** Até onde a barra fixa dos textos cobre a tela. */
  const covered = () => root.current?.querySelector('.text-practice')?.getBoundingClientRect().bottom ?? 0;

  /** A primeira frase do primeiro parágrafo visível. */
  function firstVisible(): Pos | null {
    const top = Math.max(80, covered());
    const first = [...(root.current?.querySelectorAll<HTMLElement>('[data-para]') ?? [])].find(p => p.getBoundingClientRect().bottom > top);
    return firstPos(sents.map(pt => pt.map(p => p.length)), part, Number(first?.dataset.para ?? 0));
  }

  // Repetir e responder nos textos. O player é criado uma vez: lê a função mais recente por ref.
  const practice = useTextPractice({text, sents, parts, providers, highlights, player, speaking, playing, firstVisible, ask});
  const sentenceEnd = useRef(practice.onSentenceEnd);
  sentenceEnd.current = practice.onSentenceEnd;

  // Um player por leitor; para ao sair.
  useEffect(() => {
    const pl = new ReaderPlayer({
      counts: [],
      text: pos => sentsRef.current[pos.part]?.[pos.para]?.[pos.sent]?.text ?? '',
      onSentence: pos => { setSpeaking(pos); if (pos) setPart(pos.part); },
      onState: setPlaying,
      onNotice: setNotice,
      onSentenceEnd: pos => !text.video && sentenceEnd.current(pos)
    });
    player.current = pl;
    return () => { pl.stop(); player.current = null; };
  }, []);
  useEffect(() => { player.current?.setCounts(sents.map(pt => pt.map(p => p.length))); }, [sents]);
  useEffect(() => { player.current?.setRate(rate); localStorage.setItem('titan.readerRate', String(rate)); }, [rate]);
  useEffect(() => {
    localStorage.setItem('titan.readerOpenAI', openai ? '1' : '0');
    player.current?.setOpenAI(openai && canOpenai ? voiceConfig(providers, 'openai') : null);
  }, [openai, canOpenai, providers]);

  // Destaque da frase falada (API de destaque do CSS; sem ela, só não destaca).
  useEffect(() => {
    const reg = (globalThis.CSS as unknown as {highlights?: Map<string, unknown>})?.highlights;
    const HL = (globalThis as unknown as {Highlight?: new (r: Range) => unknown}).Highlight;
    reg?.delete('speaking');
    if (!speaking || speaking.part !== part || !root.current) return;
    const el = root.current.querySelector<HTMLElement>(`[data-para="${speaking.para}"]`);
    const s = sents[speaking.part]?.[speaking.para]?.[speaking.sent];
    const range = el && s ? rangeIn(el, s.start, s.end) : null;
    if (!range) return;
    if (reg && HL) reg.set('speaking', new HL(range));
    const r = range.getBoundingClientRect();
    if (r.top < Math.max(150, covered()) || r.bottom > innerHeight - 110) scrollBy({top: r.top - innerHeight / 3, behavior: 'smooth'});
  }, [speaking, part, sents]);

  // Frase marcada para praticar em silêncio.
  const {marked} = practice;
  useEffect(() => { practice.clearMark(); }, [part]); // Mudou de parte (botão, grifo ou a voz): a marca ficou para trás.
  useEffect(() => {
    const reg = (globalThis.CSS as unknown as {highlights?: Map<string, unknown>})?.highlights;
    const HL = (globalThis as unknown as {Highlight?: new (r: Range) => unknown}).Highlight;
    reg?.delete('practice');
    if (!marked || marked.part !== part || playing !== 'stopped') return;
    const el = root.current?.querySelector<HTMLElement>(`[data-para="${marked.para}"]`);
    const s = sents[marked.part]?.[marked.para]?.[marked.sent];
    const range = el && s ? rangeIn(el, s.start, s.end) : null;
    if (range && reg && HL) reg.set('practice', new HL(range));
    return () => { reg?.delete('practice'); };
  }, [marked, part, sents, playing, mine]);

  function listen() {
    if (!player.current) return;
    setNotice('');
    practice.close();
    practice.rearm();
    const pos = firstVisible();
    if (pos) player.current.play(pos);
  }

  const counts = useMemo(() => sents.map(pt => pt.map(p => p.length)), [sents]);
  const prog = speaking ? progressOf(counts, speaking) : null;
  const active = playing !== 'stopped';
  const step = (move: typeof nextPos) => { if (speaking) { const to = move(counts, speaking); if (to) { practice.close(); player.current?.play(to); } } };
  const stopVoice = () => { practice.close(); player.current?.stop(); };
  const changePart = (n: number) => { stopVoice(); setPart(n); scrollTo(0, 0); };

  // Livros: o que as barras fixas cobrem no topo, para rolar até um parágrafo e para saber qual é o primeiro à vista.
  const stuck = () => 64 + (root.current?.querySelector<HTMLElement>('.text-practice')?.offsetHeight ?? 0);
  function scrollToPara(para: number) {
    const el = para > 0 ? root.current?.querySelector(`[data-para="${para}"]`) : null;
    scrollTo(0, el ? el.getBoundingClientRect().top + scrollY - stuck() - 8 : 0);
  }
  /** Item do sumário: muda de capítulo e, depois de desenhado, rola até o parágrafo. */
  const jumpTo = useRef<number | null>(null);
  function goTo(n: number, para: number) {
    stopVoice();
    if (n === part) { scrollToPara(para); return; }
    jumpTo.current = para;
    setPart(n);
  }
  // Mudou de capítulo (botão, sumário, grifo ou voz): a posição é gravada na hora, mesmo sem rolagem.
  const savedPart = useRef(part);
  useEffect(() => {
    if (!text.book || !parts || savedPart.current === part) return;
    savedPart.current = part;
    const para = jumpTo.current ?? 0;
    if (jumpTo.current !== null) scrollToPara(para);
    jumpTo.current = null;
    lastPos.current = `${part}:${para}`;
    void saveReadPos(text.id, {part, para}).catch(() => {});
  }, [part, parts]); // eslint-disable-line
  const many = (parts?.length ?? 0) > 1;

  // Com o player ativo, tocar numa frase continua a leitura dali (sem atrapalhar a seleção para grifar).
  // Num vídeo, com a voz parada, tocar numa frase leva o vídeo até ela; num texto, marca a frase para praticar.
  function jump(e: React.MouseEvent) {
    const video = Boolean(text.video) && playing === 'stopped';
    if (getSelection()?.isCollapsed === false) return;
    if ((e.target as HTMLElement).closest('mark')) return;
    const hit = offsetAt(e.clientX, e.clientY);
    if (!hit) return;
    const para = Number(hit.para.dataset.para);
    const sent = sentenceAt(sents[part]?.[para] ?? [], hit.offset);
    if (sent < 0) return;
    if (!video) {
      const quiet = playing === 'stopped' || practice.silent;
      practice.close();
      if (quiet) { player.current?.stop(); practice.toggleMark({part, para, sent}); }
      else player.current?.play({part, para, sent});
      return;
    }
    // Espera o duplo clique: se o toque virou seleção (para grifar), o vídeo não se mexe.
    if (e.detail > 1) { clearTimeout(jumpTimer.current); return; }
    clearTimeout(jumpTimer.current);
    jumpTimer.current = window.setTimeout(() => {
      if (getSelection()?.isCollapsed !== false) playSentence(part, para, sent, looping);
    }, 350);
  }

  function playSentence(pt: number, para: number, sent: number, loop: boolean) {
    nextRepeat.current = null;
    const r = sentenceRange(times, pt, para, sent);
    if (r) setSeek(n => ({start: loop ? r.start : Math.max(0, r.start - 1), end: r.end, loop, n: (n?.n ?? 0) + 1}));
  }

  function toggleLoop() {
    if (looping) { setLooping(false); setSeek(n => n && {...n, loop: false, end: null, n: n.n + 1, start: videoNow.current}); return; }
    const at = sentenceAtTime(times, videoNow.current + 0.3);
    if (!at) return;
    setLooping(true);
    playSentence(at.part, at.para, at.index, true);
  }

  const stops = useMemo(() => (parts && text.video && stopMode !== 'off' ? stopsFor(parts, times, stopMode) : []), [parts, times, text.video, stopMode]);

  /** A cada segundo do player: pausa no fim do "Ouvir no vídeo" e nas perguntas (com a chave ligada). */
  function onVideoTime(sec: number) {
    const prev = videoNow.current;
    videoNow.current = sec;
    if (replayEnd.current) {
      const r = replayTick(replayEnd.current, sec);
      replayEnd.current = r.done ? null : r.state;
      if (r.done) setPauseVideo(n => n + 1);
      return;
    }
    if (nextRepeat.current) {
      const next = nextRepeat.current;
      if (dueStop([next], prev, sec, new Set())) openRepeat(next);
      else if (sec > next.end) nextRepeat.current = null; // O usuário pulou para depois dela na barra do vídeo.
      return;
    }
    if (stopMode === 'off' || asking || repeating || looping) return;
    const stop = dueStop(stops, prev, sec, askedStops.current);
    if (!stop) return;
    if (stopMode === 'every') { openRepeat(stop); return; }
    askedStops.current.add(stopKey(stop));
    setPauseVideo(n => n + 1);
    setAsking({q: {en: stop.text, t: stop.start}, error: '', end: stop.end});
  }

  /** Pausa e abre o painel Repita na frase que acabou de tocar. */
  function openRepeat(stop: NonNullable<ReturnType<typeof nextStop>>) {
    nextRepeat.current = null;
    askedStops.current.add(stopKey(stop));
    setPauseVideo(n => n + 1);
    setRepeating({text: stop.text, part: stop.part, para: stop.para, index: stop.index, t: stop.start, end: stop.end});
  }

  function changeStopMode(mode: 'off' | 'questions' | 'every') {
    nextRepeat.current = null;
    setStopMode(mode);
    if (mode === 'off') localStorage.removeItem('titan-answer-stop'); else localStorage.setItem('titan-answer-stop', mode);
  }

  /** Repetir esta: abre o painel Repita na frase em que o vídeo está (ou a primeira). */
  function repeatHere() {
    if (!parts) return;
    const at = sentenceAtTime(times, videoNow.current + 0.3) ?? {part: 0, para: 0, index: 0};
    const r = sentenceRange(times, at.part, at.para, at.index);
    const sentence = splitSentences(parts[at.part]?.[at.para] ?? '')[at.index];
    if (!r || !sentence) return;
    nextRepeat.current = null;
    setPauseVideo(n => n + 1);
    setRepeating({text: sentence.text, part: at.part, para: at.para, index: at.index, t: r.start, end: r.end});
  }

  /** Ouvir de novo (ou devagar): toca o trecho da frase e pausa no fim. */
  function replayRepeat(rate: number) {
    if (!repeating) return;
    replayEnd.current = {start: repeating.t, end: repeating.end ?? repeating.t + 4, armed: false};
    setSeek(n => ({start: repeating.t, end: null, loop: false, rate, n: (n?.n ?? 0) + 1}));
  }

  async function highlightRepeat() {
    if (!repeating || !parts) return;
    const paragraph = parts[repeating.part]?.[repeating.para] ?? '';
    const sentence = splitSentences(paragraph)[repeating.index];
    if (!sentence) return;
    await addHighlightTo(text.id, repeating.part, repeating.para, sentence.start, sentence.end, paragraph, highlights, providers);
  }

  /** Responder aqui: a IA cria uma pergunta sobre a frase em que o vídeo está (ou a primeira). */
  async function answerHere() {
    if (!parts) return;
    const at = sentenceAtTime(times, videoNow.current + 0.3) ?? {part: 0, para: 0, index: 0};
    const r = sentenceRange(times, at.part, at.para, at.index);
    const t = r?.start ?? 0;
    nextRepeat.current = null;
    setPauseVideo(n => n + 1);
    setAsking({q: {pending: true, t}, error: '', end: r?.end ?? null});
    try {
      const q = await questionWithLlm(contextBefore(parts, at.part, at.para, at.index), text.title, providers);
      setAsking(a => (a && 'pending' in a.q && a.q.t === t ? {...a, q: {...q, t}} : a));
    } catch (e) {
      setAsking(a => (a && 'pending' in a.q && a.q.t === t ? {...a, error: (e as Error).message} : a));
    }
  }

  function replayQuestion() {
    if (!asking) return;
    replayEnd.current = {start: asking.q.t, end: asking.end ?? asking.q.t + 4, armed: false};
    setSeek(n => ({start: asking.q.t, end: null, loop: false, n: (n?.n ?? 0) + 1}));
  }

  /** Continuar no painel Repita: toca só até o fim da próxima frase (qualquer que seja o "Parar"); sem próxima, segue o vídeo. */
  function continueRepeat() {
    const end = repeating?.end ?? null;
    const next = repeating && parts && end !== null ? nextStop(stopsFor(parts, times, 'every'), {...repeating, end}) : null;
    if (!next || end === null) { continueVideo(); return; }
    setRepeating(null);
    setLooping(false);
    replayEnd.current = null;
    nextRepeat.current = next;
    videoNow.current = end;
    setSeek(n => ({start: end, end: null, loop: false, rate: 1, n: (n?.n ?? 0) + 1}));
  }

  function continueVideo() {
    setAsking(null);
    setRepeating(null);
    replayEnd.current = null;
    setSeek(n => ({start: videoNow.current, end: null, loop: false, rate: 1, n: (n?.n ?? 0) + 1}));
  }

  // Voz e vídeo não tocam juntos.
  useEffect(() => { if (playing !== 'stopped') setPauseVideo(n => n + 1); }, [playing]);
  useEffect(() => { if (videoPlaying) player.current?.stop(); }, [videoPlaying]);

  useEffect(() => {
    let alive = true;
    const job = text.book
      ? loadBook(text.id).then(r => { if (alive) { setFormats(r.formats); setParts(r.paragraphs); } })
      : text.video && load === loadParts
      ? loadPartsWithTimes(text.id, text.music?.offset ?? 0).then(r => { if (alive) { setTimes(r.times); setParts(r.paragraphs); } })
      : load(text.id).then(p => { if (alive) setParts(p); });
    job.catch(e => setMessage((e as Error).message));
    return () => { alive = false; };
  }, [text.id, text.video, Boolean(text.book), text.music?.offset, load, loadBook]); // eslint-disable-line

  // Retoma de onde parou, uma vez, quando as partes chegam.
  useEffect(() => {
    if (!parts || restored.current) return;
    restored.current = true;
    if (text.book) { scrollToPara(text.readPos?.para ?? 0); return; }
    const target = root.current?.querySelector(`[data-para="${text.readPos?.para ?? 0}"]`);
    if (target && (text.readPos?.para ?? 0) > 0) target.scrollIntoView({block: 'start'});
  }, [parts, text.readPos]);

  // Seleção do usuário → botão Grifar.
  useEffect(() => {
    const on = () => {
      if (!root.current) return;
      const r = readSelection(root.current);
      setPending(r.pending ?? null);
      setCrossed(!!r.crossed);
    };
    document.addEventListener('selectionchange', on);
    return () => document.removeEventListener('selectionchange', on);
  }, []);

  // Tradução rápida da seleção: espera a seleção parar; resposta de seleção antiga é descartada.
  const selected = pending?.text ?? '';
  useEffect(() => {
    if (!selected) { setQuick(null); return; }
    const hit = quickCache.get(selected);
    if (hit) { setQuick({text: selected, error: '', ...hit}); return; }
    let alive = true;
    setQuick({text: selected, translation: '', source: '', error: ''});
    const timer = setTimeout(() => {
      quickTranslate(selected)
        .then(r => { quickCache.set(selected, r); if (alive) setQuick({text: selected, error: '', ...r}); })
        .catch(e => { if (alive) setQuick({text: selected, translation: '', source: '', error: (e as Error).message}); });
    }, 600);
    return () => { alive = false; clearTimeout(timer); };
  }, [selected]);

  // Posição de leitura: o primeiro parágrafo visível, salvo a cada 1,5 s no máximo.
  useEffect(() => {
    let timer: number | undefined;
    const on = () => {
      if (timer) return;
      timer = window.setTimeout(() => {
        timer = undefined;
        const paras = [...(root.current?.querySelectorAll<HTMLElement>('[data-para]') ?? [])];
        const top = text.book ? stuck() : 80;
        // Fim do livro: vale o último parágrafo, para a estante chegar a 100%.
        const ended = text.book && part === text.partCount - 1 && innerHeight + scrollY >= document.documentElement.scrollHeight - 8;
        const first = ended ? paras.at(-1) : paras.find(p => p.getBoundingClientRect().bottom > top);
        if (!first) return;
        const key = `${part}:${first.dataset.para}`;
        if (key === lastPos.current) return;
        lastPos.current = key;
        void saveReadPos(text.id, {part, para: Number(first.dataset.para)}).catch(() => {});
      }, 1500);
    };
    addEventListener('scroll', on, {passive: true});
    return () => { removeEventListener('scroll', on); if (timer) clearTimeout(timer); };
  }, [text.id, part]);

  async function mark() {
    if (!pending || !parts) return;
    setMessage('');
    try {
      const id = await addHighlightTo(text.id, part, pending.para, pending.start, pending.end, parts[part][pending.para], highlights,
        providers, quick?.text === pending.text ? quick.translation : '');
      getSelection()?.removeAllRanges();
      setPending(null); setOpenId(id);
    } catch (e) { setMessage((e as Error).message); }
  }

  const open = mine.find(h => h.id === openId);
  const shown = locked ?? quick;

  function hear(text: string) {
    if (!navigator.onLine) { setMessage('Ouvir em vídeos precisa de internet.'); return; }
    setHearing(text);
  }
  const paragraphs = parts?.[part] ?? [];
  const formatOf = useMemo(() => new Map((formats[part] ?? []).map(f => [f.para, f])), [formats, part]);
  const chapter = text.book?.chapters[part] ?? '';
  const unit = text.book ? {prev: 'Capítulo anterior', next: 'Próximo capítulo'} : {prev: 'Parte anterior', next: 'Próxima parte'};

  return (
    <div className={'reader' + (active ? ' listening' : '') + (text.book ? ' book' : '')} style={text.book ? {'--reader-font': `${FONTS[font]}rem`} as React.CSSProperties : undefined}>
      <div className="listen-dock" onMouseDown={e => e.preventDefault()}>
        {active && (
          <div className="listen-now">
            <span className="listen-art" aria-hidden="true"><Volume2 size={20} /></span>
            <div className="listen-title">
              <strong>{text.title}</strong>
              <span>{many && speaking ? `${text.book ? text.book.chapters[speaking.part] : `Parte ${speaking.part + 1}`} · ` : ''}{prog ? `Frase ${prog.index} de ${prog.total}` : 'Preparando…'}{openai && canOpenai && !notice ? ' · OpenAI' : ''}</span>
            </div>
            <button className="icon" aria-label="Frase anterior" title="Frase anterior" onClick={() => step(prevPos)}><SkipBack size={18} /></button>
            {playing === 'playing'
              ? <button className="icon listen-play" aria-label="Pausar" title="Pausar" onClick={() => player.current?.pause()}><Pause size={20} /></button>
              : <button className="icon listen-play" aria-label="Continuar" title="Continuar" onClick={practice.resume}><Play size={20} /></button>}
            <button className="icon" aria-label="Próxima frase" title="Próxima frase" onClick={() => step(nextPos)}><SkipForward size={18} /></button>
            <button className="icon" aria-label="Parar" title="Parar" onClick={stopVoice}><X size={18} /></button>
            <span className="listen-progress" style={{width: `${prog?.percent ?? 0}%`}} />
          </div>
        )}
        {notice && <p className="listen-notice" role="alert">{notice}</p>}
        {settingsOpen && (
          <div className="listen-settings">
            <span className="muted">Velocidade</span>
            <div className="listen-rates" role="group" aria-label="Velocidade">
              {RATES.map(r => <button key={r} className={r === rate ? 'on' : ''} aria-pressed={r === rate} onClick={() => setRate(r)}>{String(r).replace('.', ',')}×</button>)}
            </div>
            {text.book && (
              <div className="listen-rates" role="group" aria-label="Tamanho da letra">
                <button aria-label="Diminuir a letra" title="Diminuir a letra" disabled={font === 0} onClick={() => changeFont(font - 1)}>A−</button>
                <button aria-label="Aumentar a letra" title="Aumentar a letra" disabled={font === FONTS.length - 1} onClick={() => changeFont(font + 1)}>A+</button>
              </div>
            )}
            {canOpenai && <label className="prep-check"><input type="checkbox" checked={openai} onChange={e => { setNotice(''); setOpenai(e.target.checked); }} />Voz da OpenAI</label>}
            {active && <span className="muted hint">Toque numa frase do texto para ouvir dali.</span>}
          </div>
        )}
        <div className="listen-pill">
          {many && <button className="icon" aria-label={unit.prev} title={unit.prev} disabled={part === 0} onClick={() => changePart(part - 1)}><ChevronLeft size={18} /></button>}
          <span className="listen-count">
            {many ? <>{part + 1} / {parts!.length}</> : active ? 'Ouvindo' : 'Ouvir'}
            {prog && <span className="muted"> · {prog.percent}%</span>}
          </span>
          {many && <button className="icon" aria-label={unit.next} title={unit.next} disabled={part >= parts!.length - 1} onClick={() => changePart(part + 1)}><ChevronRight size={18} /></button>}
          <button className={'icon listen-speaker' + (active ? ' on' : '')} disabled={!parts} aria-pressed={active}
            aria-label={active ? 'Parar de ouvir' : 'Ouvir o texto'} title={active ? 'Parar de ouvir' : 'Ouvir o texto'}
            onClick={() => active ? stopVoice() : listen()}><Volume2 size={18} /></button>
          <button className={'icon' + (settingsOpen ? ' on' : '')} aria-label="Ajustes da leitura" title="Ajustes da leitura" aria-expanded={settingsOpen} onClick={() => setSettingsOpen(!settingsOpen)}><Settings2 size={18} /></button>
        </div>
      </div>
      <div className="reader-text" ref={root} onClick={jump}>
        <p className="muted">{text.book ? <a className="quiet-link" href="#/livros">← Livros</a> : text.music ? <a className="quiet-link" href="#/musicas">← Music</a> : text.video ? <a className="quiet-link" href="#/videos">← Vídeos</a> : <a className="quiet-link" href="#/estudar">← Textos</a>} · {text.title}{text.book ? (chapter && ` · ${chapter}`) : (parts?.length ?? 0) > 1 ? ` · parte ${part + 1} de ${parts!.length}` : ''}</p>
        {text.book && parts && <BookToc toc={text.book.toc} part={part} onPick={goTo} />}
        {text.video && (
          <div className="video-dock" onClick={e => e.stopPropagation()}>
            <VideoPlayer videoId={text.video.id} seek={seek} pause={pauseVideo} onPlayingChange={setVideoPlaying} onTime={onVideoTime} />
            <div className="row video-tools">
              <button className={'btn quiet' + (looping ? ' on' : '')} aria-pressed={looping} onClick={toggleLoop}>
                <Repeat size={16} aria-hidden="true" />{looping ? 'Repetindo a frase' : 'Repetir frase'}
              </button>
              <label className="video-stop" title="O vídeo pausa para você responder (perguntas) ou repetir (cada frase)">
                <span className="muted">Parar:</span>
                <select className="lib-select" value={stopMode} onChange={e => changeStopMode(e.target.value as 'off' | 'questions' | 'every')}>
                  <option value="off">Desligado</option>
                  <option value="questions">Nas perguntas</option>
                  <option value="every">Em cada frase</option>
                </select>
              </label>
              <button className="btn quiet" onClick={repeatHere} disabled={!parts || Boolean(asking || repeating)}
                title="Repetir em voz alta a frase em que o vídeo está">
                <Mic size={16} aria-hidden="true" />Repetir esta
              </button>
              <button className="btn quiet" onClick={() => void answerHere()} disabled={!parts || Boolean(asking || repeating)}
                title="A IA faz uma pergunta sobre o trecho em que o vídeo está">
                <MessageCircleQuestion size={16} aria-hidden="true" />Responder aqui
              </button>
              <span className="muted hint">Toque numa frase do texto para o vídeo ir até ela.</span>
            </div>
          </div>
        )}
        {!text.video && practice.bar}
        {parts && paragraphs.length > 0 && (
          <div className="row reader-lesson" onClick={e => e.stopPropagation()}>
            {!generating && <button className="btn quiet" onClick={() => setGenerating(true)}><Sparkles size={16} aria-hidden="true" />Gerar lição</button>}
            {made.length > 0 && (
              <details className="reader-lessons">
                <summary><GraduationCap size={15} aria-hidden="true" /> Lições deste texto ({made.length})</summary>
                <ul>{made.map(l => <li key={l.id}><a href={`#/licoes/${l.id}`}>{l.title}</a></li>)}</ul>
              </details>
            )}
          </div>
        )}
        {generating && <GenerateLesson key={part} text={text} part={part} paragraphs={paragraphs} times={times} providers={providers} lessons={lessons} onClose={() => setGenerating(false)} />}
        {!parts && !message && <p className="muted">Carregando o texto…</p>}
        {paragraphs.map((p, i) => {
          const format = formatOf.get(i);
          const Tag = format?.kind ? BOOK_TAG[format.kind] : 'p';
          return (
            <Tag key={`${part}:${i}`} data-para={i} className={'para' + (format?.kind ? ` para-${format.kind}` : '')}>
              {styledSegments(p, mine.filter(h => h.part === part && h.para === i), format?.marks).map((s, k) => {
                const words = s.strong ? <strong>{s.em ? <em>{s.text}</em> : s.text}</strong> : s.em ? <em>{s.text}</em> : s.text;
                return s.highlightId
                  ? <mark key={k} className={'hl ' + (s.highlightId === openId ? 'on' : '')} onClick={() => setOpenId(s.highlightId!)}>{words}</mark>
                  : <span key={k}>{words}</span>;
              })}
            </Tag>
          );
        })}
        {parts && parts.length > 1 && (
          <div className="row">
            <button className="btn quiet" disabled={part === 0} onClick={() => changePart(part - 1)}>{unit.prev}</button>
            <button className="btn quiet" disabled={part >= parts.length - 1} onClick={() => changePart(part + 1)}>{unit.next}</button>
          </div>
        )}
      </div>

      <aside className="reader-side" ref={sideScroll}>
        {open ? (
          <div className="card hl-panel" key={open.id} ref={showFromTop}>
            <h2>{open.text}</h2>
            {open.status !== 'done' && open.quick && <p className="hl-translation">{open.quick}</p>}
            {open.status === 'pending' && <p className="muted">Buscando o sentido e os exemplos…</p>}
            {open.status === 'error' && (
              <>
                <p className="error" role="alert">{open.error || 'Não consegui traduzir.'}</p>
                <button className="btn" onClick={() => void retranslate(open, providers)}><RefreshCw size={14} aria-hidden="true" />Traduzir de novo</button>
              </>
            )}
            {open.status === 'done' && (
              <>
                <p className="hl-translation">{open.translation}</p>
                <ul className="hl-examples">{open.examples.map((e, i) => <li key={i}><span>{e.en}</span><span className="muted">{e.pt}</span></li>)}</ul>
              </>
            )}
            <div className="row hl-links">
              <a className="btn quiet" href={googleUrl(open.text)} target="_blank" rel="noreferrer"><ExternalLink size={14} aria-hidden="true" />Google Tradutor</a>
              <a className="btn quiet" href={reversoUrl(open.text)} target="_blank" rel="noreferrer"><ExternalLink size={14} aria-hidden="true" />Context Reverso</a>
              <button className="btn quiet" onClick={() => hear(open.text)}><Video size={14} aria-hidden="true" />Ouvir em vídeos</button>
              <button className="btn quiet" onClick={() => { void removeHighlight(open.id); setOpenId(null); }}><Trash2 size={14} aria-hidden="true" />Remover grifo</button>
            </div>
          </div>
        ) : <p className="muted">Selecione uma palavra ou expressão no texto e toque em Grifar. A tradução e os exemplos aparecem aqui.</p>}

        <div className="card">
          <h3>Grifos deste {text.book ? 'livro' : 'texto'} ({mine.length})</h3>
          {!mine.length && <p className="muted">Nada grifado ainda.</p>}
          <ul className="hl-list">
            {mine.sort((a, b) => a.part - b.part || a.para - b.para || a.start - b.start).map(h => (
              <li key={h.id}><button className="link" onClick={() => { if (h.part !== part) practice.close(); if (text.book) goTo(h.part, h.para); else setPart(h.part); setOpenId(h.id); }}>{h.text}</button>{h.status !== 'done' && <span className="muted"> · {h.status === 'pending' ? 'traduzindo' : 'sem tradução'}</span>}</li>
            ))}
          </ul>
        </div>
      </aside>

      {(pending || locked || crossed || message) && (
        <div className="grifar-bar" role="status" onMouseDown={e => e.preventDefault()}>
          {shown && (
            <div className="quick">
              <span className="grifar-text">“{shown.text}”</span>
              <span className={shown.error ? 'error' : 'quick-translation'}>{shown.error || shown.translation || 'Traduzindo…'}</span>
              {shown.source && <span className="muted hint">{shown.source === 'google' ? 'Google Tradutor' : 'MyMemory'}</span>}
            </div>
          )}
          <div className="row">
            {shown?.translation && (
              <>
                <button className="icon" aria-pressed={!!locked} title={locked ? 'Soltar tradução' : 'Fixar tradução'} aria-label={locked ? 'Soltar tradução' : 'Fixar tradução'} onClick={() => setLocked(locked ? null : shown)}>{locked ? <Lock size={16} /> : <LockOpen size={16} />}</button>
                <button className="icon" title="Copiar tradução" aria-label="Copiar tradução" onClick={() => void navigator.clipboard.writeText(shown.translation).catch(() => setMessage('Não consegui copiar.'))}><Copy size={16} /></button>
              </>
            )}
            {(pending?.text || shown?.text) && <button className="btn quiet" onClick={() => hear(pending?.text || shown?.text || '')}><Video size={16} aria-hidden="true" />Ouvir em vídeos</button>}
            {pending && <button className="btn primary" onClick={() => void mark()}><Highlighter size={16} aria-hidden="true" />Grifar</button>}
          </div>
          {!pending && crossed && <span>Selecione dentro de um único parágrafo.</span>}
          {message && <span className="error">{message}</span>}
        </div>
      )}
      {repeating && <RepeatVideo sentence={repeating.text} providers={providers} onReplay={replayRepeat} onContinue={continueRepeat} onClose={continueVideo} onHighlight={highlightRepeat} />}
      {asking && <AnswerVideo text={text} question={asking.q} error={asking.error} providers={providers} onReplay={replayQuestion} onContinue={continueVideo} />}
      {!text.video && practice.panel}
      {hearing && <HearVideos query={hearing} onClose={() => setHearing(null)} />}
    </div>
  );
}
