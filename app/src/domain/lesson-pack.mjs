// Montagem do pacote de lições (usado pelo script scripts/build-lessons.mjs). Lógica pura.

/** "act up INFORMAL" → {phrase: 'act up', register: 'informal'}. */
export function cleanPhrasal({phrase, meaning}) {
  let p = phrase.trim().replace(/!$/, '');
  const reg = /\s+(FORMAL|INFORMAL)\s*$/.exec(p);
  if (reg) p = p.slice(0, reg.index);
  const sense = /\s*\((\d+)\)\s*$/.exec(p);
  if (sense) p = p.slice(0, sense.index);
  const out = {phrase: p.trim(), meaning: meaning.trim()};
  if (reg) out.register = reg[1].toLowerCase();
  if (sense) out.sense = Number(sense[1]);
  return out;
}

const cvc = v => /^[^aeiou]*[aeiou][^aeiouwxy]$/.test(v);
const third = v => /(s|x|z|ch|sh|o)$/.test(v) ? v + 'es' : /[^aeiou]y$/.test(v) ? v.slice(0, -1) + 'ies' : v + 's';
const pastReg = v => v.endsWith('e') ? v + 'd' : /[^aeiou]y$/.test(v) ? v.slice(0, -1) + 'ied' : cvc(v) ? v + v.at(-1) + 'ed' : v + 'ed';
const ing = v => v.endsWith('ie') ? v.slice(0, -2) + 'ying'
  : (v.endsWith('e') && !/(ee|ye|oe)$/.test(v) && v.length > 2) ? v.slice(0, -1) + 'ing'
  : cvc(v) ? v + v.at(-1) + 'ing' : v + 'ing';

/** As cinco formas (base, 3ª pessoa, passado, particípio, -ing) de um phrasal verb. */
export function phrasalForms(phrase, irregular = {}) {
  const [verb, ...rest] = phrase.trim().split(/\s+/);
  const v = verb.toLowerCase();
  const tail = rest.length ? ' ' + rest.join(' ') : '';
  const irr = irregular[v];
  const past = irr?.past || pastReg(v);
  const pp = irr?.pp || past;
  return [v, third(v), past, pp, ing(v)].map(f => f + tail);
}

const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Acha o phrasal verb na frase (partícula separada por até 2 palavras). Devolve onde está a partícula. */
export function findPhrase(sentence, forms) {
  for (const form of forms) {
    const [verb, ...parts] = form.split(/\s+/);
    if (!parts.length) continue;
    const re = new RegExp(`(^|[^\\w'’])${esc(verb)}((?:\\s+[\\w'’]+){0,2}?)\\s+(${parts.map(esc).join('\\s+')})(?![\\w'’])`, 'i');
    const m = re.exec(sentence);
    if (m) {
      const end = m.index + m[0].length;
      return {start: end - m[3].length, end, particle: m[3]};
    }
  }
  return null;
}

export const containsAny = (sentence, forms) => findPhrase(sentence, forms) !== null;

/** Alguma das expressões aparece na frase como palavras inteiras (sem diferença de maiúsculas e de apóstrofo). */
export function hasWords(sentence, phrases) {
  const s = sentence.replace(/’/g, "'");
  return phrases.some(ph => new RegExp(`(^|[^\\w'])${esc(ph.replace(/’/g, "'")).replace(/\s+/g, '\\s+')}(?![\\w'])`, 'i').test(s));
}

const wordCount = s => s.trim().split(/\s+/).filter(Boolean).length;

/** Até `max` pares do Tatoeba que contêm o item, mais curtos primeiro, sem repetir o inglês. */
export function pickExamples(pairs, forms, max = 6, match = containsAny) {
  const seen = new Set();
  return pairs
    .filter(p => wordCount(p.en) <= 15 && match(p.en, forms))
    .filter(p => (seen.has(p.en) ? false : (seen.add(p.en), true)))
    .map((p, i) => ({p, i}))
    .sort((a, b) => a.p.en.length - b.p.en.length || a.i - b.i)
    .slice(0, max)
    .map(({p}) => ({en: p.en, pt: p.pt, ref: `tatoeba:${p.id}`}));
}

const chunk = (arr, size) => { const out = []; for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size)); return out; };

/** Agrupa pelo verbo principal (até `size` por lição); verbos com menos de 4 itens vão para "Outros verbos". */
export function groupPhrasal(list, size = 12) {
  const byVerb = new Map();
  for (const item of list) {
    const v = item.phrase.split(/\s+/)[0].toLowerCase();
    if (!byVerb.has(v)) byVerb.set(v, []);
    byVerb.get(v).push(item);
  }
  const big = [...byVerb].filter(([, items]) => items.length >= 4).sort((a, b) => b[1].length - a[1].length);
  const others = [...byVerb].filter(([, items]) => items.length < 4).flatMap(([, items]) => items)
    .sort((a, b) => a.phrase.localeCompare(b.phrase));
  const out = [];
  for (const [verb, items] of big) {
    const parts = chunk(items, size);
    parts.forEach((p, i) => out.push({
      id: `pv-${verb}-${i + 1}`,
      title: `Phrasal verbs com ${verb.toUpperCase()}${parts.length > 1 ? ` (${i + 1})` : ''}`,
      items: p
    }));
  }
  chunk(others, size).forEach((p, i) => out.push({id: `pv-outros-${i + 1}`, title: `Outros verbos (${i + 1})`, items: p}));
  return out;
}

/** Tabela do capítulo 10-01 do livro → verbos com as quatro formas e o significado. */
export function parseVerbTable(mdx) {
  const lines = mdx.split(/\r?\n/);
  const head = lines.findIndex(l => /^\|\s*verb\s*\|/i.test(l.trim()) && /past simple/i.test(l));
  if (head < 0) return [];
  const out = [];
  for (let i = head + 2; i < lines.length && lines[i].trim().startsWith('|'); i++) {
    const c = lines[i].trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(s => s.trim().replace(/\*\*/g, ''));
    if (c.length < 6 || !c[0]) continue;
    out.push({verb: c[0], third: c[1], past: c[2], pp: c[3], ing: c[4], meaning: c[5]});
  }
  return out;
}

/** Lista curada [verbo, passado, particípio] com o significado (e 3ª pessoa, -ing) da tabela, quando o verbo está nela. */
export function curateVerbs(table, curated) {
  const byVerb = new Map(table.map(v => [v.verb.toLowerCase(), v]));
  return curated.map(([verb, past, pp]) => {
    const t = byVerb.get(verb);
    return {verb, third: t?.third ?? '', past, pp, ing: t?.ing ?? '', meaning: t?.meaning ?? ''};
  });
}

export function chunkVerbs(verbs, size = 15) {
  return chunk(verbs, size).map((items, i) => ({
    id: `irr-${String(i + 1).padStart(2, '0')}`,
    title: `Verbos irregulares ${i * size + 1}–${i * size + items.length}`,
    items
  }));
}

/** Múltipla escolha do significado e lacuna da partícula nos exemplos. Sem IA, determinístico. */
export function phrasalExercises(items, examples, irregular = {}) {
  const meanings = [...new Set(items.map(it => it.meaning))];
  const out = items.map((it, i) => {
    const wrong = meanings.filter(m => m !== it.meaning);
    const picked = [];
    for (let k = 0; k < wrong.length && picked.length < 3; k++) picked.push(wrong[(i + k) % wrong.length]);
    const options = [it.meaning, ...picked];
    const r = i % options.length;
    return {type: 'mcq', prompt: `What does “${it.phrase}” mean?`, options: [...options.slice(r), ...options.slice(0, r)], answer: it.meaning};
  });
  for (const ex of examples) {
    for (const it of items) {
      const hit = findPhrase(ex.en, phrasalForms(it.phrase, irregular));
      if (!hit) continue;
      out.push({type: 'fill', prompt: ex.en.slice(0, hit.start) + '___' + ex.en.slice(hit.end), answer: hit.particle.toLowerCase(), speak: ex.en});
      break;
    }
  }
  return out;
}

export function irregularExercises(items) {
  return items.flatMap(v => [
    {type: 'fill', prompt: `Past simple of “${v.verb}”: ___`, answer: v.past},
    {type: 'fill', prompt: `Past participle of “${v.verb}”: ___`, answer: v.pp}
  ]);
}

/** Um tema do English Trainer → lição. `ptPrompts` troca enunciados que citam espanhol (chave `<id>#<índice>`). */
export function trainerLesson(skill, level, intro, ptPrompts = {}) {
  return {
    id: skill.id,
    title: skill.title_en,
    level,
    kind: skill.title_en.startsWith('Reading:') ? 'reading' : 'grammar',
    description: skill.desc_en,
    intro,
    exercises: skill.exercises.map((e, i) => {
      const ex = {type: e.type, prompt: ptPrompts[`${skill.id}#${i}`] ?? e.prompt_en, answer: e.answer};
      if (e.passage_en) ex.passage = e.passage_en;
      if (e.options) ex.options = e.options;
      if (e.speak) ex.speak = e.speak;
      return ex;
    })
  };
}
