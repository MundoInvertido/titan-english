// Lições de expressão: ids, exercícios, categorias e busca. Funções puras.
import {blankExercise} from './lesson-ai.mjs';
import {baseVerb} from './verb-forms.mjs';

const OBJECT = /^(someone|somebody|something|sb|sth)(\/(someone|somebody|something|sb|sth))*$/;
const OWNER = /^((someone|somebody|one|sb)'s|my|your|his|her|its|our|their)(\/.*)?$/;

/** Forma usada para saber se duas expressões são a mesma: "To go on.", "went on" e "go on" → "go on". Não é para mostrar. */
export function basePhrase(s) {
  let words = String(s ?? '').toLowerCase().replace(/[’‘`´]/g, "'").replace(/\([^)]*\)/g, ' ')
    .replace(/[^\p{L}\p{N}]+$/u, '').trim().replace(/^to\s+/, '').split(/\s+/).filter(Boolean);
  // O objeto genérico não faz parte da expressão ("look after someone", "turn something off").
  const bare = words.filter(w => !OBJECT.test(w));
  if (bare.length >= 2) words = bare;
  words = words.map(w => (OWNER.test(w) ? "one's" : w));
  if (words.length < 2) return words.join(' ');
  words[0] = baseVerb(words[0]);
  // "be fed up with" = "fed up with"; já "be used to" não é "used to".
  if (words[0] === 'be' && words.length >= 4) { words.shift(); words[0] = baseVerb(words[0]); }
  return words.join(' ');
}

const slugOf = phrase => basePhrase(phrase).normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/[^a-z0-9]+/g, '-').slice(0, 80).replace(/^-+|-+$/g, '');
/** Dá para fazer uma lição com este texto? */
export const validPhrase = phrase => slugOf(phrase) !== '';

function slug(phrase) {
  const s = slugOf(phrase);
  if (!s) throw new Error('Expressão inválida.');
  return s;
}

export const entryId = phrase => `expr-${slug(phrase)}`;
export const differenceId = (a, b) => `dif-${[slug(a), slug(b)].sort().join('--')}`;
export const isEntryId = id => /^(expr|dif)-/.test(id);
export const momentKey = m => `${m.textId}_${m.part}_${m.para}_${m.offset}`;

/** Todas as frases da lição, com o índice do sentido. */
export const entryExamples = entry => entry.senses.flatMap((s, sense) => s.examples.map(e => ({...e, sense})));

const blanked = e => {
  const x = blankExercise({sentence: e.en, target: e.target});
  return {...x, prompt: `${x.prompt} (${e.pt})`};
};

/** Questões: lacuna e sentido da frase; nas diferenças, qual dos termos completa. */
export function entryExercises(entry) {
  const examples = entryExamples(entry);
  const options = [...new Set(entry.senses.map(s => s.title))];
  const withTarget = examples.filter(e => e.target);
  if (entry.category === 'difference') {
    return withTarget.map(e => ({type: 'mcq', prompt: `Qual completa melhor? ${blanked(e).prompt}`, options, answer: entry.senses[e.sense].title, speak: e.en}));
  }
  // Com o objeto no meio ("turned the light off") haveria mais de uma resposta certa.
  const size = basePhrase(entry.phrase).split(' ').length;
  return [
    ...withTarget.filter(e => e.target.split(/\s+/).length <= size).map(blanked),
    ...(options.length < 2 ? [] : examples.map(e => ({
      type: 'mcq', prompt: `Qual é o sentido de “${entry.phrase}” em: “${e.en}”?`, options, answer: entry.senses[e.sense].title, speak: e.en
    })))
  ];
}

/** A lição no formato que a prática usa. */
export const entryLesson = (id, entry) => ({
  id, title: entry.phrase, level: '', kind: 'entry', sources: [],
  examples: entryExamples(entry).map(e => ({en: e.en, pt: e.pt, ref: ''})), exercises: entryExercises(entry),
  ...(entry.category === 'difference' ? {} : {topic: entry.phrase})
});

const fold = s => String(s ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();

/** Linhas de uma categoria. "say" (Como se diz) lista as mesmas lições pelo português. */
export function entryList(docs, tab, query = '') {
  const q = fold(query);
  const live = docs.filter(d => d.entry && !d.deleted);
  const row = (d, title, subtitle) => ({id: d.id, title, subtitle, status: d.status ?? 'seen'});
  const rows = tab === 'say'
    ? live.filter(d => d.entry.category !== 'difference')
      .flatMap(d => d.entry.pt.filter(pt => fold(`${pt}\n${d.entry.phrase}`).includes(q)).map(pt => row(d, pt, d.entry.phrase)))
    : live.filter(d => d.entry.category === tab && fold([d.entry.phrase, ...d.entry.pt, d.entry.answer].join('\n')).includes(q))
      .map(d => row(d, d.entry.phrase, d.entry.answer));
  return rows.sort((a, b) => a.title.localeCompare(b.title, 'pt-BR'));
}

/** As frases da pessoa com o sentido novo: `used[i]` é o de `keys[i]`; as que ficaram de fora perdem o número. */
export function applySenses(moments, keys, used) {
  return Object.fromEntries(Object.entries(moments).map(([k, m]) => [k, {...m, sense: used[keys.indexOf(k)] ?? null}]));
}

/** Pontos achados no texto → uma linha por expressão, na ordem do texto, com todas as frases dela. */
export function groupPoints(points) {
  const groups = new Map();
  for (const p of points) {
    if (!validPhrase(p.title)) continue;
    const id = entryId(p.title);
    if (!groups.has(id)) groups.set(id, {id, phrase: p.title, kind: p.kind, points: []});
    groups.get(id).points.push(p);
  }
  return [...groups.values()];
}
