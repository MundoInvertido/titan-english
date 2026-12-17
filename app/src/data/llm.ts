import {askGemini, translateHighlight, type Translation} from './gemini';
import {
  buildTranslationPrompt, parseTranslation, buildMoreExamplesPrompt, parseExamples, buildPronunciationPrompt, parsePronunciation, buildAnnotatePrompt, parseAnnotations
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

/** Até 5 frases novas com a mesma expressão, evitando as já existentes. */
export async function moreExamplesWithLlm(expression: string, context: string, existing: string[], providers: ProvidersDoc): Promise<{en: string; pt: string; pron: string}[]> {
  const parsed = parseExamples(await ask(buildMoreExamplesPrompt(expression, context.slice(0, 600), existing.slice(0, 12)), providers));
  if (!parsed) throw new Error('A IA respondeu em um formato inesperado. Tente de novo.');
  return parsed;
}

/** Pronúncia escrita e IPA da expressão. */
export async function pronounceWithLlm(expression: string, providers: ProvidersDoc): Promise<{pronunciation: string; ipa: string}> {
  const parsed = parsePronunciation(await ask(buildPronunciationPrompt(expression), providers));
  if (!parsed) throw new Error('A IA respondeu em um formato inesperado. Tente de novo.');
  return parsed;
}

/** Tradução e pronúncia da frase inteira para cada frase, na mesma ordem. */
export async function annotateWithLlm(expression: string, sentences: string[], providers: ProvidersDoc): Promise<{pt: string; pron: string}[]> {
  const parsed = parseAnnotations(await ask(buildAnnotatePrompt(expression, sentences), providers), sentences.length);
  if (!parsed) throw new Error('A IA respondeu em um formato inesperado. Tente de novo.');
  return parsed;
}
