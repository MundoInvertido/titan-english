// Formato do backup: JSON com cards, revisões e áudios (base64). Funções puras.
export const FORMAT = 'titan-english-backup@1';

/** @param {{cards: object[], reviews: object[], audio: object[], decks?: object[], texts?: object[], highlights?: object[], lessons?: object[]}} parts */
export function buildBackupJson({cards, reviews, audio, decks = [], texts = [], highlights = [], lessons = []}, now = Date.now(), mode = 'restore') {
  return JSON.stringify({format: FORMAT, mode, createdAt: now, cards, reviews, audio, decks, texts, highlights, lessons});
}

export function parseBackup(text) {
  let data;
  try { data = JSON.parse(text); } catch { throw new Error('Este arquivo não é um backup do Titan English.'); }
  if (!data || data.format !== FORMAT) throw new Error('Formato de backup desconhecido. Use um arquivo gerado pelo botão "Baixar backup".');
  for (const key of ['cards', 'reviews', 'audio']) if (!Array.isArray(data[key])) throw new Error(`O backup está incompleto (faltam ${key}).`);
  for (const c of data.cards) if (!c || typeof c.id !== 'string' || typeof c.front !== 'string') throw new Error('O backup contém um card inválido.');
  return {cards: data.cards, reviews: data.reviews, audio: data.audio, decks: Array.isArray(data.decks) ? data.decks : [], texts: Array.isArray(data.texts) ? data.texts : [], highlights: Array.isArray(data.highlights) ? data.highlights : [], lessons: Array.isArray(data.lessons) ? data.lessons : [], createdAt: data.createdAt, mode: data.mode === 'import' ? 'import' : 'restore'};
}

/** Partes de um texto em listas paralelas; tempos (vídeo) e formatação (livro) só quando existem. */
export function packParts(docs) {
  const parts = [...docs].sort((a, b) => a.n - b.n);
  return {
    parts: parts.map(p => p.paragraphs),
    ...(parts.some(p => p.times) ? {partTimes: parts.map(p => p.times ?? null)} : {}),
    ...(parts.some(p => p.format) ? {partFormats: parts.map(p => p.format ?? null)} : {})
  };
}

/**
 * O documento da parte `i`, como estava no banco.
 * @param {{parts: string[][], partTimes?: any[], partFormats?: any[]}} packed
 * @param {number} i
 */
export function unpackPart({parts, partTimes, partFormats}, i) {
  return {n: i, paragraphs: parts[i], ...(partTimes?.[i] ? {times: partTimes[i]} : {}), ...(partFormats?.[i] ? {format: partFormats[i]} : {})};
}
