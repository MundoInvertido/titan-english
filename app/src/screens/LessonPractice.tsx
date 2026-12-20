import {useEffect, useMemo, useState} from 'react';
import type {Exercise, Lesson, Skill, SkillScores} from '../data/lessons';
import type {ProvidersDoc} from '../data/providers';
import {speechSupport} from '../data/speech';
import {buildSession, sessionTotals} from '../domain/lesson-session.mjs';
import {DictationStep, FreeWriteStep, PickStep, QuestionStep, SpeakStep, TranslateStep, type Answer} from './lesson-steps';

export const SKILLS: Skill[] = ['questions', 'listening', 'speaking', 'writing'];
export const SKILL_LABEL: Record<Skill, string> = {questions: 'Questões', listening: 'Escuta', speaking: 'Fala', writing: 'Escrita'};
const STEP_LABEL: Record<Skill, string> = {questions: 'Questão', listening: 'Escuta', speaking: 'Fala', writing: 'Escrita'};

type Step =
  | {skill: 'questions'; type: 'exercise'; exercise: Exercise}
  | {skill: 'listening'; type: 'dictation'; sentence: string}
  | {skill: 'listening'; type: 'pick'; sentence: string; options: string[]}
  | {skill: 'speaking'; type: 'speak'; sentence: string}
  | {skill: 'writing'; type: 'translate'; pt: string; sentence: string}
  | {skill: 'writing'; type: 'free'; topic: string};

const caps = () => {
  const s = speechSupport();
  return {voice: typeof speechSynthesis !== 'undefined', mic: s.recognition || s.recording};
};

/** Há algo para praticar nesta lição? (exercícios ou frases) */
export const canPractice = (lesson: Lesson): boolean => buildSession(lesson, 'x', caps()).length > 0;

/** Sessão misturada: questões, escuta, fala e escrita, um passo por vez. */
export function LessonPractice({lesson, providers, onDone}: {
  lesson: Lesson; providers: ProvidersDoc; onDone: (right: number, total: number, skills: SkillScores) => void;
}) {
  const [run, setRun] = useState(0);
  const steps = useMemo(() => buildSession(lesson, `${new Date().toDateString()}#${run}`, caps()) as Step[], [lesson, run]);
  const [i, setI] = useState(0);
  const [answers, setAnswers] = useState<(boolean | null | undefined)[]>([]);
  const done = i >= steps.length;
  const step = steps[i];
  const answered = answers[i] !== undefined;
  const totalsOf = (a: typeof answers) =>
    sessionTotals(steps.map((s, k) => ({skill: s.skill, ok: a[k] === undefined ? null : a[k]!}))) as {right: number; total: number; bySkill: SkillScores};
  const totals = totalsOf(answers);

  // Na fala vale a melhor tentativa: um acerto não volta a erro.
  const answer: Answer = ok => setAnswers(a => {
    const next = [...a];
    next[i] = a[i] === true ? true : ok;
    return next;
  });

  /** Avança; no fim grava com as respostas passadas (o pulo do último passo ainda não está no estado). */
  function next(final = answers) {
    const n = i + 1;
    setI(n);
    if (n >= steps.length) { const t = totalsOf(final); onDone(t.right, t.total, t.bySkill); }
  }
  function skip() {
    const a = [...answers];
    if (a[i] === undefined) a[i] = false;
    setAnswers(a);
    next(a);
  }

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || done || !answered) return;
      if ((e.target as HTMLElement).closest('button, a, input, textarea')) return;
      e.preventDefault(); next();
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  });

  if (!steps.length) return <p className="muted">Esta lição não tem o que praticar.</p>;
  if (done) {
    const skills = SKILLS.filter(k => totals.bySkill[k]).map(k => [k, totals.bySkill[k]!] as const);
    return (
      <div className="lesson-practice" role="status">
        <p><strong>Acertos: {totals.right} de {totals.total}</strong> {totals.total && totals.right / totals.total >= 0.8 ? '· Lição praticada.' : '· Com 80% a lição fica como praticada.'}</p>
        <ul className="lesson-skills">{skills.map(([k, r]) => <li key={k}><span className="muted">{SKILL_LABEL[k]}</span> <strong>{r.right}/{r.total}</strong></li>)}</ul>
        <button className="btn" onClick={() => { setRun(r => r + 1); setI(0); setAnswers([]); }}>Praticar de novo</button>
      </div>
    );
  }

  const id = `${run}-${i}`;
  return (
    <div className="lesson-practice">
      <div className="row lesson-step-head">
        <span className={`lesson-skill skill-${step.skill}`}>{STEP_LABEL[step.skill]}</span>
        <span className="muted">Passo {i + 1} de {steps.length} · {totals.right} {totals.right === 1 ? 'acerto' : 'acertos'}</span>
      </div>
      <div className="music-xp-bar lesson-progress" role="progressbar" aria-label="Progresso da prática" aria-valuemin={0} aria-valuemax={steps.length} aria-valuenow={i}>
        <span style={{width: `${(100 * i) / steps.length}%`}} />
      </div>
      <div key={id} className="lesson-step">
        {step.type === 'exercise' && <QuestionStep exercise={step.exercise} onAnswer={answer} />}
        {step.type === 'dictation' && <DictationStep sentence={step.sentence} onAnswer={answer} />}
        {step.type === 'pick' && <PickStep sentence={step.sentence} options={step.options} onAnswer={answer} />}
        {step.type === 'speak' && <SpeakStep sentence={step.sentence} providers={providers} stepId={`lesson-${lesson.id}-${id}`} onAnswer={answer} />}
        {step.type === 'translate' && <TranslateStep pt={step.pt} sentence={step.sentence} providers={providers} onAnswer={answer} />}
        {step.type === 'free' && <FreeWriteStep topic={step.topic} providers={providers} onAnswer={answer} />}
      </div>
      <p className="row lesson-actions">
        {answered
          ? <button className="btn primary" onClick={() => next()}>{i + 1 < steps.length ? 'Próximo' : 'Ver resultado'}</button>
          : <button className="btn quiet" onClick={skip}>Pular</button>}
      </p>
    </div>
  );
}
