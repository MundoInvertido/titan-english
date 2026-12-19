// Jogo da letra: lacunas por nível, opções, conferência da resposta e pausa no fim do verso (puro, testável).

/** Níveis: porcentagem de versos com lacuna e quantas palavras por verso. */
export const LEVELS = [
  {id: 'easy', label: 'Fácil', wordRatio: 0.15},
  {id: 'medium', label: 'Médio', wordRatio: 0.3},
  {id: 'hard', label: 'Difícil', wordRatio: 0.6},
  {id: 'extreme', label: 'Extremo', wordRatio: 1},
];

/**
 * Quanto (s) a música segue depois do início marcado do verso seguinte antes de pausar. O horário do LRC marca
 * o começo da linha, mas quem canta costuma segurar a última palavra do verso anterior; parar antes cortava a
 * palavra da lacuna.
 */
export const PAUSE_AFTER = 0.35;

/** Gerador pseudoaleatório a partir de um texto (FNV-1a + mulberry32): mesma semente, mesma partida. */
function rng(seed) {
  let h = 2166136261;
  for (const ch of String(seed)) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle(list, rand) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Palavras do verso com posição; apóstrofos (' e ’) e hífens internos ficam na palavra. */
export function wordsIn(verse) {
  const out = [];
  const re = /[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu;
  for (let m; (m = re.exec(verse));) out.push({start: m.index, end: m.index + m[0].length, word: m[0]});
  return out;
}

/** Minúsculas, sem acentos, sem pontuação nem apóstrofos. */
export function normalizeWord(s) {
  return String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
}

export const isRight = (answer, word) => normalizeWord(answer) !== '' && normalizeWord(answer) === normalizeWord(word);

/**
 * Lacunas de cada verso, determinísticas por semente e nível. Candidatas: palavras com 3+ letras;
 * evita a mesma palavra do verso anterior quando há outra.
 * @returns {{para: number, start: number, end: number, word: string}[][]}
 */
export function buildBlanks(verses, level, seed) {
  const lv = LEVELS.find(l => l.id === level) ?? LEVELS[1];
  const rand = rng(`${seed}|${lv.id}`);
  const all = verses.flatMap((verse, para) => wordsIn(verse)
    .filter(w => normalizeWord(w.word))
    .map(w => ({para, start: w.start, end: w.end, word: w.word})));
  const target = Math.round(all.length * lv.wordRatio);
  const long = shuffle(all.filter(w => normalizeWord(w.word).length >= 3), rand);
  const short = shuffle(all.filter(w => normalizeWord(w.word).length < 3), rand);
  const picked = new Set([...long, ...short].slice(0, target));
  return verses.map((_, para) => all.filter(w => w.para === para && picked.has(w)));
}

/**
 * Até 4 opções distintas, com a certa, em ordem embaralhada pela semente. Prefere palavras parecidas
 * (mesma inicial ou tamanho ±2) e completa com outras da letra.
 */
export function choicesFor(word, allWords, seed) {
  const rand = rng(`${seed}|${word}`);
  const right = normalizeWord(word);
  const seen = new Set([right]);
  const others = [];
  for (const w of allWords) {
    const n = normalizeWord(w);
    if (!n || seen.has(n)) continue;
    seen.add(n);
    others.push(w);
  }
  const similar = o => normalizeWord(o)[0] === right[0] || Math.abs(normalizeWord(o).length - right.length) <= 2;
  const ordered = [...shuffle(others.filter(similar), rand), ...shuffle(others.filter(o => !similar(o)), rand)];
  return shuffle([word, ...ordered.slice(0, 3)], rand);
}

/** Índice do último verso com início até `sec`; -1 antes do primeiro. */
export function verseAt(starts, sec) {
  let found = -1;
  starts.forEach((s, i) => { if (s <= sec) found = i; });
  return found;
}

/**
 * O que fazer com o verso `prev`, que ainda tem lacuna: 'go' segue normal; 'hold' mantém o verso na tela enquanto
 * a música entra um pouco no seguinte (até PAUSE_AFTER); 'wait' pausa e espera a resposta (até 1 s depois, já que
 * o relógio do player anda de 250 em 250 ms). Não pausa o verso que o usuário mandou seguir pelo player (`released`).
 */
export function waitHere({starts, prev, cur, sec, prevPending, released}) {
  if (!prevPending || prev < 0 || prev === released || cur !== prev + 1) return 'go';
  const into = sec - starts[cur];
  if (into < PAUSE_AFTER) return 'hold';
  return into < PAUSE_AFTER + 1 ? 'wait' : 'go';
}

/** No modo Digitar, a resposta é conferida sozinha quando as letras digitadas chegam ao tamanho da palavra. */
export const typedComplete = (typed, word) => normalizeWord(typed).length >= normalizeWord(word).length;
