// Sessão de prática de uma lição: questões, escuta, fala e escrita, misturadas. Funções puras.
import {compareSpeech} from './speech.mjs';

/** PRNG pequeno (mulberry32) semeado pelo hash da string. */
export function rng(seed) {
  let h = 1779033703;
  for (const c of String(seed)) h = Math.imul(h ^ c.charCodeAt(0), 3432918353), h = (h << 13) | (h >>> 19);
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle(list, rand) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/** Frases em inglês da lição: exemplos; nas lições geradas, as frases dos pontos (sem português). */
export function sentencesOf(lesson) {
  const list = lesson.kind === 'mine'
    ? (lesson.points ?? []).map(p => ({en: p.sentence}))
    : (lesson.examples ?? []).map(e => ({en: e.en, pt: e.pt || undefined}));
  const seen = new Set();
  return list.filter(s => s.en && !seen.has(s.en) && seen.add(s.en));
}

/** Frase que o passo pede (a resposta não pode ter aparecido antes) e frases que ele mostra. */
const asks = s => (s.type === 'translate' ? s.sentence : s.exercise?.type === 'fill' ? s.exercise.speak : undefined);
const shows = s => [s.sentence ?? s.exercise?.speak, ...(s.options ?? [])];

/**
 * Intercala por habilidade: a cada passo, a habilidade com mais itens restantes que não faça 3 seguidos.
 * Um passo que mostra uma frase espera o que ainda vai pedir essa frase.
 */
function interleave(groups, rand) {
  const queues = Object.entries(groups).filter(([, q]) => q.length).map(([skill, q]) => ({skill, q: [...q], tie: rand()}));
  const out = [];
  while (queues.some(x => x.q.length)) {
    const waiting = queues.flatMap(x => x.q).filter(asks);
    const ready = s => !waiting.some(w => w !== s && shows(s).includes(asks(w)));
    const lastTwo = out.length >= 2 && out.at(-1).skill === out.at(-2).skill ? out.at(-1).skill : null;
    const left = queues.filter(x => x.q.length);
    const free = left.filter(x => x.q.some(ready));
    const open = free.length ? free : left;
    const pool = open.filter(x => x.skill !== lastTwo);
    const pick = (pool.length ? pool : open).sort((a, b) => b.q.length - a.q.length || a.tie - b.tie)[0];
    out.push(pick.q.splice(Math.max(0, pick.q.findIndex(ready)), 1)[0]);
    pick.tie = rand();
  }
  return out;
}

/** Passos da sessão. `caps.voice`: o navegador fala; `caps.mic`: dá para ouvir a pessoa. */
export function buildSession(lesson, seed, caps = {voice: true, mic: true}) {
  const rand = rng(`${lesson.id}|${seed}`);
  const sentences = shuffle(sentencesOf(lesson), rand);
  const at = i => sentences[i % sentences.length];
  const groups = {questions: [], listening: [], speaking: [], writing: []};

  const exercises = (lesson.exercises ?? []).filter(e => caps.voice || e.type !== 'listen');
  // A tradução fica com uma frase só dela, e cada frase entra numa questão só.
  const translate = sentences.filter(s => s.pt).at(-1);
  const others = exercises.filter(e => !e.speak || e.speak !== translate?.en);
  const used = new Set();
  const once = shuffle(others.length ? others : exercises, rand).filter(e => !e.speak || (!used.has(e.speak) && used.add(e.speak)));
  groups.questions = once.slice(0, 4).map(exercise => ({skill: 'questions', type: 'exercise', exercise}));

  if (sentences.length && caps.voice) {
    const n = Math.min(2, sentences.length);
    for (let i = 0; i < n; i++) groups.listening.push({skill: 'listening', type: 'dictation', sentence: at(i).en});
    if (sentences.length >= 2) {
      const target = at(n).en;
      const others = shuffle(sentences.map(s => s.en).filter(s => s !== target), rand).slice(0, 3);
      groups.listening.push({skill: 'listening', type: 'pick', sentence: target, options: shuffle([target, ...others], rand)});
    }
  }
  if (sentences.length && caps.mic) {
    const n = Math.min(2, sentences.length);
    for (let i = 0; i < n; i++) groups.speaking.push({skill: 'speaking', type: 'speak', sentence: at(i + 3).en});
  }
  if (translate) groups.writing.push({skill: 'writing', type: 'translate', pt: translate.pt, sentence: translate.en});
  if (lesson.topic) groups.writing.push({skill: 'writing', type: 'free', topic: lesson.topic});
  if (lesson.kind === 'mine' && lesson.points?.length) {
    const p = lesson.points[Math.floor(rand() * lesson.points.length)];
    groups.writing.push({skill: 'writing', type: 'free', topic: p.target});
  }
  return interleave(groups, rand);
}

/** Nota de um texto digitado contra o esperado (mesma conta do Falar). */
export const textScore = (expected, given) => compareSpeech(expected, given);

/** Totais da sessão; `ok === null` é passo pulado e não conta. */
export function sessionTotals(results) {
  const bySkill = {};
  let right = 0, total = 0;
  for (const r of results) {
    if (r.ok === null) continue;
    bySkill[r.skill] ??= {right: 0, total: 0};
    bySkill[r.skill].total++; total++;
    if (r.ok) { bySkill[r.skill].right++; right++; }
  }
  return {right, total, bySkill};
}
