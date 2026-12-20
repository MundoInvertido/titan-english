// Lição guiada: ler um pedaço, praticar esse pedaço, seguir. Funções puras.
import {rng, sentencesOf, shuffle} from './lesson-session.mjs';

const PER_CHUNK = 2;
const TABLE_ROWS = 5;
const EXAMPLES_PER_GROUP = 3;
const EXAMPLE_GROUPS = 2;
const MAX_POINTS = 6;
const STOP = new Set(['the', 'and', 'for', 'you', 'are', 'was', 'with', 'that', 'this', 'what', 'have', 'has', 'not', 'from', 'but', 'his', 'her', 'its', 'our', 'they', 'their', 'one', 'que', 'com', 'para', 'uma', 'por', 'não', 'dos', 'das', 'como', 'qual']);

const words = text => new Set(String(text).toLowerCase().match(/[\p{L}']{3,}/gu)?.filter(w => !STOP.has(w)) ?? []);

/** Seções da explicação, cortadas nos `## `. O `# título` da lição sai; o texto antes do 1º `##` é a "Introdução". */
export function introSections(md) {
  const out = [];
  let cur = {title: 'Introdução', lines: []};
  for (const line of String(md ?? '').split(/\r?\n/)) {
    if (/^# /.test(line)) continue;
    const h = /^## +(.*)$/.exec(line);
    if (h) { out.push(cur); cur = {title: h[1].trim(), lines: []}; }
    else cur.lines.push(line);
  }
  out.push(cur);
  return out.map(s => ({title: s.title, md: s.lines.join('\n').trim()})).filter(s => s.md);
}

/**
 * Reparte as questões entre os pedaços de texto: cada uma vai para o pedaço com mais palavras em comum
 * (até `cap` por pedaço); as que não casam vão para os pedaços com menos questões. Sobras ficam de fora.
 * Devolve os índices das questões de cada pedaço.
 */
export function assignExercises(texts, exercises, cap = PER_CHUNK, rand = Math.random) {
  const chunkWords = texts.map(words);
  const out = texts.map(() => []);
  const order = shuffle(exercises.map((_, i) => i), rand);
  const left = [];
  for (const i of order) {
    const e = exercises[i];
    const w = words(`${e.prompt} ${e.answer} ${e.speak ?? ''}`);
    let best = -1, score = 0;
    chunkWords.forEach((cw, k) => {
      if (out[k].length >= cap) return;
      let s = 0;
      for (const x of w) if (cw.has(x)) s++;
      if (s > score) { score = s; best = k; }
    });
    if (best >= 0) out[best].push(i); else left.push(i);
  }
  for (const i of left) {
    const open = out.map((l, k) => [l.length, k]).filter(([n]) => n < cap).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    if (!open.length) break;
    out[open[0][1]].push(i);
  }
  return out;
}

const chunk = (list, n) => Array.from({length: Math.ceil(list.length / n)}, (_, k) => list.slice(k * n, (k + 1) * n));

/** Passos da lição guiada. Passos de leitura têm `skill: 'read'` e não contam em acertos. `[]` quando falta leitura ou prática. */
export function buildGuided(lesson, seed, caps = {voice: true, mic: true}) {
  const rand = rng(`${lesson.id}|guided|${seed}`);
  const reads = [];
  for (const s of introSections(lesson.intro)) reads.push({step: {skill: 'read', type: 'read', title: s.title, md: s.md}, text: `${s.title} ${s.md}`});
  const phrasal = lesson.kind === 'phrasal';
  for (const part of chunk(lesson.items ?? [], TABLE_ROWS)) {
    const text = part.map(it => phrasal ? `${it.phrase} ${it.meaning}` : `${it.verb} ${it.past} ${it.pp} ${it.meaning}`).join(' ');
    reads.push({step: {skill: 'read', type: 'items', items: part, phrasal}, text});
  }

  const exercises = (lesson.exercises ?? []).filter(e => caps.voice || e.type !== 'listen');
  const assigned = assignExercises(reads.map(r => r.text), exercises, PER_CHUNK, rand);
  const steps = [];
  let practice = 0;
  reads.forEach((r, k) => {
    steps.push(r.step);
    for (const i of assigned[k]) { steps.push({skill: 'questions', type: 'exercise', exercise: exercises[i]}); practice++; }
  });

  if (lesson.kind === 'mine') {
    for (const p of (lesson.points ?? []).slice(0, MAX_POINTS)) {
      steps.push({skill: 'read', type: 'point', point: p});
      if (caps.mic) { steps.push({skill: 'speaking', type: 'speak', sentence: p.sentence}); practice++; }
      else if (caps.voice) { steps.push({skill: 'listening', type: 'dictation', sentence: p.sentence}); practice++; }
    }
  } else {
    const groups = chunk(shuffle(sentencesOf(lesson), rand), EXAMPLES_PER_GROUP).slice(0, EXAMPLE_GROUPS);
    groups.forEach((g, k) => {
      steps.push({skill: 'read', type: 'examples', examples: g});
      const options = [
        caps.voice && {skill: 'listening', type: 'dictation', sentence: g[0].en},
        caps.mic && {skill: 'speaking', type: 'speak', sentence: g[1 % g.length].en},
        g.find(s => s.pt) && {skill: 'writing', type: 'translate', pt: g.find(s => s.pt).pt, sentence: g.find(s => s.pt).en}
      ].filter(Boolean);
      const start = k % Math.max(1, options.length);
      const picked = [...options.slice(start), ...options.slice(0, start)].slice(0, 2);
      steps.push(...picked);
      practice += picked.length;
    });
  }
  if (lesson.kind === 'grammar' && practice) { steps.push({skill: 'writing', type: 'free', topic: lesson.title}); practice++; }

  const hasRead = steps.some(s => s.skill === 'read' && s.type !== 'examples');
  return hasRead && practice ? steps : [];
}
