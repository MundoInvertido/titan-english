// Lições de expressão: pedidos à IA e conferência das respostas. Funções puras.
import {basePhrase, validPhrase} from './entries.mjs';
import {locate, readJson} from './lesson-ai.mjs';

const MAX_SENSES = 8;
const MAX_EXAMPLES = 5;
const MIN_EXAMPLES = 2;
const KIND = {phrasal: 'o phrasal verb', expression: 'a expressão'};

const RULES = [
  '- "examples": 3 a 5 frases em inglês, naturais e do dia a dia, com contexto suficiente para o sentido ficar claro. Escreva frases próprias; não copie de sites, livros ou dicionários;',
  '- em cada frase: "en"; "pt", a tradução natural em português do Brasil; "target", o trecho exato de "en" com a expressão, copiado letra por letra (se o verbo estiver separado, inclua o que está no meio); "note", uma nota curta só se houver uma armadilha (falso cognato, passado irregular, registro), senão "".'
];
const FORMAT = '{"answer": "...", "pt": ["..."], "senses": [{"title": "...", "note": "...", "examples": [{"en": "...", "pt": "...", "target": "...", "note": "..."}]}], "similar": ["..."], "used": [1]}';

export function buildEntryPrompt(phrase, category, sentences) {
  return [
    'Você ensina inglês a um brasileiro.',
    `Escreva uma lição sobre ${KIND[category] ?? KIND.expression} "${phrase}". As explicações ficam em português do Brasil.`,
    '- "answer": resposta rápida, em até 2 frases, com os sentidos principais;',
    '- "pt": até 4 traduções curtas, do jeito que um brasileiro procuraria (ex.: "continuar");',
    `- "senses": os sentidos em uso hoje, do mais comum ao menos comum, no máximo ${MAX_SENSES}. Não separe sentidos quase iguais;`,
    '- em cada sentido: "title", o sentido em poucas palavras em português; "note", quando usar, em 1 frase, ou "";',
    ...RULES,
    '- "similar": até 3 expressões em inglês que um brasileiro confunde com esta, ou [];',
    '- "used": para cada frase do aluno abaixo, na ordem, o número do sentido usado nela, contando a partir de 1, ou 0 se nenhum servir. O sentido usado pelo aluno precisa estar na lição.',
    'Frases do aluno:',
    ...sentences.map((s, i) => `${i + 1}. ${s}`),
    'Responda SOMENTE com JSON neste formato, sem texto extra:',
    FORMAT
  ].join('\n');
}

export function buildDifferencePrompt(a, b) {
  return [
    'Você ensina inglês a um brasileiro.',
    `Escreva uma lição sobre a diferença entre "${a}" e "${b}". As explicações ficam em português do Brasil.`,
    '- "answer": a diferença, em até 3 frases. Se em algum caso os dois servem, diga;',
    '- "pt": [];',
    `- "senses": exatamente 2 itens, um para cada termo, com "title" igual a "${a}" e "${b}", nesta ordem; "note" diz quando usar esse termo;`,
    ...RULES,
    '- use só frases em que um dos termos serve e o outro ficaria errado ou estranho; se os dois servirem numa frase, deixe "target" vazio nela;',
    '- "similar": []; "used": [].',
    'Responda SOMENTE com JSON neste formato, sem texto extra:',
    FORMAT
  ].join('\n');
}

const str = (v, max) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
const list = v => (Array.isArray(v) ? v : []);

/** Textos curtos sem vazios nem repetidos (maiúsculas não contam). */
function uniq(v, max) {
  const seen = new Set();
  return list(v).map(x => str(x, 80)).filter(x => x && !seen.has(x.toLowerCase()) && seen.add(x.toLowerCase())).slice(0, max);
}

function readExamples(v) {
  const seen = new Set();
  const out = [];
  for (const e of list(v)) {
    const en = str(e?.en, 300), pt = str(e?.pt, 300), note = str(e?.note, 300);
    if (!en || !pt || seen.has(en.toLowerCase())) continue;
    seen.add(en.toLowerCase());
    const target = str(e?.target, 120) ? locate(en, e.target) : null;
    out.push({en, pt, ...(target ? {target} : {}), ...(note ? {note} : {})});
  }
  return out.slice(0, MAX_EXAMPLES);
}

/** Lição conferida, ou null se faltar a resposta ou não sobrar um sentido com frases. `used` volta a partir de 0. */
export function parseEntry(text) {
  const d = readJson(text);
  const answer = str(d?.answer, 600);
  if (!answer) return null;
  const senses = [];
  const place = new Map(); // número dado pela IA → posição na lista conferida
  list(d.senses).forEach((s, i) => {
    const title = str(s?.title, 120), note = str(s?.note, 400), examples = readExamples(s?.examples);
    if (!title || examples.length < MIN_EXAMPLES || senses.length >= MAX_SENSES) return;
    place.set(i + 1, senses.length);
    senses.push({title, ...(note ? {note} : {}), examples});
  });
  if (!senses.length) return null;
  return {answer, pt: uniq(d.pt, 4), senses, similar: uniq(list(d.similar).filter(x => typeof x === 'string' && validPhrase(x)), 3), used: list(d.used).map(n => place.get(n) ?? null)};
}

/** Lição de diferença: um item para cada termo, na ordem pedida e com o nome exato do termo; senão null. */
export function parseDifference(text, a, b) {
  const e = parseEntry(text);
  if (e?.senses.length !== 2) return null;
  const [first, second] = [a, b].map(term => e.senses.find(s => basePhrase(s.title) === basePhrase(term)));
  if (!first || !second || first === second) return null;
  return {...e, senses: [{...first, title: a}, {...second, title: b}]};
}

export function buildSensePrompt(phrase, senses, sentence) {
  return [
    `Em qual sentido "${phrase}" aparece na frase abaixo?`,
    `Frase: ${sentence}`,
    'Sentidos:',
    ...senses.map((s, i) => `${i + 1}. ${s.title}${s.note ? ` (${s.note})` : ''}`),
    'Responda SOMENTE com JSON: {"sense": número do sentido, ou 0 se nenhum servir}'
  ].join('\n');
}

export function parseSense(text, count) {
  const n = readJson(text)?.sense;
  if (!Number.isInteger(n)) return null;
  return {sense: n >= 1 && n <= count ? n - 1 : null};
}
