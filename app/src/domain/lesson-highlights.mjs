// Grifos feitos nos exemplos das lições da trilha: textId 'lesson:<id>' e um "texto virtual" no Preparar.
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

/** Grifo pronto com as frases da lição, para o Preparar: a frase da pessoa na frente, se houver. */
export function entryHighlight(entry) {
  const examples = entry.senses.flatMap(s => s.examples);
  const mine = Object.values(entry.moments)[0];
  const rest = (mine ? examples : examples.slice(1)).map(({en, pt}) => ({en, pt}));
  if (mine) return {text: mine.target, context: mine.sentence, translation: '', examples: rest};
  return {text: examples.find(e => e.target)?.target ?? entry.phrase, context: examples[0].en, translation: examples[0].pt, examples: rest};
}
