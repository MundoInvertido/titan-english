import {translateHighlight, type Translation} from './gemini';
import {buildTranslationPrompt, parseTranslation} from '../domain/gemini-format.mjs';
import {chatComplete} from '../domain/providers.mjs';
import type {ProvidersDoc} from './providers';

/** Sentido no contexto e exemplos, pelo provedor escolhido. Uma tentativa só. */
export async function translateWithLlm(expression: string, context: string, providers: ProvidersDoc): Promise<Translation> {
  if (providers.llm === 'firebase') return translateHighlight(expression, context);
  const reply = await chatComplete(providers.llm, providers.configs[providers.llm] ?? {}, buildTranslationPrompt(expression, context));
  const parsed = parseTranslation(reply);
  if (!parsed) throw new Error('A IA respondeu em um formato inesperado. Tente de novo ou troque o modelo.');
  return parsed;
}
