import {useEffect, useRef, useState, type ReactNode, type RefObject} from 'react';
import {MessageCircleQuestion, Mic} from 'lucide-react';
import {addHighlightTo, type Highlight, type TextDoc} from '../data/texts';
import type {ProvidersDoc} from '../data/providers';
import type {PlayerState, Pos, ReaderPlayer} from '../data/reader-audio';
import {questionWithLlm} from '../data/llm';
import {nextPos} from '../domain/sentences.mjs';
import {blockAt, blockText, practiceStop, readPracticeMode} from '../domain/practice.mjs';
import {RepeatVideo} from './RepeatVideo';
import {AnswerVideo, type AnswerQuestion} from './AnswerVideo';

type Mode = 'off' | 'every' | 'paragraphs';
type Sentence = {start: number; end: number; text: string};
/** `resume`: de onde a leitura segue ao sair do painel; null se ele foi aberto em silêncio (ou no fim do texto). */
type Panel =
  | {kind: 'repeat'; at: Pos; resume: Pos | null}
  | {kind: 'ask'; from: Pos; to: Pos; resume: Pos | null; q: AnswerQuestion; error: string};

const KEY = 'titan-practice-stop';

/** Praticar no texto: a voz do leitor para para repetir a frase ou responder à pergunta da IA sobre o parágrafo. */
export function useTextPractice({text, sents, parts, providers, highlights, player, speaking, playing, firstVisible, ask = questionWithLlm}: {
  text: TextDoc; sents: Sentence[][][]; parts: string[][] | null; providers: ProvidersDoc; highlights: Highlight[];
  player: RefObject<ReaderPlayer | null>; speaking: Pos | null; playing: PlayerState; firstVisible: () => Pos | null;
  /** Trocável na prévia sem login. */
  ask?: typeof questionWithLlm;
}) {
  const [mode, setMode] = useState<Mode>(() => readPracticeMode(localStorage.getItem(KEY)) as Mode);
  /** O que vale agora: Fechar desliga as paradas até o próximo Ouvir; Continuar no Repita vai de frase em frase. */
  const active = useRef<Mode>(mode);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [marked, setMarked] = useState<Pos | null>(null);
  /** Número da pergunta em aberto: resposta da IA de uma pergunta já fechada é descartada. */
  const asked = useRef(0);
  useEffect(() => () => { asked.current++; }, []);

  const after = (pos: Pos) => nextPos(sents.map(pt => pt.map(p => p.length)), pos) as Pos | null;
  const go = (pos: Pos | null) => { if (pos) player.current?.play(pos); else player.current?.stop(); };

  /** Só tira o painel da tela; não mexe na voz. */
  function close() { asked.current++; setPanel(null); }

  function change(next: Mode) {
    setMode(next);
    active.current = next;
    if (next === 'off') localStorage.removeItem(KEY); else localStorage.setItem(KEY, next);
  }

  function openAsk(from: Pos, to: Pos, resume: Pos | null) {
    const id = ++asked.current;
    const settle = (change: {q?: AnswerQuestion; error?: string}) => {
      if (id === asked.current) setPanel(p => (p?.kind === 'ask' ? {...p, ...change} : p));
    };
    setPanel({kind: 'ask', from, to, resume, q: {pending: true, t: 0}, error: ''});
    ask(blockText(sents, from, to), text.title, providers, 'text')
      .then(q => settle({q: {...q, t: 0}}), e => settle({error: (e as Error).message}));
  }

  /** A voz terminou a frase: true segura a leitura e abre o painel. */
  function onSentenceEnd(pos: Pos): boolean {
    const stop = practiceStop(sents, pos, active.current) as null | {kind: 'repeat'} | {kind: 'ask'; from: Pos; to: Pos};
    if (!stop) return false;
    if (stop.kind === 'repeat') { asked.current++; setPanel({kind: 'repeat', at: pos, resume: after(pos)}); }
    else openAsk(stop.from, stop.to, after(pos));
    return true;
  }

  /** Repetir esta / Responder aqui: a frase escolhida, a falada, a marcada ou a primeira visível. */
  function openHere(kind: Panel['kind'], chosen?: Pos) {
    const spoken = playing === 'stopped' ? null : speaking;
    const at = chosen ?? spoken ?? marked ?? firstVisible();
    if (!at) return;
    player.current?.hold();
    if (kind === 'repeat') setPanel({kind, at, resume: spoken});
    else { const block = blockAt(sents, at) as {from: Pos; to: Pos}; openAsk(block.from, block.to, spoken); }
  }

  function dismiss() {
    if (!panel) return;
    active.current = 'off';
    close();
    go(panel.resume);
  }

  function continueRepeat() {
    if (panel?.kind !== 'repeat') return;
    active.current = 'every';
    close();
    go(after(panel.at));
  }

  function continueAsk() {
    if (!panel) return;
    active.current = mode;
    close();
    go(panel.resume);
  }

  async function highlight(at: Pos) {
    const s = sents[at.part]?.[at.para]?.[at.sent];
    const paragraph = parts?.[at.part]?.[at.para];
    if (s && paragraph) await addHighlightTo(text.id, at.part, at.para, s.start, s.end, paragraph, highlights, providers);
  }

  const busy = !parts || Boolean(panel);
  const bar: ReactNode = (
    <>
    <div className="row video-tools text-practice" onClick={e => e.stopPropagation()}>
      <label className="video-stop" title="A voz para para você repetir (cada frase) ou responder (perguntas da IA)">
        <span className="muted">Parar:</span>
        <select className="lib-select" value={mode} onChange={e => change(e.target.value as Mode)}>
          <option value="off">Desligado</option>
          <option value="every">Em cada frase</option>
          <option value="paragraphs">Perguntas por parágrafo</option>
        </select>
      </label>
      <button className="btn quiet" aria-label="Repetir esta" onClick={() => openHere('repeat')} disabled={busy} title="Repetir em voz alta a frase falada ou marcada">
        <Mic size={16} aria-hidden="true" /><span>Repetir esta</span>
      </button>
      <button className="btn quiet" aria-label="Responder aqui" onClick={() => openHere('ask')} disabled={busy} title="A IA faz uma pergunta sobre o parágrafo da frase falada ou marcada">
        <MessageCircleQuestion size={16} aria-hidden="true" /><span>Responder aqui</span>
      </button>
    </div>
    <p className="muted hint">{text.book ? 'Vale a frase que está sendo lida ou a primeira da página. Para outra, selecione um trecho dela e escolha Repetir ou Responder. Com Parar ligado, o Ouvir faz as pausas sozinho.' : 'Toque numa frase para escolher qual praticar.'}</p>
    </>
  );

  let view: ReactNode = null;
  if (panel?.kind === 'repeat') {
    const {at} = panel;
    view = <RepeatVideo source="text" sentence={sents[at.part]?.[at.para]?.[at.sent]?.text ?? ''} providers={providers}
      onReplay={rate => player.current?.playRange(at, at, rate)} onQuiet={() => player.current?.hold()}
      onContinue={continueRepeat} onClose={dismiss} onHighlight={() => highlight(at)} />;
  } else if (panel?.kind === 'ask') {
    const {from, to} = panel;
    view = <AnswerVideo source="text" chapter={text.book && (text.book.chapters[from.part] ?? '')} text={text} question={panel.q} error={panel.error} providers={providers}
      onReplay={() => player.current?.playRange(from, to)} onQuiet={() => player.current?.hold()}
      onContinue={continueAsk} onClose={dismiss} />;
  }

  return {
    bar, panel: view, marked, onSentenceEnd, close, openHere,
    /** Painel aberto em silêncio: a voz só tocou o trecho avulso, não há leitura para retomar. */
    silent: Boolean(panel && !panel.resume),
    /** Continuar do player: com painel aberto, é o Continuar do painel; senão, reler a frase abriria a mesma parada. */
    resume: () => { if (panel?.kind === 'repeat') continueRepeat(); else if (panel) continueAsk(); else player.current?.resume(); },
    /** Marca a frase para praticar em silêncio; tocar de novo desmarca. */
    toggleMark: (pos: Pos) => setMarked(m => (m && m.part === pos.part && m.para === pos.para && m.sent === pos.sent ? null : pos)),
    clearMark: () => setMarked(null),
    /** Um novo Ouvir volta a respeitar o seletor. */
    rearm: () => { active.current = mode; }
  };
}
