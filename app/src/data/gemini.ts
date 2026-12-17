import {getAI, getGenerativeModel, GoogleAIBackend} from 'firebase/ai';
import {app} from '../firebase';
import {buildTranslationPrompt, parseTranslation} from '../domain/gemini-format.mjs';

// Nome do modelo citado na documentação do SDK instalado; conferir no teste real (cota gratuita).
export const GEMINI_MODEL = 'gemini-3.6-flash';

export interface Translation { translation: string; examples: {en: string; pt: string}[]; pronunciation: string; ipa: string }

const model = () => getGenerativeModel(getAI(app, {backend: new GoogleAIBackend()}), {
  model: GEMINI_MODEL,
  generationConfig: {responseMimeType: 'application/json'}
});

/** Pede tradução e exemplos de uma expressão no contexto da frase. Uma tentativa só, sem repetição. */
export async function translateHighlight(expression: string, context: string): Promise<Translation> {
  if (!navigator.onLine) throw new Error('Sem internet. Tente traduzir de novo quando voltar.');
  let text: string;
  try {
    const result = await model().generateContent(buildTranslationPrompt(expression, context));
    text = result.response.text();
  } catch (e) {
    const msg = String((e as Error).message ?? e);
    if (/quota|429|RESOURCE_EXHAUSTED/i.test(msg)) throw new Error('A cota gratuita do Gemini acabou por agora. Tente mais tarde.');
    throw new Error('Não consegui falar com o Gemini. Confira se o AI Logic está ativado e tente de novo.');
  }
  const parsed = parseTranslation(text);
  if (!parsed) throw new Error('O Gemini respondeu em um formato inesperado. Tente de novo.');
  return parsed;
}
