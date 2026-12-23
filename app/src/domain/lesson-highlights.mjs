// Grifos feitos nos exemplos das lições: textId 'lesson:<id>' e um "texto virtual" no Preparar.
import {isPending} from './prepare.mjs';

export const lessonTextId = id => `lesson:${id}`;
export const isLessonTextId = textId => typeof textId === 'string' && textId.startsWith('lesson:');

/** Um grupo por lição com grifos pendentes, no formato que o Preparar usa para os textos. */
export function lessonGroups(highlights, deckId) {
  const byText = new Map();
  for (const h of highlights) {
    if (!isLessonTextId(h.textId) || !isPending(h)) continue;
    if (!byText.has(h.textId)) byText.set(h.textId, []);
    byText.get(h.textId).push(h);
  }
  return [...byText].map(([id, items]) => ({
    text: {
      id, title: `Lessons · ${items[0].lessonTitle || id.slice(7)}`, deckId, partCount: 1,
      readPos: {part: 0, para: 0}, createdAt: 0, updatedAt: 0, deleted: false
    },
    items: items.sort((a, b) => a.createdAt - b.createdAt)
  }));
}

/** Frases mandadas ao Preparar: ele pede tradução e pronúncia de todas de uma vez. */
const MAX_CARDS = 8;

/** Grifo pronto com as frases da lição, para o Preparar: a da pessoa na frente, se houver, e uma de cada sentido antes das segundas. */
export function entryHighlight(entry) {
  const mine = Object.values(entry.moments)[0];
  const longest = Math.max(...entry.senses.map(s => s.examples.length));
  const all = Array.from({length: longest}, (_, i) => entry.senses.map(s => s.examples[i]).filter(Boolean)).flat();
  const first = mine ? null : all.find(e => e.target) ?? all[0];
  const examples = all.filter(e => e !== first).slice(0, MAX_CARDS - 1).map(({en, pt}) => ({en, pt}));
  if (mine) return {text: mine.target, context: mine.sentence, translation: '', examples};
  return {text: first.target ?? entry.phrase, context: first.en, translation: first.pt, examples};
}

/** Id do grifo que "Criar cards" faz: um por lição criada, para tocar de novo não duplicar. */
export const entryHighlightId = (lessonId, entry) => `lesson-${lessonId}-${entry.born}`;

/** Posição de uma frase para o grifo; muda ao refazer e ao recriar, porque as frases são outras. */
export const exampleIndex = (entry, sense, k) =>
  1000 * (Math.floor(entry.born / 1000) + entry.rev) + entry.senses.slice(0, sense).reduce((n, s) => n + s.examples.length, 0) + k;
