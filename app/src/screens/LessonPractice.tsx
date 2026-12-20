import {useEffect, useRef, useState} from 'react';
import {Check, Volume2, X} from 'lucide-react';
import type {Exercise} from '../data/lessons';
import {checkAnswer} from '../domain/lessons.mjs';
import {browserSay} from '../data/browser-voice';

/** Exercícios da lição, um por vez: múltipla escolha (teclas 1–4), lacuna digitada (Enter confere) e ouvir e escrever. */
export function LessonPractice({exercises, onDone}: {exercises: Exercise[]; onDone: (right: number, total: number) => void}) {
  const [i, setI] = useState(0);
  const [right, setRight] = useState(0);
  const [given, setGiven] = useState<string | null>(null);
  const [typed, setTyped] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const ex = exercises[i];
  const done = i >= exercises.length;
  const ok = given !== null && ex ? checkAnswer(ex.answer, given) : false;

  function answer(value: string) {
    if (given !== null || !ex) return;
    setGiven(value);
    if (checkAnswer(ex.answer, value)) setRight(r => r + 1);
  }

  function next() {
    const n = i + 1;
    setI(n); setGiven(null); setTyped('');
    if (n >= exercises.length) onDone(right, exercises.length);
  }

  useEffect(() => { if (ex && ex.type !== 'mcq') input.current?.focus(); }, [i]); // eslint-disable-line
  useEffect(() => { if (ex?.type === 'listen' && ex.speak) browserSay(ex.speak); }, [i]); // eslint-disable-line

  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (done || !ex) return;
      if (given !== null && e.key === 'Enter') { e.preventDefault(); next(); return; }
      if (ex.type === 'mcq' && given === null && /^[1-9]$/.test(e.key)) {
        const opt = ex.options?.[Number(e.key) - 1];
        if (opt) { e.preventDefault(); answer(opt); }
      }
    }
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  });

  if (!exercises.length) return <p className="muted">Esta lição não tem exercícios.</p>;
  if (done) {
    return (
      <div className="lesson-practice">
        <p><strong>Acertos: {right} de {exercises.length}</strong> {right / exercises.length >= 0.8 ? '· Lição praticada.' : '· Com 80% a lição fica como praticada.'}</p>
        <button className="btn" onClick={() => { setI(0); setRight(0); setGiven(null); setTyped(''); }}>Praticar de novo</button>
      </div>
    );
  }

  return (
    <div className="lesson-practice">
      <p className="muted">Exercício {i + 1} de {exercises.length} · {right} {right === 1 ? 'acerto' : 'acertos'}</p>
      {ex.passage && <p className="notice">{ex.passage}</p>}
      <p className="lesson-prompt">{ex.prompt}</p>
      {ex.type === 'listen' && ex.speak && (
        <p><button className="btn quiet" onClick={() => browserSay(ex.speak!)}><Volume2 size={16} aria-hidden="true" />Ouvir de novo</button></p>
      )}
      {ex.type === 'mcq' ? (
        <div className="lesson-options" role="group" aria-label="Opções">
          {(ex.options ?? []).map((o, k) => {
            const state = given === null ? '' : o === ex.answer ? ' right' : o === given ? ' wrong' : '';
            return (
              <button key={o} className={'btn' + state} disabled={given !== null} title={`Atalho ${k + 1}`} onClick={() => answer(o)}>
                <small>{k + 1}</small>{o}
              </button>
            );
          })}
        </div>
      ) : (
        <form className="row lesson-fill" onSubmit={e => { e.preventDefault(); if (given === null && typed.trim()) answer(typed); }}>
          <input ref={input} value={typed} disabled={given !== null} onChange={e => setTyped(e.target.value)}
            aria-label={ex.type === 'listen' ? 'Escreva o que ouviu' : 'Sua resposta'} autoComplete="off" autoCapitalize="off" spellCheck={false} />
          {given === null && <button className="btn primary" disabled={!typed.trim()}>Conferir</button>}
        </form>
      )}
      {given !== null && (
        <div className="lesson-feedback" role="status">
          {ok
            ? <p className="lesson-ok"><Check size={16} aria-hidden="true" /> Certo!</p>
            : <p className="lesson-bad"><X size={16} aria-hidden="true" /> Resposta: <strong>{ex.answer}</strong></p>}
          {ex.speak && ex.type !== 'listen' && <button className="icon" aria-label="Ouvir a frase" title="Ouvir a frase" onClick={() => browserSay(ex.speak!)}><Volume2 size={16} /></button>}
          <button className="btn primary" onClick={next}>{i + 1 < exercises.length ? 'Próximo' : 'Ver resultado'}</button>
        </div>
      )}
    </div>
  );
}
