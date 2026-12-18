// Fala encadeada: onde as palavras se juntam ao falar. Regras pela escrita, aproximadas.

const REDUCTIONS = [
  ['a lot of', 'a lotta'], ['want to', 'wanna'], ['going to', 'gonna'], ['got to', 'gotta'],
  ['have to', 'hafta'], ['has to', 'hasta'], ['kind of', 'kinda'], ['sort of', 'sorta'],
  ['out of', 'outta'], ['give me', 'gimme'], ['let me', 'lemme']
].map(([from, to]) => ({from: from.split(' '), to}));

const YOU = new Set(['you', 'your', "you're", 'yours', 'yourself', 'yourselves']);
const H_WEAK = new Set(['him', 'her', 'his', 'have', 'has', 'had']);
const MUTE_H = /^(hour|honest|honor|honour|heir)/;
const GROUP = {t: 't', d: 't', p: 'p', b: 'p', k: 'k', g: 'k', s: 's', z: 's', f: 'f', v: 'f'};
const BREAK = /[,.;:!?)\]"”—–-]$/;

const core = raw => raw.toLowerCase().replace(/[’‘]/g, "'").replace(/[^a-z0-9']/g, '').replace(/^'+|'+$/g, '');

/** Último som: 'V' para vogal, senão a consoante (k, t, s, th, sh, ch, ng…). */
function lastSound(word) {
  let w = word.replace(/'/g, '');
  if (w === 'are' || w === 'were') return 'r';
  if (/^(the|a|to|do|go|so|no|be|he|she|we|me)$/.test(w)) return 'V';
  if (w.length >= 4 && /[aeiouy][bcdfgklmnprstvz]e$/.test(w)) w = w.slice(0, -1);
  else if (/[bcdfgkpstz]le$/.test(w)) return 'l';
  else if (/[aeiouyw]$/.test(w)) return 'V';
  if (/gh$/.test(w)) return 'V';
  if (/ght$/.test(w)) return 't';
  if (/(sh|ch|th|ng)$/.test(w)) return w.slice(-2);
  if (/ph$/.test(w)) return 'f';
  if (/(ck|c|q)$/.test(w)) return 'k';
  if (/x$/.test(w)) return 's';
  if (/mb$/.test(w)) return 'm';
  if (/gn$/.test(w)) return 'n';
  return w.slice(-1);
}

/** Primeiro som: 'V' para vogal, 'y' para "iu" (use), 'w' para one/once, senão a consoante. */
function firstSound(w) {
  if (/^(one|once)\b/.test(w)) return 'w';
  if (MUTE_H.test(w)) return 'V';
  if (/^(eu|u(ni|s[eu]|ti|r[aeiou]|ku))/.test(w)) return 'y';
  if (/^[aeiou]/.test(w)) return 'V';
  if (/^(th|sh|ch)/.test(w)) return w.slice(0, 2);
  if (/^ph/.test(w)) return 'f';
  if (/^wh/.test(w)) return 'w';
  if (/^kn/.test(w)) return 'n';
  if (/^wr/.test(w)) return 'r';
  if (/^c[eiy]/.test(w)) return 's';
  if (/^(c|qu)/.test(w)) return 'k';
  if (/^g[eiy]/.test(w)) return 'j';
  if (/^x/.test(w)) return 's';
  return w[0];
}

const LETTER = {sh: 'sh', ch: 'ch', th: 'th', ng: 'ng'};
const show = s => LETTER[s] ?? s;

function pairRule(a, b) {
  const last = lastSound(a), first = firstSound(b);
  if (YOU.has(b) && (last === 't' || last === 'd'))
    return last === 't'
      ? {kind: 'yod', note: `*t* + *${b}* soa **tch**, como o *tch* de "tchau"`}
      : {kind: 'yod', note: `*d* + *${b}* soa **dj**, como o *di* de "dia"`};
  if (last !== 'V' && first !== 'V' && (last === first || (GROUP[last] && GROUP[last] === GROUP[first])))
    return last === first
      ? {kind: 'same', note: `o *${show(last)}* de *${a}* some: fale um *${show(first)}* só, o de *${b}*`}
      : {kind: 'same', note: `o *${show(last)}* de *${a}* quase some: fale direto o *${show(first)}* de *${b}*`};
  const stem = a.replace(/'/g, '').replace(/([aeiouy])te$/, '$1t');
  if (first === 'V' && /([aeiouy]|[aeiou]gh|[aeiouy]r)t$/.test(stem))
    return {kind: 'flap', note: `o *t* de *${a}* vira um *r* leve, como o de "caro" (inglês americano)`};
  if (last !== 'V' && first === 'V')
    return {kind: 'link', note: `o som de *${show(last)}* passa para *${b}*: fale as duas como uma palavra só`};
  if (last !== 'V' && H_WEAK.has(b))
    return {kind: 'h', note: `o *h* de *${b}* quase some: junte com *${a}*`};
  return null;
}

/** Palavras da frase (como o Falar mostra) e as ligações entre vizinhas: {start, end, kind, note}. */
export function findLinks(sentence) {
  const words = [], cores = [], breakBefore = [];
  let broken = true;
  for (const raw of String(sentence ?? '').replace(/\*\*/g, '').split(/\s+/).filter(Boolean)) {
    const c = core(raw);
    if (!/[a-z0-9]/.test(c)) { broken = true; continue; }
    words.push(raw); cores.push(c); breakBefore.push(broken);
    broken = BREAK.test(raw);
  }
  const links = [];
  for (let i = 0; i < words.length - 1;) {
    const red = REDUCTIONS.find(r => r.from.every((w, k) => cores[i + k] === w && (k === 0 || !breakBefore[i + k])));
    if (red) {
      links.push({start: i, end: i + red.from.length - 1, kind: 'reduction', note: `na fala rápida vira **${red.to}**`});
      i += red.from.length - 1;
      continue;
    }
    const rule = breakBefore[i + 1] || /\d/.test(cores[i] + cores[i + 1]) ? null : pairRule(cores[i], cores[i + 1]);
    if (rule) links.push({start: i, end: i + 1, ...rule});
    i++;
  }
  return {words, links};
}

const clean = w => w.replace(/\*\*/g, '').replace(/^[^\p{L}\p{N}']+|[^\p{L}\p{N}']+$/gu, '');

/** Trechos com ligações seguidas, de até quatro palavras. */
export function chunks(sentence) {
  const {words, links} = findLinks(sentence);
  const out = [];
  for (const l of links) {
    const prev = out[out.length - 1];
    if (prev && prev.end === l.start && l.end - prev.start < 4) prev.end = l.end;
    else out.push({start: l.start, end: l.end});
  }
  return out.map(c => ({...c, text: words.slice(c.start, c.end + 1).map(clean).join(' ')}));
}

/** Para cada palavra: se ela se liga à seguinte. */
export function linkAfter(sentence) {
  const {words, links} = findLinks(sentence);
  const after = words.map(() => false);
  for (const l of links) for (let i = l.start; i < l.end; i++) after[i] = true;
  return after;
}

/** A ligação que contém a palavra `i`, se houver. */
export function linkOf(sentence, i) {
  return findLinks(sentence).links.find(l => l.start <= i && i <= l.end) ?? null;
}
