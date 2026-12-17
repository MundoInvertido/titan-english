import {getAI, getGenerativeModel, GoogleAIBackend} from 'firebase/ai';
import {app} from '../firebase';
import {buildTranslationPrompt, parseTranslation} from '../domain/gemini-format.mjs';
import {fail} from '../domain/providers.mjs';

// Nome do modelo citado na documentação do SDK instalado; conferir no teste real (cota gratuita).
export const GEMINI_MODEL = 'gemini-3.6-flash';

export interface Translation { translation: string; examples: {en: string; pt: string; pron?: string; ipa?: string}[]; pronunciation: string; ipa: string }

const model = () => getGenerativeModel(getAI(app, {backend: new GoogleAIBackend()}), {
  model: GEMINI_MODEL,
  generationConfig: {responseMimeType: 'application/json'}
});

/** Envia um pedido que deve responder em JSON e devolve o texto. Uma tentativa só, sem repetição. */
export async function askGemini(prompt: string): Promise<string> {
  if (!navigator.onLine) throw fail('other', 'Sem internet. Tente de novo quando voltar.');
  try {
    const result = await model().generateContent(prompt);
    return result.response.text();
  } catch (e) {
    const msg = String((e as Error).message ?? e);
    if (/quota|429|RESOURCE_EXHAUSTED/i.test(msg)) throw fail('quota', 'A cota gratuita do Gemini acabou por agora. Tente mais tarde.');
    throw fail('other', 'Não consegui falar com o Gemini. Confira se o AI Logic está ativado e tente de novo.');
  }
}

/** Pede tradução e exemplos de uma expressão no contexto da frase. */
export async function translateHighlight(expression: string, context: string): Promise<Translation> {
  const parsed = parseTranslation(await askGemini(buildTranslationPrompt(expression, context)));
  if (!parsed) throw new Error('O Gemini respondeu em um formato inesperado. Tente de novo.');
  return parsed;
}
