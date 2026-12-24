import {useEffect, useRef, useState} from 'react';
import {Check, Sparkles, Turtle, Volume2, X} from 'lucide-react';
import type {Exercise} from '../data/lessons';
import type {ProvidersDoc} from '../data/providers';
import {checkAnswer} from '../domain/lessons.mjs';
import {textScore} from '../domain/lesson-session.mjs';
import {browserSay} from '../data/browser-voice';
import {correctWritingWithLlm, type WritingCheck, type WritingTask} from '../data/llm';
import {HearWords} from './HearWords';
import {Speak} from './Speak';

/** `ok`: true acerto, false erro, null passo que não conta (ex.: a IA não respondeu). */
export type Answer = (ok: boolean | null) => void;

type Word = {word: string; status: string};

/** As palavras esperadas, coloridas como no Falar: certa, quase, faltou. */
function Words({words}: {words: Word[]}) {
  return <HearWords className="speech-words" words={words.map(w => ({word: w.word, className: `speech-${w.status}`}))} />;
}

function Verdict({ok, children}: {ok: boolean; children?: React.ReactNode}) {
  return ok
    ? <p className="lesson-ok"><Check size={16} aria-hidden="true" /> Certo!{children}</p>
    : <p className="lesson-bad"><X size={16} aria-hidden="true" /> {children}</p>;
}

/** Teclas 1–N escolhem uma opção enquanto não há resposta. */
function useNumberKeys(options: string[], active: boolean, choose: (o: string) => void) {
  useEffect(() => {
    if (!active) return;
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input, textarea')) return;
      const o = /^[1-9]$/.test(e.key) ? options[Number(e.key) - 1] : undefined;
      if (o) { e.preventDefault(); choose(o); }
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  });
}

function Options({options, answer, given, choose}: {options: string[]; answer: string; given: string | null; choose: (o: string) => void}) {
  useNumberKeys(options, given === null, choose);
  return (
    <div className="lesson-options" role="group" aria-label="Opções">
      {options.map((o, k) => {
        const state = given === null ? '' : o === answer ? ' right' : o === given ? ' wrong' : '';
        return <button key={o} className={'btn' + state} disabled={given !== null} title={`Atalho ${k + 1}`} onClick={() => choose(o)}><small>{k + 1}</small>{o}</button>;
      })}
    </div>
  );
}

function TypeBox({label, done, onCheck, multiline = false, submit = 'Conferir'}: {label: string; done: boolean; onCheck: (text: string) => void; multiline?: boolean; submit?: string}) {
  const [text, setText] = useState('');
  const box = useRef<HTMLInputElement & HTMLTextAreaElement>(null);
  useEffect(() => { box.current?.focus(); }, []);
  const props = {
    ref: box, value: text, disabled: done, 'aria-label': label, autoComplete: 'off', autoCapitalize: 'off', spellCheck: false,
    onChange: (e: React.ChangeEvent<HTMLInputElement & HTMLTextAreaElement>) => setText(e.target.value)
  };
  return (
    <form className="row lesson-fill" onSubmit={e => { e.preventDefault(); if (!done && text.trim()) onCheck(text); }}>
      {multiline
        ? <textarea rows={3} {...props} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); if (!done && text.trim()) onCheck(text); } }} />
        : <input {...props} />}
      {!done && <button className="btn primary" disabled={!text.trim()}>{submit}</button>}
    </form>
  );
}

/** Questão: os exercícios da lição (4 opções, lacuna, ouvir e escrever). */
export function QuestionStep({exercise: ex, onAnswer}: {exercise: Exercise; onAnswer: Answer}) {
  const [given, setGiven] = useState<string | null>(null);
  useEffect(() => { if (ex.type === 'listen' && ex.speak) browserSay(ex.speak); }, []); // eslint-disable-line
  const answer = (v: string) => { if (given !== null) return; setGiven(v); onAnswer(checkAnswer(ex.answer, v)); };
  const ok = given !== null && checkAnswer(ex.answer, given);
  return (
    <>
      {ex.passage && <p className="notice">{ex.passage}</p>}
      <p className="lesson-prompt">{ex.prompt}</p>
      {ex.type === 'listen' && ex.speak && <p><button className="btn quiet" onClick={() => browserSay(ex.speak!)}><Volume2 size={16} aria-hidden="true" />Ouvir de novo</button></p>}
      {ex.type === 'mcq'
        ? <Options options={ex.options ?? []} answer={ex.answer} given={given} choose={answer} />
        : <TypeBox label={ex.type === 'listen' ? 'Escreva o que ouviu' : 'Sua resposta'} done={given !== null} onCheck={answer} />}
      {given !== null && (
        <div className="lesson-feedback" role="status">
          {ok ? <Verdict ok /> : <Verdict ok={false}>Resposta: <strong>{ex.answer}</strong></Verdict>}
          {ex.speak && ex.type !== 'listen' && <button className="icon" aria-label="Ouvir a frase" title="Ouvir a frase" onClick={() => browserSay(ex.speak!)}><Volume2 size={16} /></button>}
        </div>
      )}
    </>
  );
}

function Replay({sentence}: {sentence: string}) {
  return (
    <p className="row lesson-actions">
      <button className="btn quiet" onClick={() => browserSay(sentence)}><Volume2 size={16} aria-hidden="true" />Ouvir de novo</button>
      <button className="btn quiet" onClick={() => browserSay(sentence, {rate: 0.7})}><Turtle size={16} aria-hidden="true" />Mais devagar</button>
    </p>
  );
}

/** Escuta: a frase toca e a pessoa escreve o que ouviu. */
export function DictationStep({sentence, onAnswer}: {sentence: string; onAnswer: Answer}) {
  const [result, setResult] = useState<{score: number; words: Word[]; given: string} | null>(null);
  useEffect(() => { browserSay(sentence); }, []); // eslint-disable-line
  function check(text: string) {
    const r = textScore(sentence, text);
    setResult({score: r.score, words: r.words, given: text});
    onAnswer(r.score >= 80);
  }
  return (
    <>
      <p className="lesson-prompt">Ouça e escreva a frase.</p>
      <Replay sentence={sentence} />
      <TypeBox label="Escreva o que ouviu" done={!!result} onCheck={check} />
      {result && (
        <div className="lesson-feedback-block" role="status">
          <Verdict ok={result.score >= 80}>{result.score >= 80 ? ` ${result.score}%` : `${result.score}% — veja a frase:`}</Verdict>
          <Words words={result.words} />
        </div>
      )}
    </>
  );
}

/** Escuta: qual destas frases tocou? */
export function PickStep({sentence, options, onAnswer}: {sentence: string; options: string[]; onAnswer: Answer}) {
  const [given, setGiven] = useState<string | null>(null);
  useEffect(() => { browserSay(sentence); }, []); // eslint-disable-line
  const choose = (o: string) => { if (given !== null) return; setGiven(o); onAnswer(o === sentence); };
  return (
    <>
      <p className="lesson-prompt">Qual frase você ouviu?</p>
      <Replay sentence={sentence} />
      <Options options={options} answer={sentence} given={given} choose={choose} />
      {given !== null && <div className="lesson-feedback" role="status"><Verdict ok={given === sentence}>{given === sentence ? null : 'A frase certa está em verde.'}</Verdict></div>}
    </>
  );
}

/** Fala: ler a frase em voz alta; vale a melhor tentativa (70% ou mais). */
export function SpeakStep({sentence, providers, stepId, onAnswer}: {sentence: string; providers: ProvidersDoc; stepId: string; onAnswer: Answer}) {
  const [best, setBest] = useState<number | null>(null);
  return (
    <>
      <p className="lesson-prompt">Leia em voz alta:</p>
      <div className="lesson-say">
        <HearWords words={sentence} hint />
        <button className="btn quiet" onClick={() => browserSay(sentence)}><Volume2 size={16} aria-hidden="true" />Ouvir a frase</button>
      </div>
      <Speak card={{id: stepId, front: sentence, ipa: '', pronunciation: ''}} providers={providers} revealed={false} hideText={false} cheer={false}
        onScore={s => { setBest(b => Math.max(b ?? 0, s)); onAnswer(s >= 70); }} />
      {best !== null && best < 70 && <p className="muted">Com 70% ou mais o passo conta como acerto. Tente de novo ou siga.</p>}
    </>
  );
}

function AiCheck({task, providers, onResult, auto = false}: {task: WritingTask; providers: ProvidersDoc; onResult: (r: WritingCheck | null) => void; auto?: boolean}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [out, setOut] = useState<WritingCheck | null>(null);
  async function run() {
    setBusy(true); setError('');
    try { const r = await correctWritingWithLlm(task, providers); setOut(r); onResult(r); }
    catch { setError('A IA não conseguiu corrigir agora.'); onResult(null); }
    finally { setBusy(false); }
  }
  useEffect(() => { if (auto) void run(); }, []); // eslint-disable-line
  return (
    <>
      {!out && !(auto && busy) && <p><button className="btn quiet" disabled={busy} onClick={() => void run()}><Sparkles size={16} aria-hidden="true" />{busy ? 'Corrigindo…' : 'Corrigir com IA'}</button></p>}
      {auto && busy && <p className="muted" role="status">Corrigindo…</p>}
      {error && <p className="error" role="alert">{error}</p>}
      {out && (
        <div className="notice" role="status">
          <Verdict ok={out.correct}>{out.correct ? null : 'Ajuste da IA:'}</Verdict>
          <p className="en"><strong>{out.corrected}</strong></p>
          {out.explanation && <p>{out.explanation}</p>}
        </div>
      )}
    </>
  );
}

/** Escrita: traduzir para o inglês; confere sem IA e, se quiser, com a IA. */
export function TranslateStep({pt, sentence, providers, onAnswer}: {pt: string; sentence: string; providers: ProvidersDoc; onAnswer: Answer}) {
  const [given, setGiven] = useState('');
  const [result, setResult] = useState<{score: number; words: Word[]} | null>(null);
  function check(text: string) {
    const r = textScore(sentence, text);
    setGiven(text); setResult({score: r.score, words: r.words});
    onAnswer(r.score >= 80);
  }
  return (
    <>
      <p className="lesson-prompt">Escreva em inglês:</p>
      <p className="notice">{pt}</p>
      <TypeBox label="Sua tradução" done={!!result} onCheck={check} />
      {result && (
        <div className="lesson-feedback-block" role="status">
          <Verdict ok={result.score >= 80}>{result.score >= 80 ? ` ${result.score}% da frase de referência` : `${result.score}% da frase de referência:`}</Verdict>
          <Words words={result.words} />
          {result.score < 100 && <p className="muted">Outra tradução pode estar certa também. A IA confere o seu jeito de dizer.</p>}
          <AiCheck task={{task: 'translate', pt, reference: sentence, answer: given}} providers={providers} onResult={r => { if (r?.correct) onAnswer(true); }} />
        </div>
      )}
    </>
  );
}

/** Escrita: uma frase própria usando o tema; só a IA corrige. */
export function FreeWriteStep({topic, providers, onAnswer}: {topic: string; providers: ProvidersDoc; onAnswer: Answer}) {
  const [given, setGiven] = useState<string | null>(null);
  return (
    <>
      <p className="lesson-prompt">Escreva uma frase sua em inglês usando: <strong className="en">{topic}</strong></p>
      <TypeBox label="Sua frase" done={given !== null} onCheck={setGiven} multiline submit="Corrigir com IA" />
      {given !== null && <AiCheck auto task={{task: 'free', topic, answer: given}} providers={providers} onResult={r => onAnswer(r ? r.correct : null)} />}
    </>
  );
}
