// Gera o pacote de lições em public/lessons/ a partir das fontes baixadas (roda à mão, não no build).
// Uso: node scripts/build-lessons.mjs D:/Sites_titan/lessons-sources
// A pasta precisa ter: book-src/ (english-from-zero-to-fluent), trainer-src/ (english-trainer),
// eng_sentences.tsv, por_sentences.tsv, eng-por_links.tsv (Tatoeba, por idioma).
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import readline from 'node:readline';
import {fileURLToPath} from 'node:url';
import {stripFrontmatter} from '../src/domain/markdown.mjs';
import {
  cleanPhrasal, phrasalForms, hasWords, pickExamples, groupPhrasal, parseVerbTable, curateVerbs, chunkVerbs,
  phrasalExercises, irregularExercises, trainerLesson
} from '../src/domain/lesson-pack.mjs';
import {TRAINER_TO_CHAPTERS, KEYWORDS, REFERENCE_PARTS, SKIP_CHAPTERS} from './lessons/mapping.mjs';
import {PT_PROMPTS} from './lessons/pt-prompts.mjs';
import {IRREGULAR_VERBS} from './lessons/irregular-verbs.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const SRC = process.argv[2];
if (!SRC) { console.error('Uso: node scripts/build-lessons.mjs <pasta das fontes>'); process.exit(1); }
const OUT = path.resolve(here, '../public/lessons');

const SOURCES = {
  book: {name: 'English From Zero to Fluent (Omar Flores)', url: 'https://github.com/sazardev/english-from-zero-to-fluent', license: 'MIT'},
  trainer: {name: 'English Trainer (AbateG)', url: 'https://github.com/AbateG/english-trainer', license: 'MIT'},
  englishClub: {name: 'English Club, pelo pacote phrases (sumanstats)', url: 'https://github.com/sumanstats/phrases', license: 'GPL-3; texto do English Club'},
  wiktionary: {name: 'Wiktionary (verbos irregulares), pelo English From Zero to Fluent', url: 'https://en.wiktionary.org/wiki/Appendix:English_irregular_verbs', license: 'CC BY-SA'},
  tatoeba: {name: 'Frases do Tatoeba', url: 'https://tatoeba.org', license: 'CC BY 2.0 FR'}
};

// ---------- Fontes ----------
const bookDir = path.join(SRC, 'book-src/book');
const chapters = new Map();
for (const f of fs.readdirSync(bookDir).filter(f => f.endsWith('.mdx')).sort()) {
  chapters.set(f.replace(/\.mdx$/, ''), stripFrontmatter(fs.readFileSync(path.join(bookDir, f), 'utf8')));
}

const ctx = {};
vm.runInNewContext(fs.readFileSync(path.join(SRC, 'trainer-src/js/data.js'), 'utf8') + ';this.C = CURRICULUM;', ctx);
const curriculum = ctx.C;

const verbs = curateVerbs(parseVerbTable(fs.readFileSync(path.join(bookDir, '10-01-verb-table.mdx'), 'utf8')), IRREGULAR_VERBS);
const firstForm = s => s.split(/[/,]/)[0].trim();
const irregular = Object.fromEntries(verbs.map(v => [v.verb.toLowerCase(), {past: firstForm(v.past), pp: firstForm(v.pp)}]));

async function readTsv(file, onRow) {
  const rl = readline.createInterface({input: fs.createReadStream(path.join(SRC, file), 'utf8'), crlfDelay: Infinity});
  for await (const line of rl) { const c = line.split('\t'); if (c.length >= 2) onRow(c); }
}
const links = new Map(); // eng id → por id (o primeiro)
await readTsv('eng-por_links.tsv', c => { if (!links.has(c[0])) links.set(c[0], c[1]); });
const por = new Map();
const wanted = new Set(links.values());
await readTsv('por_sentences.tsv', c => { if (wanted.has(c[0])) por.set(c[0], c[2]); });
const pairs = [];
await readTsv('eng_sentences.tsv', c => {
  const pid = links.get(c[0]);
  if (pid && por.has(pid)) pairs.push({id: Number(c[0]), en: c[2], pt: por.get(pid)});
});
pairs.sort((a, b) => a.id - b.id);
// Índice palavra → pares, para não testar 1108 phrasal verbs contra todas as frases.
const byWord = new Map();
pairs.forEach((p, i) => {
  for (const w of new Set(p.en.toLowerCase().replace(/’/g, "'").match(/[a-z']+/g) ?? [])) {
    if (!byWord.has(w)) byWord.set(w, []);
    byWord.get(w).push(i);
  }
});
const candidates = words => {
  const idx = new Set();
  for (const w of words) for (const i of byWord.get(w.toLowerCase()) ?? []) idx.add(i);
  return [...idx].sort((a, b) => a - b).map(i => pairs[i]);
};

// ---------- Lições ----------
const lessons = [];
const tracks = [];
const sourcesOf = (...keys) => keys.map(k => SOURCES[k]);

// Níveis (English Trainer + capítulos do livro)
const used = new Set();
const levelGroups = [];
for (const [level, {skills}] of Object.entries(curriculum)) {
  const group = {title: level, lessons: []};
  for (const skill of skills) {
    const chs = TRAINER_TO_CHAPTERS[skill.id] ?? [];
    chs.forEach(c => used.add(c));
    const intro = chs.map(c => chapters.get(c)?.body ?? '').filter(Boolean).join('\n\n---\n\n');
    const lesson = trainerLesson(skill, level, intro, PT_PROMPTS);
    const kw = KEYWORDS[skill.id] ?? [];
    lesson.examples = kw.length ? pickExamples(candidates(kw.flatMap(k => k.split(/\s+/).slice(0, 1))), kw, 6, hasWords) : [];
    lesson.sources = sourcesOf('trainer', ...(chs.length ? ['book'] : []), ...(lesson.examples.length ? ['tatoeba'] : []));
    lessons.push(lesson);
    group.lessons.push({id: lesson.id, title: lesson.title, level, kind: lesson.kind});
  }
  levelGroups.push(group);
}
tracks.push({id: 'levels', title: 'Níveis', groups: levelGroups});

// Phrasal verbs (English Club)
const phrasalList = JSON.parse(fs.readFileSync(path.join(here, 'lessons/phrasal-verbs.source.json'), 'utf8')).map(cleanPhrasal);
const phrasalGroups = new Map();
for (const g of groupPhrasal(phrasalList)) {
  const items = g.items.map(it => {
    const forms = phrasalForms(it.phrase, irregular);
    const [ex] = pickExamples(candidates([forms[0], forms[1], forms[2], forms[3], forms[4]].map(f => f.split(' ')[0])), forms, 1);
    return ex ? {...it, example: ex} : it;
  });
  const examples = items.filter(it => it.example).slice(0, 6).map(it => it.example);
  const lesson = {
    id: g.id, title: g.title, level: '', kind: 'phrasal', items,
    examples, exercises: phrasalExercises(items, examples, irregular),
    sources: sourcesOf('englishClub', ...(examples.length ? ['tatoeba'] : []))
  };
  lessons.push(lesson);
  const groupTitle = g.id.startsWith('pv-outros') ? 'Outros verbos' : `${g.id.split('-')[1].toUpperCase()}`;
  if (!phrasalGroups.has(groupTitle)) phrasalGroups.set(groupTitle, []);
  phrasalGroups.get(groupTitle).push({id: lesson.id, title: lesson.title, level: '', kind: 'phrasal'});
}
tracks.push({id: 'phrasal', title: 'Phrasal verbs', groups: [...phrasalGroups].map(([title, ls]) => ({title, lessons: ls}))});

// Verbos irregulares (tabela do livro)
const irrGroup = {title: 'Verbos irregulares', lessons: []};
// Ordem pela frequência no Tatoeba (passado + particípio), para os verbos comuns virem primeiro.
const freq = v => new Set([firstForm(v.past), firstForm(v.pp), v.verb].flatMap(f => byWord.get(f.toLowerCase()) ?? [])).size;
const byFreq = verbs.map(v => ({v, n: freq(v)})).sort((a, b) => b.n - a.n || a.v.verb.localeCompare(b.v.verb)).map(x => x.v);
for (const c of chunkVerbs(byFreq)) {
  const examples = [];
  for (const v of c.items) {
    if (examples.length >= 6) break;
    const forms = [firstForm(v.past), firstForm(v.pp)].filter((f, i, a) => f && a.indexOf(f) === i);
    const [ex] = pickExamples(candidates(forms), forms, 1, hasWords);
    if (ex) examples.push(ex);
  }
  const lesson = {
    id: c.id, title: c.title, level: '', kind: 'irregular', items: c.items,
    examples, exercises: irregularExercises(c.items),
    sources: sourcesOf('book', 'wiktionary', ...(examples.length ? ['tatoeba'] : []))
  };
  lessons.push(lesson);
  irrGroup.lessons.push({id: lesson.id, title: lesson.title, level: '', kind: 'irregular'});
}
tracks.push({id: 'irregular', title: 'Verbos irregulares', groups: [irrGroup]});

// Referência (capítulos do livro sem tema do trainer)
const refGroups = new Map();
for (const [name, ch] of chapters) {
  const part = name.slice(0, 2);
  if (used.has(name) || SKIP_CHAPTERS.includes(name) || !REFERENCE_PARTS[part] || /^\d-/.test(name)) continue;
  const id = `ref-${name}`;
  const lesson = {id, title: ch.meta.title || name, level: '', kind: 'reference', intro: ch.body, examples: [], exercises: [], sources: sourcesOf('book')};
  lessons.push(lesson);
  const g = REFERENCE_PARTS[part];
  if (!refGroups.has(g)) refGroups.set(g, []);
  refGroups.get(g).push({id, title: lesson.title, level: '', kind: 'reference'});
}
tracks.push({id: 'reference', title: 'Referência', groups: [...refGroups].map(([title, ls]) => ({title, lessons: ls}))});

// ---------- Gravação ----------
for (const l of lessons) if (!/^[a-z0-9-]+$/.test(l.id)) throw new Error(`id inválido: ${l.id}`);
fs.mkdirSync(OUT, {recursive: true});
for (const f of fs.readdirSync(OUT)) if (f.endsWith('.json')) fs.unlinkSync(path.join(OUT, f));
let bytes = 0, biggest = {id: '', size: 0};
for (const l of lessons) {
  const s = JSON.stringify(l);
  fs.writeFileSync(path.join(OUT, `${l.id}.json`), s);
  bytes += s.length;
  if (s.length > biggest.size) biggest = {id: l.id, size: s.length};
}
const index = {tracks, trail: lessons.map(l => ({id: l.id, title: l.title}))};
fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify(index));
const licenseOf = dir => fs.readFileSync(path.join(SRC, dir, 'LICENSE'), 'utf8');
fs.writeFileSync(path.join(OUT, 'credits.json'), JSON.stringify({
  sources: Object.values(SOURCES),
  notes: [
    'Exemplos: frases do Tatoeba (tatoeba.org), licença CC BY 2.0 FR. Cada exemplo tem o link da frase original.',
    'Phrasal verbs: lista do English Club (14/04/2018) reunida no pacote R "phrases" (GPL-3). Uso pessoal.'
  ],
  licenses: [{name: SOURCES.book.name, text: licenseOf('book-src')}, {name: SOURCES.trainer.name, text: licenseOf('trainer-src')}]
}));

const count = kind => lessons.filter(l => l.kind === kind).length;
console.log(`pares Tatoeba: ${pairs.length}`);
console.log(`${count('grammar') + count('reading')} níveis, ${count('phrasal')} phrasal, ${count('irregular')} irregulares, ${count('reference')} referência`);
console.log(`sem exemplos: ${lessons.filter(l => (l.kind === 'grammar' || l.kind === 'phrasal') && !l.examples.length).map(l => l.id).join(', ') || 'nenhuma'}`);
console.log(`total ${(bytes / 1024).toFixed(0)} KB; maior: ${biggest.id} ${(biggest.size / 1024).toFixed(0)} KB`);
