import {askGemini, translateHighlight, type Translation} from './gemini';
import {
  buildTranslationPrompt, parseTranslation, buildGeneratePrompt, parseGenerate
} from '../domain/gemini-format.mjs';
import {chatComplete} from '../domain/providers.mjs';
import type {ProvidersDoc} from './providers';

const ask = (prompt: string, providers: ProvidersDoc): Promise<string> =>
  providers.llm === 'firebase' ? askGemini(prompt) : chatComplete(providers.llm, providers.configs[providers.llm] ?? {}, prompt);

/** Sentido no contexto, exemplos e pronúncia, pelo provedor escolhido. Uma tentativa só. */
export async function translateWithLlm(expression: string, context: string, providers: ProvidersDoc): Promise<Translation> {
  if (providers.llm === 'firebase') return translateHighlight(expression, context);
  const parsed = parseTranslation(await ask(buildTranslationPrompt(expression, context), providers));
  if (!parsed) throw new Error('A IA respondeu em um formato inesperado. Tente de novo ou troque o modelo.');
  return parsed;
}

export interface Generated { items: {pt: string; pron: string; ipa: string}[]; examples: {en: string; pt: string; pron: string; ipa: string}[] }

/** Um pedido: completa as frases dadas e cria `newCount` frases novas (até 5), cada uma com tradução marcada, IPA e pronúncia. */
export async function generateWithLlm(expression: string, context: string, sentences: string[], newCount: number, providers: ProvidersDoc): Promise<Generated> {
  const parsed = parseGenerate(await ask(buildGeneratePrompt(expression, context, sentences, newCount), providers), sentences.length) as Generated | null;
  if (!parsed) throw new Error('A IA respondeu em um formato inesperado. Tente de novo ou troque o modelo.');
  return parsed;
}
