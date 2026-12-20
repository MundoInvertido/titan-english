import {useEffect, useMemo, useRef, useState} from 'react';
import {Flame, Volume2, VolumeX} from 'lucide-react';
import type {Example, Exercise, Lesson, PhrasalItem, Point, Skill, SkillScores, VerbItem} from '../data/lessons';
import type {ProvidersDoc} from '../data/providers';
import type {LessonGame} from '../data/lesson-stats';
import {speechSupport} from '../data/speech';
import {buildSession, sessionTotals} from '../domain/lesson-session.mjs';
import {buildGuided} from '../domain/lesson-guided.mjs';
import {goalProgress, sessionXp, streakDays, XP} from '../domain/lesson-game.mjs';
import {cheer, levelFromXp} from '../domain/music-score.mjs';
import {sfx} from './music-sfx';
import {GoalBar, dayLabel} from './lesson-game-ui';
import {ReadExamples, ReadItems, ReadPoint, ReadSection} from './lesson-read-steps';
import {DictationStep, FreeWriteStep, PickStep, QuestionStep, SpeakStep, TranslateStep, type Answer} from './lesson-steps';

export const SKILLS: Skill[] = ['questions', 'listening', 'speaking', 'writing'];
export const SKILL_LABEL: Record<Skill, string> = {questions: 'Questões', listening: 'Escuta', speaking: 'Fala', writing: 'Escrita'};
const STEP_LABEL: Record<Skill | 'read', string> = {read: 'Estudo', questions: 'Questão', listening: 'Escuta', speaking: 'Fala', writing: 'Escrita'};
const SOUND_KEY = 'titan-lessons-sound';

type Step =
  | {skill: 'questions'; type: 'exercise'; exercise: Exercise}
  | {skill: 'listening'; type: 'dictation'; sentence: string}
  | {skill: 'listening'; type: 'pick'; sentence: string; options: string[]}
  | {skill: 'speaking'; type: 'speak'; sentence: string}
  | {skill: 'writing'; type: 'translate'; pt: string; sentence: string}
  | {skill: 'writing'; type: 'free'; topic: string}
  | {skill: 'read'; type: 'read'; title: string; md: string}
  | {skill: 'read'; type: 'items'; items: (PhrasalItem | VerbItem)[]; phrasal: boolean}
  | {skill: 'read'; type: 'examples'; examples: Pick<Example, 'en' | 'pt'>[]}
  | {skill: 'read'; type: 'point'; point: Point};
export type PracticeMode = 'guided' | 'practice';

type Fx = {kind: 'right' | 'wrong' | 'cheer'; text: string; n: number};
/** Situação de antes do fim: o XP da sessão chega ao banco depois. */
type Before = {day: number; xp: number; celebrate: boolean};

const caps = () => {
  const s = speechSupport();
  return {voice: typeof speechSynthesis !== 'undefined', mic: s.recognition || s.recording};
};

/** Há algo para praticar nesta lição? (exercícios ou frases) */
export const canPractice = (lesson: Lesson): boolean => buildSession(lesson, 'x', caps()).length > 0;
/** Dá para estudar e praticar junto? (há o que ler e o que praticar) */
export const canGuide = (lesson: Lesson): boolean => buildGuided(lesson, 'x', caps()).length > 0;

/**
 * Sessão de uma lição, um passo por vez, com XP, sequência e som. `practice`: só exercícios misturados.
 * `guided`: lê um pedaço e pratica esse pedaço; ler não conta em acertos. `readExtra` vai nos pedaços da explicação.
 */
export function LessonPractice({lesson, providers, game, onDone, mode = 'practice', readExtra}: {
  lesson: Lesson; providers: ProvidersDoc; game: LessonGame; onDone: (right: number, total: number, skills: SkillScores) => void;
  mode?: PracticeMode; readExtra?: React.ReactNode;
}) {
  const [run, setRun] = useState(0);
  const steps = useMemo(() => {
    const seed = `${new Date().toDateString()}#${run}`;
    return (mode === 'guided' ? buildGuided(lesson, seed, caps()) : buildSession(lesson, seed, caps())) as Step[];
  }, [lesson, run, mode]);
  const [i, setI] = useState(0);
  const [answers, setAnswers] = useState<(boolean | null | undefined)[]>([]);
  const [sound, setSound] = useState(() => localStorage.getItem(SOUND_KEY) !== '0');
  const [combo, setCombo] = useState({now: 0, max: 0});
  const [fx, setFx] = useState<Fx | null>(null);
  const [before, setBefore] = useState<Before | null>(null);
  const fxN = useRef(0);
  const box = useRef<HTMLDivElement>(null);
  const done = i >= steps.length;
  const step = steps[i];
  const reading = step?.skill === 'read';
  const answered = reading || answers[i] !== undefined;
  const totalsOf = (a: typeof answers) =>
    sessionTotals(steps.map((s, k) => ({skill: s.skill, ok: s.skill === 'read' || a[k] === undefined ? null : a[k]!}))) as {right: number; total: number; bySkill: SkillScores};
  const totals = totalsOf(answers);

  useEffect(() => { localStorage.setItem(SOUND_KEY, sound ? '1' : '0'); }, [sound]);
  // Depois de um texto longo, o passo seguinte começa no topo.
  useEffect(() => { const el = box.current; if (el && el.getBoundingClientRect().top < 0) el.scrollIntoView({block: 'start'}); }, [i]);
  const play = (k: keyof typeof sfx) => { if (sound) sfx[k](); };

  // Na fala vale a melhor tentativa: um acerto não volta a erro. Som e sequência só na 1ª resposta (ou no 1º acerto).
  const answer: Answer = ok => {
    const prev = answers[i];
    if (ok === true && prev !== true) {
      const now = combo.now + 1;
      setCombo({now, max: Math.max(combo.max, now)});
      const c = cheer(now);
      play(c ? 'bonus' : 'right');
      setFx({kind: c ? 'cheer' : 'right', text: c ? `${c} ${now} seguidos` : `+${XP.step} XP`, n: ++fxN.current});
    } else if (ok === false && prev === undefined) {
      setCombo(x => ({...x, now: 0}));
      play('wrong');
      setFx({kind: 'wrong', text: '', n: ++fxN.current});
    }
    setAnswers(a => {
      const next = [...a];
      next[i] = a[i] === true ? true : ok;
      return next;
    });
  };

  /** Avança; no fim grava com as respostas passadas (o pulo do último passo ainda não está no estado). */
  function next(final = answers) {
    const n = i + 1;
    setI(n);
    setFx(null);
    if (n >= steps.length) {
      const t = totalsOf(final);
      const g = goalProgress(game.stats.days, game.today, game.stats.goal);
      const gained = sessionXp(t.right, t.total);
      const celebrate = (g.xp < g.goal && g.xp + gained >= g.goal) || (t.right === t.total && t.total >= 3);
      setBefore({day: g.xp, xp: game.stats.xp, celebrate});
      play(celebrate ? 'record' : 'perfect');
      onDone(t.right, t.total, t.bySkill);
    }
  }
  function skip() {
    const a = [...answers];
    if (a[i] === undefined) a[i] = false;
    setAnswers(a);
    setCombo(x => ({...x, now: 0}));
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

  const soundButton = (
    <button className="icon" aria-pressed={sound} aria-label={sound ? 'Desligar o som' : 'Ligar o som'} title="Som" onClick={() => setSound(!sound)}>
      {sound ? <Volume2 size={18} /> : <VolumeX size={18} />}
    </button>
  );

  if (!steps.length) return <p className="muted">Esta lição não tem o que praticar.</p>;
  if (done) {
    const skills = SKILLS.filter(k => totals.bySkill[k]).map(k => [k, totals.bySkill[k]!] as const);
    const gained = sessionXp(totals.right, totals.total);
    const b = before ?? {day: 0, xp: game.stats.xp, celebrate: false};
    const g = goalProgress({[game.today]: b.day + gained}, game.today, game.stats.goal);
    const streak = streakDays(gained > 0 ? [...game.studyDays, game.today] : game.studyDays, game.today);
    const lv = levelFromXp(b.xp + gained);
    const leveled = levelFromXp(b.xp).level < lv.level;
    const accuracy = totals.total ? Math.round((100 * totals.right) / totals.total) : 0;
    return (
      <div className="lesson-practice" role="status">
        <div className={'music-summary lesson-summary' + (b.celebrate ? ' party' : '')}>
          {b.celebrate && <div className="music-confetti" aria-hidden="true">{Array.from({length: 24}, (_, n) => <i key={n} style={{'--i': n} as React.CSSProperties} />)}</div>}
          <p className="lesson-xp-gain">+{gained} XP</p>
          <dl className="music-stats">
            <div><dt>Acertos</dt><dd>{totals.right}/{totals.total}</dd></div>
            <div><dt>Acerto</dt><dd>{accuracy}%</dd></div>
            <div><dt>Maior sequência</dt><dd>{combo.max}</dd></div>
            <div><dt>Nível</dt><dd>{lv.level}</dd></div>
          </dl>
          <div className="music-xp">
            <div className="row"><strong>{g.done ? 'Meta de hoje cumprida' : 'Meta de hoje'}</strong><span className="muted">{g.xp}/{g.goal} XP</span></div>
            <GoalBar xp={g.xp} goal={g.goal} />
            <span className="muted hint">
              <span className={'lesson-streak' + (streak ? ' on' : '')}><Flame size={16} aria-hidden="true" />{dayLabel(streak)}</span>
              {leveled ? ` · subiu para o nível ${lv.level}!` : ` · ${lv.need - lv.into} XP para o nível ${lv.level + 1}`}
            </span>
          </div>
        </div>
        <p><strong>Acertos: {totals.right} de {totals.total}</strong> {totals.total && totals.right / totals.total >= 0.8 ? '· Lição praticada.' : '· Com 80% a lição fica como praticada.'}</p>
        <ul className="lesson-skills">{skills.map(([k, r]) => <li key={k}><span className="muted">{SKILL_LABEL[k]}</span> <strong>{r.right}/{r.total}</strong></li>)}</ul>
        <p className="row lesson-actions">
          <button className="btn" onClick={() => { setRun(r => r + 1); setI(0); setAnswers([]); setCombo({now: 0, max: 0}); setFx(null); setBefore(null); }}>Praticar de novo</button>
          <a className="btn quiet" href="#/licoes">Voltar ao caminho</a>
        </p>
      </div>
    );
  }

  const id = `${run}-${i}`;
  return (
    <div className="lesson-practice" ref={box}>
      <div className="row lesson-step-head">
        <span className={`lesson-skill skill-${step.skill}`}>{STEP_LABEL[step.skill]}</span>
        {combo.now >= 2 && <span key={combo.now} className="music-combo"><Flame size={14} aria-hidden="true" />{combo.now}</span>}
        <span className="muted lesson-step-count">Passo {i + 1} de {steps.length} · {totals.right} {totals.right === 1 ? 'acerto' : 'acertos'}</span>
        {soundButton}
      </div>
      <div className="music-xp-bar lesson-progress" role="progressbar" aria-label={mode === 'guided' ? 'Progresso da lição' : 'Progresso da prática'} aria-valuemin={0} aria-valuemax={steps.length} aria-valuenow={i}>
        <span style={{width: `${(100 * i) / steps.length}%`}} />
      </div>
      <div className="music-toast-slot lesson-toast-slot" aria-live="polite">
        {fx && fx.kind !== 'wrong' && <span key={fx.n} className={`music-toast ${fx.kind === 'cheer' ? 'cheer' : 'perfect'}`}>{fx.text}</span>}
      </div>
      <div key={id} className={'lesson-step' + (fx?.kind === 'wrong' ? ' shake' : '')}>
        {step.type === 'exercise' && <QuestionStep exercise={step.exercise} onAnswer={answer} />}
        {step.type === 'dictation' && <DictationStep sentence={step.sentence} onAnswer={answer} />}
        {step.type === 'pick' && <PickStep sentence={step.sentence} options={step.options} onAnswer={answer} />}
        {step.type === 'speak' && <SpeakStep sentence={step.sentence} providers={providers} stepId={`lesson-${lesson.id}-${id}`} onAnswer={answer} />}
        {step.type === 'translate' && <TranslateStep pt={step.pt} sentence={step.sentence} providers={providers} onAnswer={answer} />}
        {step.type === 'free' && <FreeWriteStep topic={step.topic} providers={providers} onAnswer={answer} />}
        {step.type === 'read' && <ReadSection title={step.title} md={step.md} extra={readExtra} />}
        {step.type === 'items' && <ReadItems items={step.items} phrasal={step.phrasal} />}
        {step.type === 'examples' && <ReadExamples examples={step.examples} />}
        {step.type === 'point' && <ReadPoint point={step.point} />}
      </div>
      <p className="row lesson-actions">
        {answered
          ? <button className="btn primary" onClick={() => next()}>{i + 1 < steps.length ? (reading ? 'Continuar' : 'Próximo') : 'Ver resultado'}</button>
          : <button className="btn quiet" onClick={skip}>Pular</button>}
      </p>
    </div>
  );
}
